import {prepareStore} from './fixtures/store.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MongoMemoryReplSet} from 'mongodb-memory-server';
import {randomUUID,randomBytes} from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import sharp from 'sharp';
import {createRuntime} from '../src/runtime.js';
import {connectMongo} from '../src/storage/mongodb.js';
import {openDb} from '../src/db.js';
import {hashPassword,verifyPassword} from '../src/security.js';
import {placeOrder,changeOrder} from '../src/services.js';
import {migrationPlan,applyMigration,verifyMigration} from '../src/storage/migrate.js';
import {mongoCredentials} from '../src/storage/credentials.js';
import {createDeliveryService} from '../src/delivery.js';
import {policyDefaults,policyDocuments} from '../src/policies.js';
import {productDetailContent} from '../public/product-information.js';
import {detailSettings,productPhotos} from '../public/detail-design.js';

test('MongoDB replica set: admin, photos, auth, shared sessions, orders and lossless import',{timeout:180000},async t=>{
 const repl=await MongoMemoryReplSet.create({replSet:{count:1,storageEngine:'wiredTiger'}});
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'guny-atlas-test-'));
 const c={databaseProvider:'mongodb',mongodbUri:repl.getUri(),mongodbDatabase:'guny_test',dataDir:dir,production:false,ai:'mock',sms:'mock',secret:'mongodb-test-secret'.repeat(4),credentialsKey:randomBytes(32).toString('base64')};
 let runtime,second,migrationStore;
 try{
  runtime=await createRuntime(c);const {app,data}=runtime;const versions=await prepareStore(data);
  const pw='test-only-password-123';
  const adminId=(await data.insert('users',{phone:'01011112222',name:'테스트 관리',hash:await hashPassword(pw),role:'admin'})).id;
  const admin=request.agent(app),customer=request.agent(app),stranger=request.agent(app);
  const post=async(agent,url,payload)=>{const page=await agent.get('/login');assert.equal(page.status,200);const token=page.text.match(/name="csrf-token" content="([^"]+)"/)[1];return url.startsWith('/api/')?agent.post(url).set('x-csrf-token',token).send(payload):agent.post(url).type('form').send({_csrf:token,...(url==='/signup'?{terms_consent:'yes',age_confirmed:'yes',...versions}:{}),...payload});};
  let pid,oid,userId,orderId;
  const order=()=>({...versions,token:randomUUID(),optionId:oid,quantity:1,recipient:'검사 고객',phone:'01012345678',postcode:'12345',address:'검사 주소 123',address_detail:'1호',memo:'',consent:'yes'});
  await t.test('real Mongo administrator registration and 3D placement/photo persistence',async()=>{
   assert.equal((await request(app).get('/healthz')).body.ok,true);
   assert.equal((await post(admin,'/login',{phone:'01011112222',password:pw})).status,302);
   const fields={name:'Mongo 사과',category:'과일',origin:'검사용',facts:'검사용 정보',description:'상품 설명',model_type:'apple',shipping:3000};
   const created=await post(admin,'/admin/products',fields);assert.equal(created.status,302);pid=Number(created.headers.location.split('/').at(-1));
   assert.equal((await post(admin,`/admin/products/${pid}/options`,{label:'1kg',price:10000,stock:8})).status,302);oid=(await data.find('options',{product_id:pid}))[0].id;
   let product=await data.product(pid);assert.equal((await post(admin,`/admin/products/${pid}`,{...fields,version:product.version,publish:'yes',reviewed:'yes',display_page:2,display_slot:0})).status,302);
   assert.match((await customer.get('/?view=3d&page=2')).text,/Mongo 사과/);assert.equal((await data.product(pid)).display_page,2);
   assert.equal((await post(admin,`/admin/products/${pid}`,{...fields,version:1,publish:'yes',reviewed:'yes'})).status,409);
   const token=(await admin.get('/login')).text.match(/name="csrf-token" content="([^"]+)"/)[1],bytes=await sharp({create:{width:40,height:40,channels:3,background:'#ca473c'}}).png().toBuffer();
   assert.equal((await admin.post(`/admin/products/${pid}/photo`).set('x-csrf-token',token).attach('photo',bytes,'test.png')).status,200);
   const photo=(await data.product(pid)).photo,response=await customer.get('/uploads/'+photo);assert.equal(response.status,200);assert.match(response.headers['content-type'],/image\/webp/);
  });
  await t.test('detail gallery and shared farm/banner settings persist in Atlas storage',async()=>{
   const token=(await admin.get('/login')).text.match(/name="csrf-token" content="([^"]+)"/)[1];
   const bytes=await sharp({create:{width:80,height:60,channels:3,background:'#819b58'}}).png().toBuffer();
   const upload=(url,version)=>admin.post(url).set('x-csrf-token',token).set('x-resource-version',String(version)).set('accept','application/json').attach('photo',bytes,'farm.png');
   const read=async()=>detailSettings((await data.settings()).farm_detail_v1);
   for(let i=1;i<=3;i++)assert.equal((await upload('/admin/detail-design/photos/'+i,(await read()).version)).status,200);
   const captions=Object.fromEntries(Array.from({length:5},(_,i)=>[['title_'+i,'사진 '+i],['body_'+i,'사진 설명']]).flat());
   assert.equal((await post(admin,'/admin/detail-design',{version:(await read()).version,enabled:'yes',template:'letter',title:'농장 이야기',...captions})).status,302);
   assert.equal((await upload('/admin/detail-design/banner/photo',(await read()).version)).status,200);
   assert.equal((await post(admin,'/admin/detail-design/banner',{version:(await read()).version,enabled:'yes',title:'수확 소식',href:'/products/'+pid})).status,302);
   for(let i=2;i<=5;i++)assert.equal((await upload(`/admin/products/${pid}/detail-photos/${i}`,(await data.product(pid)).version)).status,200);
   const product=await data.product(pid);assert.equal(productPhotos(product).filter(photo=>photo.filename).length,5);
   assert.equal((await post(admin,`/admin/products/${pid}/detail-design`,{version:product.version,detail_template:'specs',detail_headline:'상품별 규격 안내',detail_specs:'1kg · 상자 포장',...captions})).status,302);
   const another=await createRuntime(c);
   try{
    const html=await request(another.app).get('/products/'+pid);assert.equal(html.status,200);assert.match(html.text,/data-product-template="specs"/);assert.match(html.text,/상품별 규격 안내/);assert.doesNotMatch(html.text,/id="farm-story-title"/);assert.match((await request(another.app).get('/farm-story')).text,/id="farm-story-title"/);assert.equal(productDetailContent((await another.data.product(pid)).detail_content).specs,'1kg · 상자 포장');assert.match(html.text,/수확 소식/);
    const detail=detailSettings((await another.data.settings()).farm_detail_v1);assert.equal(detail.template,'letter');assert.equal(detail.enabled,true);
    for(const name of [...detail.photos.map(photo=>photo.filename),detail.banner.filename,...productPhotos(await another.data.product(pid)).map(photo=>photo.filename)].filter(Boolean))assert.equal((await request(another.app).get('/uploads/'+name)).status,200);
   }finally{await another.data.close();}
  });
  await t.test('customer credentials, authorization, persisted cart and two app instances',async()=>{
   assert.equal((await post(customer,'/signup',{name:'검사 고객',phone:'01012345678',password:pw,consent:'yes',role:'admin'})).status,302);
   const user=await data.one('users',{phone:'01012345678'});userId=user.id;assert.equal(user.role,'customer');assert.ok(await verifyPassword(pw,user.hash));assert.notEqual(user.hash,pw);
   await post(customer,'/cart/items',{optionId:oid,quantity:2});await post(customer,'/login',{phone:'01012345678',password:pw});assert.equal((await customer.get('/cart/state')).body.count,2);
   assert.equal((await customer.get('/admin')).status,403);assert.equal((await stranger.get('/cart/state')).body.count,0);
   second=await createRuntime(c);
   assert.equal((await request(second.app).get('/uploads/'+(await data.product(pid)).photo)).status,200);
   // Reuse an actual stored session through the signed cookie issued at login.
   const logged=await post(customer,'/login',{phone:'01012345678',password:pw});
   const shared=request.agent(second.app);const state=await shared.get('/cart/state').set('Cookie',logged.headers['set-cookie']);assert.equal(state.body.count,2);
   const submitted=await post(customer,'/orders',order());assert.equal(submitted.status,302);orderId=submitted.headers.location.split('/').at(-1);
   assert.equal((await stranger.get('/orders/'+orderId)).status,302);
  });
  await t.test('customer board persists in Mongo and shares owner replies across app instances',async()=>{
   const made=await post(customer,'/api/board',{category:'후기',title:'Mongo 게시글',body:'받은 과일 이야기'});assert.equal(made.status,201);const id=made.body.post.id;
   const answer=await post(admin,'/api/board/'+id+'/reply',{reply:'후기 감사합니다.',version:1});assert.equal(answer.status,200);
   assert.equal((await request(second.app).get('/api/board/'+id)).body.post.reply,'후기 감사합니다.');
   assert.equal((await data.one('board_posts',{id})).user_id,userId);
   const inquiry=await post(customer,'/api/board',{category:'문의',title:'보관 방법',body:'어떻게 보관할까요?'});assert.equal(inquiry.status,201);
   assert.deepEqual((await request(second.app).get('/api/board?category=후기')).body.posts.map(item=>item.id),[id]);
   const hidden=await post(admin,'/api/board/'+id+'/visibility',{hidden:true,version:2});assert.equal(hidden.status,200);
   assert.equal((await request(second.app).get('/api/board/'+id)).status,404);
   assert.deepEqual((await request(second.app).get('/api/board')).body.posts.map(item=>item.id),[inquiry.body.post.id]);
   assert.equal((await post(admin,'/api/board/'+id+'/visibility',{hidden:false,version:3})).status,200);
   assert.equal((await request(second.app).get('/api/board/'+id)).body.post.reply,'후기 감사합니다.');
  });
  await t.test('postal shipment and event documents are shared across Mongo instances',async()=>{
   await changeOrder(data,orderId,{action:'paid'});await changeOrder(data,orderId,{action:'shipped',carrier:'epost',tracking:'1111111111111'});
   let calls=0;const postal={epostEnabled:true,epostKey:'fixture-key',epostFetch:async()=>{calls++;return new Response('<response><rgist>1111111111111</rgist><item><dlvyDate>2026.11.09</dlvyDate><dlvyTime>13:00</dlvyTime><nowLc>검사 우체국</nowLc><processSttus>배달완료</processSttus></item></response>');}};
   const original=await data.one('orders',{id:orderId});await Promise.all([createDeliveryService(data,postal).read(original,{refresh:true}),createDeliveryService(second.data,postal).read(original,{refresh:true})]);
   assert.equal(calls,1);const delivery=await createDeliveryService(second.data,postal).read(original);assert.equal(delivery.stage,'delivered');assert.equal(delivery.events.length,3);assert.equal(delivery.source,'epost');
  });
  await t.test('concurrent duplicate order, last stock competition and cancellation rollback',async()=>{
   await data.update('options',{id:oid},{stock:3});const same=order();
   const ids=await Promise.all([placeOrder(data,userId,same,c),placeOrder(second.data,userId,same,c)]);assert.equal(ids[0],ids[1]);assert.equal((await data.one('options',{id:oid})).stock,2);
   await data.update('options',{id:oid},{stock:1});const outcomes=await Promise.allSettled([placeOrder(data,userId,order(),c),placeOrder(second.data,userId,order(),c)]);assert.equal(outcomes.filter(r=>r.status==='fulfilled').length,1);assert.equal((await data.one('options',{id:oid})).stock,0);
   const winner=outcomes.find(r=>r.status==='fulfilled').value;await changeOrder(data,winner,{action:'cancel'});await assert.rejects(()=>changeOrder(data,winner,{action:'cancel'}));assert.equal((await data.one('options',{id:oid})).stock,1);
   const secondProduct=(await data.insert('products',{name:'품절 상품',category:'과일',origin:'검사',facts:'검사',published:1})).id,empty=(await data.insert('options',{product_id:secondProduct,label:'품절',price:1000,stock:0})).id;
   await assert.rejects(()=>placeOrder(data,userId,{...order(),items:[{optionId:oid,quantity:1},{optionId:empty,quantity:1}]},c));assert.equal((await data.one('options',{id:oid})).stock,1);
  });
  await t.test('member address and consent documents persist in Mongo across instances',async()=>{
   for(const [key,value] of Object.entries(policyDefaults))await data.upsert('settings',{key},{value});
   const docs=policyDocuments(await data.settings());
   assert.equal((await post(customer,'/account/address',{postcode:'12345',address:'Mongo 기본 배송지 123',address_detail:'',address_consent:'yes',privacy_version:docs.privacy.version})).status,302);
   const stored=await second.data.one('users',{id:userId});assert.equal(stored.address,'Mongo 기본 배송지 123');assert.equal(stored.address_consent_version,docs.privacy.version);assert.ok(stored.address_consent_at);
   assert.ok(await second.data.one('policy_versions',{version:docs.privacy.version}));
   assert.match((await customer.get('/checkout?optionId='+oid)).text,/Mongo 기본 배송지 123/);
   assert.equal((await post(customer,'/account/address/delete',{})).status,302);assert.equal((await second.data.one('users',{id:userId})).address,'');
  });
  await t.test('password rotation invalidates all instances; encrypted weather key and TTL',async()=>{
   assert.equal((await post(customer,'/account/password',{currentPassword:pw,newPassword:'changed-password-123',confirmPassword:'changed-password-123'})).status,302);
   assert.equal(await data.db.collection('sessions').countDocuments({userId}),0);
   assert.ok((await data.db.collection('sessions').indexes()).some(i=>i.expireAfterSeconds===0));
   const vault=mongoCredentials(data,'',c.credentialsKey);await vault.save('fixture-kma-credential');assert.equal(await mongoCredentials(second.data,'',c.credentialsKey).read(),'fixture-kma-credential');assert.ok(!JSON.stringify(await data.db.collection('secrets').findOne()).includes('fixture-kma-credential'));
   assert.doesNotMatch((await customer.get('/')).text,/fixture-kma-credential|mongodb:\/\//);
  });
  await t.test('offline SQLite copy preserves IDs, hashes, orders, slots and photos; no overwrite',async()=>{
   const sourceDir=path.join(dir,'source'),db=openDb(sourceDir),hash=await hashPassword(pw);
   db.prepare('INSERT INTO users(id,phone,name,hash,role) VALUES(7,?,?,?,?)').run('01077778888','이전 고객',hash,'customer');
   db.prepare("INSERT INTO products(id,name,category,origin,facts,description,published,display_page,display_slot,photo) VALUES(9,'이전 사과','과일','검사','검사','설명',1,2,3,'fixture.webp')").run();
   db.prepare("INSERT INTO options(id,product_id,label,price,stock) VALUES(12,9,'1kg',5000,3)").run();
   db.prepare('INSERT INTO orders(id,user_id,token,request,snapshot,total,shipping,recipient,phone,postcode,address,address_detail,memo) VALUES(?,7,?,?,?,?,?,?,?,?,?,?,?)').run('old-order',randomUUID(),'{}',JSON.stringify({product:'이전 사과',option:'1kg',optionId:12,quantity:1,price:5000}),5000,0,'이전 고객','01077778888','12345','검사 주소 123','1호','');
   db.prepare("INSERT INTO notifications(order_id,audience,event) VALUES('old-order','customer','created')").run();
   db.prepare("INSERT INTO settings(key,value) VALUES('farm_name','이전 농장')").run();
   db.prepare("INSERT INTO board_posts(id,user_id,author_name,category,title,body,reply,created) VALUES(5,7,'이**','문의','이전 게시글','보관 문의','서늘한 곳에 보관','2026-11-09T00:00:00.000Z')").run();
   db.prepare("INSERT INTO shipments(order_id,tracking_number,stage,source) VALUES('old-order','1111111111111','transit','epost')").run();
   db.prepare("INSERT INTO shipment_events(id,order_id,event_key,at,status,stage,source) VALUES(7,'old-order','fixture-event','2026-11-09T00:00:00.000Z','배달준비','transit','epost')").run();
   const bytes=await sharp({create:{width:10,height:10,channels:3,background:'#223344'}}).webp().toBuffer();await fs.writeFile(path.join(sourceDir,'uploads','fixture.webp'),bytes);db.close();
   const plan=await migrationPlan(path.join(sourceDir,'farm.sqlite'),path.join(sourceDir,'uploads'));assert.equal(plan.summary.counts.users,1);assert.equal(plan.summary.photos,1);
   migrationStore=await connectMongo({...c,mongodbDatabase:'guny_import_test'});await applyMigration(plan,migrationStore);await verifyMigration(plan,migrationStore);await applyMigration(plan,migrationStore);
   const imported=await migrationStore.one('users',{id:7});assert.equal(imported.hash,hash);assert.ok(await verifyPassword(pw,imported.hash));assert.equal((await migrationStore.one('products',{id:9})).display_page,2);
   assert.equal((await migrationStore.one('board_posts',{id:5})).reply,'서늘한 곳에 보관');
   assert.equal((await migrationStore.one('shipments',{order_id:'old-order'})).stage,'transit');assert.equal((await migrationStore.one('shipment_events',{id:7})).status,'배달준비');
   assert.equal((await migrationStore.one('orders',{id:'old-order'})).user_id,7);assert.equal(JSON.parse((await migrationStore.one('orders',{id:'old-order'})).snapshot).optionId,12);assert.equal((await migrationStore.settings()).farm_name,'이전 농장');
   assert.equal((await migrationStore.insert('users',{phone:'01088889999',name:'다음 고객',hash})).id,8);
   await assert.rejects(()=>applyMigration(plan,migrationStore));await assert.rejects(()=>applyMigration(plan,data));
   await migrationStore.db.collection('_migration').updateOne({_id:'sqlite-import'},{$set:{status:'failed'}});
   await assert.rejects(()=>createRuntime({...c,mongodbDatabase:'guny_import_test'}),/import is incomplete/);
  });
 }finally{await second?.data.close();await runtime?.data.close();await migrationStore?.close();await repl.stop();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-atlas-test-'))await fs.rm(dir,{recursive:true,force:true});}
});
