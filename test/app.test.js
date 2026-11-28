import {prepareStore,policyVersions} from './fixtures/store.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import request from 'supertest';
import sharp from 'sharp';
import {createApp} from '../src/app.js';
import {hashPassword} from '../src/security.js';
import {dispatch,generateDraft,sendSMS} from '../src/services.js';
import {config} from '../src/config.js';

test('농장 통합 흐름 (외부 호출 없음)',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-test-'));
 const {app,db,c}=createApp({dataDir:dir,production:false,ai:'mock',sms:'mock',secret:'test-only-secret-'.repeat(5)});
 await prepareStore(db);
 const versions=()=>policyVersions(Object.fromEntries(db.prepare('SELECT key,value FROM settings').all().map(row=>[row.key,row.value])));
 const admin=request.agent(app),customer=request.agent(app),other=request.agent(app);
 const pw='test-password-12345';
 let pid,oid,orderId,token,adminCsrf,customerCsrf;
 const getCsrf=async(agent,url='/login')=>{const r=await agent.get(url);assert.equal(r.status,200,r.text);return r.text.match(/name="csrf-token" content="([^"]+)"/)[1];};
 const post=async(agent,url,data)=>{const csrf=await getCsrf(agent);return agent.post(url).type('form').send({_csrf:csrf,...(url==='/signup'?{terms_consent:'yes',age_confirmed:'yes',...versions()}:{}),...data});};
 const order=(overrides={})=>({...versions(),token:randomUUID(),optionId:oid,quantity:2,recipient:'테스트 고객',phone:'01012345678',postcode:'12345',address:'테스트시 테스트로 123',address_detail:'101호',memo:'문 앞',consent:'yes',...overrides});
 try{
 await t.test('공개 화면과 모바일 뷰포트 선언',async()=>{const r=await request(app).get('/');assert.equal(r.status,200);assert.match(r.text,/width=device-width/);assert.doesNotMatch(r.text,/실제 결제·문자 전송 없음|테스트 매장/);assert.ok(r.headers['content-security-policy']);});
 await t.test('인증되지 않은 관리자·주문 접근 차단',async()=>{assert.equal((await request(app).get('/admin')).status,302);assert.equal((await request(app).get('/orders')).status,302);});
 await t.test('CSRF 누락·비정상 유니코드 토큰 거부',async()=>{assert.equal((await customer.post('/signup').send({name:'시험'})).status,403);assert.equal((await customer.post('/signup').send({_csrf:'가'.repeat(64)})).status,403);});
 await t.test('회원가입 입력 오류 및 관리자 권한 상승 차단',async()=>{
 assert.equal((await post(customer,'/signup',{name:'테스트',phone:'bad',password:'short',consent:'yes'})).status,400);
 assert.equal((await post(customer,'/signup',{name:'고객일',phone:'01012345678',password:pw,consent:'yes',role:'admin'})).status,302);
 assert.equal(db.prepare('SELECT role FROM users WHERE phone=?').get('01012345678').role,'customer');
 const stored=db.prepare('SELECT hash FROM users WHERE phone=?').get('01012345678').hash;assert.notEqual(stored,pw);
 assert.equal((await post(other,'/signup',{name:'고객이',phone:'01087654321',password:pw,consent:'yes'})).status,302);
 });
 await t.test('로그인 실패·성공 및 역할 분리',async()=>{
 assert.equal((await post(customer,'/login',{phone:'01012345678',password:'wrong-password'})).status,401);
 assert.equal((await post(customer,'/login',{phone:'01012345678',password:pw})).status,302);
 assert.equal((await customer.get('/admin')).status,403);
 assert.equal((await post(other,'/login',{phone:'01087654321',password:pw})).status,302);
 db.prepare("INSERT INTO users(name,phone,hash,role) VALUES(?,?,?,'admin')").run('관리자','01011112222',await hashPassword(pw));
 assert.equal((await post(admin,'/login',{phone:'01011112222',password:pw})).status,302);
 assert.equal((await admin.get('/admin')).status,200);
 });
 await t.test('고객 로그인 입장 연출은 한 번만, 관리자와 주문 복귀는 유지',async()=>{
 const first=await customer.get('/');assert.equal(first.status,200);assert.match(first.text,/data-arrival="true"/);
 assert.match((await customer.get('/')).text,/data-arrival="false"/);
 assert.match((await admin.get('/')).text,/data-arrival="false"/);
 const returning=request.agent(app);await returning.get('/orders');
 const logged=await post(returning,'/login',{phone:'01012345678',password:pw});assert.equal(logged.headers.location,'/orders');
 assert.match((await returning.get('/')).text,/data-arrival="false"/);
 });
 await t.test('농장 관리 메뉴는 관리자에게만 렌더링하고 고객의 직접 접근도 거부',async()=>{
 for(const url of ['/','/about','/policy','/cart']){
  for(const agent of [request(app),customer]){const r=await agent.get(url);assert.equal(r.status,200);assert.doesNotMatch(r.text,/href="\/admin(?:["/?])|>농장 관리</,url);assert.equal(r.headers['cache-control'],'no-store');}
  const r=await admin.get(url);assert.equal(r.status,200);assert.match(r.text,/href="\/admin"/);assert.match(r.text,/>농장 관리</);
 }
 const orders=await customer.get('/orders');assert.equal(orders.status,200);assert.doesNotMatch(orders.text,/href="\/admin(?:["/?])|>농장 관리</);
 for(const url of ['/admin','/admin/products','/admin/orders','/admin/settings','/admin/characters','/admin/weather']){
  assert.equal((await customer.get(url)).status,403,url);assert.equal((await request(app).get(url)).status,302,url);
 }
 });
 await t.test('상품 초안 등록 및 비공개 접근 차단',async()=>{
 const r=await post(admin,'/admin/products',{name:'시험 배',category:'과일',origin:'테스트 원산지',facts:'보관은 서늘한 곳. 3kg.',description:'',shipping:3000});
 assert.equal(r.status,302);pid=Number(r.headers.location.split('/').pop());assert.equal((await customer.get('/products/'+pid)).status,404);
 });
 await t.test('옵션 등록 및 관리자 검토 없는 게시 차단',async()=>{
 const initial=db.prepare('SELECT * FROM products WHERE id=?').get(pid);
 const noOptions=await post(admin,'/admin/products/'+pid,{...initial,publish:'yes',reviewed:'yes',description:'판매 옵션 없는 소개'});
 assert.equal(noOptions.status,400);assert.match(noOptions.text,/판매 중인 옵션이 없습니다/);assert.match(noOptions.text,/판매 옵션 없는 소개/);assert.match(noOptions.text,/id="publish-reviewed"[^>]*checked/);
 assert.doesNotMatch(noOptions.text,/로그인과 별도의 게시 확인 항목입니다/);
 assert.equal((await post(admin,'/admin/products/'+pid+'/options',{label:'3kg',price:18000,stock:5})).status,302);
 oid=db.prepare('SELECT id FROM options WHERE product_id=?').get(pid).id;
 const p=db.prepare('SELECT * FROM products WHERE id=?').get(pid);
 const missingReview=await post(admin,'/admin/products/'+pid,{...p,publish:'yes',name:'입력 보존 확인',description:'소개 <script>unsafe()</script>',season_months:['3','11'],short_intro:'계속 작성 중',display_page:2,display_slot:4});
 assert.equal(missingReview.status,400);assert.match(missingReview.text,/관리자 로그인과 별도의 게시 확인 항목입니다/);
 assert.match(missingReview.text,/value="입력 보존 확인"/);assert.match(missingReview.text,/소개 &lt;script&gt;unsafe\(\)&lt;\/script&gt;/);
 assert.match(missingReview.text,/value="11" checked/);assert.match(missingReview.text,/계속 작성 중/);
 assert.match(missingReview.text,/name="display_page"[^>]*value="2"/);assert.match(missingReview.text,/name="display_slot" value="4" checked/);
 assert.ok(missingReview.text.includes('name="version" value="'+p.version+'"'));assert.doesNotMatch(missingReview.text,/판매 중인 옵션이 없습니다/);
 assert.deepEqual(db.prepare('SELECT * FROM products WHERE id=?').get(pid),p);
 const missingDescription=await post(admin,'/admin/products/'+pid,{...p,publish:'yes',reviewed:'yes',description:'   '});
 assert.equal(missingDescription.status,400);assert.match(missingDescription.text,/고객에게 보여줄 최종 소개 문구를 입력해주세요/);
 assert.match(missingDescription.text,/id="publish-reviewed"[^>]*checked/);
 });
 await t.test('AI 데모 초안 생성 후 편집·승인 게시',async()=>{
 assert.equal((await post(admin,'/admin/products/'+pid+'/draft',{})).status,302);
 const p=db.prepare('SELECT * FROM products WHERE id=?').get(pid);
 assert.equal(p.published,0);assert.equal(p.description,'');assert.match(p.draft_source,/mock/);
 assert.equal((await post(admin,'/admin/products/'+pid,{...p,description:'관리자가 수정한 소개 <script>alert(1)</script>',publish:'yes',reviewed:'yes'})).status,302);
 const page=await customer.get('/products/'+pid);assert.equal(page.status,200);assert.match(page.text,/관리자가 수정한 소개/);assert.ok(!page.text.includes('<script>alert(1)</script>'));
 });
 await t.test('사진 형식·크기·권한 검증 및 실제 이미지 저장',async()=>{
 adminCsrf=await getCsrf(admin);customerCsrf=await getCsrf(customer);
 assert.equal((await customer.post('/admin/products/'+pid+'/photo').set('x-csrf-token',customerCsrf).attach('photo',Buffer.from('x'),'x.png')).status,403);
 assert.equal((await admin.post('/admin/products/'+pid+'/photo').set('x-csrf-token',adminCsrf).attach('photo',Buffer.from('<svg></svg>'),{filename:'x.svg',contentType:'image/svg+xml'})).status,400);
 assert.equal((await admin.post('/admin/products/'+pid+'/photo').set('x-csrf-token',adminCsrf).attach('photo',Buffer.from('not really png'),{filename:'fake.png',contentType:'image/png'})).status,400);
 assert.equal((await admin.post('/admin/products/'+pid+'/photo').set('x-csrf-token',adminCsrf).attach('photo',Buffer.alloc(5*1024*1024+1),{filename:'large.png',contentType:'image/png'})).status,400);
 const image=await sharp({create:{width:20,height:20,channels:3,background:'#55aa33'}}).png().toBuffer();
 assert.equal((await admin.post('/admin/products/'+pid+'/photo').set('x-csrf-token',adminCsrf).attach('photo',image,{filename:'real.png',contentType:'image/png'})).status,200);
 const p=db.prepare('SELECT photo FROM products WHERE id=?').get(pid);assert.match(p.photo,/\.webp$/);assert.equal((await request(app).get('/uploads/'+p.photo)).status,200);
 });
 await t.test('주소·결제 표시와 잘못된 주문 입력',async()=>{
 const page=await customer.get('/checkout?optionId='+oid+'&quantity=2');assert.equal(page.status,200);assert.match(page.text,/배송지 주소/);assert.match(page.text,/계좌이체/);assert.match(page.text,/검증용 은행/);
 token=page.text.match(/name="token" value="([^"]+)"/)[1];
 assert.equal((await post(customer,'/orders',order({postcode:'wrong'}))).status,400);
 });
 let payload;
 await t.test('가격 위조 무시·정상 주문·재고 차감·양쪽 알림 생성',async()=>{
 payload=order({token,total:1,price:1});
 const r=await post(customer,'/orders',payload);assert.equal(r.status,302);orderId=r.headers.location.split('/').pop();
 const o=db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);assert.equal(o.total,39000);assert.equal(o.payment_status,'pending');assert.equal(o.payment,'bank_transfer');assert.equal(o.address,payload.address);
 assert.equal(db.prepare('SELECT stock FROM options WHERE id=?').get(oid).stock,3);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM notifications WHERE order_id=?').get(orderId).n,2);
 });
 await t.test('동일 주문 재제출은 1건·동일 토큰 변경 요청은 거부',async()=>{
 const r=await post(customer,'/orders',payload);assert.equal(r.status,302);assert.equal(r.headers.location,'/orders/'+orderId);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM orders').get().n,1);
 assert.equal((await post(customer,'/orders',{...payload,quantity:1})).status,409);
 });
 await t.test('다른 회원 주문 개인정보 접근 거부',async()=>{
 assert.equal((await other.get('/orders/'+orderId)).status,404);
 const mine=await customer.get('/orders/'+orderId);assert.equal(mine.status,200);assert.match(mine.text,/테스트시 테스트로 123/);assert.match(mine.text,/계좌이체/);
 assert.equal((await admin.get('/admin/orders/'+orderId)).status,200);
 });
 await t.test('재고 부족 및 오래된 관리자 재고 덮어쓰기 차단',async()=>{
 assert.equal((await post(customer,'/orders',order({quantity:4}))).status,409);
 assert.equal((await post(admin,'/admin/products/'+pid+'/options',{optionId:oid,label:'3kg',price:18000,stock:5,expectedStock:5})).status,409);
 assert.equal(db.prepare('SELECT stock FROM options WHERE id=?').get(oid).stock,3);
 });
 await t.test('알림 실패해도 주문 보존·재시도 후 명확한 mock 상태',async()=>{
 await dispatch(db,c,async()=>{throw Error('simulated failure');});
 assert.equal(db.prepare("SELECT COUNT(*) n FROM notifications WHERE status='failed'").get().n,2);
 assert.ok(db.prepare('SELECT id FROM orders WHERE id=?').get(orderId));
 const n=db.prepare('SELECT id FROM notifications LIMIT 1').get();
 assert.equal((await post(admin,'/admin/notifications/'+n.id+'/retry',{})).status,302);
 await dispatch(db,c);assert.equal(db.prepare('SELECT status FROM notifications WHERE id=?').get(n.id).status,'mock');
 });
 await t.test('불명확한 발송은 확인 없이 재시도 불가',async()=>{
 const n=db.prepare('SELECT id FROM notifications LIMIT 1').get();db.prepare("UPDATE notifications SET status='unknown' WHERE id=?").run(n.id);
 assert.equal((await post(admin,'/admin/notifications/'+n.id+'/retry',{})).status,400);
 assert.equal((await post(admin,'/admin/notifications/'+n.id+'/retry',{checked:'yes'})).status,302);
 });
 await t.test('미입금 발송 거부 → 입금 확인 → 발송·중복 발송 거부',async()=>{
 assert.equal((await post(admin,'/admin/orders/'+orderId+'/state',{action:'shipped',tracking:'택배사 123'})).status,409);
 assert.equal((await post(admin,'/admin/orders/'+orderId+'/state',{action:'paid'})).status,302);
 assert.equal((await post(admin,'/admin/orders/'+orderId+'/state',{action:'shipped',tracking:'테스트택배 123456'})).status,302);
 assert.equal((await post(admin,'/admin/orders/'+orderId+'/state',{action:'shipped',tracking:'테스트택배 123456'})).status,409);
 assert.equal(db.prepare('SELECT fulfillment FROM orders WHERE id=?').get(orderId).fulfillment,'shipped');
 });
 await t.test('미입금 주문 취소 시 재고 복원 및 중복 취소 차단',async()=>{
 const r=await post(customer,'/orders',order({quantity:1})),id=r.headers.location.split('/').pop();
 assert.equal((await post(admin,'/admin/orders/'+id+'/state',{action:'cancel'})).status,302);
 assert.equal(db.prepare('SELECT stock FROM options WHERE id=?').get(oid).stock,3);
 assert.equal((await post(admin,'/admin/orders/'+id+'/state',{action:'cancel'})).status,409);
 });
 await t.test('농장 공개 주소·계좌 설정 및 주문 스냅샷 보존',async()=>{
 assert.equal((await post(admin,'/admin/settings',{farm_address:'테스트 공개 농장 주소',bank:'테스트은행',account:'TEST-NOT-REAL',holder:'테스트예금주'})).status,302);
 assert.match((await request(app).get('/about')).text,/테스트 공개 농장 주소/);
 const old=JSON.parse(db.prepare('SELECT snapshot FROM orders WHERE id=?').get(orderId).snapshot);assert.equal(old.bank,'검증용 은행');
 });
 await t.test('주요 관리자 템플릿 렌더링',async()=>{for(const url of ['/admin','/admin/products','/admin/products/new','/admin/products/'+pid,'/admin/orders','/admin/notifications','/admin/settings']){const r=await admin.get(url);assert.equal(r.status,200,url+' '+r.text);}});
 await t.test('동시 중복 요청과 마지막 재고 경쟁',async()=>{
 const current=db.prepare('SELECT stock FROM options WHERE id=?').get(oid).stock;
 const csrf=await getCsrf(customer),same=order({quantity:1});
 const send=data=>customer.post('/orders').type('form').send({_csrf:csrf,...data});
 const duplicate=await Promise.all([send(same),send(same)]);
 assert.equal(duplicate[0].status,302);assert.equal(duplicate[1].status,302);assert.equal(duplicate[0].headers.location,duplicate[1].headers.location);
 assert.equal(db.prepare('SELECT stock FROM options WHERE id=?').get(oid).stock,current-1);
 db.prepare('UPDATE options SET stock=1 WHERE id=?').run(oid);
 const race=await Promise.all([send(order({quantity:1})),send(order({quantity:1}))]);
 assert.deepEqual(race.map(r=>r.status).sort(),[302,409]);
 assert.equal(db.prepare('SELECT stock FROM options WHERE id=?').get(oid).stock,0);
 });
 await t.test('로그아웃 후 개인 주문 접근 차단',async()=>{assert.equal((await post(customer,'/logout',{})).status,302);assert.equal((await customer.get('/orders')).status,302);});
 }finally{db.close();if(path.dirname(dir)!==os.tmpdir()||!path.basename(dir).startsWith('guny-test-'))throw Error('Unsafe cleanup');fs.rmSync(dir,{recursive:true,force:true});}
});

test('운영 설정 누락은 즉시 실패',()=>{assert.throws(()=>config({production:true,mode:'demo'}),/운영 설정/);});

test('외부 어댑터 응답 처리 (네트워크 대신 stub)',async()=>{
 const cfg={ai:'openai',sms:'solapi'};
 const success=await generateDraft(cfg,{name:'배',origin:'테스트',facts:'3kg'},async(url,opts)=>{const body=JSON.parse(opts.body);assert.equal(body.store,false);assert.ok(body.instructions.includes('추정'));return {ok:true,json:async()=>({status:'completed',output:[{content:[{type:'output_text',text:'검토할 초안'}]}]})};});
 assert.equal(success.text,'검토할 초안');
 await assert.rejects(()=>generateDraft(cfg,{},async()=>({ok:false})),/AI 요청 실패/);
 const original=process.env.SOLAPI_API_SECRET;process.env.SOLAPI_API_SECRET='test-secret';
 try{
 const accepted=await sendSMS(cfg,'01012345678','test',async()=>({ok:true,json:async()=>({failedMessageList:[],groupInfo:{groupId:'test-group'}})}));assert.equal(accepted.status,'accepted');
 const rejected=await sendSMS(cfg,'01012345678','test',async()=>({ok:true,json:async()=>({failedMessageList:[{}]})}));assert.equal(rejected.status,'failed');
 const timeout=await sendSMS(cfg,'01012345678','test',async()=>{throw Error('timeout');});assert.equal(timeout.status,'unknown');
 }finally{if(original===undefined)delete process.env.SOLAPI_API_SECRET;else process.env.SOLAPI_API_SECRET=original;}
});
