import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import {createApp} from '../src/app.js';
import {hashPassword,verifyPassword} from '../src/security.js';

test('비밀번호 변경: 본인 확인·입력 검증·모든 세션 해제·새 비밀번호 로그인',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-password-'));
 const {app,db}=createApp({dataDir:dir,production:false,mode:'demo',ai:'mock',sms:'mock',secret:'test-password-change-secret'.repeat(4)});
 const admin=request.agent(app),otherSession=request.agent(app),customer=request.agent(app);
 const original='original-test-password',next='new-test-password-123';
 const csrf=async agent=>(await agent.get('/login')).text.match(/name="csrf-token" content="([^"]+)"/)[1];
 const post=async(agent,url,value)=>{const token=await csrf(agent);return agent.post(url).type('form').send({_csrf:token,...value});};
 try{
  for(const [phone,role] of [['01000000081','admin'],['01000000082','customer']])db.prepare('INSERT INTO users(name,phone,hash,role) VALUES(?,?,?,?)').run('검증 계정',phone,await hashPassword(original),role);
  assert.equal((await request(app).get('/account/password')).status,302);
  assert.equal((await post(request.agent(app),'/account/password',{})).status,302);
  for(const agent of [admin,otherSession])assert.equal((await post(agent,'/login',{phone:'01000000081',password:original})).status,302);
  await post(customer,'/login',{phone:'01000000082',password:original});
  const user=db.prepare("SELECT id,auth_version FROM users WHERE role='admin'").get();
  const stale=db.prepare("SELECT sid,data,expires FROM sessions WHERE json_extract(data,'$.userId')=? LIMIT 1").get(user.id);
  const form=await admin.get('/account/password');assert.equal(form.status,200);assert.match(form.text,/autocomplete="current-password"/);assert.match(form.text,/autocomplete="new-password"/);
  const change={currentPassword:original,newPassword:next,confirmPassword:next};
  assert.equal((await admin.post('/account/password').type('form').send(change)).status,403);
  for(const fields of [{currentPassword:'incorrect-password'},{newPassword:'short',confirmPassword:'short'},{confirmPassword:'not-matching-password'},{newPassword:original,confirmPassword:original}])assert.equal((await post(admin,'/account/password',{...change,...fields})).status,400);
  assert.ok(await verifyPassword(original,db.prepare('SELECT hash FROM users WHERE id=?').get(user.id).hash));
  const result=await post(admin,'/account/password',{...change,userId:999,role:'customer'});assert.equal(result.status,302);assert.equal(result.headers.location,'/login?passwordChanged=1');
  assert.match((await admin.get(result.headers.location)).text,/비밀번호를 변경했습니다/);
  const saved=db.prepare('SELECT hash,role,auth_version FROM users WHERE id=?').get(user.id);assert.ok(await verifyPassword(next,saved.hash));assert.ok(!await verifyPassword(original,saved.hash));assert.equal(saved.role,'admin');assert.equal(saved.auth_version,1);assert.notEqual(saved.hash,next);
  assert.equal(db.prepare("SELECT count(*) count FROM sessions WHERE json_extract(data,'$.userId')=?").get(user.id).count,0);
  // Simulate an already-running request saving its old session after the change.
  db.prepare('INSERT OR REPLACE INTO sessions(sid,data,expires) VALUES(?,?,?)').run(stale.sid,stale.data,stale.expires);
  assert.equal((await otherSession.get('/admin')).status,302);assert.equal((await admin.get('/admin')).status,302);
  assert.equal((await customer.get('/orders')).status,200);
  assert.equal((await post(admin,'/login',{phone:'01000000081',password:original})).status,401);
  assert.equal((await post(admin,'/login',{phone:'01000000081',password:next})).status,302);assert.equal((await admin.get('/admin')).status,200);
  assert.match((await admin.get('/admin')).text,/\/account\/password/);
  // Changing a customer password must not alter an administrator's account.
  assert.equal((await post(customer,'/account/password',{...change,userId:user.id})).status,302);
  assert.equal(db.prepare('SELECT auth_version FROM users WHERE id=?').get(user.id).auth_version,1);
  assert.equal((await admin.get('/admin')).status,200);
 }finally{db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-password-'))fs.rmSync(dir,{recursive:true,force:true});}
});

test('비밀번호 변경의 반복 실패는 계정별로 제한',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-password-'));
 const {app,db}=createApp({dataDir:dir,production:false,mode:'demo',ai:'mock',sms:'mock'}),agent=request.agent(app);
 const getToken=async()=>(await agent.get('/login')).text.match(/name="csrf-token" content="([^"]+)"/)[1];
 try{
  db.prepare('INSERT INTO users(name,phone,hash,role) VALUES(?,?,?,?)').run('검증 계정','01000000083',await hashPassword('original-test-password'),'admin');
  const token=await getToken();await agent.post('/login').type('form').send({_csrf:token,phone:'01000000083',password:'original-test-password'});
  const loggedToken=await getToken();
  for(let i=0;i<9;i++){const r=await agent.post('/account/password').type('form').send({_csrf:loggedToken,currentPassword:'incorrect-password',newPassword:'new-test-password',confirmPassword:'new-test-password'});assert.equal(r.status,i<8?400:429);}
 }finally{db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-password-'))fs.rmSync(dir,{recursive:true,force:true});}
});
