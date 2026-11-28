import {test} from 'node:test';
import assert from 'node:assert/strict';
import {StoreTraffic,storeObstacles,clearPath,distance} from '../public/store-navigation.js';
import {CharacterDialogue} from '../public/character-dialogue.js';
import {beeHome} from '../public/checkout-counter.js';
import {storeSlots} from '../public/store-layout.js';

const ids=['blueberry','plum','peach','bee'],radii=[.855,.805,.88,.735];
const stops=[{x:-3.65,z:3.8},{x:-1.8,z:-1.95},{x:3.65,z:1.4},beeHome];
function checkBodies(bodies,obstacles){
 const list=[...bodies.values()];
 for(const body of list)assert.ok(clearPath(body,body,body.radius,obstacles),'furniture penetration '+JSON.stringify(body));
 for(let a=0;a<list.length;a++)for(let b=a+1;b<list.length;b++)assert.ok(distance(list[a],list[b])>=list[a].radius+list[b].radius+.044,'friend penetration '+list[a].id+'/'+list[b].id);
}
test('swept bodies cannot tunnel through displays, walls, checkout or other characters',()=>{
 const obstacles=storeObstacles();assert.equal(clearPath({x:-3.65,z:0},{x:3.65,z:0},.8,obstacles),false);
 assert.equal(clearPath({x:0,z:4},{x:0,z:6},.8,obstacles),false);
 assert.equal(clearPath({x:3.65,z:1},{x:3.65,z:2},.8,obstacles),true);
 assert.equal(clearPath({x:3.65,z:1},{x:3.65,z:2},.8,obstacles,[{x:3.65,z:2.8,radius:.8}]),false);
});
test('ten minutes of normal and large characters, converging goals and full wall displays stay separated',()=>{
 for(const size of [1,1.1]){
  const obstacles=storeObstacles(storeSlots.filter(slot=>slot.wall).map(slot=>({id:slot.id+1,display_slot:slot.id}))),traffic=new StoreTraffic(obstacles);
  let travelled=0,yields=0,flights=0;
  for(let tick=0;tick<6000;tick++){
   const requests=ids.map((id,i)=>({id,radius:radii[i]*size,start:stops[i],goal:tick%600<180?stops[3]:stops[(i+Math.floor(tick/300))%4],moving:true,fly:id==='bee',priority:i===0?2:0}));
   const bodies=traffic.update(requests,.1);assert.equal(bodies.size,4);checkBodies(bodies,obstacles);
   for(const body of bodies.values()){travelled+=body.moved;yields+=body.yielding?1:0;flights+=body.y>.2?1:0;}
  }
  assert.ok(travelled>80,'friends should keep navigating around congestion: '+travelled);assert.ok(yields>0);assert.ok(flights>0);
 }
});
test('paused friends remain obstacles; flight and movement freeze, size changes and rejoining are safe',()=>{
 const traffic=new StoreTraffic(),requests=ids.map((id,i)=>({id,radius:radii[i],start:stops[i],goal:stops[3],moving:true,fly:id==='bee'}));
 for(let n=0;n<80;n++)traffic.update(requests,.1);
 const positions=[...traffic.actors.values()].map(a=>({id:a.id,x:a.x,z:a.z,y:a.y}));
 for(let n=0;n<30;n++)traffic.update(requests.map(r=>({...r,moving:false})),.1);
 assert.deepEqual([...traffic.actors.values()].map(a=>({id:a.id,x:a.x,z:a.z,y:a.y})),positions);
 traffic.update(requests.filter(r=>r.id!=='plum'),.1);assert.equal(traffic.actors.size,3);
 const bodies=traffic.update(requests.map(r=>({...r,radius:r.radius*1.1})),.1);checkBodies(bodies,traffic.obstacles);
});
test('two friends alternate three lines; disabled/offscreen actors, product guidance and pause are respected',()=>{
 const director=new CharacterDialogue(),actors=ids.map((id,i)=>({id,x:i,z:0,announcements:true,onScreen:true}));
 let result=director.update({time:6500,actors});assert.equal(result.speaker,'blueberry');assert.equal(result.listener,'plum');const first=result.text;
 result=director.update({time:6500,actors});assert.equal(result.text,first);
 result=director.update({time:10300,actors});assert.equal(result.speaker,'plum');assert.notEqual(result.text,first);
 result=director.update({time:14100,actors});assert.equal(result.speaker,'blueberry');
 assert.equal(director.update({time:15000,actors,blocked:true}),null);
 assert.equal(director.update({time:15100,actors}),null);
 assert.equal(director.update({time:30000,actors:actors.map(a=>({...a,announcements:false}))}),null);
 assert.equal(director.update({time:35000,actors:actors.map(a=>({...a,onScreen:false}))}),null);
 result=director.update({time:40000,actors});assert.ok(result);assert.notEqual(result.text,first);
 assert.equal(director.update({time:41000,actors:actors.filter(a=>a.id!==result.listener)}),null);
});

test('friends call the configured recipient name with the matching Korean ending',()=>{
 const dialogue=new CharacterDialogue(),actors=[{id:'blueberry',name:'베리',x:0,z:0,announcements:true},{id:'plum',name:'다람',x:1,z:0,announcements:true}];
 assert.match(dialogue.update({time:6500,actors}).text,/^다람아,/);
 assert.match(dialogue.update({time:10300,actors}).text,/^베리야,/);
 actors[0].name='새이름';assert.match(dialogue.update({time:10301,actors}).text,/^새이름아,/);
});
