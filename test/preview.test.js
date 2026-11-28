import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import request from 'supertest';
import {config,ConfigurationError} from '../src/config.js';
import {createRuntime} from '../src/runtime.js';
import {createApp} from '../src/app.js';
import {dispatch} from '../src/services.js';
import {seedPreview} from '../src/preview.js';

const settings={mode:'preview',production:false,databaseProvider:'sqlite',ai:'mock',sms:'mock',external:false,epostEnabled:false,secret:'preview-test-secret-'.repeat(4)};
function temporary(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-preview-test-'));t.after(()=>{if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-preview-test-'))fs.rmSync(dir,{recursive:true,force:true});});return dir;}

test('preview starts with only Render test settings and preserves production safeguards',()=>{
 const script="import {config} from './src/config.js'; const c=config(); console.log(JSON.stringify({preview:c.preview,production:c.production,secretLength:c.secret.length,url:c.url,mode:c.mode,databaseProvider:c.databaseProvider}));";
 const child=spawnSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8',env:{...process.env,DOTENV_CONFIG_PATH:'nonexistent-preview-test.env',NODE_ENV:'production',APP_MODE:'preview',DATABASE_PROVIDER:'sqlite',AI_MODE:'mock',SMS_MODE:'mock',ALLOW_EXTERNAL_CALLS:'false',EPOST_TRACKING_ENABLED:'false',PUBLIC_URL:'',RENDER_EXTERNAL_URL:'https://example.onrender.com',SESSION_SECRET:'',MONGODB_URI:'',SOLAPI_API_KEY:'',SOLAPI_API_SECRET:'',SOLAPI_FROM:'',ADMIN_NOTIFY_PHONE:'',PERSISTENT_STORAGE_CONFIRMED:'false'}});
 assert.equal(child.status,0,child.stderr);const c=JSON.parse(child.stdout);assert.equal(c.preview,true);assert.equal(c.production,true);assert.equal(c.mode,'demo');assert.equal(c.databaseProvider,'sqlite');assert.equal(c.url,'https://example.onrender.com');assert.ok(c.secretLength>=48);
 assert.throws(()=>config({...settings,production:true,url:'http://example.com'}),/HTTPS/);
 assert.throws(()=>config({...settings,production:true,url:'https://example.com',secret:'weak'}),/48자/);
 assert.throws(()=>config({...settings,production:true,mode:'live',url:'https://example.com'}),/운영 설정/);
 for(const overrides of [{databaseProvider:'mongodb',mongodbUri:'invalid://sensitive:password@example.com',mongodbDatabase:'gunyfarm_DB'},{sms:'solapi'},{ai:'openai'},{external:true},{epostEnabled:true}]){
  assert.throws(()=>config({...settings,...overrides}),error=>error instanceof ConfigurationError&&!error.message.includes('password'));
 }
});

test('preview catalog is isolated, survives a process restart without overwriting, and supports a mock order',async t=>{
 const dir=temporary(t),liveDir=path.join(dir,'live'),previewDir=path.join(dir,'preview');
 fs.mkdirSync(liveDir);fs.writeFileSync(path.join(liveDir,'keep.txt'),'existing data must stay untouched');
 const options={...settings,dataDir:liveDir,previewDataDir:previewDir};let runtime=await createRuntime(options);
 try{
  const {app,data,c}=runtime;assert.equal(c.dataDir,previewDir);assert.equal(await data.count('products'),20);assert.equal(await data.count('users'),0);assert.equal(await data.count('options'),20);
  assert.deepEqual(fs.readdirSync(liveDir),['keep.txt']);assert.equal(fs.readFileSync(path.join(liveDir,'keep.txt'),'utf8'),'existing data must stay untouched');
  const catalog=await data.catalog();assert.equal(new Set(catalog.map(p=>p.display_page)).size,2);
  const customer=request.agent(app),csrf=async()=>(await customer.get('/login')).text.match(/name="csrf-token" content="([^"]+)"/)[1];
  const post=async(url,body)=>{const token=await csrf();return customer.post(url).type('form').send({_csrf:token,...body});};
  const home=await customer.get('/');assert.equal(home.status,200);assert.match(home.text,/class="preview-banner"/);assert.match(home.text,/테스트 매장/);assert.equal(home.headers['x-robots-tag'],'noindex, nofollow');
  assert.equal((await customer.get('/healthz')).body.ok,true);
  assert.equal((await customer.get('/admin')).status,302);assert.equal((await customer.post('/signup').send({name:'위조'})).status,403);
  assert.equal((await post('/signup',{name:'가상 고객',phone:'01000000000',password:'preview-test-password',consent:'yes',role:'admin'})).status,302);
  assert.equal((await post('/login',{phone:'01000000000',password:'preview-test-password'})).status,302);
  assert.equal((await customer.get('/admin')).status,403);
  const option=catalog[0].options[0];assert.equal((await post('/cart/items',{optionId:option.id,quantity:2})).status,302);
  const cart=(await customer.get('/cart/state')).body;assert.equal(cart.count,2);assert.equal((await customer.get('/cart/checkout')).status,200);
  const ordered=await post('/orders',{token:randomUUID(),items:JSON.stringify(cart.items.map(({optionId,quantity})=>({optionId,quantity}))),recipient:'가상 고객',phone:'01000000000',postcode:'12345',address:'가상시 테스트로 123',address_detail:'가상 주소',memo:'',consent:'yes'});
  assert.equal(ordered.status,302);assert.match(ordered.headers.location,/^\/orders\//);assert.equal(await data.count('orders'),1);
  const orderPage=await customer.get(ordered.headers.location);assert.equal(orderPage.status,200);assert.match(orderPage.text,/실제 계좌 없음/);assert.match(orderPage.text,/테스트 매장/);
  await dispatch(data,c);const notifications=await data.find('notifications');assert.ok(notifications.length>0);assert.ok(notifications.every(n=>n.status==='mock'));
  await data.update('products',{id:catalog[0].id},{name:'수정한 테스트 상품'});
  await data.close();runtime=null;runtime=await createRuntime(options);
  assert.equal(await runtime.data.count('products'),20);assert.equal(await runtime.data.count('orders'),1);assert.equal((await runtime.data.one('products',{id:catalog[0].id})).name,'수정한 테스트 상품');
 }finally{await runtime?.data.close();}
});

test('preview refuses to seed an existing unmarked store',async t=>{
 const dir=temporary(t);const existing=createApp({...settings,mode:'demo',dataDir:dir});
 await existing.data.insert('products',{name:'기존 상품',category:'과일',origin:'기존',facts:'기존'});await existing.data.close();
 await assert.rejects(()=>createRuntime({...settings,previewDataDir:dir}),/기존 데이터/);
 const check=createApp({...settings,mode:'demo',dataDir:dir});try{assert.equal(await check.data.count('products'),1);assert.equal((await check.data.find('products'))[0].name,'기존 상품');}finally{await check.data.close();}
});

test('production preview retains HTTPS cookies, security headers and admin authentication',async t=>{
 const runtime=await createRuntime({...settings,production:true,url:'https://example.onrender.com',previewDataDir:temporary(t)});
 try{
  const login=await request(runtime.app).get('/login').set('X-Forwarded-Proto','https');assert.equal(login.status,200);
  assert.ok(login.headers['strict-transport-security']);assert.match(login.headers['content-security-policy'],/upgrade-insecure-requests/);
  assert.ok(login.headers['set-cookie'].some(cookie=>/HttpOnly/.test(cookie)&&/Secure/.test(cookie)&&/SameSite=Lax/.test(cookie)));
  assert.equal((await request(runtime.app).get('/admin')).status,302);
 }finally{await runtime.data.close();}
});

test('preview restores missing farm weather setup, fetches public forecasts and preserves admin choices',async t=>{
 const time=Date.parse('2026-11-27T13:20:00Z');let calls=0;
 const runtime=await createRuntime({...settings,previewDataDir:temporary(t),now:()=>time,weatherFetch:async url=>{
  calls++;assert.equal(url.hostname,'api.met.no');assert.equal(url.searchParams.get('lat'),'36.3480');assert.equal(url.searchParams.get('lon'),'128.6132');
  return {ok:true,headers:new Headers(),json:async()=>({properties:{meta:{updated_at:'2026-11-27T12:00:00Z'},timeseries:[{time:'2026-11-27T13:00:00Z',data:{instant:{details:{air_temperature:8.4,relative_humidity:94.8,wind_speed:3.9}},next_1_hours:{summary:{symbol_code:'rain'},details:{precipitation_amount:0.4}}}}]}})};
 }});
 try{
  const result=await request(runtime.app).get('/scene-insights');assert.equal(result.body.weather.status,'ready');assert.equal(result.body.weather.provider,'met');assert.equal(result.body.weather.rainfall,.4);assert.match(result.body.weather.location,/안평면/);
  await request(runtime.app).get('/scene-insights');assert.equal(calls,1);
  await runtime.data.remove('settings',{key:'scene_info_v1'});await seedPreview(runtime.data);assert.ok(await runtime.data.one('settings',{key:'scene_info_v1'}));assert.equal(await runtime.data.count('products'),20);
  const value=JSON.stringify({weatherEnabled:false,location:'관리자 지정 지역'});await runtime.data.update('settings',{key:'scene_info_v1'},{value});await seedPreview(runtime.data);assert.equal((await runtime.data.one('settings',{key:'scene_info_v1'})).value,value);
 }finally{await runtime.data.close();}
});
