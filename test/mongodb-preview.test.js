import test from 'node:test';
import assert from 'node:assert/strict';
import {MongoMemoryReplSet} from 'mongodb-memory-server';
import {createRuntime} from '../src/runtime.js';
import {verifyPassword} from '../src/security.js';
import request from 'supertest';

test('Atlas preview seeds once, stores an administrator and preserves changes across restarts',{timeout:180000},async()=>{
 const repl=await MongoMemoryReplSet.create({replSet:{count:1,storageEngine:'wiredTiger'}});
 const settings={mode:'preview',production:false,databaseProvider:'mongodb',mongodbUri:repl.getUri(),mongodbDatabase:'gunyfarm_DB',ai:'mock',sms:'mock',external:false,epostEnabled:false,secret:'fixture-preview-session-'.repeat(3),previewAdminPassword:'fixture-mongo-admin-password'};
 let first,second;
 try{
  first=await createRuntime(settings);assert.equal(first.data.kind,'mongodb');assert.equal(first.data.db.databaseName,'gunyfarm_DB');assert.equal(await first.data.count('products'),20);
  const admin=await first.data.one('users',{phone:'admin'});assert.equal(admin.role,'admin');assert.ok(await verifyPassword(settings.previewAdminPassword,admin.hash));
  const client=request.agent(first.app),page=await client.get('/login'),token=page.text.match(/name="csrf-token" content="([^"]+)"/)[1];
  assert.equal((await client.post('/login').type('form').send({_csrf:token,phone:'admin',password:settings.previewAdminPassword})).headers.location,'/admin');
  assert.equal((await client.get('/admin')).status,200);assert.match((await client.get('/')).text,/테스트 매장/);
  const product=(await first.data.find('products'))[0];await first.data.update('products',{id:product.id},{name:'관리자가 수정한 테스트 상품'});
  await first.data.close();first=null;
  second=await createRuntime({...settings,previewAdminPassword:''});
  assert.equal(await second.data.count('products'),20);assert.equal(await second.data.count('users'),1);
  assert.equal((await second.data.one('products',{id:product.id})).name,'관리자가 수정한 테스트 상품');
  assert.equal((await second.data.one('users',{phone:'admin'})).hash,admin.hash);
  const marker={key:'preview_seed_v1'};await second.data.remove('settings',marker);
  await assert.rejects(()=>createRuntime(settings),/기존 데이터/);assert.equal(await second.data.count('products'),20);
 }finally{await first?.data.close();await second?.data.close();await repl.stop();}
});
