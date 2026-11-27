import {test} from 'node:test';
import assert from 'node:assert/strict';
import {farmAtmosphere,farmDaypart} from '../public/farm-atmosphere-state.js';

const now=Date.parse('2026-11-14T14:30:00Z'); // 23:30 in Korea
const observation=(condition,extra={})=>({status:'ready',provider:'kma',temperature:11.5,condition,observedAt:new Date(now-30*60000).toISOString(),wind:.1,...extra});
test('farm time follows Korea across UTC day boundaries and seasonal daylight',()=>{
 assert.equal(farmDaypart(now).phase,'night');
 assert.equal(farmDaypart(Date.parse('2026-11-14T03:00:00Z')).phase,'day');
 assert.equal(farmDaypart(Date.parse('2026-11-14T08:00:00Z')).phase,'dusk');
 assert.equal(farmDaypart(Date.parse('2026-11-13T22:00:00Z')).phase,'dawn');
 assert.equal(farmDaypart(Date.parse('2026-11-14T15:01:00Z')).phase,'night');
 assert.equal(farmDaypart(Date.parse('2026-06-14T09:00:00Z')).phase,'day');
 assert.equal(farmDaypart(Date.parse('2026-12-14T09:00:00Z')).phase,'night');
 assert.throws(()=>farmDaypart(NaN));
});
test('all KMA precipitation descriptions combine with night rather than overriding it',()=>{
 const expected={'강수 없음':'none','비':'rain','비와 눈':'sleet','눈':'snow','소나기':'rain','빗방울':'rain','빗방울과 눈날림':'sleet','눈날림':'snow','강수 정보 없음':'none'};
 for(const [condition,precipitation]of Object.entries(expected)){
  const state=farmAtmosphere(observation(condition),now);assert.equal(state.precipitation,precipitation,condition);assert.equal(state.phase,'night');assert.equal(state.fresh,true);
 }
});
test('wind and precipitation coexist; daytime snow remains bright enough to browse',()=>{
 const rain=farmAtmosphere(observation('비',{wind:8}),now);assert.equal(rain.wind,'strong');assert.equal(rain.precipitation,'rain');assert.match(rain.label,/농장의 밤 · 비 · 바람/);
 const day=Date.parse('2026-11-14T03:00:00Z'),snow=farmAtmosphere(observation('눈',{observedAt:new Date(day).toISOString(),wind:3}),day);
 assert.equal(snow.phase,'day');assert.equal(snow.precipitation,'snow');assert.equal(snow.wind,'breeze');assert.ok(snow.exposure>rain.exposure);
 assert.equal(farmAtmosphere(observation('강수 없음',{wind:2.9}),now).wind,'calm');
});
test('hourly rainfall total cannot make it rain after the current observation is dry',()=>{
 const state=farmAtmosphere(observation('강수 없음',{rainfall:12}),now);assert.equal(state.precipitation,'none');assert.equal(state.sky,'unknown');assert.doesNotMatch(state.label,/맑음/);
});
test('unavailable, missing, future and expired weather produce no invented rain or wind',()=>{
 for(const w of [null,{},observation('비',{status:'unavailable',wind:9}),observation('눈',{observedAt:undefined}),observation('눈',{observedAt:new Date(now-121*60000).toISOString(),wind:9}),observation('비',{observedAt:new Date(now+10*60000).toISOString()})]){
  const state=farmAtmosphere(w,now);assert.equal(state.fresh,false);assert.equal(state.precipitation,'none');assert.equal(state.wind,'calm');assert.equal(state.phase,'night');assert.match(state.label,/확인 중/);
 }
});
test('valid fallback observations are labelled and expire while the page stays open',()=>{
 const w=observation('비',{stale:true});assert.match(farmAtmosphere(w,now).label,/이전 자료/);
 assert.equal(farmAtmosphere(w,now+2*3600000).fresh,false);
});
test('forecast provider cloud, fog and mixed precipitation are supported',()=>{
 for(const [condition,sky,precipitation]of [['흐림','cloudy','none'],['안개','fog','none'],['맑음','clear','none'],['진눈깨비','unknown','sleet']]){
  const state=farmAtmosphere({status:'ready',temperature:2,condition,forecastAt:new Date(now).toISOString()},now);assert.equal(state.sky,sky);assert.equal(state.precipitation,precipitation);
 }
});
