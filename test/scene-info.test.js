import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {openDb} from '../src/db.js';
import {sceneInsights} from '../src/scene-info.js';
import {createWeatherService,summarizeWeather} from '../src/weather.js';
import {productInput} from '../src/security.js';

test('담당 분야: 제철·품절 구분, 공지 기간, 로그인 고객 주문만 집계',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-insights-')),db=openDb(dir),now=Date.parse('2026-11-08T14:20:00Z');
 try{
  for(const [id,months,stock,published] of [[1,'11,12',3,1],[2,'11',0,1],[3,'6,7',10,1],[4,'11',8,0]]){
   db.prepare('INSERT INTO products(id,name,category,origin,facts,published,season_months) VALUES(?,?,?,?,?,?,?)').run(id,'상품'+id,'과일','시험','시험',published,months);
   db.prepare('INSERT INTO options(product_id,label,price,stock) VALUES(?,?,?,?)').run(id,'옵션',1000,stock);
  }
  for(const id of [1,2])db.prepare('INSERT INTO users(id,name,phone,hash) VALUES(?,?,?,?)').run(id,'고객'+id,'0100000000'+id,'test');
  for(const [id,user,payment,state] of [['a',1,'pending','new'],['b',1,'paid','shipped'],['c',1,'paid','cancelled'],['d',2,'paid','new']])db.prepare('INSERT INTO orders(id,user_id,token,request,snapshot,total,shipping,recipient,phone,postcode,address,address_detail,memo,payment_status,fulfillment) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,user,id,'{}','{}',1000,0,'비공개 이름','비공개 전화','00000','비공개 주소','','',payment,state);
  db.prepare('INSERT INTO promotions(text,enabled,starts,ends) VALUES(?,1,?,?)').run('현재 공지','','');
  db.prepare('INSERT INTO promotions(text,enabled,starts,ends) VALUES(?,1,?,?)').run('미래 공지','2099-01-01','');
  const anonymous=await sceneInsights(db,null,{},now);assert.match(anonymous.messages.delivery[0],/로그인/);
  const own=await sceneInsights(db,{id:1},{scene_info_v1:JSON.stringify({intro:'농장 소개',environment:'현장 소식'})},now);
  assert.match(own.messages.produce[0],/상품1/);assert.doesNotMatch(own.messages.produce[0],/상품2|상품3|상품4/);
  assert.match(own.messages.produce[1],/2종, 품절 상품은 1종/);
  assert.match(own.messages.delivery[0],/입금 대기 1건, 발송 준비 0건, 발송 완료 1건/);
  assert.ok(own.messages.owner.includes('현재 공지'));assert.ok(!own.messages.owner.includes('미래 공지'));
  assert.ok(!JSON.stringify(own).includes('비공개'));
  const fields={name:'상품',category:'과일',origin:'시험',facts:'시험',description:'시험',shipping:0};
  assert.equal(productInput.parse({...fields,season_months:['11','12','11']}).season_months,'11,12');
  assert.throws(()=>productInput.parse({...fields,season_months:['13']}));
 }finally{db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-insights-'))fs.rmSync(dir,{recursive:true,force:true});}
});

test('날씨: 중복 요청 공유·3시간 캐시·발표 시각·오래된 자료와 실패 처리',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-weather-'));let now=Date.parse('2026-11-08T14:20:00Z'),calls=0;
 const data={properties:{meta:{updated_at:'2026-11-08T13:00:00Z'},timeseries:[{time:'2026-11-08T14:00:00Z',data:{instant:{details:{air_temperature:7.5,relative_humidity:90,wind_speed:1.4}},next_1_hours:{summary:{symbol_code:'cloudy'}}}}]}};
 const info={weatherEnabled:true,weatherProvider:'met',latitude:36.348,longitude:128.6132,location:'신안2길 일대'};
 try{
  const weather=createWeatherService({dataDir:dir,now:()=>now,fetcher:async url=>{calls++;assert.match(String(url),/^https:\/\/api.met.no\//);return {ok:true,headers:new Headers(),json:async()=>data};}});
  assert.equal((await weather({})).status,'unconfigured');assert.equal(calls,0);
  const answers=await Promise.all([weather(info),weather(info)]);assert.equal(calls,1);assert.equal(answers[0].status,'ready');assert.equal(answers[1].temperature,7.5);assert.equal(answers[0].condition,'흐림');
  await weather(info);assert.equal(calls,1);
  now+=13*3600000;assert.throws(()=>summarizeWeather(data,info.location,now));
  const failure=createWeatherService({dataDir:dir,now:()=>now,fetcher:async()=>{throw Error('Offline');}});
  assert.equal((await failure(info)).status,'unavailable');
 }finally{if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-weather-'))fs.rmSync(dir,{recursive:true,force:true});}
});
