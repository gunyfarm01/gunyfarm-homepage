import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {musicTracks,createMusicQueue,musicTime} from '../public/music-playlist.js';

const source=(await readFile(new URL('../public/farm-music.js',import.meta.url),'utf8')).replace(/^import .*\n/,'');
class Element{
 constructor(){this.events=new Map();this.attrs={};this.dataset={};this.nodes=new Map();}
 addEventListener(type,fn){const list=this.events.get(type)||[];list.push(fn);this.events.set(type,list);}
 fire(type,event={}){for(const fn of this.events.get(type)||[])fn({type,isTrusted:true,target:this,...event});}
 querySelector(key){if(!this.nodes.has(key))this.nodes.set(key,new Element());return this.nodes.get(key);}
 setAttribute(key,value){this.attrs[key]=value;}
 removeAttribute(key){delete this.attrs[key];}
 append(){} closest(){return null;}
}
function setup({saved,play=async()=>{}}={}){
 const document=new Element(),window=new Element(),toggle=new Element(),audio=new Element(),storage=new Map();
 if(saved!==undefined)storage.set('guny-music-enabled',saved);
 audio.paused=true;audio.volume=0;audio.currentTime=0;audio.duration=214;audio.calls=0;
 audio.play=async()=>{audio.calls++;await play();audio.paused=false;};audio.pause=()=>{audio.paused=true;};audio.load=()=>{};
 document.nodes.set('#farm-music-audio',audio);document.querySelectorAll=()=>[toggle];document.createElement=()=>new Element();
 vm.runInNewContext(source,{document,window,localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)},musicTracks,createMusicQueue,musicTime,performance:{now:()=>0},setInterval:()=>1,clearInterval:()=>{},console});
 return {document,window,toggle,audio,storage};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
test('music starts enabled by default and remembers an explicit off choice',async()=>{
 const current=setup();await settle();assert.equal(current.audio.paused,false);assert.equal(current.toggle.attrs['aria-pressed'],'true');
 current.toggle.fire('click');assert.equal(current.audio.paused,true);assert.equal(current.storage.get('guny-music-enabled'),'off');
 const next=setup({saved:current.storage.get('guny-music-enabled')});await settle();assert.equal(next.audio.calls,0);assert.equal(next.toggle.attrs['aria-pressed'],'false');
 next.toggle.fire('click');await settle();assert.equal(next.audio.paused,false);assert.equal(next.storage.get('guny-music-enabled'),'on');
});
test('blocked autoplay retries on a trusted gesture, never after off',async()=>{
 let allowed=false;const current=setup({play:async()=>{if(!allowed)throw Object.assign(Error(),{name:'NotAllowedError'});}});await settle();
 assert.equal(current.toggle.attrs['aria-pressed'],'true');assert.equal(current.audio.paused,true);
 current.document.fire('click',{isTrusted:false});assert.equal(current.audio.calls,1);
 allowed=true;current.document.fire('click');await settle();assert.equal(current.audio.paused,false);
 current.toggle.fire('click');current.document.fire('click');await settle();assert.equal(current.audio.paused,true);assert.equal(current.audio.calls,2);
});
test('a pending play cannot restart audio after off or a different tab taking ownership',async()=>{
 for(const stop of [s=>s.toggle.fire('click'),s=>s.window.fire('storage',{key:'guny-music-action',newValue:'other:play'})]){
  let finish;const current=setup({play:()=>new Promise(resolve=>{finish=resolve;})});stop(current);finish();await settle();
  assert.equal(current.audio.paused,true);assert.equal(current.toggle.attrs['aria-pressed'],'false');
 }
});
