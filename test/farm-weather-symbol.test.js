import test from 'node:test';
import assert from 'node:assert/strict';
import {farmAtmosphere} from '../public/farm-atmosphere-state.js';
import {weatherSymbolParts} from '../public/farm-weather-symbol.js';
const now=Date.parse('2026-11-15T03:00:00Z');
const observed=condition=>farmAtmosphere({status:'ready',provider:'kma',temperature:2,condition,observedAt:new Date(now).toISOString(),wind:.1},now);
test('hail, snow and mixed precipitation retain distinct weather and symbols',()=>{
 const fixtures=[['비','rain'],['눈','snow'],['비와 눈','sleet'],['우박','hail'],['눈과 우박','hail'],['hail showers','hail']];
 for(const [condition,precipitation]of fixtures)assert.equal(observed(condition).precipitation,precipitation);
 const icons=['비','눈','비와 눈','우박'].map(x=>JSON.stringify(weatherSymbolParts(observed(x))));
 assert.equal(new Set(icons).size,4);
});
test('thunder and wind add information without hiding precipitation',()=>{
 const rain=observed('비'),storm=observed('뇌우');assert.equal(storm.thunder,true);assert.match(storm.label,/뇌우/);assert.equal(storm.precipitation,'rain');
 assert.ok(weatherSymbolParts(storm).length>weatherSymbolParts(rain).length);
 assert.ok(weatherSymbolParts({...rain,wind:'strong'}).length>weatherSymbolParts(rain).length);
});
test('expired weather cannot display an old hail or thunder symbol as current',()=>{
 const expired=farmAtmosphere({status:'ready',temperature:2,condition:'우박과 뇌우',observedAt:'2026-11-14T00:00:00Z'},now);
 assert.equal(expired.precipitation,'none');assert.equal(expired.thunder,false);assert.equal(expired.fresh,false);assert.match(expired.label,/확인 중/);
});
