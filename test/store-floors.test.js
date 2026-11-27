import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import {createApp} from '../src/app.js';
import {placementFor} from '../src/placement.js';
import {layoutProducts} from '../public/placement.js';
import {characterDefaults} from '../public/character-settings.js';
import {storeSlots,storeCounters} from '../public/store-layout.js';
import {floorGuide,aislePoint,aisleTarget,advanceGuide,productGuideTarget} from '../public/store-guide.js';
import {placeProductBubble} from '../public/product-bubble.js';

test('new product registration expands to three floors without losing reserved positions',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-floors-test-'));
 const {app,db}=createApp({dataDir:dir,production:false,mode:'demo',secret:'floors-test-session-secret'.repeat(3)});
 try{
  const insert=db.prepare('INSERT INTO products(name,category,origin,facts,description,model_type,display_page,display_slot,published) VALUES(?,?,?,?,?,?,?,?,1)');
  for(let n=0;n<48;n++){
   const model=n<33?'apple':'garlic_braid',position=placementFor(db,model,{display_slot:''});
   const id=insert.run('층 검사 '+n,'과일','검사','검사','검사',model,...position).lastInsertRowid;
   db.prepare('INSERT INTO options(product_id,label,price,stock) VALUES(?,?,1000,5)').run(id,'검사용');
  }
  const rows=db.prepare('SELECT * FROM products').all();assert.equal(rows.length,48);
  for(const floor of [1,2,3]){
   const items=rows.filter(p=>p.display_page===floor);assert.equal(items.length,16);
   assert.equal(items.filter(p=>p.display_slot<11).length,11);assert.equal(items.filter(p=>p.display_slot>=11).length,5);
  }
  assert.deepEqual(placementFor(db,'apple',{display_slot:''}),[4,0]);
  const response=await request(app).get('/?view=3d&page=3');assert.equal(response.status,200);
  assert.match(response.text,/id="store-floor"/);assert.match(response.text,/id="floor-guide-name"/);
  assert.deepEqual(layoutProducts(rows),rows.map(p=>({...p})));
 }finally{db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-floors-test-'))fs.rmSync(dir,{recursive:true,force:true});}
});
test('one non-bee guide is assigned per floor, including disabled and lunch fallback',()=>{
 assert.deepEqual([1,2,3,4].map(f=>characterDefaults[floorGuide(characterDefaults,f)].id),['blueberry','plum','peach','blueberry']);
 assert.equal(characterDefaults[floorGuide(characterDefaults,1,[0])].id,'plum');
 assert.equal(floorGuide(characterDefaults.map(c=>({...c,enabled:c.id==='bee'})),1),-1);
 assert.equal(characterDefaults[floorGuide(characterDefaults,1,[0,1,2])].id,'blueberry');
});
test('guides reach every display through aisles without crossing a counter',()=>{
 for(const slot of storeSlots){
  let distance=aisleTarget({x:-1.3,z:3.7});const target=productGuideTarget({display_slot:slot.id},{x:0,z:0});
  assert.equal(advanceGuide(distance,target,0).distance,distance);
  for(let tick=0;tick<500;tick++){
   const before=aislePoint(distance),next=advanceGuide(distance,target,.05);distance=next.distance;const point=aislePoint(distance);
   assert.ok(Math.hypot(point.x-before.x,point.z-before.z)<=1.15*.05+.0001);
   for(const c of storeCounters)assert.ok(Math.abs(point.x-c.x)>c.width/2+.3||Math.abs(point.z-c.z)>c.depth/2+.3,'guide crossed a counter');
  }
  assert.ok(advanceGuide(distance,target,.05).arrived);
 }
});
test('speech bubbles fit phone and desktop bounds and leave selected produce exposed',()=>{
 for(const [width,height] of [[320,568],[390,844],[667,375],[1280,884]]){
  const bounds={left:12,right:width-12,top:85,bottom:height-100};
  const size={width:Math.min(340,width-24),height:170};
  for(const anchor of [{x:width/2,y:height*.6},{x:30,y:height*.5},{x:width-30,y:height*.6}]){
   const p=placeProductBubble(anchor,size,bounds);
   assert.ok(p.left>=bounds.left&&p.left+p.width<=bounds.right+.01);
   assert.ok(p.top>=bounds.top&&p.top+p.height<=bounds.bottom+.01);
   assert.ok(Number.isFinite(p.tail.x)&&Number.isFinite(p.tail.y));
   if(height>600)assert.ok(anchor.y<=p.top||anchor.y>=p.top+p.height||anchor.x<=p.left||anchor.x>=p.left+p.width);
  }
 }
});
