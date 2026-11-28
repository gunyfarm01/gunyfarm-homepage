import {prepareStore} from './fixtures/store.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import {seasonAt,seasonForMonth} from '../public/farm-seasons.js';
import {createApp} from '../src/app.js';

test('twelve Korea calendar months select existing farm and delivery seasonal assets',async()=>{
 const expected=['winter','winter','spring','spring','spring','summer','summer','summer','autumn','autumn','autumn','winter'];
 for(let month=1;month<=12;month++){
  const season=seasonForMonth(month);assert.equal(season.id,expected[month-1]);assert.match(season.label,new RegExp('^'+month+'월'));
  for(const asset of [season.farmImage,season.deliveryImage,season.gateImage])assert.ok((await fs.stat(new URL('../public/'+asset.replace('/assets/',''),import.meta.url))).size>1000);
 }
 assert.throws(()=>seasonForMonth(0));assert.throws(()=>seasonForMonth(13));
});
test('season changes at Korea midnight, including month and year boundaries',()=>{
 for(const [before,month,afterMonth] of [['2026-02-28T14:59:59Z',2,3],['2026-05-31T14:59:59Z',5,6],['2026-08-31T14:59:59Z',8,9],['2026-11-30T14:59:59Z',11,12],['2026-12-31T14:59:59Z',12,1]]){
  const time=Date.parse(before);assert.equal(seasonAt(time).month,month);assert.equal(seasonAt(time+1000).month,afterMonth);
 }
 assert.throws(()=>seasonAt(NaN));
});
test('server renders monthly season before scripts and applies the same season to home and orders',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'guny-season-test-'));let now=Date.parse('2026-11-30T14:59:59Z');
 const {app,data}=createApp({dataDir:dir,production:false,databaseProvider:'sqlite',ai:'mock',sms:'mock',secret:'season-test'.repeat(8),now:()=>now});
 try{
  const versions=await prepareStore(data);const client=request.agent(app);let home=await client.get('/');assert.equal(home.status,200);assert.match(home.text,/data-season="autumn" data-season-month="11"/);
  now+=1000;home=await client.get('/');assert.match(home.text,/data-season="winter" data-season-month="12"/);assert.match(home.text,/12월 · 눈 내리는 겨울/);
  const csrf=(await client.get('/login')).text.match(/name="csrf-token" content="([^"]+)"/)[1];
  await client.post('/signup').type('form').send({_csrf:csrf,...versions,terms_consent:'yes',age_confirmed:'yes',name:'검사',phone:'01000000901',password:'season-test-password',consent:'yes'});
  const token=(await client.get('/login')).text.match(/name="csrf-token" content="([^"]+)"/)[1];await client.post('/login').type('form').send({_csrf:token,phone:'01000000901',password:'season-test-password'});
  const orders=await client.get('/orders');assert.equal(orders.status,200);assert.match(orders.text,/delivery-winter.webp/);assert.match(orders.text,/data-season="winter"/);
  assert.equal((orders.text.match(/data-delivery-step=/g)||[]).length,4);assert.match(orders.text,/id="delivery-large-dialog"/);
 }finally{await data.close();await fs.rm(dir,{recursive:true,force:true});}
});
