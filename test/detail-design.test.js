import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import sharp from 'sharp';
import {createApp} from '../src/app.js';
import {hashPassword} from '../src/security.js';
import {detailSettings,detailTemplates,productPhotos,activeDetailBanner} from '../public/detail-design.js';
import {eventLink} from '../src/detail-design.js';
import {migrationPlan} from '../src/storage/migrate.js';

test('seasonal detail designs, galleries and scheduled banners',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-detail-'));
 const {app,db,data}=createApp({databaseProvider:'sqlite',dataDir:dir,production:false,secret:'detail-test-secret'.repeat(4),sms:'mock'});
 const agent=request.agent(app),visitor=request.agent(app),customer=request.agent(app);
 const password='detail-test-password';let token,pid;
 const settings=async()=>detailSettings((await data.settings()).farm_detail_v1);
 const copy=()=>Object.fromEntries(Array.from({length:5},(_,i)=>[['title_'+i,'사진 '+(i+1)],['body_'+i,'실제 사진 안내 '+(i+1)]]).flat());
 const post=(url,values)=>agent.post(url).type('form').send({_csrf:token,...values});
 const bytes=await sharp({create:{width:120,height:80,channels:3,background:'#87a560'}}).png().toBuffer();
 const upload=(url,version)=>agent.post(url).set('x-csrf-token',token).set('x-resource-version',String(version)).set('accept','application/json').attach('photo',bytes,'farm.png');
 try{
  await data.insert('users',{name:'관리자',phone:'01011112222',hash:await hashPassword(password),role:'admin'});
  await data.insert('users',{name:'고객',phone:'01011113333',hash:await hashPassword(password),role:'customer'});
  token=(await agent.get('/login')).text.match(/name="csrf-token" content="([^"]+)"/)[1];
  assert.equal((await post('/login',{phone:'01011112222',password})).status,302);
  token=(await agent.get('/admin')).text.match(/name="csrf-token" content="([^"]+)"/)[1];
  pid=(await data.insert('products',{name:'제철 사과',category:'과일',origin:'의성',facts:'상품 정보',description:'농장 소개',published:1})).id;
  await t.test('admin authorization and five template/four season previews',async()=>{
   for(const url of ['/admin/detail-design','/admin/detail-design/preview'])assert.equal((await visitor.get(url)).status,302);
   const ct=(await customer.get('/login')).text.match(/name="csrf-token" content="([^"]+)"/)[1];await customer.post('/login').type('form').send({_csrf:ct,phone:'01011113333',password});
   assert.equal((await customer.get('/admin/detail-design')).status,403);
   assert.equal((await agent.post('/admin/detail-design').send({})).status,403);
   const page=await agent.get('/admin/detail-design');assert.equal(page.status,200,page.text);assert.equal((page.text.match(/class="detail-template-card"/g)||[]).length,5);
   for(const design of detailTemplates)for(const season of ['spring','summer','autumn','winter']){
    const r=await agent.get(`/admin/detail-design/preview?template=${design.id}&season=${season}`);assert.equal(r.status,200,r.text);assert.match(r.text,new RegExp('data-detail-template="'+design.id+'"'));assert.match(r.text,new RegExp('data-season="'+season+'"'));assert.doesNotMatch(r.text,/src="\/assets\/seasonal-scenes.js"/);assert.ok(r.text.indexOf('id="farm-story-title"')<r.text.indexOf('id="product-title"'));
   }
  });
  await t.test('farm requires three real photos, caps at five, preserves caption drafts and rejects stale edits',async()=>{
   let r=await post('/admin/detail-design',{version:0,enabled:'yes',template:'garden',title:'우리 농장',...copy()});assert.equal(r.status,400);
   for(let i=1;i<=5;i++){r=await upload('/admin/detail-design/photos/'+i,i-1);assert.equal(r.status,200,r.text);assert.equal(r.body.version,i);assert.match(r.body.filename,/\.webp$/);assert.equal((await visitor.get('/uploads/'+r.body.filename)).status,200);}
   assert.equal((await upload('/admin/detail-design/photos/6',5)).status,400);
   assert.equal((await post('/admin/detail-design',{version:0,template:'garden',title:'오래된 화면',...copy()})).status,409);
   r=await post('/admin/detail-design',{version:5,enabled:'yes',template:'journal',title:'우리 농장 <script>alert(1)</script>',intro:'우리 생산지',...copy()});assert.equal(r.status,302);
   const publicPage=await visitor.get('/products/'+pid);assert.equal(publicPage.status,200);assert.match(publicPage.text,/우리 농장 &lt;script&gt;/);assert.doesNotMatch(publicPage.text,/<script>alert\(1\)<\/script>/);assert.match(publicPage.text,/data-detail-template="journal"/);
  });
  await t.test('five product photos including legacy cover, per product template, promotion of cover on removal',async()=>{
   let p=await data.product(pid);const r=await agent.post(`/admin/products/${pid}/photo`).set('x-csrf-token',token).attach('photo',bytes,'cover.png');assert.equal(r.status,200);
   p=await data.product(pid);assert.equal(productPhotos(p).filter(photo=>photo.filename).length,1);assert.equal(productPhotos(p)[0].filename,p.photo);
   for(let i=2;i<=5;i++){p=await data.product(pid);assert.equal((await upload(`/admin/products/${pid}/detail-photos/${i}`,p.version)).status,200);}
   p=await data.product(pid);assert.equal((await upload(`/admin/products/${pid}/detail-photos/6`,p.version)).status,400);
   assert.equal((await post(`/admin/products/${pid}/detail-design`,{version:p.version,detail_template:'magazine',...copy()})).status,302);
   let page=await visitor.get('/products/'+pid);assert.match(page.text,/data-detail-template="magazine"/);assert.equal((page.text.match(/class="detail-story-image"/g)||[]).length,9); // five farm + four extra product photos
   p=await data.product(pid);const second=productPhotos(p)[1].filename;assert.equal((await post(`/admin/products/${pid}/detail-photos/1/remove`,{version:p.version})).status,302);assert.equal((await data.product(pid)).photo,second);
   assert.equal((await post(`/admin/products/${pid}/detail-design`,{version:1,detail_template:'garden',...copy()})).status,409);
  });
  await t.test('banner upload, accessible text, safe links, scheduling in Korea time and migration inclusion',async()=>{
   let s=await settings();let r=await upload('/admin/detail-design/banner/photo',s.version);assert.equal(r.status,200,r.text);
   s=await settings();r=await post('/admin/detail-design/banner',{version:s.version,enabled:'yes',title:'제철 소식',body:'반가운 안내',href:'/products/'+pid,starts:'2020-01-01T00:00',ends:'2099-01-01T00:00'});assert.equal(r.status,302,r.text);
   assert.match((await visitor.get('/products/'+pid)).text,/class="detail-event-banner"/);
   assert.equal((await post('/admin/detail-design/banner',{version:(await settings()).version,enabled:'yes',title:'잘못된 주소',href:'javascript:alert(1)'})).status,400);
   assert.equal((await post('/admin/detail-design/banner',{version:(await settings()).version,title:'기간',starts:'2026-01-02T00:00',ends:'2026-01-01T00:00'})).status,400);
   const b={enabled:true,title:'행사',starts:'2026-12-01T09:00',ends:'2026-12-02T09:00'};
   assert.equal(activeDetailBanner(b,Date.parse('2026-12-01T00:00:00Z')),b);assert.equal(activeDetailBanner(b,Date.parse('2026-12-02T00:00:00Z')),null);
   const plan=await migrationPlan(path.join(dir,'farm.sqlite'),path.join(dir,'uploads'));
   const names=plan.photos.map(photo=>photo.filename);s=await settings();assert.ok(names.includes(s.banner.filename));for(const photo of s.photos)assert.ok(names.includes(photo.filename));for(const photo of productPhotos(await data.product(pid)).filter(photo=>photo.filename))assert.ok(names.includes(photo.filename));
   for(let i=1;i<=3;i++){s=await settings();r=await post('/admin/detail-design/photos/'+i+'/remove',{version:s.version});assert.equal(r.status,302);}
   assert.equal((await settings()).enabled,false);assert.doesNotMatch((await visitor.get('/products/'+pid)).text,/id="farm-story-title"/);
  });
 }finally{db.close();fs.rmSync(dir,{recursive:true,force:true});}
});

test('event URL validation and old product photos remain compatible',()=>{
 for(const url of ['javascript:alert(1)','data:text/html,hi','//example.com','/\\evil.com','http://example.com','https://user:pass@example.com'])assert.throws(()=>eventLink(url));
 assert.equal(eventLink('/products/1'),'/products/1');assert.equal(eventLink('https://example.com/event'),'https://example.com/event');
 assert.equal(productPhotos({photo:'old-cover.webp'})[0].filename,'old-cover.webp');
 assert.equal(detailSettings('{broken').photos.length,5);
});
