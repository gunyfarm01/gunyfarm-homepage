import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import {randomUUID} from 'node:crypto';
import {createApp} from '../src/app.js';
import {hashPassword} from '../src/security.js';
import {changeOrder} from '../src/services.js';
import {createDeliveryService,recordDelivery} from '../src/delivery.js';
import {parsePostalXml,postalNumber,fetchPostalTracking} from '../src/epost-tracking.js';
import {migrationPlan} from '../src/storage/migrate.js';

const number='1111111111111';
const xml=(state='배달준비',postal=number)=>`<?xml version="1.0"?><response><header><resultCode>00</resultCode></header><body><rgist>${postal}</rgist><applcntNm>비공개 발송인</applcntNm><addrseNm>비공개 수취인</addrseNm><dlvySttus>${state}</dlvySttus><items><item><dlvyDate>2026.11.09</dlvyDate><dlvyTime>09:00</dlvyTime><nowLc>의성우체국</nowLc><processSttus>접수</processSttus></item><item><dlvyDate>2026.11.09</dlvyDate><dlvyTime>13:42</dlvyTime><nowLc>배달우체국</nowLc><processSttus>${state}</processSttus><detailDc>수취인 개인정보 포함 설명</detailDc></item></items></body></response>`;
test('postal XML: explicit states, 13 digits, Korea timestamps, identity and private field filtering',()=>{
 assert.equal(postalNumber('11111-1111-1111'),number);assert.equal(postalNumber('abc1111111111111'),'');
 const transit=parsePostalXml(xml(),number);assert.equal(transit.stage,'transit');assert.equal(transit.events[1].at,'2026-11-09T04:42:00.000Z');assert.equal(transit.events[0].stage,'handoff');
 assert.equal(parsePostalXml(xml('배달완료'),number).stage,'delivered');assert.equal(parsePostalXml(xml('미배달'),number).stage,'exception');
 assert.doesNotMatch(JSON.stringify(transit),/비공개|개인정보/);
 assert.throws(()=>parsePostalXml(xml('접수','9999999999999'),number),/mismatched_number/);
 assert.throws(()=>parsePostalXml('<!DOCTYPE x [<!ENTITY a "bad">]><x/>',number),/invalid_response/);
 assert.throws(()=>parsePostalXml('<response><returnReasonCode>30</returnReasonCode></response>',number),/credentials/);
 assert.throws(()=>parsePostalXml('<response><rgist>1111111111111</rgist></response>',number),/no_records/);
 assert.throws(()=>parsePostalXml('<LongitudinalDomesticListResponse><cmmMsgHeader><successYN>N</successYN><returnCode>01</returnCode></cmmMsgHeader></LongitudinalDomesticListResponse>',number),/service_error/);
});
test('documented legacy postal transport is opt-in, not an automatic downgrade',async()=>{
 let attempts=0;await assert.rejects(()=>fetchPostalTracking(number,'test-only-key',async url=>{attempts++;assert.equal(url.protocol,'https:');throw Error('timeout');}));assert.equal(attempts,1);
 const result=await fetchPostalTracking(number,'test-only-key',async url=>{assert.equal(url.protocol,'http:');return new Response(xml());},{allowHttp:true});assert.equal(result.stage,'transit');
});

test('delivery workshop: real order authorization, workflow, cached postal history and migration',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'guny-delivery-test-'));
 let time=Date.parse('2026-11-09T05:00:00Z'),calls=0,responseXml=xml(),fail=false;
 const fetcher=async url=>{calls++;assert.equal(url.protocol,'https:');assert.equal(url.hostname,'openapi.epost.go.kr');assert.equal(url.searchParams.get('rgist'),number);assert.equal(url.searchParams.get('serviceKey'),'test+key=');if(fail)throw Error('network '+url);return new Response(responseXml,{headers:{'content-type':'application/xml'}});};
 const config={dataDir:dir,databaseProvider:'sqlite',production:false,mode:'demo',ai:'mock',sms:'mock',secret:'delivery-test-only-'.repeat(5),epostEnabled:true,epostKey:'test%2Bkey%3D',epostFetch:fetcher,deliveryNow:()=>time};
 const {app,data}=createApp(config);
 try{
  const password='delivery-test-password',hash=await hashPassword(password);
  const user=(await data.insert('users',{name:'검사 고객',phone:'01012345550',hash})).id;
  await data.insert('users',{name:'검사 관리자',phone:'01012345551',hash,role:'admin'});
  const other=(await data.insert('users',{name:'다른 고객',phone:'01012345552',hash})).id;
  const customer=request.agent(app),admin=request.agent(app),stranger=request.agent(app);
  const post=async(agent,url,payload)=>{const csrf=(await agent.get('/api/board')).body.csrf;return agent.post(url).set('x-csrf-token',csrf).send(payload);};
  await post(customer,'/login',{phone:'01012345550',password});await post(admin,'/login',{phone:'01012345551',password});await post(stranger,'/login',{phone:'01012345552',password});
  const makeOrder=async owner=>{const id=randomUUID();await data.insert('orders',{id,user_id:owner,token:randomUUID(),request:'{}',snapshot:JSON.stringify({product:'검사용 사과',option:'한 상자',quantity:1,price:10000,bank:'검사 은행',account:'검사',holder:'검사'}),total:13000,shipping:3000,recipient:'수취인',phone:'01000000000',postcode:'12345',address:'검사 주소',address_detail:'검사',memo:'검사 메모'});return id;};
  const id=await makeOrder(user),foreign=await makeOrder(other);
  await t.test('only owned orders and authorized administrator status changes',async()=>{
   assert.equal((await request(app).get('/api/orders')).status,401);assert.equal((await customer.get('/api/orders/'+foreign+'/tracking')).status,404);
   assert.equal((await stranger.get('/api/orders/'+id+'/tracking')).status,404);assert.equal((await post(customer,'/admin/orders/'+id+'/state',{action:'paid'})).status,403);
   assert.equal((await customer.get('/orders')).status,200);assert.match((await customer.get('/orders')).text,/작은 작업장/);assert.equal((await customer.get('/orders/'+id)).status,200);
   const publicOrder=(await customer.get('/api/orders')).body.orders;assert.equal(publicOrder.length,1);assert.equal(publicOrder[0].delivery.stage,'pending');assert.doesNotMatch(JSON.stringify(publicOrder),/01000000000|수취인|검사 주소|검사 메모|test%2Bkey/);
   assert.equal((await post(admin,'/admin/orders/'+id+'/state',{action:'shipped',carrier:'epost',tracking:number})).status,409);
   assert.equal((await post(admin,'/admin/orders/'+id+'/state',{action:'paid'})).status,302);assert.equal((await customer.get('/api/orders/'+id+'/tracking')).body.delivery.stage,'preparing');
   assert.equal((await post(admin,'/admin/orders/'+id+'/state',{action:'shipped',carrier:'epost',tracking:'123'})).status,400);assert.equal((await data.one('orders',{id})).fulfillment,'new');
   assert.equal((await post(admin,'/admin/orders/'+id+'/state',{action:'shipped',carrier:'epost',tracking:number,revision:1})).status,302);
  });
  await t.test('shared five-minute cache, events deduplication, outage and final delivery',async()=>{
   const responses=await Promise.all([customer.get('/api/orders/'+id+'/tracking'),customer.get('/api/orders/'+id+'/tracking')]);assert.equal(calls,1);
   const first=(await customer.get('/api/orders/'+id+'/tracking')).body.delivery;assert.equal(first.stage,'transit');assert.equal(first.source,'epost');assert.equal(first.events.length,4);assert.match(first.trackingUrl,/sid1=1111111111111/);
   time+=300001;await customer.get('/api/orders/'+id+'/tracking');assert.equal((await data.find('shipment_events',{order_id:id})).length,4);
   time+=300001;fail=true;const stale=(await customer.get('/api/orders/'+id+'/tracking')).body.delivery;assert.equal(stale.stage,'transit');assert.match(stale.issue,/지연/);assert.ok(stale.checked);assert.doesNotMatch(JSON.stringify(stale),/test.key|serviceKey/);
   time+=300001;fail=false;responseXml=xml('미배달');const exception=(await customer.get('/api/orders/'+id+'/tracking')).body.delivery;assert.equal(exception.stage,'transit');assert.match(exception.issue,/확인/);
   time+=300001;responseXml=xml('배달완료');assert.equal((await customer.get('/api/orders/'+id+'/tracking')).body.delivery.stage,'delivered');const completedCalls=calls;time+=900000;await customer.get('/api/orders/'+id+'/tracking');assert.equal(calls,completedCalls);
   assert.equal((await admin.get('/admin/orders/'+id)).status,200);
  });
  await t.test('manual updates require current version and support legacy tracking correction',async()=>{
   const manual=await makeOrder(user);await changeOrder(data,manual,{action:'paid'});await changeOrder(data,manual,{action:'shipped',carrier:'epost',tracking:number});
   assert.equal((await post(admin,'/admin/orders/'+manual+'/state',{action:'transit',revision:1})).status,409);
   assert.equal((await post(admin,'/admin/orders/'+manual+'/state',{action:'transit',revision:2})).status,302);
   assert.equal((await post(admin,'/admin/orders/'+manual+'/state',{action:'delivered',revision:3})).status,302);
   assert.equal((await data.one('shipments',{order_id:manual})).stage,'delivered');
   const legacy=await makeOrder(user);await data.update('orders',{id:legacy},{fulfillment:'shipped',payment_status:'paid',tracking:'기존 우체국 기록'});
   assert.equal((await post(admin,'/admin/orders/'+legacy+'/state',{action:'tracking',carrier:'epost',tracking:number,revision:0})).status,302);
   const disabled=createDeliveryService(data,{epostEnabled:false,epostKey:'test',epostFetch:()=>assert.fail('Disabled tracking must not call the carrier')});assert.equal((await disabled.read(await data.one('orders',{id:legacy}),{refresh:true})).stage,'handoff');
   const plan=await migrationPlan(path.join(dir,'farm.sqlite'),path.join(dir,'uploads'));assert.equal(plan.rows.shipments.length,3);assert.ok(plan.rows.shipment_events.length>=8);
  });
  await t.test('a delayed carrier response cannot overwrite a newly corrected tracking number',async()=>{
   const race=await makeOrder(user);await changeOrder(data,race,{action:'paid'});await changeOrder(data,race,{action:'shipped',carrier:'epost',tracking:number});
   let finish,started;const began=new Promise(resolve=>started=resolve);
   const service=createDeliveryService(data,{...config,epostFetch:async()=>{started();await new Promise(resolve=>finish=resolve);return new Response(xml('배달완료'));}});
   const inFlight=service.read(await data.one('orders',{id:race}),{refresh:true});await began;
   await changeOrder(data,race,{action:'tracking',carrier:'epost',tracking:'2222222222222',revision:2});finish();await inFlight;
   const current=await data.one('shipments',{order_id:race});assert.equal(current.tracking_number,'2222222222222');assert.equal(current.stage,'handoff');assert.equal(current.checked,'');
  });
 }finally{await data.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-delivery-test-'))await fs.rm(dir,{recursive:true,force:true});}
});
