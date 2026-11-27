import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import {kmaGrid,kmaBase,summarizeKma,createKmaWeatherService} from '../src/kma-weather.js';
import {createKmaCredentials} from '../src/kma-credentials.js';
import {createWeatherService} from '../src/weather.js';
import {createApp} from '../src/app.js';
import {hashPassword} from '../src/security.js';
import {roleMessages} from '../public/character-news.js';

const time=Date.parse('2026-11-09T00:20:00Z'),info={weatherEnabled:true,weatherProvider:'kma',latitude:36.348,longitude:128.6132,location:'의성군 안평면 신안2길 일대'};
const fixture=(base=kmaBase(time),grid=kmaGrid(info.latitude,info.longitude),values={T1H:'-1.2',REH:'82',WSD:'1.4',PTY:'0',RN1:'0'})=>({response:{header:{resultCode:'00'},body:{items:{item:Object.entries(values).map(([category,obsrValue])=>({baseDate:base.base_date,baseTime:base.base_time,...grid,category,obsrValue}))}}}});
const response=data=>({ok:true,status:200,text:async()=>JSON.stringify(data)});
const temp=()=>fs.mkdtempSync(path.join(os.tmpdir(),'guny-kma-'));
const cleanup=dir=>{if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-kma-'))fs.rmSync(dir,{recursive:true,force:true});};

test('기상청: 한국시간 발표 경계·날짜 전환·공식 격자 투영',()=>{
 assert.deepEqual(kmaGrid(38,126),{nx:43,ny:136});assert.deepEqual(kmaGrid(37.5665,126.978),{nx:60,ny:127});assert.deepEqual(kmaGrid(info.latitude,info.longitude),{nx:89,ny:101});
 assert.throws(()=>kmaGrid(0,0));assert.throws(()=>kmaGrid(null,null));
 assert.deepEqual(kmaBase(Date.parse('2026-11-09T00:09:59+09:00')),{base_date:'20261108',base_time:'2300'});
 assert.deepEqual(kmaBase(Date.parse('2026-11-09T00:10:00+09:00')),{base_date:'20261109',base_time:'0000'});
});

test('기상청: 실황·강수없음 구분, 결측/좌표/시각 검증과 출처 안내',()=>{
 const grid=kmaGrid(info.latitude,info.longitude),base=kmaBase(time),w=summarizeKma(fixture(),grid,base,time);
 assert.equal(w.temperature,-1.2);assert.equal(w.condition,'강수 없음');assert.equal(w.rainfall,0);assert.equal(w.source,'기상청');assert.ok(w.observedAt);assert.ok(!w.forecastAt);
 const missing=summarizeKma(fixture(base,grid,{T1H:'1',REH:'-998.9',WSD:'',PTY:'7',RN1:'-999'}),grid,base,time);
 assert.equal(missing.humidity,null);assert.equal(missing.wind,null);assert.equal(missing.rainfall,null);assert.equal(missing.condition,'눈날림');
 assert.throws(()=>summarizeKma(fixture(base,grid,{T1H:'-999'}),grid,base,time));
 assert.throws(()=>summarizeKma(fixture(),{nx:1,ny:1},base,time));
 assert.throws(()=>summarizeKma(fixture(),grid,base,time+3*3600000));assert.throws(()=>summarizeKma(fixture(),grid,base,time-3600000));
 const message=roleMessages({role:'weather'},{weather:{...w,location:info.location},messages:{weather:[]}})[0];assert.match(message,/실황/);assert.match(message,/기상청/);assert.doesNotMatch(message,/예보|맑음|MET Norway/);
 assert.match(roleMessages({role:'weather'},{weather:{status:'key_required'}})[0],/연결을 준비/);
});

test('기상청: 인증키 대기·동시 요청 공유·10분 캐시·갱신 실패·시효 경과',async()=>{
 const dir=temp();let now=time,calls=0,offline=false;
 try{
  const service=createKmaWeatherService({dataDir:dir,keyProvider:async()=>'',now:()=>now,fetcher:async()=>{calls++;throw Error('should not call');}});
  assert.equal((await service(info)).status,'key_required');assert.equal(calls,0);
  const key='test-kma-only-secret-key';
  const weather=createKmaWeatherService({dataDir:dir,keyProvider:async()=>key,now:()=>now,fetcher:async(url,options)=>{calls++;assert.equal(url.hostname,'apihub.kma.go.kr');assert.equal(url.searchParams.get('authKey'),key);assert.equal(options.redirect,'error');if(offline)throw Error('connection '+key);return response(fixture());}});
  const values=await Promise.all([weather(info),weather(info)]);assert.equal(calls,1);assert.equal(values[0].temperature,-1.2);assert.equal(values[1].stale,false);
  await weather(info);assert.equal(calls,1);assert.ok(!fs.readFileSync(path.join(dir,'kma-weather-cache.json'),'utf8').includes(key));
  offline=true;now+=11*60000;const stale=await weather(info);assert.equal(calls,2);assert.equal(stale.stale,true);assert.ok(!JSON.stringify(stale).includes(key));
  now+=3*3600000;assert.equal((await weather(info)).status,'unavailable');
  const restarted=createKmaWeatherService({dataDir:dir,keyProvider:async()=>key,now:()=>now,fetcher:async()=>{throw Error('offline');}});assert.equal((await restarted(info)).status,'unavailable');
 }finally{cleanup(dir);}
});

test('기상청: 자료 지연 시 이전 발표, 인증/XML 오류와 지역별 동시 요청 분리',async()=>{
 const dir=temp();
 try{
  let calls=0;
  const delayed=createKmaWeatherService({dataDir:dir,keyProvider:async()=>'delayed-key',now:()=>time,fetcher:async url=>{calls++;const base={base_date:url.searchParams.get('base_date'),base_time:url.searchParams.get('base_time')};return response(calls===1?{response:{header:{resultCode:'03'}}}:fixture(base));}});
  const older=await delayed(info);assert.equal(calls,2);assert.equal(older.stale,true);assert.equal(older.status,'ready');
  const denied=createKmaWeatherService({dataDir:dir,keyProvider:async()=>'wrong-key',now:()=>time,fetcher:async()=>({ok:true,text:async()=>'<OpenAPI_ServiceResponse><returnReasonCode>30</returnReasonCode><returnAuthMsg>secret</returnAuthMsg></OpenAPI_ServiceResponse>'})});
  const failure=await denied(info);assert.equal(failure.reason,'invalid_key');assert.ok(!JSON.stringify(failure).includes('secret'));
  const locations=createKmaWeatherService({dataDir:dir,keyProvider:async()=>'another-key',now:()=>time,fetcher:async url=>{await new Promise(resolve=>setTimeout(resolve,Number(url.searchParams.get('nx'))===89?15:1));const grid={nx:Number(url.searchParams.get('nx')),ny:Number(url.searchParams.get('ny'))};return response(fixture(kmaBase(time),grid,{T1H:String(grid.nx/10),PTY:'1'}));}});
  const results=await Promise.all([locations(info),locations({...info,latitude:37.5665,longitude:126.978,location:'서울'})]);assert.equal(results[0].temperature,8.9);assert.equal(results[1].temperature,6);assert.equal(results[0].location,info.location);
 }finally{cleanup(dir);}
});

test('기상청: API허브 JSON·HTTP·XML 오류를 구분하고 원문·키는 노출하지 않음',async()=>{
 const dir=temp(),secret='test-only-response-secret';
 const cases=[
  {status:401,body:{result:{status:401,message:'유효한 인증키가 아닙니다.',detail:secret}},reason:'invalid_key'},
  {status:403,body:{result:{status:403,message:secret}},reason:'access_denied'},
  {status:429,body:{result:{status:429,message:secret}},reason:'quota'},
  {status:503,body:secret,reason:'service_unavailable'},
  {status:200,body:'<OpenAPI_ServiceResponse><returnReasonCode>32</returnReasonCode><returnAuthMsg>'+secret+'</returnAuthMsg></OpenAPI_ServiceResponse>',reason:'ip_restricted',code:'32'},
  {status:200,body:{response:{header:{resultCode:'10',resultMsg:secret}}},reason:'request',code:'10'},
  {status:200,body:{response:{header:{resultCode:secret}}},reason:'response'}
 ];
 try{
  for(const item of cases){
   const weather=createWeatherService({dataDir:dir,now:()=>time,fetcher:async()=>({ok:item.status<400,status:item.status,text:async()=>typeof item.body==='string'?item.body:JSON.stringify(item.body)})});
   const result=await weather.checkKma(info,secret);assert.equal(result.reason,item.reason);assert.equal(result.httpStatus,item.status);assert.equal(result.apiCode,item.code);assert.ok(!JSON.stringify(result).includes(secret));
  }
  const timeout=createWeatherService({dataDir:dir,now:()=>time,fetcher:async()=>{throw Object.assign(Error(secret),{name:'TimeoutError'});}});
  const result=await timeout.checkKma(info,secret);assert.equal(result.reason,'timeout');assert.equal(result.httpStatus,undefined);assert.ok(!JSON.stringify(result).includes(secret));
 }finally{cleanup(dir);}
});

test('기상청: 승인 후 수동 연결 확인은 이전 실패 캐시를 건너뛰고 동시 확인은 공유',async()=>{
 const dir=temp();let calls=0,approved=false;
 try{
  const weather=createWeatherService({dataDir:dir,keyProvider:async()=>'test-only-approval-key',now:()=>time,fetcher:async()=>{calls++;return response(approved?fixture():{response:{header:{resultCode:'30'}}});}});
  assert.equal((await weather.checkKma(info,'test-only-approval-key')).reason,'invalid_key');assert.equal(calls,1);
  approved=true;
  assert.equal((await weather(info)).reason,'invalid_key');assert.equal(calls,1);
  const results=await Promise.all([weather.checkKma(info,'test-only-approval-key'),weather.checkKma(info,'test-only-approval-key')]);
  assert.equal(calls,2);for(const result of results){assert.equal(result.status,'ready');assert.equal(result.reason,undefined);}
  assert.equal((await weather(info)).status,'ready');assert.equal(calls,2);
 }finally{cleanup(dir);}
});

test('기상청 관리자: 권한·CSRF·승인 후 즉시 재등록·암호화 저장·공개 응답 비노출',async()=>{
 const dir=temp();let calls=0,approved=false;
 const good='test-only-kma-valid-secret',bad='test-only-kma-invalid-secret';
 const {app,db}=createApp({dataDir:dir,mode:'demo',production:false,kmaAuthKey:'',now:()=>time,secret:'kma-test-session'.repeat(5),weatherFetch:async url=>{calls++;return response(approved&&url.searchParams.get('authKey')===good?fixture():{response:{header:{resultCode:'30'}}});}});
 const agent=request.agent(app),customer=request.agent(app);
 const token=async a=>(await a.get('/login')).text.match(/name="csrf-token" content="([^"]+)"/)[1];
 const post=async(a,url,data)=>{const csrf=await token(a);return a.post(url).type('form').send({_csrf:csrf,...data});};
 try{
  db.prepare('INSERT INTO settings(key,value) VALUES(?,?)').run('scene_info_v1',JSON.stringify(info));
  const password='test-kma-admin-password';
  for(const [phone,role] of [['01011114444','admin'],['01011115555','customer']])db.prepare('INSERT INTO users(name,phone,hash,role) VALUES(?,?,?,?)').run('검사 계정',phone,await hashPassword(password),role);
  assert.equal((await request(app).get('/admin/weather')).status,302);
  await post(agent,'/login',{phone:'01011114444',password});await post(customer,'/login',{phone:'01011115555',password});
  assert.equal((await customer.get('/admin/weather')).status,403);assert.equal((await post(customer,'/admin/weather/key',{authKey:good})).status,403);
  assert.equal((await agent.post('/admin/weather/key').send({authKey:good})).status,403);assert.equal(calls,0);
  const before=await agent.get('/admin/weather');assert.equal(before.status,200);assert.match(before.text,/인증키 등록 대기/);
  const denied=await post(agent,'/admin/weather/key',{authKey:good});assert.equal(denied.status,400);assert.match(denied.text,/연결 확인 실패/);assert.match(denied.text,/아직 저장되지 않았습니다/);assert.ok(!denied.text.includes(good));assert.equal(await createKmaCredentials(dir).read(),'');
  const lastFailure=await agent.get('/admin/weather');assert.match(lastFailure.text,/마지막 연결 확인 결과/);assert.match(lastFailure.text,/기상청 자료 오류 코드: 30/);assert.ok(!lastFailure.text.includes(good));
  const refreshed=await agent.get('/admin/weather/key');assert.equal(refreshed.status,302);assert.equal(refreshed.headers.location,'/admin/weather');
  approved=true;
  assert.equal((await post(agent,'/admin/weather/key',{authKey:good})).status,302);assert.equal(calls,2);
  assert.equal(await createKmaCredentials(dir).read(),good);
  assert.ok(!fs.readFileSync(path.join(dir,'.kma-auth.enc')).includes(Buffer.from(good)));
  const page=await agent.get('/admin/weather'),publicData=await request(app).get('/scene-insights');assert.equal(page.status,200);assert.match(page.text,/기상청 실황 연결됨/);assert.equal(publicData.body.weather.source,'기상청');assert.equal(publicData.body.weather.temperature,-1.2);
  assert.doesNotMatch(page.text,/<strong>마지막 연결 확인 결과<\/strong>/);assert.equal(publicData.body.weather.apiCode,undefined);assert.equal(publicData.body.weather.httpStatus,undefined);
  for(const body of [page.text,publicData.text,(await request(app).get('/')).text,(await agent.get('/admin/characters')).text])assert.ok(!body.includes(good));
  assert.equal((await post(agent,'/admin/weather/key',{authKey:bad})).status,400);assert.equal(await createKmaCredentials(dir).read(),good);
  assert.equal((await request(app).get('/.kma-auth.enc')).status,404);assert.equal((await request(app).get('/uploads/../.kma-auth.enc')).status,404);
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM settings').all()).includes(good));
 }finally{db.close();cleanup(dir);}
});
