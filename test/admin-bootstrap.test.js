import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import {createRuntime} from '../src/runtime.js';
import {seedPreviewAdmin} from '../src/preview.js';
import {verifyPassword} from '../src/security.js';
import {config} from '../src/config.js';

const options={mode:'preview',production:false,databaseProvider:'sqlite',ai:'mock',sms:'mock',external:false,epostEnabled:false,previewAdminPassword:'fixture-admin-password'};
async function setup(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-admin-test-'));
 const runtime=await createRuntime({...options,previewDataDir:dir});
 t.after(async()=>{await runtime.data.close();fs.rmSync(dir,{recursive:true,force:true});});
 const client=request.agent(runtime.app);
 const post=async(url,body)=>{const page=await client.get('/login'),token=page.text.match(/name="csrf-token" content="([^"]+)"/)[1];return client.post(url).type('form').send({_csrf:token,...body});};
 return {...runtime,client,post};
}
test('preview admin is hashed, can log in by admin ID, and keeps its password on restart',async t=>{
 const r=await setup(t),u=await r.data.one('users',{phone:'admin'});
 assert.equal(u.role,'admin');assert.notEqual(u.hash,options.previewAdminPassword);assert.ok(await verifyPassword(options.previewAdminPassword,u.hash));
 await seedPreviewAdmin(r.data,'different-fixture-password');assert.equal((await r.data.one('users',{phone:'admin'})).hash,u.hash);
 assert.equal((await r.post('/login',{phone:'admin',password:'incorrect-fixture-password'})).status,401);
 assert.equal((await r.post('/login',{phone:'admin',password:options.previewAdminPassword})).headers.location,'/admin');
 assert.equal((await r.client.get('/admin')).status,200);
 const page=await r.client.get('/login');assert.match(page.text,/type="text"/);assert.doesNotMatch(page.text,/fixture-admin-password/);
});
test('customer signup cannot claim admin and a customer with that reserved ID cannot log in',async t=>{
 const r=await setup(t);
 assert.equal((await r.post('/signup',{phone:'admin',name:'가상 회원',password:options.previewAdminPassword,consent:'yes'})).status,400);
 await r.data.update('users',{phone:'admin'},{role:'customer'});
 assert.equal((await r.post('/login',{phone:'admin',password:options.previewAdminPassword})).status,401);
 await assert.rejects(()=>seedPreviewAdmin(r.data,'another-fixture-password'),/자동 생성/);
 assert.equal((await r.data.one('users',{phone:'admin'})).role,'customer');
});
test('Atlas preview accepts the configured app DB, rejects system DBs and keeps external services disabled',()=>{
 const mongo={...options,databaseProvider:'mongodb',mongodbUri:'mongodb://127.0.0.1:27017',mongodbDatabase:'gunyfarm_DB'};
 const c=config(mongo);assert.equal(c.preview,true);assert.equal(c.databaseProvider,'mongodb');assert.equal(c.sms,'mock');assert.equal(c.external,false);
 for(const database of ['gunyfarm_DB','gunyfarm_preview'])assert.equal(config({...mongo,mongodbDatabase:database}).mongodbDatabase,database);
 for(const database of ['admin','config','local','ADMIN'])assert.throws(()=>config({...mongo,mongodbDatabase:database}),/시스템 DB/);
 for(const database of ['','bad/name'])assert.throws(()=>config({...mongo,mongodbDatabase:database}),/MongoDB 연결 환경설정/);
 assert.throws(()=>config({...mongo,sms:'solapi'}),/테스트 모드/);
});
test('live/demo storage never bootstraps a preview administrator',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-no-bootstrap-'));
 const r=await createRuntime({...options,mode:'demo',dataDir:dir});
 try{assert.equal(await r.data.count('users'),0);}finally{await r.data.close();fs.rmSync(dir,{recursive:true,force:true});}
});
