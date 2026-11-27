// Change the room only while the doors are shut. Cancelling invalidates old work.
export const FLOOR_EFFECT_KEY='guny-farm-floor-effect-v1';
// The visitor's floor-effect switch controls the essential door movement.
export const floorEffectsEnabled=saved=>saved!=='off';
export const FLOOR_EFFECT_TIMINGS=Object.freeze({closing:650,closed:350,opening:1100,revealing:220});

export function createFloorElevator({onPhase=()=>{},onBusy=()=>{},schedule=setTimeout,unschedule=clearTimeout}={}){
 let active=null,timer;
 const cancel=()=>{
  if(!active)return;
  unschedule(timer);active=null;
  onPhase('idle');onBusy(false);
 };
 const commit=job=>{if(!job.committed){job.committed=true;job.commit();}};
 const later=(job,delay,action)=>{
  timer=schedule(()=>{
   if(active!==job)return;
   try{action();}catch(error){cancel();throw error;}
  },delay);
 };
 return {
  get busy(){return active!==null;},
  start({from,to,commit:changeRoom}){
   if(active)return false;
   const job=active={from,to,commit:changeRoom,committed:false};
   onBusy(true);onPhase('closing',job);
   later(job,FLOOR_EFFECT_TIMINGS.closing,()=>{
    onPhase('closed',job);commit(job);
    if(active!==job)return;
    later(job,FLOOR_EFFECT_TIMINGS.closed,()=>{
     onPhase('opening',job);
     later(job,FLOOR_EFFECT_TIMINGS.opening,()=>{
      // Keep the frame in place until both leaves have completely cleared it.
      onPhase('revealing',job);
      later(job,FLOOR_EFFECT_TIMINGS.revealing,cancel);
     });
    });
   });
   return true;
  },
  cancel,
  finish(){
   if(!active)return;
   const job=active;unschedule(timer);
   try{commit(job);}finally{cancel();}
  }
 };
}
