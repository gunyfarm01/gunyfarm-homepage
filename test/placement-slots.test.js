import {test} from 'node:test';
import assert from 'node:assert/strict';
import {layoutProducts} from '../public/placement.js';

test('four wall positions fill before the next floor, preserving all reserved positions',()=>{
 const reserved=Array.from({length:4},(_,i)=>({id:i+1,model_type:'dried_persimmon',display_page:1,display_slot:11+i,published:0}));
 const unplaced={id:5,model_type:'garlic_braid'};
 const result=layoutProducts([...reserved,unplaced]);
 assert.deepEqual(result.slice(0,4),reserved);
 assert.deepEqual(result[4],{...unplaced,display_page:2,display_slot:11});
});

test('retired W05 products receive distinct available wall positions instead of disappearing',()=>{
 const products=[
  {id:1,model_type:'dried_chili',display_page:1,display_slot:11},
  {id:2,model_type:'dried_persimmon',display_page:1,display_slot:15},
  {id:3,model_type:'dried_greens',display_page:2,display_slot:15}
 ];
 const result=layoutProducts(products);
 assert.deepEqual(result.map(p=>[p.display_page,p.display_slot]),[[1,11],[1,12],[1,13]]);
 assert.equal(products[1].display_slot,15,'reading the layout must not mutate stored records');
});
