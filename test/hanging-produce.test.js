import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {mountHangingProduce} from '../public/hanging-produce.js';
import {hangingTypes,layoutProducts} from '../public/placement.js';
import {showcaseProducts} from '../src/showcase.js';
import {modelTypes} from '../src/security.js';

test('wall models fit their allocated space, can be picked and reuse geometry after filtering',()=>{
 const geometry=new Map(),materials=new Map();
 try{
  for(const type of hangingTypes){
   const group=new THREE.Group();mountHangingProduce(THREE,group,type,{geometry,materials});group.updateMatrixWorld(true);
   assert.ok(group.children.length>0&&group.children.length<=3,type+' draw-call budget');
   const bounds=new THREE.Box3().setFromObject(group);
   assert.ok(bounds.min.x>=-.50&&bounds.max.x<=.50,type+' width');
   assert.ok(bounds.min.y>=-1.22&&bounds.max.y<=.14,type+' height fits wall rows');
   assert.ok(bounds.min.z>=-.03&&bounds.max.z<=.48,type+' depth clears the wall');
   let hits=0,triangles=0;
   for(const mesh of group.children){
    triangles+=mesh.geometry.index.count/3;
    for(const value of mesh.geometry.attributes.position.array)assert.ok(Number.isFinite(value));
    for(const value of mesh.geometry.attributes.normal.array)assert.ok(Number.isFinite(value));
   }
   assert.ok(triangles<20000,type+' geometry budget');
   for(const x of [-.2,0,.2])for(const y of [-.65,-.8,-.95]){
    hits+=new THREE.Raycaster(new THREE.Vector3(x,y,2),new THREE.Vector3(0,0,-1)).intersectObjects(group.children,false).length;
   }
   assert.ok(hits>0,type+' pointer selection');
   const count=geometry.size,again=new THREE.Group();mountHangingProduce(THREE,again,type,{geometry,materials});
   assert.equal(geometry.size,count,type+' no geometry growth when rebuilt');
   group.children.forEach((mesh,i)=>assert.equal(mesh.geometry,again.children[i].geometry));
  }
 }finally{geometry.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());}
});

test('all four reference types are supported by saved products and sample wall placement',()=>{
 assert.equal(hangingTypes.length,4);
 const samples=layoutProducts(showcaseProducts);
 for(const type of hangingTypes){
  assert.ok(modelTypes.includes(type),type+' accepted by admin validation');
  const sample=samples.find(p=>p.model_type===type);assert.ok(sample,type+' has a sample');
  assert.ok(sample.display_slot>=11&&sample.display_slot<=15,type+' stays on wall');
 }
 const persimmon=samples.find(p=>p.model_type==='dried_persimmon');
 assert.equal(persimmon.category,'과일');assert.equal(persimmon.sample,true);assert.equal(persimmon.stock,0);
});
