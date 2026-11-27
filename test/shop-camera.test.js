import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {storeView,panStore,storeZoom,storeFitRadius} from '../public/shop-camera.js';
import {storeSlots} from '../public/store-layout.js';

function project(point,view,width,height){
 const {yaw,pitch,radius,focus}=view,camera=new THREE.PerspectiveCamera(28,width/height,.1,200);
 camera.position.set(focus.x+Math.sin(yaw)*Math.cos(pitch)*radius,focus.y+Math.sin(pitch)*radius,focus.z+Math.cos(yaw)*Math.cos(pitch)*radius);
 camera.lookAt(focus.x,focus.y,focus.z);camera.updateMatrixWorld();
 return new THREE.Vector3(...point).project(camera);
}
test('phone produce is visibly larger while a full-store overview remains available',()=>{
 for(const [width,height] of [[320,568],[360,800],[390,844],[430,932]]){
  const near=storeView('near',width,height,true),all=storeView('all',width,height,true);
  const size=view=>Math.abs(project([0,2,.7],view,width,height).y-project([0,1.4,.7],view,width,height).y)*height/2;
  assert.ok(size(near)>size(all)*1.4,'produce enlargement at '+width);
  assert.ok(near.radius<all.radius);
  assert.ok(storeZoom(0,all.radius,true)>0);
 }
});
test('all five hanging-product centers fit horizontally in the wall preset',()=>{
 for(const [width,height] of [[320,568],[390,844],[667,375],[844,390]]){
  const wall=storeView('wall',width,height,true);
  for(const slot of storeSlots.slice(11)){
   const p=project([slot.x,slot.y-.5,slot.z],wall,width,height);
   assert.ok(Math.abs(p.x)<.92,'wall product stays reachable at '+width);
   assert.ok(p.z>-1&&p.z<1);
  }
 }
});
test('dragging follows the finger, and repeated dragging stays within the shop',()=>{
 const width=390,height=844,view=storeView('near',width,height,true),point=[0,1.5,1];
 const before=project(point,view,width,height);
 const focus=panStore(view.focus,60,0,{...view,height});
 const after=project(point,{...view,focus},width,height);
 assert.ok((after.x-before.x)*width/2>50,'shop follows a rightward drag');
 let edge=focus;
 for(let n=0;n<100;n++)edge=panStore(edge,1000,-1000,{...view,height});
 assert.ok(edge.x>=-4.8&&edge.x<=4.8&&edge.y>=.4&&edge.y<=3.6&&edge.z>=-2.8&&edge.z<=4.2);
});
test('desktop framing is unchanged, and phone landscape has extra vertical clearance',()=>{
 const desktop=storeView('near',1284,884,true);
 assert.equal(desktop.yaw,Math.PI/4);assert.equal(desktop.pitch,.61);assert.equal(desktop.radius,25);
 assert.deepEqual(desktop.focus,{x:-1.15,y:1,z:-.4});
 assert.ok(storeFitRadius(844,390)>storeFitRadius(1284,884));
});
