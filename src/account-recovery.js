import {createHmac,randomBytes,randomInt,timingSafeEqual} from 'node:crypto';
import {rateLimit} from 'express-rate-limit';
import {z,ZodError} from 'zod';
import {phone,password,text,hashPassword,fail} from './security.js';
import {sendSMS} from './services.js';

export function mountAccountRecovery(app,data,c,render){
 const now=c.now||Date.now,send=c.recoverySend||sendSMS;
 // Only the isolated preview store may recover customer accounts by matching details.
 const infoOnly=c.preview===true;
 const available=infoOnly||typeof c.recoverySend==='function'||c.sms==='solapi'&&c.external;
 const digest=value=>createHmac('sha256',c.secret).update(value).digest('hex');
 const purpose=z.enum(['id','password']);
 const sessionKey=req=>digest('session:'+req.sessionID);
 const requestLimit=rateLimit({windowMs:15*60000,limit:10,standardHeaders:'draft-8',legacyHeaders:false,message:'인증 요청이 많습니다. 15분 후 다시 시도해주세요.'});
 const verifyLimit=rateLimit({windowMs:15*60000,limit:20,standardHeaders:'draft-8',legacyHeaders:false,message:'인증 시도가 많습니다. 잠시 후 다시 시도해주세요.'});
 const page=(res,values={})=>render(res,'recovery',{available,infoOnly,step:'request',kind:'password',form:{},formError:'',foundPhone:'',...values});
 const invalid=infoOnly?'정보 확인이 만료되었습니다. 이름과 휴대폰 번호를 다시 확인해주세요.':'인증번호가 올바르지 않거나 만료되었습니다. 다시 확인하거나 새 인증번호를 요청해주세요.';
 const safeError=error=>error instanceof ZodError?'입력한 정보를 다시 확인해주세요.':error.expose?error.message:null;
 app.get('/account-recovery',(req,res)=>page(res,{kind:purpose.parse(req.query.kind||'password')}));
 app.post('/account-recovery/request',requestLimit,async(req,res)=>{
  let kind='password',form={};
  try{
   delete req.session.recoveryToken;delete req.session.recoveryKind;
   const v=z.object({kind:purpose,name:text(2,40),phone}).parse(req.body);kind=v.kind;form={name:v.name,phone:v.phone};
   if(!available)throw fail('현재 문자 인증이 연결되지 않았습니다. 농장 문의처로 연락해주세요.',503);
   const user=await data.one('users',{phone:v.phone,name:v.name});
   if(infoOnly&&(!user||user.role!=='customer'))throw fail('일치하는 회원 정보를 찾을 수 없습니다. 가입한 이름과 휴대폰 번호를 확인해주세요.');
   if(infoOnly&&kind==='id')return page(res,{step:'complete',kind,foundPhone:user.phone});
   const time=now(),recipient_key=digest('phone:'+v.phone),token=randomBytes(32).toString('hex'),code=infoOnly?null:String(randomInt(100000,1000000));
   await data.transaction(async()=>{
    await data.remove('account_recoveries',{created:{$lt:time-86400000}});
    const recent=await data.find('account_recoveries',{recipient_key,created:{$gt:time-3600000}},{sort:{created:-1}});
    if(infoOnly?recent.length>=10:recent.length>=3||recent[0]?.created>time-60000)throw fail(infoOnly?'확인 요청이 많습니다. 잠시 후 다시 시도해주세요.':'인증번호는 1분 간격, 한 번호당 1시간에 3회까지 요청할 수 있습니다.',429);
    await data.update('account_recoveries',{recipient_key},{used:1});
    await data.insert('account_recoveries',{token,session_key:sessionKey(req),recipient_key,purpose:kind,user_id:user?.id??null,auth_version:user?.auth_version??0,code_hash:digest(infoOnly?'preview:'+token:token+':'+code),created:time,expires:time+5*60000,attempts:0,used:0});
   });
   req.session.recoveryToken=token;req.session.recoveryKind=kind;
   if(user&&!infoOnly){
    const result=await send(c,v.phone,`[건이네 농원] ${kind==='id'?'아이디 확인':'비밀번호 재설정'} 인증번호 ${code}\n5분 안에 입력해주세요. 타인에게 알려주지 마세요.`);
    if(result.status!=='accepted')await data.update('account_recoveries',{token},{used:1});
   }
   res.redirect('/account-recovery/verify');
  }catch(error){const message=safeError(error);if(!message)throw error;page(res.status(error.status||400),{kind,form,formError:message});}
 });
 app.get('/account-recovery/verify',async(req,res)=>{
  if(!available||!req.session.recoveryToken)return res.redirect('/account-recovery');
  page(res,{step:'verify',kind:req.session.recoveryKind||'password'});
 });
 app.post('/account-recovery/verify',verifyLimit,async(req,res)=>{
  const kind=req.session.recoveryKind||'password';
  try{
   if(!available)throw fail('현재 문자 인증이 연결되지 않았습니다.',503);
   const code=infoOnly?null:z.string().regex(/^\d{6}$/).parse(req.body.code);
   let hash;
   if(kind==='password'){
    const v=z.object({newPassword:password,confirmPassword:password}).parse(req.body);
    if(v.newPassword!==v.confirmPassword)throw fail('새 비밀번호와 확인 입력이 일치하지 않습니다.');
    hash=await hashPassword(v.newPassword);
   }
   const token=req.session.recoveryToken;if(!token)throw fail(invalid);
   const filter={token,session_key:sessionKey(req),purpose:kind,used:0,expires:{$gt:now()},attempts:{$lt:5}};
   // Increment atomically before checking the code, including failed attempts.
   if(!(await data.update('account_recoveries',filter,{}, {attempts:1})).changes)throw fail(invalid);
   const challenge=await data.one('account_recoveries',{token});
   if(!timingSafeEqual(Buffer.from(challenge.code_hash,'hex'),Buffer.from(digest(infoOnly?'preview:'+token:token+':'+code),'hex')))throw fail(invalid);
   let user;
   await data.transaction(async()=>{
    user=challenge.user_id===null?null:await data.one('users',{id:challenge.user_id,auth_version:challenge.auth_version});
    if(!user||infoOnly&&user.role!=='customer'||!(await data.update('account_recoveries',{token,session_key:sessionKey(req),used:0,expires:{$gt:now()}},{used:1})).changes)throw fail(invalid);
    if(kind==='password'){
     if(!(await data.update('users',{id:user.id,auth_version:challenge.auth_version},{hash},{auth_version:1})).changes)throw fail(invalid);
     await data.update('account_recoveries',{user_id:user.id},{used:1});
     await data.invalidateSessions(user.id);
    }
   });
   delete req.session.recoveryToken;delete req.session.recoveryKind;
   if(kind==='id')return page(res,{step:'complete',kind,foundPhone:user.phone});
   await new Promise((resolve,reject)=>req.session.destroy(error=>error?reject(error):resolve()));
   res.clearCookie('farm.sid',{path:'/',httpOnly:true,sameSite:'lax',secure:c.production});
   res.redirect('/login?passwordChanged=1');
  }catch(error){const message=safeError(error);if(!message)throw error;page(res.status(error.status||400),{step:'verify',kind,formError:message});}
 });
}
