import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import request from 'supertest';
import {createApp} from '../src/app.js';
import {repository} from '../src/storage/repository.js';
import {policyDefaults,policyDocuments} from '../src/policies.js';
import {orderFields} from '../src/operating-status.js';
import {migrationPlan} from '../src/storage/migrate.js';
import {hashPassword} from '../src/security.js';

test('실제 운영: 회원 배송지, 동의 원문, 주문 및 예시 상품 보호',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-member-'));
 const {app,db}=createApp({dataDir:dir,mode:'live',production:false,sms:'mock',ai:'mock',external:false,secret:'member-test-secret'.repeat(4)}),data=repository(db);
 const customer=request.agent(app),other=request.agent(app),admin=request.agent(app),pw='test-only-password-123';
 const post=async(agent,url,payload)=>{const page=await agent.get('/login');return agent.post(url).type('form').send({_csrf:page.text.match(/name="csrf-token" content="([^"]+)"/)[1],...payload});};
 const versions=async()=>Object.fromEntries(Object.entries(policyDocuments(await data.settings())).map(([k,d])=>[k+'_version',d.version]));
 const member=async(extra={})=>({name:'검사 고객',phone:'01000000001',password:pw,consent:'yes',terms_consent:'yes',age_confirmed:'yes',...await versions(),...extra});
 let uid,oid,pid,orderId,oldPrivacy;
 try{
  await t.test('안내 미등록 상태는 가입을 막고 실제 서비스 표시는 데모 문구를 제거',async()=>{
   assert.equal((await post(customer,'/signup',await member())).status,409);
   assert.doesNotMatch((await customer.get('/')).text,/체험용 농장|실제 결제·문자 전송 없음/);
   for(const [key,value] of Object.entries(policyDefaults))await data.upsert('settings',{key},{value});
   const r=await customer.get('/policy');assert.equal(r.status,200);for(const word of ['개인정보처리방침','이용약관','3영업일','우체국택배'])assert.match(r.text,new RegExp(word));
   const signupPage=await customer.get('/signup');assert.match(signupPage.headers['content-security-policy'],/script-src 'self' https:\/\/t1.kakaocdn.net/);assert.match(signupPage.text,/data-search-address/);assert.doesNotMatch(signupPage.text,/<script[^>]+src="https:\/\/t1.kakaocdn.net/);assert.doesNotMatch((await customer.get('/')).headers['content-security-policy'],/kakao/);
  });
  await t.test('필수 동의·나이 확인 및 선택 주소 동의 검증, 입력값 보존',async()=>{
   assert.equal((await post(customer,'/signup',await member({terms_consent:''}))).status,400);
   assert.equal((await post(customer,'/signup',await member({age_confirmed:''}))).status,400);
   const r=await post(customer,'/signup',await member({postcode:'12345',address:'검사용 도로 123'}));assert.equal(r.status,400);assert.match(r.text,/value="검사용 도로 123"/);assert.doesNotMatch(r.text,new RegExp('value="'+pw+'"'));
   assert.equal((await post(customer,'/signup',await member({postcode:'1234',address:'검사용 도로 123',address_consent:'yes'}))).status,400);
   assert.equal(await data.count('users'),0);
  });
  await t.test('주소 없이 가입 가능, 저장한 주소는 본인 계정에만 보이고 권한은 고객',async()=>{
   assert.equal((await post(other,'/signup',await member({name:'다른 고객',phone:'01000000002'}))).status,302);
   assert.equal((await data.one('users',{phone:'01000000002'})).address,'');
   assert.equal((await post(customer,'/signup',await member({postcode:'12345',address:'검사용 도로 123',address_detail:'101호',address_consent:'yes',role:'admin'}))).status,302);
   const u=await data.one('users',{phone:'01000000001'});uid=u.id;oldPrivacy=u.privacy_version;assert.equal(u.role,'customer');assert.ok(u.consented_at&&u.age_confirmed_at&&u.address_consent_at);assert.equal(u.address_consent_version,oldPrivacy);
   assert.ok((await data.one('policy_versions',{version:oldPrivacy})).content.includes('개인정보처리방침'));
   await post(customer,'/login',{phone:u.phone,password:pw});await post(other,'/login',{phone:'01000000002',password:pw});
   assert.match((await customer.get('/account')).text,/검사용 도로 123/);assert.doesNotMatch((await other.get('/account')).text,/검사용 도로 123/);assert.doesNotMatch((await customer.get('/')).text,/검사용 도로 123/);assert.equal((await request(app).get('/account')).status,302);
  });
  await t.test('직접 주문과 장바구니 주문 모두 기본 배송지 자동 입력',async()=>{
   pid=(await data.insert('products',{name:'실제 검사용 사과',category:'과일',origin:'검사',facts:'검사',description:'검사',published:1})).id;
   oid=(await data.insert('options',{product_id:pid,label:'1kg',price:5000,stock:10})).id;
   const direct=await customer.get('/checkout?optionId='+oid);assert.equal(direct.status,200);assert.match(direct.text,/value="검사용 도로 123"/);assert.match(direct.text,/주문 접수가 시작되면/);
   await post(customer,'/cart/items',{optionId:oid,quantity:1});const cart=await customer.get('/cart/checkout');assert.equal(cart.status,200);assert.match(cart.text,/value="101호"/);
  });
  const order=async(extra={})=>({token:randomUUID(),optionId:oid,quantity:1,recipient:'검사 고객',phone:'01000000001',postcode:'12345',address:'이번 주문 주소 456',address_detail:'',memo:'',consent:'yes',...await versions(),...extra});
  await t.test('누락 운영정보·오래된 안내 확인은 주문과 재고 차감을 막음',async()=>{
   assert.equal((await post(customer,'/orders',await order())).status,409);assert.equal((await data.one('options',{id:oid})).stock,10);
   for(const [key] of orderFields)if(!policyDefaults[key])await data.upsert('settings',{key},{value:'검사용 '+key});
   assert.equal((await post(customer,'/orders',await order({privacy_version:'outdated'}))).status,409);
   const r=await post(customer,'/orders',await order());assert.equal(r.status,302);orderId=r.headers.location.split('/').at(-1);const o=await data.one('orders',{id:orderId});assert.ok(JSON.parse(o.snapshot).policies.terms);assert.equal(o.address_detail,'');assert.equal((await data.one('users',{id:uid})).address,'검사용 도로 123');
  });
  await t.test('주소 수정·삭제는 본인만, 다른 고객과 기존 주문 주소는 보존',async()=>{
   assert.equal((await customer.post('/account/address').send({address:'위조 주소'})).status,403);
   assert.equal((await post(other,'/account/address',{user_id:uid,postcode:'54321',address:'다른 회원 도로 789',address_consent:'yes',...await versions()})).status,302);
   assert.equal((await data.one('users',{id:uid})).address,'검사용 도로 123');
   assert.equal((await post(customer,'/account/address',{postcode:'54321',address:'새 기본 도로 789',address_consent:'yes',...await versions()})).status,302);
   assert.match((await customer.get('/checkout?optionId='+oid)).text,/새 기본 도로 789/);
   assert.equal((await post(customer,'/account/address/delete',{})).status,302);
   const u=await data.one('users',{id:uid});assert.equal(u.address,'');assert.equal(u.address_consent_at,'');assert.equal((await data.one('orders',{id:orderId})).address,'이번 주문 주소 456');
  });
  await t.test('관리자 문서 수정 후 구버전 가입 거부, 동의 원문은 보관',async()=>{
   await data.insert('users',{name:'검사 관리자',phone:'01000000003',hash:await hashPassword(pw),role:'admin'});await post(admin,'/login',{phone:'01000000003',password:pw});
   const old=await member({phone:'01000000004'});
   assert.equal((await post(admin,'/admin/settings',{privacy:policyDefaults.privacy+'\n개정 안내: 검사.'})).status,302);
   assert.equal((await post(customer,'/signup',old)).status,409);assert.ok((await data.one('policy_versions',{version:oldPrivacy})).content.includes(policyDefaults.privacy.split('\n')[0]));
   assert.equal((await data.settings()).terms,policyDefaults.terms);
  });
  await t.test('게시된 예시 상품도 공개 노출과 주문을 차단',async()=>{
   const sample=(await data.insert('products',{name:'[테스트] 팔면 안되는 사과',category:'과일',origin:'검사',facts:'검사',published:1})).id;
   const option=(await data.insert('options',{product_id:sample,label:'1kg',price:1,stock:10})).id;
   assert.doesNotMatch((await customer.get('/?view=list')).text,/팔면 안되는 사과/);assert.equal((await customer.get('/products/'+sample)).status,404);assert.equal((await customer.get('/checkout?optionId='+option)).status,404);
   assert.equal((await post(customer,'/orders',await order({optionId:option}))).status,409);assert.equal((await data.one('options',{id:option})).stock,10);
  });
  await t.test('Atlas 이전 계획에 배송지·동의문서 포함, 옛 백업 호환',async()=>{
   const plan=await migrationPlan(path.join(dir,'farm.sqlite'),path.join(dir,'uploads'));assert.ok(plan.rows.policy_versions.length);assert.equal(plan.rows.users.find(u=>u.id===uid).consented_at,(await data.one('users',{id:uid})).consented_at);
   db.exec('DROP TABLE policy_versions');const older=await migrationPlan(path.join(dir,'farm.sqlite'),path.join(dir,'uploads'));assert.deepEqual(older.rows.policy_versions,[]);
  });
 }finally{db.close();const resolved=fs.realpathSync(dir);assert.equal(path.dirname(resolved),fs.realpathSync(os.tmpdir()));assert.ok(path.basename(resolved).startsWith('guny-member-'));fs.rmSync(resolved,{recursive:true,force:true});}
});
