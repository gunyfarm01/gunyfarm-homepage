import {prepareStore} from './fixtures/store.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import {createRuntime} from '../src/runtime.js';
import {initializeAdmin} from '../src/admin-bootstrap.js';
import {verifyPassword} from '../src/security.js';

const options={production:false,databaseProvider:'sqlite',ai:'mock',sms:'mock',external:false,epostEnabled:false,initialAdminPassword:'fixture-admin-password'};
async function setup(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-admin-test-'));
 const runtime=await createRuntime({...options,dataDir:dir});
 t.after(async()=>{await runtime.data.close();fs.rmSync(dir,{recursive:true,force:true});});
 await prepareStore(runtime.data);
 const client=request.agent(runtime.app);
 const post=async(url,body)=>{const page=await client.get('/login'),token=page.text.match(/name="csrf-token" content="([^"]+)"/)[1];return client.post(url).type('form').send({_csrf:token,...body});};
 return {...runtime,client,post};
}
test('initial admin is hashed, can log in by admin ID, and keeps its password on restart',async t=>{
 const r=await setup(t),u=await r.data.one('users',{phone:'admin'});
 assert.equal(u.role,'admin');assert.notEqual(u.hash,options.initialAdminPassword);assert.ok(await verifyPassword(options.initialAdminPassword,u.hash));
 await initializeAdmin(r.data,'different-fixture-password');assert.equal((await r.data.one('users',{phone:'admin'})).hash,u.hash);
 assert.equal((await r.post('/login',{phone:'admin',password:'incorrect-fixture-password'})).status,401);
 assert.equal((await r.post('/login',{phone:'admin',password:options.initialAdminPassword})).headers.location,'/admin');
 assert.equal((await r.client.get('/admin')).status,200);
 const page=await r.client.get('/login');assert.match(page.text,/type="text"/);assert.doesNotMatch(page.text,/fixture-admin-password/);
});
test('customer signup cannot claim admin and a customer with that reserved ID cannot log in',async t=>{
 const r=await setup(t);
 assert.equal((await r.post('/signup',{phone:'admin',name:'가상 회원',password:options.initialAdminPassword,consent:'yes'})).status,400);
 await r.data.update('users',{phone:'admin'},{role:'customer'});
 assert.equal((await r.post('/login',{phone:'admin',password:options.initialAdminPassword})).status,401);
 await assert.rejects(()=>initializeAdmin(r.data,'another-fixture-password'),/자동 생성/);
 assert.equal((await r.data.one('users',{phone:'admin'})).role,'customer');
});
test('initial administrator is opt-in and legacy preview credentials are ignored',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-no-bootstrap-'));
 const r=await createRuntime({...options,initialAdminPassword:'',previewAdminPassword:'unused-fixture-password',dataDir:dir});
 try{assert.equal(await r.data.count('users'),0);assert.equal(await r.data.count('products'),0);}finally{await r.data.close();fs.rmSync(dir,{recursive:true,force:true});}
});
