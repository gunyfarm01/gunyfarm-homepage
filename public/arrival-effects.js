export const ARRIVAL_TIMINGS=Object.freeze({waiting:1800,opening:1500,revealing:420});
export const ARRIVAL_SOUND_KEY='guny-farm-arrival-sound-v1';

// A short local chime, independent of background music. Never queue a blocked
// sound after the entrance has finished or after the visitor has muted it.
export function createArrivalSound({audio,saved=null,remember=()=>{},onState=()=>{}}){
 let enabled=saved!=='off',active=false,blocked=false,request=0;
 audio.volume=.55;
 const reflect=state=>{audio.dataset.playback=state;onState(enabled,state);};
 function stop(){request++;active=false;blocked=false;audio.pause();audio.currentTime=0;reflect(enabled?'idle':'muted');}
 async function attempt(){
  const token=++request;blocked=false;reflect('starting');
  try{
   await audio.play();
   if(token!==request){if(!active||!enabled)audio.pause();return;}
   reflect('playing');
  }catch(error){
   if(token!==request)return;
   blocked=error.name==='NotAllowedError';reflect(blocked?'blocked':'unavailable');
  }
 }
 function start(){stop();if(!enabled)return;active=true;void attempt();}
 function retry(event){
  if(!event.isTrusted||!enabled||!active||!blocked)return;
  if(event.type==='keydown'&&!['Enter',' '].includes(event.key))return;
  void attempt();
 }
 function setEnabled(value){enabled=Boolean(value);remember(enabled?'on':'off');if(!enabled)stop();else reflect('idle');}
 audio.addEventListener('ended',()=>{active=false;blocked=false;reflect(enabled?'idle':'muted');});
 reflect(enabled?'idle':'muted');
 return {get enabled(){return enabled;},start,stop,retry,setEnabled};
}
