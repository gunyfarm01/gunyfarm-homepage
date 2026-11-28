import {prepareStore,policyVersions} from './fixtures/store.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import request from 'supertest';
import {createApp} from '../src/app.js';
import {hashPassword} from '../src/security.js';
import {changeOrder,placeOrder} from '../src/services.js';
import {cartQuote} from '../src/cart.js';
import {floorTeam,aislePoint} from '../public/store-guide.js';
import {characterDefaults} from '../public/character-settings.js';
import {beeHome,beeWorkTarget} from '../public/checkout-counter.js';

test('administrator catalog/profile and cart stay connected through checkout and cancellation',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-cart-test-'));
 const {app,db,c}=createApp({dataDir:dir,production:false,secret:'cart-test-secret'.repeat(5),showcase:true});
 await prepareStore(db);
 const versions=()=>policyVersions(Object.fromEntries(db.prepare('SELECT key,value FROM settings').all().map(row=>[row.key,row.value])));
 const guest=request.agent(app),other=request.agent(app),admin=request.agent(app);
 const csrf=async agent=>(await agent.get('/login')).text.match(/name="csrf-token" content="([^"]+)"/)[1];
 const post=async(agent,url,data)=>{const token=await csrf(agent);return agent.post(url).type('form').send({_csrf:token,...data});};
 const orderData=()=>({...versions(),token:randomUUID(),recipient:'검사 고객',phone:'01012345678',postcode:'12345',address:'검사용 주소 123',address_detail:'없음',memo:'',consent:'yes'});
 try{
  // Even a legacy showcase flag or bookmark must not supply synthetic products.
  let home=await guest.get('/?catalog=samples');assert.doesNotMatch(home.text,/data-product-id="sample|진열 예시 · 주문 불가/);assert.match(home.text,/data-products="\[\]"/);
  for(const [id,name,page,published] of [[1,'등록 사과',1,1],[2,'등록 마늘',3,1],[3,'비공개 과일',2,0]]){
   db.prepare('INSERT INTO products(id,name,category,origin,facts,description,shipping,published,display_page,display_slot,model_type) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(id,name,'과일','검사','검사','검사 소개',3000,published,page,id===2?11:0,id===2?'garlic_braid':'apple');
   db.prepare('INSERT INTO options(id,product_id,label,price,stock) VALUES(?,?,?,?,?)').run(id,id,'1kg',id*1000,20);
  }
  db.prepare("INSERT INTO options(id,product_id,label,price,stock) VALUES(4,1,'2kg',1800,20)").run();
  home=await guest.get('/?catalog=samples&view=3d&page=3');assert.match(home.text,/등록 사과/);assert.match(home.text,/등록 마늘/);assert.doesNotMatch(home.text,/비공개 과일|진열 예시/);
  db.prepare("INSERT INTO users(id,name,phone,hash,role) VALUES(1,'고객','01012345678',?,'customer')").run(await hashPassword('cart-test-password'));
  db.prepare("INSERT INTO users(id,name,phone,hash,role) VALUES(2,'관리','01012341234',?,'admin')").run(await hashPassword('cart-test-password'));
  await post(admin,'/login',{phone:'01012341234',password:'cart-test-password'});
  const saved=await post(admin,'/admin/settings',{farm_name:'등록한 농장',farm_address:'등록한 공개 주소',contact:'공개 연락처',bank:'PRIVATE-BANK',account:'PRIVATE-ACCOUNT',holder:'PRIVATE-HOLDER'});
  assert.equal(saved.status,302);assert.match(saved.headers.location,/saved=1/);
  db.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)').run('scene_info_v1',JSON.stringify({intro:'소개 <script>evil()</script>'}));
  for(const route of ['/farm-profile','/about']){const page=await guest.get(route);assert.match(page.text,/등록한 농장/);assert.match(page.text,/등록한 공개 주소/);assert.match(page.text,/공개 연락처/);assert.match(page.text,/&lt;script&gt;/);assert.doesNotMatch(page.text,/<script>evil|PRIVATE/);assert.equal(page.headers['cache-control'],'no-store');}
  assert.equal((await guest.post('/cart/items').send({optionId:1,quantity:1})).status,403);
  assert.equal((await post(guest,'/cart/items',{optionId:3,quantity:1})).status,409);
  await post(guest,'/cart/items',{optionId:1,quantity:2});await post(guest,'/cart/items',{optionId:2,quantity:1});await post(guest,'/cart/items',{optionId:4,quantity:1});
  let state=(await guest.get('/cart/state')).body;assert.equal(state.count,4);assert.equal(state.shipping,6000);assert.equal(state.total,11800);assert.equal((await other.get('/cart/state')).body.count,0);
  assert.equal((await guest.get('/cart/checkout')).headers.location,'/login');
  const login=await post(guest,'/login',{phone:'01012345678',password:'cart-test-password'});assert.equal(login.headers.location,'/cart/checkout');assert.equal((await guest.get('/cart/state')).body.count,4);
  assert.equal((await guest.get('/cart/checkout')).status,200);assert.equal((await guest.get('/cart')).status,200);
  assert.equal((await post(guest,'/cart/items/1',{quantity:99})).status,409);assert.equal((await guest.get('/cart/state')).body.count,4);
  const payload={...orderData(),items:JSON.stringify(state.items.map(({optionId,quantity})=>({optionId,quantity}))),total:1,price:1};
  const ordered=await post(guest,'/orders',payload);assert.equal(ordered.status,302);const id=ordered.headers.location.split('/').at(-1),record=db.prepare('SELECT * FROM orders WHERE id=?').get(id);
  assert.equal(record.total,11800);assert.equal(JSON.parse(record.snapshot).items.length,3);assert.equal((await guest.get('/cart/state')).body.count,0);
  assert.equal(db.prepare('SELECT stock FROM options WHERE id=1').get().stock,18);
  assert.match((await guest.get('/orders/'+id)).text,/등록 마늘/);
  assert.equal((await post(guest,'/orders',payload)).headers.location,ordered.headers.location);assert.equal(db.prepare('SELECT COUNT(*) n FROM orders').get().n,1);
  await changeOrder(db,id,{action:'cancel'});for(const option of [1,2,4])assert.equal(db.prepare('SELECT stock FROM options WHERE id=?').get(option).stock,20);
  await assert.rejects(()=>changeOrder(db,id,{action:'cancel'}));
  // Reject the whole basket if any line changed; never partially reserve stock.
  db.prepare('UPDATE options SET stock=0 WHERE id=2').run();
  await assert.rejects(()=>placeOrder(db,1,{...orderData(),items:[{optionId:1,quantity:2},{optionId:2,quantity:1}]},c));assert.equal(db.prepare('SELECT stock FROM options WHERE id=1').get().stock,20);
  await assert.rejects(()=>placeOrder(db,1,{...orderData(),items:[{optionId:1,quantity:2},{optionId:1,quantity:2}]},c));
  assert.equal((await cartQuote(db,[{optionId:999,quantity:1}])).canCheckout,false);
 }finally{db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-cart-test-'))fs.rmSync(dir,{recursive:true,force:true});}
});

test('friends from empty floors join occupied floors and the owner stays away from the rear desk',()=>{
 assert.deepEqual(floorTeam(characterDefaults,1,[1]).residents,[0,1,2]);
 assert.deepEqual(floorTeam(characterDefaults,1,[1,2]).residents,[0,2]);
 assert.deepEqual(floorTeam(characterDefaults,2,[1,2]).residents,[1]);
 assert.deepEqual(floorTeam(characterDefaults,1,[1,3]).residents,[0,1]);
 assert.deepEqual(floorTeam(characterDefaults,3,[1,3]).residents,[2]);
 assert.deepEqual(floorTeam(characterDefaults,2,[1,3]).residents,[]);
 assert.deepEqual(floorTeam(characterDefaults,1,[]).residents,[0,1,2]);
 assert.deepEqual(floorTeam(characterDefaults,1,[1],[0]).residents,[1,2]);
 assert.ok(!floorTeam(characterDefaults.map(c=>({...c,enabled:c.id!=='plum'})),1,[1]).residents.includes(1));
 for(let time=0;time<160000;time+=1000){const point=aislePoint(beeWorkTarget(time)),home=aislePoint(beeWorkTarget(time,true));assert.ok(point.z>=1.3-.001);assert.ok(point.x>=beeHome.x-.001);assert.ok(Math.hypot(home.x-beeHome.x,home.z-beeHome.z)<.001);}
});
