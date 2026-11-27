import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shopSlots,occupiedFloors,resolveFloor,floorProducts,roomDimensions,actorPosition} from '../public/shop2d-layout.js';
import {floorTeam} from '../public/store-guide.js';
import {characterDefaults} from '../public/character-settings.js';
import {produceSvg} from '../public/shop2d-produce.js';

test('2D shelves preserve admin slots and skip empty floors after filtering',()=>{
 const products=[{id:1,display_page:1,display_slot:0},{id:2,display_page:3,display_slot:11},{id:3,display_page:3,display_slot:8}];
 assert.deepEqual(occupiedFloors(products),[1,3]);assert.equal(resolveFloor(products,2),3);assert.equal(resolveFloor(products,99),3);assert.equal(resolveFloor([],3),1);
 assert.deepEqual(floorProducts(products,3).map(p=>p.id),[2,3]);assert.equal(shopSlots[11].wall,true);assert.equal(shopSlots[8].wall,false);
 for(const p of products){const s=shopSlots[p.display_slot];assert.ok(s.x-s.width/2>=0&&s.x+s.width/2<=1536&&s.y<1024);}
 const team=floorTeam(characterDefaults,3,[3]);assert.deepEqual(team.residents.sort(),[0,1,2]);
});
test('mobile retains usable product scale and desktop fits the full room',()=>{
 for(const width of [320,390]){const d=roomDimensions(width,530);assert.ok(d.width>width);assert.ok(d.scale*100>=44);assert.ok(d.height<=530.01);}
 const d=roomDimensions(1280,720);assert.ok(d.width<=1280&&d.height<=720);assert.ok(roomDimensions(390,530,1.5).width>roomDimensions(390,530).width);
});
test('four largest characters stay clear of cabinets and each other through a full route',()=>{
 const ids=['bee','blueberry','peach','plum'];
 for(let time=0;time<128000;time+=100){
  const points=ids.map(id=>actorPosition(id,time));
  for(const p of points){assert.ok(p.x-150*1.1/2>375&&p.x+150*1.1/2<1250);assert.ok(p.y-160*1.1-p.lift>783,'sprite must stay below the island');}
  for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++)assert.ok(Math.abs(points[i].x-points[j].x)>150*1.1,'sprites overlap');
 }
 assert.deepEqual(actorPosition('bee',20000),actorPosition('bee',1000));assert.equal(actorPosition('bee',50000).walking,true);assert.equal(actorPosition('bee',50000,false).walking,false);
});
test('produce drawing handles peach variants and cannot interpolate arbitrary markup',()=>{
 for(const type of ['peach','sinbi_peach','nectarine','dried_chili','garlic_braid','dried_greens']){const svg=produceSvg(type,type.startsWith('dried_')||type==='garlic_braid');assert.match(svg,/<svg/);assert.doesNotMatch(svg,/undefined/);}
 assert.doesNotMatch(produceSvg('<script>attack</script>'),/<script>/);
 assert.notEqual(produceSvg('apple'),produceSvg('apple'),'SVG gradient IDs must be unique');
});
