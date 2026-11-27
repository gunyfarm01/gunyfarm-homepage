// Change the room only while the doors are shut. Cancelling invalidates old work.
export const FLOOR_EFFECT_KEY='guny-farm-floor-effect-v1';
// Motion reduction changes the animation style, not the visitor's on/off choice.
export const floorEffectsEnabled=saved=>saved!=='off';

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
   later(job,420,()=>{
    onPhase('closed',job);commit(job);
    if(active!==job)return;
    later(job,240,()=>{
     onPhase('opening',job);
     later(job,460,cancel);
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
