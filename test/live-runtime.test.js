import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import request from 'supertest';
import {config} from '../src/config.js';
import {createRuntime} from '../src/runtime.js';
import {orderReadiness} from '../src/operating-status.js';
import {fixtureSettings} from './fixtures/store.js';

test('retired sample bank details cannot enable actual orders',()=>{
 const state=orderReadiness({...fixtureSettings,bank:'테스트용 · 입금하지 마세요',account:'실제 계좌 없음',holder:'테스트 농장'});
 assert.equal(state.ready,false);assert.deepEqual(state.missing.map(item=>item.key),['bank','account','holder']);
});

test('production allows disconnected SMS but still requires persistent storage, HTTPS and a session key',()=>{
 const env={...process.env,DOTENV_CONFIG_PATH:'nonexistent-live-test.env',NODE_ENV:'production',APP_MODE:'preview',DATABASE_PROVIDER:'sqlite',AI_MODE:'mock',SMS_MODE:'mock',ALLOW_EXTERNAL_CALLS:'false',EPOST_TRACKING_ENABLED:'false',PUBLIC_URL:'https://example.com',SESSION_SECRET:'fixture-session-key-'.repeat(4),PERSISTENT_STORAGE_CONFIRMED:'true',CREDENTIALS_ENCRYPTION_KEY:''};
 const script="import {config} from './src/config.js';const c=config();console.log(JSON.stringify({mode:c.mode,preview:c.preview,sms:c.sms,external:c.external}));";
 const run=values=>spawnSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8',env:{...env,...values}});
 const result=run({});assert.equal(result.status,0,result.stderr);assert.deepEqual(JSON.parse(result.stdout),{mode:'live',sms:'mock',external:false});
 for(const change of [{SESSION_SECRET:''},{SESSION_SECRET:'weak'},{PUBLIC_URL:'http://example.com'},{PERSISTENT_STORAGE_CONFIRMED:'false'},{SMS_MODE:'solapi',SOLAPI_API_KEY:'',SOLAPI_API_SECRET:''}])assert.notEqual(run(change).status,0);
 const mongo={production:false,databaseProvider:'mongodb',mongodbUri:'mongodb://127.0.0.1:27017',mongodbDatabase:'gunyfarm_DB',ai:'mock',sms:'mock'};
 assert.equal(config(mongo).mongodbDatabase,'gunyfarm_DB');
 for(const name of ['admin','config','local','ADMIN','','bad/name'])assert.throws(()=>config({...mongo,mongodbDatabase:name}));
});

test('startup never seeds products or bypasses live rules, and existing records survive a restart',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-live-runtime-'));
 const options={dataDir:dir,production:false,databaseProvider:'sqlite',mode:'preview',preview:true,previewAdminPassword:'unused-password',ai:'mock',sms:'mock',external:false,epostEnabled:false};
 let r;
 try{
  r=await createRuntime(options);assert.equal(r.c.mode,'live');assert.equal(r.c.preview,undefined);
  assert.equal(await r.data.count('products'),0);assert.equal(await r.data.count('users'),0);
  const {id}=await r.data.insert('products',{name:'[테스트] 보존 상품',category:'과일',origin:'검사용',facts:'검사용',published:1});
  const home=await request(r.app).get('/');assert.equal(home.status,200);assert.doesNotMatch(home.text,/preview-banner|preview-mode|체험용 농장|테스트 매장|\[테스트\] 보존 상품/);
  assert.equal((await request(r.app).get('/products/'+id)).status,404);
  const signup=request.agent(r.app),page=await signup.get('/signup'),csrf=page.text.match(/name="csrf-token" content="([^"]+)"/)[1];
  assert.equal((await signup.post('/signup').type('form').send({_csrf:csrf,name:'검사 회원',phone:'01000000001',password:'fixture-password',consent:'yes'})).status,409);
  const recovery=await signup.get('/account-recovery');assert.match(recovery.text,/문자 인증 연결 준비 중/);assert.doesNotMatch(recovery.text,/인증번호 없이/);
  await r.data.close();r=null;r=await createRuntime({...options,mode:'demo'});
  assert.equal(await r.data.count('products'),1);assert.equal((await r.data.one('products',{id})).name,'[테스트] 보존 상품');assert.equal(await r.data.count('users'),0);
 }finally{await r?.data.close();fs.rmSync(dir,{recursive:true,force:true});}
});

test('production keeps HTTPS cookies and administrator authentication without SMS',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-live-security-'));
 const saved=Object.fromEntries(['SESSION_SECRET','PERSISTENT_STORAGE_CONFIRMED'].map(key=>[key,process.env[key]]));
 let r;
 try{
  process.env.SESSION_SECRET='fixture-production-session-'.repeat(3);process.env.PERSISTENT_STORAGE_CONFIRMED='true';
  r=await createRuntime({dataDir:dir,production:true,databaseProvider:'sqlite',url:'https://example.com',sms:'mock',ai:'mock',external:false});
  const page=await request(r.app).get('/login').set('X-Forwarded-Proto','https');
  assert.equal(page.status,200);assert.ok(page.headers['strict-transport-security']);assert.match(page.headers['content-security-policy'],/upgrade-insecure-requests/);
  assert.ok(page.headers['set-cookie'].some(cookie=>/HttpOnly/.test(cookie)&&/Secure/.test(cookie)&&/SameSite=Lax/.test(cookie)));
  assert.equal((await request(r.app).get('/admin')).status,302);
 }finally{
  await r?.data.close();fs.rmSync(dir,{recursive:true,force:true});
  for(const [key,value] of Object.entries(saved)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
 }
});
