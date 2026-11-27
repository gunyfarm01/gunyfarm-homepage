import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const script=readFileSync(new URL('../public/shop-startup.js',import.meta.url),'utf8');
function start({view='',effect=null,seen=null,forced=false,storageBlocked=false}={}){
 const events=new EventTarget(),root={dataset:{}},nodes={
  '#scene-stage':{dataset:{view:'3d'}},'#three-experience':{hidden:false},
  '#stall-list':{hidden:true},'#scene-status':{textContent:''}
 };
 let timeout,delay,cleared=false;
 const storage=value=>({getItem(){if(storageBlocked)throw Error('blocked');return value;}});
 vm.runInNewContext(script,{
  URL,Event,location:{href:'https://farm.test/'+view},localStorage:storage(effect),sessionStorage:storage(seen),
  document:{documentElement:root,currentScript:{dataset:{arrival:String(forced)}},querySelector:selector=>nodes[selector],addEventListener:events.addEventListener.bind(events),dispatchEvent:events.dispatchEvent.bind(events)},
  setTimeout(callback,ms){timeout=callback;delay=ms;return 1;},clearTimeout(){cleared=true;}
 });
 return {root,nodes,events,get delay(){return delay;},get cleared(){return cleared;},expire(){if(!cleared)timeout?.();}};
}
test('the first visit prepares the entrance before the catalog is parsed',()=>{
 const page=start();assert.equal(page.root.dataset.shopStart,'arrival');assert.equal(page.delay,15000);
 page.events.dispatchEvent(new Event('farm:shop-ready'));
 assert.equal(page.root.dataset.shopStart,undefined);assert.equal(page.cleared,true);
 page.expire();assert.equal(page.nodes['#stall-list'].hidden,true);
});
test('reloads, explicit list links and the saved effect preference keep their intended view',()=>{
 assert.equal(start({seen:'yes'}).root.dataset.shopStart,'loading');
 assert.equal(start({seen:'yes',forced:true}).root.dataset.shopStart,'arrival');
 assert.equal(start({effect:'off',forced:true}).root.dataset.shopStart,'loading');
 const list=start({view:'?view=list'});assert.equal(list.root.dataset.shopStart,undefined);assert.equal(list.delay,undefined);
 assert.equal(start({storageBlocked:true}).root.dataset.shopStart,'arrival');
});
test('a stalled module releases the cover and restores a usable catalog',()=>{
 const page=start();let failures=0;page.events.addEventListener('farm:shop-start-failed',()=>failures++);
 page.expire();assert.equal(page.root.dataset.shopStart,'failed');assert.equal(failures,1);
 assert.equal(page.nodes['#scene-stage'].dataset.view,'list');assert.equal(page.nodes['#three-experience'].hidden,true);assert.equal(page.nodes['#stall-list'].hidden,false);
 assert.match(page.nodes['#scene-status'].textContent,/상품목록/);
 page.events.dispatchEvent(new Event('farm:shop-ready'));assert.equal(page.root.dataset.shopStart,undefined);
});
