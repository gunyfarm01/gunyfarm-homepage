import test from 'node:test';
import assert from 'node:assert/strict';
import {createFloorElevator,FLOOR_EFFECT_TIMINGS as duration,floorEffectsEnabled} from '../public/floor-elevator.js';

function rig({leaveCancelledTimers=false}={}){
 let now=0,next=0;const timers=new Map(),phases=[],busy=[];
 const elevator=createFloorElevator({onPhase:p=>phases.push(p),onBusy:b=>busy.push(b),schedule:(f,ms)=>{const id=++next;timers.set(id,{f,at:now+ms});return id;},unschedule:id=>{if(!leaveCancelledTimers)timers.delete(id);}});
 function tick(ms){const end=now+ms;for(;;){const entry=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];if(!entry||entry[1].at>end)break;timers.delete(entry[0]);now=entry[1].at;entry[1].f();}now=end;}
 return {elevator,tick,phases,busy};
}
test('room changes only behind closed doors and controls unlock after opening',()=>{
 const r=rig();let changes=0;r.elevator.start({from:1,to:2,commit:()=>changes++});
 r.tick(duration.closing-1);assert.equal(changes,0);assert.equal(r.elevator.busy,true);
 r.tick(1);assert.equal(changes,1);assert.deepEqual(r.phases,['closing','closed']);
 r.tick(duration.closed);assert.equal(r.phases.at(-1),'opening');assert.equal(r.elevator.busy,true);
 r.tick(duration.opening-1);assert.equal(r.phases.at(-1),'opening');assert.equal(r.elevator.busy,true);
 r.tick(1);assert.equal(r.phases.at(-1),'revealing');assert.equal(r.elevator.busy,true);
 r.tick(duration.revealing);assert.equal(changes,1);assert.equal(r.elevator.busy,false);assert.deepEqual(r.busy,[true,false]);
 assert.deepEqual(r.phases,['closing','closed','opening','revealing','idle']);
});
test('new catalog or view cancels a pending floor without changing the room',()=>{
 const r=rig();let changes=0;r.elevator.start({from:1,to:2,commit:()=>changes++});r.tick(200);r.elevator.cancel();r.tick(2000);
 assert.equal(changes,0);assert.equal(r.phases.at(-1),'idle');assert.equal(r.elevator.busy,false);
});
test('turning effects off mid-trip completes destination immediately, once',()=>{
 for(const elapsed of [100,duration.closing+100,duration.closing+duration.closed+100,duration.closing+duration.closed+duration.opening+100]){const r=rig();let changes=0;r.elevator.start({from:2,to:1,commit:()=>changes++});r.tick(elapsed);r.elevator.finish();r.tick(3000);assert.equal(changes,1);assert.equal(r.elevator.busy,false);}
});
test('rapid repeated floor selection does not queue extra trips',()=>{
 const r=rig();let destination=1;r.elevator.start({from:1,to:2,commit:()=>destination=2});
 assert.equal(r.elevator.start({from:1,to:3,commit:()=>destination=3}),false);r.tick(3000);assert.equal(destination,2);assert.equal(r.elevator.busy,false);
});
test('cancelled timer cannot affect a later trip',()=>{
 const r=rig({leaveCancelledTimers:true});let destination=1;r.elevator.start({from:1,to:2,commit:()=>destination=2});r.tick(200);r.elevator.cancel();r.elevator.start({from:1,to:3,commit:()=>destination=3});r.tick(duration.closing-200);assert.equal(destination,1);r.tick(200);assert.equal(destination,3);r.tick(3000);assert.equal(r.elevator.busy,false);
});
test('effects default to on; an explicit saved off choice survives either system motion setting',()=>{
 for(const reducedMotion of [false,true]){
  assert.equal(floorEffectsEnabled(null,reducedMotion),true);
  assert.equal(floorEffectsEnabled('off',reducedMotion),false);
  assert.equal(floorEffectsEnabled('on',reducedMotion),true);
  assert.equal(floorEffectsEnabled('invalid',reducedMotion),true);
 }
});
