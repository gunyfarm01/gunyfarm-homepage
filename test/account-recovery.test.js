import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import {createApp} from '../src/app.js';
import {hashPassword,verifyPassword} from '../src/security.js';

async function setup(t,{enabled=true}={}){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-recovery-'));let clock=Date.parse('2026-11-27T13:00:00Z');const sent=[];
 const runtime=createApp({dataDir:dir,production:false,url:'http://localhost:3146',ai:'mock',sms:'mock',external:false,epostEnabled:false,now:()=>clock,...(enabled?{recoverySend:async(c,to,message)=>{sent.push({to,code:message.match(/인증번호 (\d{6})/)[1]});return {status:'accepted'};}}:{})});
 t.after(async()=>{await runtime.data.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-recovery-'))fs.rmSync(dir,{recursive:true,force:true});});
 const original='original-recovery-password',phone='01000000071',name='인증 테스트';
 await runtime.data.insert('users',{phone,name,hash:await hashPassword(original)});
 const agent=request.agent(runtime.app),other=request.agent(runtime.app);
 const post=async(a,url,value)=>{const page=await a.get('/login'),token=page.text.match(/name="csrf-token" content="([^"]+)"/)[1];return a.post(url).type('form').send({_csrf:token,...value});};
 const issue=(a=agent,kind='password',overrides={})=>post(a,'/account-recovery/request',{kind,name,phone,...overrides});
 const verify=(a=agent,code=sent.at(-1)?.code)=>post(a,'/account-recovery/verify',{code,newPassword:'replacement-password-123',confirmPassword:'replacement-password-123'});
 return {...runtime,agent,other,post,issue,verify,sent,original,phone,name,advance:ms=>{clock+=ms;}};
}
test('SMS recovery verifies identity, consumes the code once and invalidates old sessions',async t=>{
 const s=await setup(t);await s.post(s.other,'/login',{phone:s.phone,password:s.original});
 const login=await s.agent.get('/login');assert.match(login.text,/autocomplete="username"/);assert.match(login.text,/autocomplete="current-password"/);assert.match(login.text,/data-remember-phone/);assert.match(login.text,/아이디 찾기/);
 assert.equal((await s.agent.post('/account-recovery/request').send({kind:'password',name:s.name,phone:s.phone})).status,403);
 assert.equal((await s.issue()).status,302);assert.equal(s.sent.length,1);
 const record=await s.data.one('account_recoveries');assert.ok(!JSON.stringify(record).includes(s.sent[0].code));assert.ok(!JSON.stringify(record).includes(s.phone));
 assert.equal((await s.verify(s.other)).status,400); // A different session cannot use the code.
 const changed=await s.verify();assert.equal(changed.headers.location,'/login?passwordChanged=1');assert.equal((await s.other.get('/account')).status,302);
 assert.ok(await verifyPassword('replacement-password-123',(await s.data.one('users',{phone:s.phone})).hash));assert.equal((await s.verify()).status,400);
 assert.equal((await s.post(s.agent,'/login',{phone:s.phone,password:s.original})).status,401);
 assert.equal((await s.post(s.agent,'/login',{phone:s.phone,password:'replacement-password-123'})).status,302);
});
test('identity lookup discloses the phone only after SMS, without changing the password',async t=>{
 const s=await setup(t);await s.issue(s.agent,'id');
 assert.ok(!(await s.agent.get('/account-recovery/verify')).text.includes(s.phone));
 const result=await s.verify();assert.equal(result.status,200);assert.ok(result.text.includes(s.phone));assert.ok(await verifyPassword(s.original,(await s.data.one('users',{phone:s.phone})).hash));
 assert.equal((await s.verify()).status,400);
});
test('wrong, expired, replaced and exhausted codes cannot reset an account',async t=>{
 const s=await setup(t);await s.issue();const old=s.sent[0].code;
 const bad=old==='111111'?'222222':'111111';
 for(let i=0;i<5;i++)assert.equal((await s.verify(s.agent,bad)).status,400);
 assert.equal((await s.verify()).status,400);s.advance(61000);await s.issue();
 assert.equal((await s.verify(s.agent,old)).status,400);s.advance(5*60000);assert.equal((await s.verify()).status,400);
 assert.ok(await verifyPassword(s.original,(await s.data.one('users',{phone:s.phone})).hash));
});
test('unknown members get the same response; resend limits also apply across sessions',async t=>{
 const s=await setup(t);assert.equal((await s.issue(s.agent,'password',{name:'다른 이름'})).status,302);assert.equal(s.sent.length,0);
 assert.equal((await s.issue(s.other)).status,429);s.advance(61000);assert.equal((await s.issue()).status,302);s.advance(61000);assert.equal((await s.issue()).status,302);s.advance(61000);assert.equal((await s.issue(s.other)).status,429);
});
test('missing SMS never permits a reset even with a forged info-only flag',async t=>{
 const s=await setup(t,{enabled:false});const page=await s.agent.get('/account-recovery?kind=password');assert.match(page.text,/문자 인증 연결 준비 중/);assert.match(page.text,/disabled/);
 assert.equal((await s.issue(s.agent,'password',{infoOnly:true})).status,503);assert.equal((await s.verify(s.agent,'123456')).status,503);assert.equal(await s.data.count('account_recoveries'),0);
 assert.ok(await verifyPassword(s.original,(await s.data.one('users',{phone:s.phone})).hash));
});
