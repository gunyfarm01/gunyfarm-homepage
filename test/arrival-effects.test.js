import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createArrivalSound,ARRIVAL_TIMINGS} from '../public/arrival-effects.js';

function setup({saved,play=async()=>{}}={}){
 const audio={dataset:{},paused:true,currentTime:0,calls:0,events:{},pause(){this.paused=true;},async play(){this.calls++;await play();this.paused=false;},addEventListener(type,callback){this.events[type]=callback;}};
 const preferences=[];
 const sound=createArrivalSound({audio,saved,remember:value=>preferences.push(value)});
 return {audio,sound,preferences};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test('entrance sound starts only with the entrance and respects a saved mute',async()=>{
 const r=setup();assert.equal(r.audio.calls,0);assert.equal(r.sound.enabled,true);
 r.sound.start();await settle();assert.equal(r.audio.dataset.playback,'playing');assert.equal(r.audio.paused,false);
 r.sound.setEnabled(false);assert.equal(r.audio.paused,true);assert.deepEqual(r.preferences,['off']);
 r.sound.start();await settle();assert.equal(r.audio.calls,1);
 const muted=setup({saved:'off'});muted.sound.start();await settle();assert.equal(muted.audio.calls,0);
});
test('blocked autoplay retries only on a trusted gesture during the current entrance',async()=>{
 let allowed=false;const r=setup({play:async()=>{if(!allowed)throw Object.assign(Error(),{name:'NotAllowedError'});}});
 r.sound.start();await settle();assert.equal(r.audio.dataset.playback,'blocked');
 allowed=true;r.sound.retry({isTrusted:false,type:'click'});assert.equal(r.audio.calls,1);
 r.sound.retry({isTrusted:true,type:'keydown',key:'Tab'});assert.equal(r.audio.calls,1);
 r.sound.retry({isTrusted:true,type:'click'});await settle();assert.equal(r.audio.dataset.playback,'playing');
 r.sound.stop();r.sound.retry({isTrusted:true,type:'click'});assert.equal(r.audio.calls,2);assert.equal(r.audio.paused,true);
});
test('skip, mute and page departure cancel pending playback without a late sound',async()=>{
 for(const cancel of [r=>r.sound.stop(),r=>r.sound.setEnabled(false)]){
  let resolve;const r=setup({play:()=>new Promise(done=>resolve=done)});
  r.sound.start();cancel(r);resolve();await settle();assert.equal(r.audio.paused,true);
  r.sound.retry({isTrusted:true,type:'click'});assert.equal(r.audio.calls,1);
 }
});
test('replaying the entrance restarts the short sound exactly once',async()=>{
 const r=setup();r.sound.start();await settle();r.audio.currentTime=.8;
 r.sound.stop();r.sound.start();await settle();assert.equal(r.audio.currentTime,0);assert.equal(r.audio.calls,2);
 r.audio.events.ended();r.sound.retry({isTrusted:true,type:'click'});assert.equal(r.audio.calls,2);
});
test('the local chime is quiet PCM audio and finishes before the entrance closes',()=>{
 const wav=readFileSync(new URL('../public/audio/farm-arrival-chime.wav',import.meta.url));
 assert.equal(wav.toString('ascii',0,4),'RIFF');assert.equal(wav.toString('ascii',8,12),'WAVE');
 const duration=wav.readUInt32LE(40)/wav.readUInt32LE(28);
 assert.ok(duration>1&&duration*1000<ARRIVAL_TIMINGS.opening+ARRIVAL_TIMINGS.revealing);
 let peak=0;for(let i=44;i<wav.length;i+=2)peak=Math.max(peak,Math.abs(wav.readInt16LE(i)));
 assert.ok(peak>1000&&peak<10000);assert.equal(wav.readInt16LE(44),0);assert.equal(wav.readInt16LE(wav.length-2),0);
});
