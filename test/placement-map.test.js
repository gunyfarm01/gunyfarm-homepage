import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import {createApp} from '../src/app.js';
import {hashPassword} from '../src/security.js';
import {storeSlots,storeCounters} from '../public/store-layout.js';
import {shopSlots,sceneSize} from '../public/shop2d-layout.js';

test('그림 배치: 저장·재조회·고객 화면 위치, 점유/모형/동시 수정 보호',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-placement-map-'));
 const {app,db}=createApp({dataDir:dir,production:false,secret:'placement-map-test-secret-'.repeat(3)});
 const agent=request.agent(app),pw='placement-map-test-password';
 const token=async()=>{const r=await agent.get('/login');return r.text.match(/name="csrf-token" content="([^"]+)"/)[1];};
 const post=async(url,data)=>{const csrf=await token();return agent.post(url).type('form').send({_csrf:csrf,...data});};
 try{
  db.prepare("INSERT INTO users(name,phone,hash,role) VALUES(?,?,?,'admin')").run('배치 검사','01011113333',await hashPassword(pw));
  await post('/login',{phone:'01011113333',password:pw});
  const insert=db.prepare('INSERT INTO products(name,category,origin,facts,description,model_type,display_page,display_slot,published) VALUES(?,?,?,?,?,?,?,?,?)');
  insert.run('이동할 사과','과일','검사용','검사용 정보','상품 소개','apple',1,2,1);
  insert.run('<img src=x onerror=alert(1)>','과일','검사용','검사용 정보','','pear',1,0,0);
  insert.run('건고추','기타 농산물','검사용','검사용 정보','상품 소개','dried_chili',1,11,1);
  db.prepare("INSERT INTO options(product_id,label,price,stock) VALUES(1,'1kg',1000,5)").run();
  let form=await agent.get('/admin/products/1');assert.equal(form.status,200);
  assert.match(form.text,/매장 그림에서 자리를 골라주세요/);assert.match(form.text,/&lt;img src=x onerror=alert\(1\)&gt;/);assert.doesNotMatch(form.text,/<img src=x/);
  assert.match(form.text,/<input type="radio" name="display_slot" value="0"\s+disabled/);
  assert.match(form.text,/비공개 · 자리 예약/);
  assert.match(form.text,/shop-panorama-v2\/shop-(spring|summer|autumn|winter)\.webp/);
  assert.doesNotMatch(form.text,/3D 진열 위치|W는 왼쪽 벽|<svg class="store-map-art"/);
  assert.doesNotMatch(form.text,/data-slot="15"|W05/);
  for(const slot of shopSlots){
   const pin=form.text.match(new RegExp('data-slot="'+slot.id+'"[^>]+'))?.[0];
   assert.ok(pin?.includes('left:'+slot.x/sceneSize.width*100+'%'),'admin horizontal position must match the storefront');
   assert.ok(pin?.includes('top:'+(slot.y+(slot.labelAbove?-119:22))/sceneSize.height*100+'%'),'caption position must follow the same shelf');
   assert.ok(pin?.includes('data-label="'+slot.label+'"'));
  }
  const payload={name:'이동할 사과',category:'과일',origin:'검사용',facts:'검사용 정보',description:'상품 소개',model_type:'apple',shipping:0,sort_order:0,version:1,publish:'yes',reviewed:'yes',display_page:2,display_slot:10};
  assert.equal((await post('/admin/products/1',payload)).status,302);
  assert.deepEqual({...db.prepare('SELECT display_page,display_slot,version FROM products WHERE id=1').get()},{display_page:2,display_slot:10,version:2});
  form=await agent.get('/admin/products/1');assert.match(form.text,/value="10" checked/);assert.match(form.text,/name="display_page"[^>]+value="2"/);
  const home=await agent.get('/?catalog=registered&view=3d&page=2');assert.equal(home.status,200);
  const sceneProducts=JSON.parse(home.text.match(/data-products="([^"]+)"/)[1].replace(/&#34;|&quot;/g,'"'));
  assert.equal(sceneProducts[0].display_page,2);assert.equal(sceneProducts[0].display_slot,10);
  assert.equal((await post('/admin/products/1',{...payload,version:2,display_page:1,display_slot:0})).status,409);
  assert.equal((await post('/admin/products/1',{...payload,version:2,display_slot:12})).status,400);
  assert.equal((await post('/admin/products/1',{...payload,version:2,display_page:0})).status,400);
  assert.equal((await post('/admin/products/1',{...payload,version:1,display_slot:7})).status,409);
  assert.equal((await post('/admin/products/1',{...payload,version:2,display_page:9,display_slot:''})).status,302);
  assert.deepEqual({...db.prepare('SELECT display_page,display_slot FROM products WHERE id=1').get()},{display_page:2,display_slot:10});
  assert.equal((await post('/admin/products/1',{...payload,version:3,model_type:'dried_greens',display_page:1,display_slot:15})).status,400);
  assert.equal((await post('/admin/products/1',{...payload,version:3,model_type:'dried_greens',display_page:1,display_slot:14})).status,302);
  assert.equal(db.prepare('SELECT display_slot FROM products WHERE id=1').get().display_slot,14);
  assert.equal((await post('/admin/products/1',{...payload,version:4,model_type:'dried_persimmon',display_page:1,display_slot:10})).status,400);
  assert.equal((await post('/admin/products/1',{...payload,version:4,model_type:'dried_persimmon',display_page:1,display_slot:14})).status,302);
  assert.equal(db.prepare('SELECT model_type FROM products WHERE id=1').get().model_type,'dried_persimmon');
  const persimmonForm=await agent.get('/admin/products/1');
  assert.match(persimmonForm.text,/value="dried_persimmon" selected/);
  assert.match(persimmonForm.text,/value="14" checked/);
  // Old saved W05 entries must remain editable and move to an available wall slot.
  db.prepare('UPDATE products SET display_slot=15 WHERE id=1').run();
  assert.equal((await agent.get('/admin/products/1')).status,200);
  assert.equal((await post('/admin/products/1',{...payload,version:5,model_type:'dried_persimmon',display_page:1,display_slot:''})).status,302);
  assert.equal(db.prepare('SELECT display_slot FROM products WHERE id=1').get().display_slot,12);
  assert.equal((await agent.get('/admin/products/new')).status,200);
  assert.equal(storeSlots.filter(slot=>slot.wall).length,4);assert.equal(storeCounters.length,4);
  // Slot order stays stable for saved assignments while wider aisles move the furniture.
  assert.deepEqual(storeSlots.map(({x,z})=>[x,z]),[[-1.8,-.3],[0,-.3],[1.8,-.3],[-2,.85],[2,.85],[-2,2.25],[2,2.25],[-.55,.7],[.55,.7],[-.55,1.8],[.55,1.8],[-4.6,2.8],[-4.6,.2],[-4.6,-2.4],[-4.6,1.5]]);
 }finally{db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-placement-map-'))fs.rmSync(dir,{recursive:true,force:true});}
});
