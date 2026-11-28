import {createKmaCredentials} from './kma-credentials.js';
import {mountAccountRecovery} from './account-recovery.js';
import {mountBoard} from './board.js';
import {createDeliveryService,koreaTime} from './delivery.js';
import {seasonAt} from '../public/farm-seasons.js';
import {detailSettings,detailTemplates,productPhotos,templateId,activeDetailBanner} from '../public/detail-design.js';
import {mountDetailDesign,parseProductDetail} from './detail-design.js';
import {productDetailTemplates,productDetailFields,productDetailContent,productTemplateId} from '../public/product-information.js';
import {orderReadiness,isSampleProduct} from './operating-status.js';
import {policyDocuments,rememberPolicies,memberCollection,addressCollection} from './policies.js';
import {policyLawReferences,policyLawsCheckedAt} from './policy-laws.js';
import {kmaGrid} from './kma-weather.js';
import {shopSlots as storeSlots,sceneSize} from '../public/shop2d-layout.js';
import {panoramaArtwork} from '../public/shop2d-panorama.js';
import {produceImagePath} from '../public/shop2d-produce.js';
import {sceneInfoSettings,sceneInsights} from './scene-info.js';
import {createWeatherService} from './weather.js';
import {dadJokeCast,dadJokeSettings,dadJokeEventSettings,activeDadJokeEvent} from '../public/dad-jokes.js';
import {mountDadJokeAdmin} from './dad-joke-admin.js';
import {characterDefaults,characterSettings,characterRoles} from '../public/character-settings.js';
import {layoutProducts} from '../public/placement.js';
import {placementForStore as placementFor} from './storage/placement.js';
import {repository} from './storage/repository.js';
import {MongoSessionStore} from './storage/mongodb.js';
import {LockedSQLiteStore} from './storage/session.js';
import {mongoCredentials} from './storage/credentials.js';
import {pipeline} from 'node:stream/promises';
import {cartQuote,requireCart} from './cart.js';
import express from 'express';
import session from 'express-session';
import helmet from 'helmet';
import {rateLimit} from 'express-rate-limit';
import multer from 'multer';
import sharp from 'sharp';
import path from 'node:path';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {z,ZodError} from 'zod';
import {config} from './config.js';
import {openDb} from './db.js';
import {csrf,auth,admin,signup,shippingAddress,hashPassword,verifyPassword,fail,productInput,text,money,password,phone,loginId} from './security.js';
import {placeOrder,changeOrder,generateDraft,dispatch} from './services.js';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export function createApp(overrides={}){
 const c=config(overrides);if(c.databaseProvider==='mongodb'&&!overrides.database)throw Error('MongoDB 앱은 createRuntime으로 시작해주세요.');
 const db=overrides.database||openDb(c.dataDir),data=repository(db),app=express();
 const delivery=createDeliveryService(data,c);
 if(c.databaseProvider==='mongodb'&&data.kind!=='mongodb')throw Error('MongoDB 앱은 createRuntime으로 시작해주세요.');
 const kmaCredentials=data.kind==='mongodb'?mongoCredentials(data,c.kmaAuthKey,c.credentialsKey):createKmaCredentials(c.dataDir,c.kmaAuthKey);
 const weather=createWeatherService({keyProvider:kmaCredentials.read,dataDir:c.dataDir,fetcher:c.weatherFetch||fetch,now:c.now||Date.now,userAgent:process.env.WEATHER_USER_AGENT||'GunyFarm/0.1 '+c.url});
 app.disable('x-powered-by');if(c.production)app.set('trust proxy',1);
 app.set('view engine','ejs');app.set('views',path.join(root,'views'));
 // Kakao matches the host page's protocol for its search frame. Public production stays HTTPS only.
 const secureHeaders=addressPage=>helmet({strictTransportSecurity:c.production?undefined:false,contentSecurityPolicy:{directives:{'upgrade-insecure-requests':c.production?[]:null,'script-src':["'self'",...(addressPage?['https://t1.kakaocdn.net']:[])],'frame-src':["'self'",...(addressPage?['https://postcode.map.kakao.com',...(!c.production?['http://postcode.map.kakao.com']:[])]:[])]}}});
 const normalHeaders=secureHeaders(false),addressHeaders=secureHeaders(true);
 app.use((req,res,next)=>(['/signup','/account','/account/address','/checkout','/cart/checkout'].includes(req.path)?addressHeaders:normalHeaders)(req,res,next));
 app.use('/vendor/three',express.static(path.join(root,'node_modules/three/build'),{index:false,maxAge:'1d'}));
 app.use('/assets',express.static(path.join(root,'public')));
 app.get('/healthz',async(req,res)=>{try{await data.ping();res.json({ok:true});}catch{res.status(503).json({ok:false});}});
 if(data.kind==='mongodb')app.get('/uploads/:filename',async(req,res)=>{if(!/^[a-zA-Z0-9-]+\.webp$/.test(req.params.filename))throw fail('사진을 찾을 수 없습니다.',404);const photo=await data.readPhoto(req.params.filename);if(!photo)throw fail('사진을 찾을 수 없습니다.',404);res.type('image/webp').set('Content-Length',String(photo.length));await pipeline(photo.stream,res);});
 else app.use('/uploads',express.static(path.join(c.dataDir,'uploads'),{dotfiles:'deny',index:false}));
 app.use(express.urlencoded({extended:false,limit:'512kb'}));app.use(express.json({limit:'512kb'}));
 app.use(session({name:'farm.sid',secret:c.secret,resave:false,saveUninitialized:false,store:data.kind==='mongodb'?new MongoSessionStore(data):new LockedSQLiteStore(data),cookie:{httpOnly:true,sameSite:'lax',secure:c.production,maxAge:86400000}}));
 app.use(async(req,res,next)=>{
 req.user=req.session.userId?(await data.one('users',{id:req.session.userId})):null;
 // A password change also invalidates an old session restored by an in-flight
 // request after the stored session rows were removed.
 if(req.user&&(req.session.authVersion??0)!==req.user.auth_version){delete req.session.userId;delete req.session.authVersion;req.user=null;}
 const publicSettings=await data.settings();
 res.locals.policyDocs=policyDocuments(publicSettings);res.locals.memberCollection=memberCollection;res.locals.addressCollection=addressCollection;
 res.locals.policyLawReferences=policyLawReferences;res.locals.policyLawsCheckedAt=policyLawsCheckedAt;
 res.locals.orderReadiness=orderReadiness(publicSettings);
 res.locals.characters=characterSettings(publicSettings.characters_v1);res.locals.characterDefaults=characterDefaults;res.locals.characterRoles=characterRoles;res.locals.sceneInfo=sceneInfoSettings(publicSettings.scene_info_v1);res.locals.user=req.user?{id:req.user.id,name:req.user.name,phone:req.user.phone,role:req.user.role}:null;res.locals.c={production:c.production,url:c.url,ai:c.ai,sms:c.sms};res.locals.settings=publicSettings;
 res.locals.dadJokes=dadJokeSettings(publicSettings.dad_jokes_v1);res.locals.dadJokeCast=dadJokeCast;res.locals.dadJokeEvent=dadJokeEventSettings(publicSettings.dad_joke_event_v1);res.locals.activeDadJokeEvent=activeDadJokeEvent(res.locals.dadJokeEvent,c.now?c.now():Date.now());
 res.locals.money=n=>Number(n).toLocaleString('ko-KR')+'원';
 res.locals.koreaTime=koreaTime;res.locals.deliverySteps=delivery.steps;
 res.locals.seasonNow=c.now?c.now():Date.now();res.locals.season=seasonAt(res.locals.seasonNow);
 res.locals.productDetailTemplates=productDetailTemplates;res.locals.productDetailFields=productDetailFields;res.locals.productDetailContent=productDetailContent;res.locals.productTemplateId=productTemplateId;
 res.locals.detailConfig=detailSettings(publicSettings.farm_detail_v1);res.locals.detailTemplates=detailTemplates;res.locals.productPhotos=productPhotos;res.locals.detailTemplateId=templateId;res.locals.detailPreview=false;res.locals.detailBanner=activeDetailBanner(res.locals.detailConfig.banner,res.locals.seasonNow);
 res.locals.labels={pending:'입금 대기',paid:'입금 확인',new:'발송 준비',shipped:'발송 완료',cancelled:'취소',mock:'문자 미연결 · 미전송',accepted:'제공업체 접수',failed:'실패',unknown:'결과 확인 필요',sending:'전송 처리 중',customer:'고객',admin:'관리자',created:'주문 접수',cancel:'취소'};
 res.set('Cache-Control','no-store');next();
 });
 app.use(csrf);
 mountBoard(app,data);
 const render=(res,view,data={})=>res.render('layout',{view,title:'Guny Farm',...(view==='edit'?{storeSlots,sceneSize,panoramaArtwork,produceImagePath}:{}),...data});
 const orderSummary=async o=>{const snapshot=JSON.parse(o.snapshot);return {id:o.id,product:snapshot.product,option:snapshot.option,quantity:snapshot.quantity,total:o.total,created:koreaTime(o.created),payment:o.payment_status,delivery:await delivery.read(o)};};
 const orderApiAuth=(req,res,next)=>req.user?next():res.status(401).json({error:'로그인 후 주문을 확인해주세요.'});
 app.get('/api/orders',orderApiAuth,async(req,res)=>res.json({orders:await Promise.all((await data.find('orders',{user_id:req.user.id},{sort:{created:-1},limit:50})).map(orderSummary)),now:new Date().toISOString()}));
 app.get('/api/orders/:id/tracking',orderApiAuth,async(req,res)=>{const o=await data.one('orders',{id:req.params.id,...(req.user.role==='admin'?{}:{user_id:req.user.id})});if(!o)throw fail('주문을 찾을 수 없습니다.',404);res.json({id:o.id,delivery:await delivery.read(o,{refresh:true})});});
 const limiter=rateLimit({windowMs:15*60*1000,limit:20,standardHeaders:'draft-8',legacyHeaders:false,message:'요청이 많습니다. 15분 후 다시 시도해주세요.'});
 const aiLimiter=rateLimit({windowMs:60*1000,limit:5});
 app.get('/scene-events',async(req,res)=>res.json({now:c.now?c.now():Date.now(),events:(await data.find('npc_events',{enabled:1},{sort:{priority:-1,id:1}})),characters:res.locals.characters,dadJokes:res.locals.dadJokes,dadJokeEvent:res.locals.activeDadJokeEvent,promotions:(await data.find('promotions',{enabled:1},{sort:{id:-1}}))}));
 app.get('/scene-insights',async(req,res)=>{const config=(await data.settings());res.json({...await sceneInsights(data,req.user,config,c.now?c.now():Date.now()),weather:await weather(sceneInfoSettings(config.scene_info_v1))});});
 app.get('/',async(req,res)=>{
 const category=z.enum(['all','fruit','other']).parse(req.query.category||'all');
 const rawRows=(await data.catalog()).filter(p=>!isSampleProduct(p));
 const rows=layoutProducts(rawRows);
 const q=z.string().trim().max(80).parse(req.query.q||'');
 const all=rows.filter(p=>p.name.normalize('NFKC').toLocaleLowerCase().includes(q.normalize('NFKC').toLocaleLowerCase()));
 const fruit=all.filter(p=>p.category==='과일'),other=all.filter(p=>p.category!=='과일');
 const products=category==='fruit'?fruit:category==='other'?other:all;
 const catalogView=z.enum(['3d','list']).optional().parse(req.query.view);
 const groups=[...new Set(products.map(p=>p.display_page))].sort((a,b)=>a-b),requested=z.coerce.number().int().min(1).max(1000000).parse(req.query.page||1),page=groups.find(p=>p>=requested)||groups.at(-1)||1;
 const arrival=req.session.farmArrival===true&&req.user?.role==='customer';
 delete req.session.farmArrival;
 render(res,'home',{insights:await sceneInsights(data,req.user,(await data.settings()),c.now?c.now():Date.now()),arrival,events:(await data.find('npc_events',{enabled:1},{sort:{priority:-1,id:1}})),serverNow:c.now?c.now():Date.now(),catalog:'registered',promotions:(await data.find('promotions',{enabled:1},{sort:{id:-1}})),products,category,q,catalogView,page,counts:{all:all.length,fruit:fruit.length,other:other.length}});
 });
 app.get('/about',async(req,res)=>render(res,'about'));
 app.get('/farm-profile',async(req,res)=>res.render('farm-profile'));
 app.get('/policy',async(req,res)=>render(res,'policy'));
 app.get('/products/:id',async(req,res,next)=>{const p=(await data.product(req.params.id));if(!p||!p.published||isSampleProduct(p))return next(fail('상품을 찾을 수 없습니다.',404));render(res,'product',{p});});
 app.get('/signup',async(req,res)=>render(res,'auth',{kind:'signup',form:{},formError:''}));
 app.get('/login',async(req,res)=>render(res,'auth',{kind:'login',passwordChanged:req.query.passwordChanged==='1'}));
 mountAccountRecovery(app,data,c,render);
 app.post('/signup',limiter,async(req,res)=>{
 try{
 const docs=policyDocuments(await data.settings());
 if((!docs.privacy.content||!docs.terms.content))throw fail('회원가입 준비 중입니다. 이용약관과 개인정보 안내 등록 후 이용할 수 있습니다.',409);
 const v=signup.parse(req.body);
 if((v.terms_consent!=='yes'||v.age_confirmed!=='yes'))throw fail('이용약관 동의와 만 14세 이상 확인이 필요합니다.');
 if((v.privacy_version!==docs.privacy.version||v.terms_version!==docs.terms.version))throw fail('이용 안내가 변경되었습니다. 최신 내용을 확인하고 다시 동의해주세요.',409);
 if((await data.one('users',{phone:v.phone})))throw fail('이미 가입된 번호입니다. 로그인하거나 농장에 문의해주세요.',409);
 const hash=await hashPassword(v.password);
 const now=new Date().toISOString();
 await data.transaction(async()=>{
 await rememberPolicies(data,docs);
 await data.insert('users',{name:v.name,phone:v.phone,hash,role:'customer',postcode:v.postcode,address:v.address,address_detail:v.address_detail,privacy_version:docs.privacy.content?docs.privacy.version:'',terms_version:v.terms_consent==='yes'?docs.terms.version:'',consented_at:now,age_confirmed_at:v.age_confirmed==='yes'?now:'',address_consent_at:v.address?now:'',address_consent_version:v.address?docs.privacy.version:''});
 });
 res.redirect('/login?registered=1');
 }catch(error){
 if(!(error instanceof ZodError)&&!error.expose)throw error;
 const form=Object.fromEntries(['name','phone','postcode','address','address_detail'].map(key=>[key,typeof req.body[key]==='string'?req.body[key]:'']));
 render(res.status(error.status||400),'auth',{kind:'signup',form,formError:error instanceof ZodError?error.issues.map(i=>i.message).join(' / '):error.message});
 }
 });
 app.post('/login',limiter,async(req,res)=>{
 const v=z.object({phone:loginId,password}).parse(req.body);
 const u=(await data.one('users',{phone:v.phone,...(v.phone==='admin'?{role:'admin'}:{})}));
 const dummy='00000000000000000000000000000000:'+ '00'.repeat(64);
 const valid=await verifyPassword(v.password,u?.hash||dummy);
 if(!u||!valid)throw fail('아이디 또는 비밀번호를 확인해주세요.',401);
 const returnTo=req.session.returnTo,cart=req.session.cart;
 await new Promise((resolve,reject)=>req.session.regenerate(e=>e?reject(e):resolve()));
 req.session.cart=cart||[];
 const destination=u.role==='admin'?'/admin':typeof returnTo==='string'&&/^\/(checkout|orders|cart|account)([/?]|$)/.test(returnTo)?returnTo:'/';
 req.session.userId=u.id;req.session.authVersion=u.auth_version;req.session.farmArrival=u.role==='customer'&&destination==='/';
 await new Promise((resolve,reject)=>req.session.save(e=>e?reject(e):resolve()));
 res.redirect(destination);
 });
 app.post('/logout',async(req,res,next)=>req.session.destroy(e=>e?next(e):res.redirect('/')));
 const savedAddress=u=>Object.fromEntries(['postcode','address','address_detail'].map(key=>[key,u[key]||'']));
 app.get('/account',auth,async(req,res)=>render(res,'account',{shipping:savedAddress(req.user),saved:req.query.saved==='1',formError:''}));
 app.post('/account/address',auth,async(req,res)=>{
  try{
   const v=shippingAddress.parse(req.body),docs=policyDocuments(await data.settings());
   if(v.address&&(!docs.privacy.content||req.body.privacy_version!==docs.privacy.version))throw fail('개인정보 안내를 다시 확인하고 배송지를 저장해주세요.',409);
   await data.transaction(async()=>{
    if(v.address)await rememberPolicies(data,{privacy:docs.privacy});
    await data.update('users',{id:req.user.id},{...savedAddress(v),address_consent_at:v.address?new Date().toISOString():'',address_consent_version:v.address?docs.privacy.version:''});
   });
   res.redirect('/account?saved=1');
  }catch(error){
   if(!(error instanceof ZodError)&&!error.expose)throw error;
   render(res.status(error.status||400),'account',{shipping:savedAddress(req.body),saved:false,formError:error instanceof ZodError?error.issues.map(i=>i.message).join(' / '):error.message});
  }
 });
 app.post('/account/address/delete',auth,async(req,res)=>{
  await data.update('users',{id:req.user.id},{postcode:'',address:'',address_detail:'',address_consent_at:'',address_consent_version:''});
  res.redirect('/account?saved=1');
 });
 const passwordLimiter=rateLimit({windowMs:15*60*1000,limit:8,keyGenerator:req=>String(req.user.id),standardHeaders:'draft-8',legacyHeaders:false,message:'비밀번호 변경 시도가 많습니다. 15분 후 다시 시도해주세요.'});
 app.get('/account/password',auth,async(req,res)=>render(res,'password'));
 app.post('/account/password',auth,passwordLimiter,async(req,res)=>{
  const v=z.object({currentPassword:password,newPassword:password,confirmPassword:password}).parse(req.body);
  if(v.newPassword!==v.confirmPassword)throw fail('새 비밀번호와 확인 입력이 일치하지 않습니다.');
  if(v.currentPassword===v.newPassword)throw fail('현재와 다른 새 비밀번호를 입력해주세요.');
  const u=(await data.one('users',{id:req.user.id}));
  if(!u||!await verifyPassword(v.currentPassword,u.hash))throw fail('현재 비밀번호를 확인해주세요.',400);
  const hash=await hashPassword(v.newPassword);
  await data.transaction(async()=>{
   if(!(await data.update('users',{id:u.id,hash:u.hash,auth_version:u.auth_version},{hash:hash},{auth_version:1})).changes)throw fail('비밀번호가 이미 변경되었습니다. 다시 로그인해주세요.',409);
   (await data.invalidateSessions(u.id));
  });
  await new Promise((resolve,reject)=>req.session.destroy(error=>error?reject(error):resolve()));
  res.clearCookie('farm.sid',{path:'/',httpOnly:true,sameSite:'lax',secure:c.production});
  res.redirect('/login?passwordChanged=1');
 });
 app.get('/cart/state',async(req,res)=>res.json(await cartQuote(data,req.session.cart)));
 app.get('/cart',async(req,res)=>render(res,'cart',{cart:await cartQuote(data,req.session.cart)}));
 app.post('/cart/items',async(req,res)=>{
  const optionId=z.coerce.number().int().positive().parse(req.body.optionId),quantity=z.coerce.number().int().min(1).max(100).parse(req.body.quantity||1);
  const items=(req.session.cart||[]).map(i=>({...i})),existing=items.find(i=>i.optionId===optionId);
  if(existing)existing.quantity+=quantity;else items.push({optionId,quantity});
  if(items.length>100||items.some(i=>i.quantity>100))throw fail('한 옵션당 최대 100개, 최대 100종을 담을 수 있어요.');
  const quote=await cartQuote(data,items);requireCart(await cartQuote(data,items.filter(i=>i.optionId===optionId)));req.session.cart=items;
  if(req.is('application/json'))res.json(quote);else res.redirect('/cart');
 });
 app.post('/cart/items/:id',async(req,res)=>{
  const optionId=z.coerce.number().int().positive().parse(req.params.id),quantity=z.coerce.number().int().min(0).max(100).parse(req.body.quantity);
  const items=(req.session.cart||[]).map(i=>({...i})),item=items.find(i=>i.optionId===optionId);
  if(item)item.quantity=quantity;
  const next=items.filter(i=>i.quantity>0);if(quantity)requireCart(await cartQuote(data,next.filter(i=>i.optionId===optionId)));
  req.session.cart=next;if(req.is('application/json'))res.json(await cartQuote(data,next));else res.redirect('/cart');
 });
 app.get('/cart/checkout',auth,async(req,res)=>{
  const cart=requireCart(await cartQuote(data,req.session.cart));
  render(res,'checkout',{cart,token:randomUUID(),p:null,o:null,quantity:0,shipping:savedAddress(req.user)});
 });
 app.get('/checkout',auth,async(req,res)=>{
 const optionId=z.coerce.number().int().positive().parse(req.query.optionId);
 const o=(await data.one('options',{id:optionId,active:1})),p=o?(await data.product(o.product_id)):null;
 if(!p?.published||isSampleProduct(p))throw fail('상품을 찾을 수 없습니다.',404);
 const quantity=z.coerce.number().int().min(1).max(100).parse(req.query.quantity||1);
 if(o.stock<quantity)throw fail('재고가 부족합니다.',409);
 render(res,'checkout',{p,o,quantity,cart:null,token:randomUUID(),shipping:savedAddress(req.user)});
 });
 app.post('/orders',auth,async(req,res)=>{
  const id=await placeOrder(data,req.user.id,req.body,c);
  if(req.body.items&&req.session.lastCartOrder!==id){
   const purchased=JSON.parse((await data.one('orders',{id:id})).snapshot).items;
   req.session.cart=(req.session.cart||[]).map(i=>({...i,quantity:i.quantity-(purchased?.find(p=>p.optionId===i.optionId)?.quantity||0)})).filter(i=>i.quantity>0);req.session.lastCartOrder=id;
  }
  res.redirect('/orders/'+id);
 });
 app.get('/orders',auth,async(req,res)=>{const orders=await data.find('orders',{user_id:req.user.id},{sort:{created:-1},limit:50});render(res,'orders',{orders,isAdmin:false,parcels:await Promise.all(orders.map(orderSummary))});});
 app.get('/orders/:id',auth,async(req,res)=>{const o=(await data.one('orders',{id:req.params.id,user_id:req.user.id}));if(!o)throw fail('주문을 찾을 수 없습니다.',404);render(res,'order',{o,isAdmin:false,notifications:[],delivery:await delivery.read(o),postalEnabled:delivery.enabled});});
 app.use('/admin',admin);
 mountDetailDesign(app,{data,c,render});
 mountDadJokeAdmin(app,data);
 const weatherMessages={
  key_required:'기상청 인증키 등록을 기다리고 있습니다.',
  authentication:'기상청이 인증 요청을 거부했습니다. 아래 연결 확인 결과의 응답 코드를 확인해주세요.',
  invalid_key:'기상청이 입력한 인증키를 유효하지 않은 키로 응답했습니다. 기상청 마이페이지의 ‘복사하기’로 인증키 전체를 복사해 다시 입력해주세요.',
  access_denied:'기상청이 해당 API 요청을 거부했습니다. 4.1 초단기실황조회(getUltraSrtNcst)가 승인돼 있다면 인증키 재발급보다 이용 권한 반영 여부를 먼저 확인해야 합니다.',
  key_suspended:'기상청이 일시적으로 사용할 수 없는 인증키로 응답했습니다. 기상청 마이페이지에서 이용 상태를 확인해주세요.',
  key_expired:'기상청이 사용 기간이 만료된 인증키로 응답했습니다. 기상청 마이페이지에서 사용 기간을 확인해주세요.',
  ip_restricted:'기상청이 등록되지 않은 접속 IP로 응답했습니다. 기상청의 접속 IP 제한 설정을 확인해주세요.',
  request:'기상청이 조회 요청 형식 오류를 반환했습니다. 인증키를 재발급할 필요 없이 사이트의 연동 설정을 점검해야 합니다.',
  service_unavailable:'기상청 서비스가 요청을 처리하지 못했습니다. 잠시 후 다시 확인해주세요.',
  timeout:'기상청의 응답을 기다리다 시간이 초과됐습니다. 잠시 후 다시 확인해주세요.',
  quota:'기상청 API 호출 한도에 도달했습니다. 잠시 후 다시 확인해주세요.',no_data:'최근 실황 자료가 아직 제공되지 않았습니다. 잠시 후 다시 확인해주세요.',connection:'기상청에 연결하지 못했습니다. 잠시 후 다시 확인해주세요.',response:'기상청 응답을 확인하지 못했습니다. 아래 연결 확인 결과의 응답 코드를 확인해주세요.',credentials:'서버에 보관된 인증키를 읽지 못했습니다.',location:'먼저 농장 소식 설정에서 국내 날씨 기준 위치를 등록해주세요.'
 };
 const weatherTime=value=>new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(value));
 async function renderWeather(res,info,result,message='',saved=false,lastCheck=null){
  let configured=false;try{configured=!!await kmaCredentials.read();}catch{}
  let grid=null;try{grid=kmaGrid(info.latitude,info.longitude);}catch{}
  if(lastCheck&&!configured&&result.status!=='ready')result={...result,status:'unavailable',reason:lastCheck.reason};
  render(res,'weather',{info,result,configured,managedKey:kmaCredentials.environment,grid,weatherTime,message:message||weatherMessages[result.reason||result.status]||'',saved,lastCheck});
 }
 app.get('/admin/weather',async(req,res)=>{const info=sceneInfoSettings((await data.settings()).scene_info_v1);await renderWeather(res,info,await weather({...info,weatherProvider:'kma'}),'',req.query.saved==='1',req.session.weatherCheck||null);});
 app.get('/admin/weather/key',async(req,res)=>res.redirect('/admin/weather'));
 const weatherKeyLimiter=rateLimit({windowMs:15*60*1000,limit:8,keyGenerator:req=>String(req.user.id),standardHeaders:'draft-8',legacyHeaders:false,message:'연결 확인 요청이 많습니다. 15분 후 다시 시도해주세요.'});
 app.post('/admin/weather/key',weatherKeyLimiter,async(req,res)=>{
  const value=z.object({authKey:z.string().trim().max(512).regex(/^[A-Za-z0-9_+/=.-]*$/,'기상청 API허브 인증키만 입력해주세요.').default('')}).parse(req.body);
  if(value.authKey&&value.authKey.length<8)throw fail('기상청 API허브에서 발급받은 인증키를 확인해주세요.');
  if(value.authKey&&kmaCredentials.environment)throw fail('현재 인증키는 서버 환경설정에서 관리하고 있습니다. 환경설정의 키를 변경해주세요.');
  if(value.authKey&&data.kind==='mongodb'&&!c.credentialsKey)throw fail('호스팅 환경설정에 CREDENTIALS_ENCRYPTION_KEY를 먼저 등록해주세요. 기상청 인증키를 암호화해 보관할 때 필요합니다.',409);
  const info=sceneInfoSettings((await data.settings()).scene_info_v1);
  const key=value.authKey||await kmaCredentials.read();
  if(!key)throw fail('기상청 API허브 인증키를 입력해주세요.');
  const result=await weather.checkKma(info,key);
  if(result.status!=='ready'||result.reason){
   // Store only a fixed reason, numeric response codes and time, never the key or raw response.
   const lastCheck={reason:result.reason||result.status,httpStatus:result.httpStatus,apiCode:result.apiCode,checkedAt:new Date(c.now?c.now():Date.now()).toISOString()};
   req.session.weatherCheck=lastCheck;res.status(400);
   return renderWeather(res,info,result,weatherMessages[result.reason||result.status]||'기상청 연결을 확인하지 못했습니다. 기존 설정은 유지됩니다.',false,lastCheck);
  }
  if(value.authKey)await kmaCredentials.save(value.authKey);
  (await data.upsert('settings',{key:'scene_info_v1'},{value:JSON.stringify({...info,weatherProvider:'kma',weatherEnabled:true})}));
  delete req.session.weatherCheck;
  res.redirect('/admin/weather?saved=1');
 });
 app.get('/admin',async(req,res)=>render(res,'dashboard',{counts:{products:(await data.count('products')),pending:(await data.count('orders',{payment_status:'pending',fulfillment:'new'})),shipping:(await data.count('orders',{payment_status:'paid',fulfillment:'new'})),alerts:(await data.count('notifications',{status:{$in:['failed','unknown']}}))}}));

 app.get('/admin/characters',async(req,res)=>render(res,'characters',{saved:req.query.saved==='1'}));
 app.post('/admin/characters',async(req,res)=>{
  const v=z.object({id:z.enum(characterDefaults.map(c=>c.id)),name:text(1,20),enabled:z.literal('yes').optional(),moving:z.literal('yes').optional(),announcements:z.literal('yes').optional(),size:z.enum(['small','normal','large']),greeting:text(0,100),message:text(0,100),role:z.enum(Object.keys(characterRoles)).optional()}).parse(req.body);
  const characters=characterSettings((await data.settings()).characters_v1);
  const item=characters.find(c=>c.id===v.id);Object.assign(item,{name:v.name,enabled:!!v.enabled,moving:!!v.moving,announcements:!!v.announcements,size:v.size,greeting:v.greeting,message:v.message,role:v.role||item.role});
  (await data.upsert('settings',{key:'characters_v1'},{value:JSON.stringify(characters)}));
  res.redirect('/admin/characters?saved=1#character-'+v.id);
 });
 app.post('/admin/character-info',async(req,res)=>{
  const optionalCoordinate=(min,max)=>z.union([z.literal('').transform(()=>null),z.coerce.number().min(min).max(max)]);
  const value=z.object({intro:text(0,300),environment:text(0,300),shipping:text(0,300),location:text(0,100),latitude:optionalCoordinate(-90,90),longitude:optionalCoordinate(-180,180),weatherEnabled:z.literal('yes').optional()}).parse(req.body);
  if(value.weatherEnabled&&(!value.location||value.latitude===null||value.longitude===null))throw fail('날씨 지역과 위치를 입력해주세요.');
  (await data.upsert('settings',{key:'scene_info_v1'},{value:JSON.stringify({...value,weatherProvider:sceneInfoSettings((await data.settings()).scene_info_v1).weatherProvider,weatherEnabled:!!value.weatherEnabled})}));
  res.redirect('/admin/characters?saved=1#character-info');
 });
 app.get('/admin/npc-events',async(req,res)=>render(res,'npc-events',{events:(await data.find('npc_events',{},{sort:{priority:-1,id:1}}))}));
 app.post('/admin/npc-events',async(req,res)=>{const clock=z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/);const v=z.object({id:z.coerce.number().int().min(0).default(0),actor:z.coerce.number().int().min(0).max(3),action:z.enum(['sweep','windows','lunch','substitute']),starts:clock,ends:clock,weekdays:z.union([z.array(z.enum(['0','1','2','3','4','5','6'])).min(1),z.enum(['0','1','2','3','4','5','6'])]).transform(v=>[...new Set(Array.isArray(v)?v:[v])].sort().join(',')),duration_minutes:z.coerce.number().int().min(1).max(1440),repeat_minutes:z.coerce.number().int().min(0).max(1440),priority:z.coerce.number().int().min(0).max(100),speech:z.string().trim().max(100).default(''),enabled:z.literal('yes').optional()}).parse(req.body);const mins=s=>Number(s.slice(0,2))*60+Number(s.slice(3)),span=(mins(v.ends)-mins(v.starts)+1440)%1440;if(!span||v.duration_minutes>span||(v.repeat_minutes&&v.repeat_minutes<v.duration_minutes))throw fail('기간·반복 간격을 확인하세요. 수행 시간은 근무 창/반복 간격을 넘을 수 없습니다.');const values=[v.actor,v.action,v.starts,v.ends,v.duration_minutes,v.repeat_minutes,v.priority,v.speech,v.enabled?1:0,v.weekdays];if(v.id){if(!(await data.update('npc_events',{id:v.id},Object.fromEntries(['actor','action','starts','ends','duration_minutes','repeat_minutes','priority','speech','enabled','weekdays'].map((key,i)=>[key,values[i]])))).changes)throw fail('일정을 찾을 수 없습니다.',404);}else (await data.insert('npc_events',Object.fromEntries(['actor','action','starts','ends','duration_minutes','repeat_minutes','priority','speech','enabled','weekdays'].map((key,i)=>[key,values[i]]))));res.redirect('/admin/npc-events');});
 app.get('/admin/promotions',async(req,res)=>render(res,'promotions',{promotions:(await data.find('promotions',{},{sort:{id:-1}}))}));
 app.post('/admin/promotions',async(req,res)=>{
  const v=z.object({id:z.coerce.number().int().min(0).default(0),text:text(1,100),enabled:z.enum(['yes']).optional(),starts:z.string().max(16).default(''),ends:z.string().max(16).default('')}).parse(req.body);
  const parseDate=value=>{
   if(!value)return '';
   if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))throw fail('날짜 형식이 올바르지 않습니다.');
   const d=new Date(value+':00+09:00');
   if(!Number.isFinite(d.getTime())||new Date(d.getTime()+9*3600000).toISOString().slice(0,16)!==value)throw fail('유효한 한국 시간을 입력해주세요.');
   return d.toISOString();
  };
  const starts=parseDate(v.starts),ends=parseDate(v.ends);
  if(starts&&ends&&starts>=ends)throw fail('종료 시간은 시작 시간보다 늦어야 합니다.');
  if(v.enabled&&ends&&Date.parse(ends)<=Date.now())throw fail('이미 종료된 멘트는 활성화할 수 없습니다.');
  if(v.id){if(!(await data.update('promotions',{id:v.id},{text:v.text,enabled:v.enabled?1:0,starts,ends})).changes)throw fail('멘트를 찾을 수 없습니다.',404);}
  else (await data.insert('promotions',{text:v.text,enabled:v.enabled?1:0,starts,ends}));
  res.redirect('/admin/promotions');
 });
 app.get('/admin/products',async(req,res)=>render(res,'products',{products:(await data.find('products',{},{sort:{sort_order:1,id:-1}}))}));
 app.get('/admin/products/new',async(req,res)=>render(res,'edit',{placements:(await data.find('products')),p:{name:'',origin:'',facts:'',description:'',category:'과일',shipping:0,sort_order:0,options:[],version:0}}));
 app.post('/admin/products', async(req,res)=>{
 const v=productInput.parse(req.body);
 const position=await placementFor(data,v.model_type,req.body);
 const result=(await data.insert('products',{...v,...parseProductDetail(req.body),display_page:position[0],display_slot:position[1]}));
 res.redirect('/admin/products/'+result.id);
 });
 app.get('/admin/products/:id',async(req,res)=>{const p=(await data.product(req.params.id));if(!p)throw fail('상품을 찾을 수 없습니다.',404);render(res,'edit',{p,placements:(await data.find('products'))});});
 app.post('/admin/products/:id',async(req,res)=>{
 const v=productInput.parse(req.body),p=(await data.product(req.params.id));if(!p)throw fail('상품을 찾을 수 없습니다.',404);
 const publish=req.body.publish==='yes';
 const publicationErrors=[];
 if(publish){
  if(isSampleProduct(v))publicationErrors.push({field:'name',message:'실제 판매 상품명과 가격·재고·원산지·소개를 확인해주세요. 예시/테스트 이름으로는 운영 모드에서 게시할 수 없습니다.'});
  if(!v.description)publicationErrors.push({field:'description',message:'고객에게 보여줄 최종 소개 문구를 입력해주세요.'});
  if(!p.options.length)publicationErrors.push({field:'options',message:'판매 중인 옵션이 없습니다. 게시 체크를 해제하고 정보를 먼저 저장한 뒤, 아래에서 판매 옵션을 추가해주세요.'});
  if(req.body.reviewed!=='yes')publicationErrors.push({field:'publish-reviewed',message:'저장 버튼 위의 ‘소개 내용을 직접 확인했습니다’ 항목에 체크해주세요. 관리자 로그인과 별도의 게시 확인 항목입니다.'});
 }
 if(publicationErrors.length){
  const page=Number(req.body.display_page),slot=Number(req.body.display_slot);
  const pending={...p,...v,published:1,version:req.body.version};
  if(Number.isInteger(page)&&page>=1&&page<=10000)pending.display_page=page;
  if(req.body.display_slot==='')pending.display_slot=null;
  else if(req.body.display_slot!==undefined&&Number.isInteger(slot)&&slot>=0&&slot<storeSlots.length)pending.display_slot=slot;
  res.status(400);
  return render(res,'edit',{p:pending,placements:await data.find('products'),publicationErrors,reviewed:req.body.reviewed==='yes'});
 }
 const position=await placementFor(data,v.model_type,req.body,p.id);
 const result=(await data.update('products',{id:p.id,version:Number(req.body.version)},{...v,display_page:position[0],display_slot:position[1],published:publish?1:0},{version:1}));
 if(!result.changes)throw fail('다른 창에서 상품을 수정했습니다. 새로고침 후 다시 저장해주세요.',409);
 res.redirect('/admin/products/'+p.id);
 });
 app.post('/admin/products/:id/draft',aiLimiter,async(req,res)=>{
 const p=(await data.product(req.params.id));if(!p)throw fail('상품을 찾을 수 없습니다.',404);
 const draft=await generateDraft(c,p);
 const result=(await data.update('products',{id:p.id,version:p.version},{draft:draft.text,draft_source:draft.source},{version:1}));
 if(!result.changes)throw fail('생성 중 상품이 변경됐습니다. 최신 정보로 다시 생성해주세요.',409);
 res.redirect('/admin/products/'+p.id+'#draft');
 });
 app.post('/admin/products/:id/options',async(req,res)=>{
 const p=(await data.product(req.params.id));if(!p)throw fail('상품을 찾을 수 없습니다.',404);
 const v=z.object({label:text(1,100),price:money,stock:z.coerce.number().int().min(0).max(100000)}).parse(req.body);
 if(req.body.optionId){
 const result=(await data.update('options',{id:Number(req.body.optionId),product_id:p.id,stock:z.coerce.number().int().min(0).parse(req.body.expectedStock)},{...v,active:req.body.active==='no'?0:1}));
 if(!result.changes)throw fail('주문 또는 다른 수정으로 재고가 변경됐습니다. 새로고침 후 다시 입력해주세요.',409);
 }else (await data.insert('options',{product_id:p.id,...v}));
 (await data.update('products',{id:p.id},{},{version:1}));
 res.redirect('/admin/products/'+p.id+'#options');
 });
 const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:5*1024*1024,files:1,fields:0},fileFilter:(req,file,cb)=>cb(null,['image/jpeg','image/png','image/webp'].includes(file.mimetype))});
 app.post('/admin/products/:id/photo',upload.single('photo'),async(req,res)=>{
 const p=(await data.product(req.params.id));if(!p)throw fail('상품을 찾을 수 없습니다.',404);
 if(!req.file)throw fail('JPG, PNG, WebP 사진 1장(5MB 이하)을 선택해주세요.');
 let buffer;try{const img=sharp(req.file.buffer,{limitInputPixels:20000000,animated:false});const meta=await img.metadata();if(!['jpeg','png','webp'].includes(meta.format))throw Error();buffer=await img.rotate().resize(1600,1600,{fit:'inside',withoutEnlargement:true}).webp({quality:82}).toBuffer();}catch{throw fail('유효한 JPG, PNG, WebP 사진이 아닙니다. 2천만 화소 이하 사진을 사용해주세요.');}
 const filename=randomUUID()+'.webp';if(data.kind==='mongodb')await data.savePhoto(filename,buffer);else await fs.writeFile(path.join(c.dataDir,'uploads',filename),buffer,{flag:'wx'});
 const gallery=productPhotos(p);gallery[0].filename=filename;
 const savedPhoto=await data.update('products',{id:p.id,version:p.version},{photo:filename,detail_photos:JSON.stringify(gallery)},{version:1});
 if(!savedPhoto.changes)throw fail('상품이 수정됐습니다. 새로고침 후 다시 저장해주세요.',409);
 res.json({ok:true});
 });
 app.get('/admin/orders',async(req,res)=>render(res,'orders',{orders:(await data.find('orders',{},{sort:{created:-1},limit:300})),isAdmin:true}));
 app.get('/admin/orders/:id',async(req,res)=>{const o=(await data.one('orders',{id:req.params.id}));if(!o)throw fail('주문을 찾을 수 없습니다.',404);render(res,'order',{o,isAdmin:true,notifications:(await data.find('notifications',{order_id:o.id})),delivery:await delivery.read(o),postalEnabled:delivery.enabled});});
 app.post('/admin/orders/:id/state',async(req,res)=>{await changeOrder(data,req.params.id,req.body);res.redirect('/admin/orders/'+req.params.id);});
 app.get('/admin/notifications',async(req,res)=>render(res,'notifications',{notifications:(await data.find('notifications',{},{sort:{id:-1},limit:300}))}));
 app.post('/admin/notifications/:id/retry',async(req,res)=>{
 const n=(await data.one('notifications',{id:req.params.id}));if(!n)throw fail('알림 기록이 없습니다.',404);
 if(!['failed','unknown','mock'].includes(n.status))throw fail('재시도할 수 없는 상태입니다.',409);
 if(n.status==='unknown'&&req.body.checked!=='yes')throw fail('제공업체에서 미발송을 확인한 후 체크해주세요.');
 (await data.update('notifications',{id:n.id},{status:'pending',detail:'관리자 재시도 요청'}));res.redirect('/admin/notifications');
 });
 app.post('/admin/notifications/process',async(req,res)=>{await dispatch(db,c);res.redirect('/admin/notifications');});
 app.get('/admin/settings',async(req,res)=>render(res,'settings',{saved:req.query.saved==='1'}));
 app.post('/admin/settings',async(req,res)=>{
 const keys=['farm_name','farm_address','contact','bank','account','holder','business_name','representative','business_number','sales_number','business_email','privacy_officer','privacy_contact','privacy','returns','terms'];
 const values={};for(const k of keys)if(req.body[k]!==undefined)values[k]=text(0,['privacy','returns','terms'].includes(k)?15000:200).parse(req.body[k]);
 await data.transaction(async()=>{await rememberPolicies(data,policyDocuments(await data.settings()));for(const [k,v] of Object.entries(values))await data.upsert('settings',{key:k},{value:v});await rememberPolicies(data,policyDocuments(await data.settings()));});
 res.redirect('/admin/settings?saved=1');
 });
 app.use(async(req,res,next)=>next(fail('페이지를 찾을 수 없습니다.',404)));
 app.use((err,req,res,next)=>{
 if(err.code===11000||String(err.code).startsWith('SQLITE_CONSTRAINT_UNIQUE'))err=fail('이미 등록된 값이거나 다른 창에서 먼저 저장했습니다. 새로고침 후 확인해주세요.',409);
 const validation=err instanceof ZodError,uploadError=err instanceof multer.MulterError;
 const status=err.status||(validation||uploadError?400:500);
 const message=validation?'입력값을 확인해주세요: '+err.issues.map(i=>i.path.join('.')+' '+i.message).join(' / '):uploadError?'업로드 제한: 사진 1장, 5MB 이하를 사용해주세요.':err.expose?err.message:'처리 중 문제가 발생했습니다. 잠시 후 다시 시도해주세요.';
 if(req.path.startsWith('/admin/')&&req.get('accept')==='application/json')return res.status(status).json({error:message});
 if(req.path.startsWith('/api/board')||req.path.startsWith('/api/orders')||(req.is('application/json')&&req.path.startsWith('/cart/')))return res.status(status).json({error:validation&&req.path.startsWith('/api/board')?'글의 분류·제목·내용을 확인해주세요. 제목은 100자, 내용과 답변은 3,000자까지 입력할 수 있어요.':message});
 if(status===500)console.error(err.name,err.code||'internal_error');
 res.status(status);render(res,'error',{message});
 });
 return {app,db,c,data};
}
