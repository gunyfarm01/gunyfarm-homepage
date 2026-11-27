import {panoramaBounds} from './shop2d-panorama.js';
import {shopSlots,occupiedFloors,resolveFloor,floorProducts,roomDimensions,actorPosition} from './shop2d-layout.js';
import {produceSvg,produceImagePath} from './shop2d-produce.js';
import {characterSettings,characterSize} from './character-settings.js';
import {createCharacterNews} from './character-news.js';
import {CharacterDialogue} from './character-dialogue.js';
import {floorTeam} from './store-guide.js';
import {eventAt} from './npc-timetable.js';
import {createStoreCart,productCartControls} from './store-cart.js';
import {createFloorElevator,FLOOR_EFFECT_KEY,floorEffectsEnabled} from './floor-elevator.js';
import {placeProductBubble} from './product-bubble.js';
import {createFarmWeatherCard} from './farm-weather-card.js';

const $=s=>document.querySelector(s),el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const host=$('#three-experience'),stage=$('#scene-stage'),list=$('#stall-list'),viewport=$('#shop2d-viewport'),world=$('#shop2d-world'),frame=$('#shop2d-frame'),backdrop=$('#shop2d-backdrop'),pop=$('#product-popover'),status=$('#scene-status');
const portrait=id=>'/assets/images/shop2d-v1/'+id+'.png',money=n=>Number(n).toLocaleString('ko-KR')+'원';
const data=()=>list.querySelector('.scene-data')?.dataset||{},readProducts=()=>JSON.parse(data().products||'[]');
let products=readProducts(),characters=characterSettings(data().characters),events=JSON.parse(data().events||'[]');
let clockOffset=Number(data().serverNow||Date.now())-Date.now(),floor=resolveFloor(products,new URL(location.href).searchParams.get('page')||1),mode='shop',selected=null,opener=null,zoom=1,scale=1,paused=false,actors=[],elapsed=0,lastTick=0,animation=0,activeGuide=-1,spokenUntil=0,lastSpeechKey='',nextNewsAt=22000;
const motion=matchMedia('(prefers-reduced-motion: reduce)'),conversation=new CharacterDialogue();
createFarmWeatherCard({now:()=>Date.now()+clockOffset});
const news=createCharacterNews(characters,JSON.parse(data().insights||'{}'),()=>{},portrait);
const cart=createStoreCart(state=>{
 host.dataset.basketCount=String(state.count);host.dataset.crateCount=String(Math.min(3,state.count));
 const crates=$('#shop2d-crates');crates.replaceChildren();
 for(let i=0;i<Math.min(3,state.count);i++){const box=el('span',undefined,'shop2d-crate');box.style.setProperty('--crate',i);crates.append(box);}
 crates.hidden=!state.count;crates.setAttribute('aria-label','장바구니 · 담은 상품 '+state.count+'개');
});
$('#shop2d-crates').addEventListener('click',()=>{closeProduct();cart.open($('#shop2d-crates'));});
let savedEffect;try{savedEffect=localStorage.getItem(FLOOR_EFFECT_KEY);}catch{}
let effectOn=floorEffectsEnabled(savedEffect,motion.matches);
const elevator=createFloorElevator({onBusy(busy){
 stage.classList.toggle('is-changing-floor',busy);viewport.inert=busy;host.setAttribute('aria-busy',String(busy));updateFloorControls();
},onPhase(phase,trip){
 const overlay=$('#floor-transition');overlay.hidden=phase==='idle';overlay.dataset.phase=phase;if(!trip)return;
 $('[data-elevator-direction]').textContent=trip.to>trip.from?'↑':'↓';$('[data-elevator-floor]').textContent=(phase==='closing'?trip.from:trip.to)+'F';
 $('[data-elevator-route]').textContent=trip.from+'층 → '+trip.to+'층';
 $('[data-elevator-message]').textContent=phase==='closing'?'문이 닫히고 있어요':phase==='closed'?'다음 층으로 이동 중이에요':trip.to+'층에 도착했어요';
}});
function syncEffect(){
 effectOn=floorEffectsEnabled(savedEffect,motion.matches);const toggle=$('#floor-effect-toggle');toggle.hidden=false;toggle.setAttribute('aria-pressed',String(effectOn));toggle.setAttribute('aria-label','층 이동 효과 '+(effectOn?'켜짐':'꺼짐'));toggle.querySelector('strong').textContent=effectOn?'켬':'끔';if(!effectOn)elevator.finish();
}
$('#floor-effect-toggle').addEventListener('click',()=>{savedEffect=effectOn?'off':'on';try{localStorage.setItem(FLOOR_EFFECT_KEY,savedEffect);}catch{}syncEffect();$('#floor-effect-feedback').textContent='층 이동 효과를 '+(effectOn?'켰어요.':'껐어요.');});
window.addEventListener('storage',e=>{if(e.key===FLOOR_EFFECT_KEY){savedEffect=e.newValue;syncEffect();}});
function saveLocation(push=false){const url=new URL(location.href);url.searchParams.set('view',mode==='list'?'list':'3d');url.searchParams.set('page',String(floor));history[push?'pushState':'replaceState']({},'',url);}
function updateFloorControls(){
 const floors=occupiedFloors(products),picker=$('#store-floor');picker.replaceChildren();
 for(const n of floors.length?floors:[1]){const option=el('option',n+'층 · '+floorProducts(products,n).length+'개');option.value=String(n);picker.append(option);}
 picker.value=String(floor);picker.disabled=elevator.busy||floors.length<2;
 $('#scene-prev').disabled=elevator.busy||floors.indexOf(floor)<=0;$('#scene-next').disabled=elevator.busy||floors.indexOf(floor)>=floors.length-1;
 $('#shop2d-floor-plaque').textContent=floor+'F';host.dataset.floor=stage.dataset.floor=String(floor);host.dataset.page=String(Math.max(1,floors.indexOf(floor)+1));
 $('#scene-page').textContent=floor+'층 · '+floorProducts(products,floor).length+'개 상품 · 전체 '+floors.length+'개 층';
}
function changeFloor(next){
 if(elevator.busy||next===floor||!occupiedFloors(products).includes(next))return;
 closeProduct();const commit=()=>{floor=next;renderRoom();saveLocation(true);status.textContent=floor+'층에 도착했어요. 상품을 눌러 살펴보세요.';};
 if(effectOn&&mode==='shop')elevator.start({from:floor,to:next,commit});else commit();
}
$('#scene-prev').addEventListener('click',()=>{const floors=occupiedFloors(products);changeFloor(floors[floors.indexOf(floor)-1]);});
$('#scene-next').addEventListener('click',()=>{const floors=occupiedFloors(products);changeFloor(floors[floors.indexOf(floor)+1]);});
$('#store-floor').addEventListener('change',e=>changeFloor(Number(e.target.value)));

function refreshActors(){
 const previous=new Map(actors.map(a=>[a.c.id,a.workTime]));
 const away=characters.flatMap((_,i)=>{const event=eventAt(events,Date.now()+clockOffset,i);return event?.action==='lunch'&&event.phase==='active'?[i]:[];}),team=floorTeam(characters,floor,occupiedFloors(products),away);
 activeGuide=team.guide;const guide=characters[activeGuide];
 $('#floor-guide-image').hidden=!guide;if(guide)$('#floor-guide-image').src=portrait(guide.id);
 $('#floor-guide-name').textContent=guide?guide.name+(team.residents.length>1?' 외 '+(team.residents.length-1)+'명':''):'자유롭게 구경해요';
 const layer=$('#shop2d-characters');layer.replaceChildren();actors=[];
 characters.forEach((c,index)=>{
  if(!c.enabled||(c.id!=='bee'&&!team.residents.includes(index)))return;
  const node=el('button',undefined,'shop2d-character');node.type='button';node.dataset.character=c.id;node.setAttribute('aria-label',c.name+'의 안내 듣기');node.style.setProperty('--actor-size',characterSize[c.size]);
  const image=el('img');image.src=portrait(c.id);image.alt='';image.draggable=false;node.append(image,el('span',c.name,'shop2d-character-name'));layer.append(node);
  node.addEventListener('click',()=>{closeProduct();const lines=news.messages(c);say(c,c.greeting+' '+lines[Math.floor(elapsed/15000)%lines.length],7000);});actors.push({c,node,index,laneId:c.id==='bee'?'bee':['blueberry','peach','plum'][team.residents.indexOf(index)]||c.id,workTime:previous.get(c.id)||0});
 });
 host.dataset.characters='ready';conversation.reset(elapsed);lastSpeechKey='';$('#shop2d-speech').hidden=true;renderActors();
}
function productPicture(container,p,wall=false,caption=false){
 const illustrate=()=>{
  container.classList.remove('has-photo');container.replaceChildren();
  const source=produceImagePath(p.model),art=el('span',undefined,'produce-icon-wrap');
  if(source){
   const image=el('img',undefined,'produce-icon');image.src=source;image.alt='';image.draggable=false;image.decoding='async';
   image.addEventListener('error',()=>{art.innerHTML=produceSvg(p.model,wall);},{once:true});art.append(image);
  }else art.innerHTML=produceSvg(p.model,wall);
  container.append(art);if(caption)container.append(el('small','상품 안내 그림'));
 };
 if(!p.photo){illustrate();return;}
 const image=el('img');image.src='/uploads/'+encodeURIComponent(p.photo);image.alt=caption?p.name+' 대표 사진':'';image.draggable=false;image.decoding='async';
 image.addEventListener('error',illustrate,{once:true});container.classList.add('has-photo');container.append(image);
}
function renderRoom(){
 closeProduct();const shelf=$('#shop2d-products');shelf.replaceChildren();
 for(const p of floorProducts(products,floor)){
  const slot=shopSlots[p.display_slot],button=el('button',undefined,'shop2d-product');button.type='button';button.dataset.productId=String(p.id);button.dataset.model=p.model;button.dataset.placement=slot.wall?'wall':'counter';
  button.style.left=slot.x+'px';button.style.top=slot.y+'px';button.style.width=slot.width+'px';button.classList.toggle('is-hanging',slot.wall);button.setAttribute('aria-label',p.name+' · '+money(p.price)+(p.stock===0?' · 품절':'')+' · 상품 보기');button.setAttribute('aria-pressed','false');
  const art=el('span',undefined,'shop2d-product-art');
  productPicture(art,p,slot.wall);
  const tag=el('span',undefined,'shop2d-product-tag');tag.append(el('strong',p.name),el('small',p.stock===0?'품절 · 상세보기':money(p.price)+'부터'));
  button.append(art,tag);button.addEventListener('click',()=>openProduct(p,button));shelf.append(button);
 }
 $('#shop2d-empty').hidden=products.length>0;updateFloorControls();refreshActors();
 status.textContent=products.length?'상품을 누르면 소개와 구매 안내가 열려요.':'진열된 상품이 없어요. 검색어나 분류를 바꿔주세요.';
}
function closeProduct(restore=false){
 selected=null;host.dataset.selected='';if(pop.open)pop.close();pop.hidden=true;$('#selection-tether').hidden=true;
 document.querySelectorAll('.shop2d-product[aria-pressed=true]').forEach(b=>b.setAttribute('aria-pressed','false'));
 if(restore&&opener?.isConnected)opener.focus({preventScroll:true});
}
function openProduct(p,button){
 closeProduct();selected=p.id;opener=button;host.dataset.selected=String(p.id);button.setAttribute('aria-pressed','true');$('#shop2d-speech').hidden=true;spokenUntil=0;
 const body=el('div',undefined,'product-bubble-body'),close=el('button','닫기 ×','popover-close');close.type='button';close.setAttribute('aria-label','상품 소개 닫기');close.addEventListener('click',()=>closeProduct(true));
 const heading=el('div',undefined,'product-bubble-guide'),guide=characters[activeGuide];if(guide){const image=el('img');image.src=portrait(guide.id);image.alt='';heading.append(image);}heading.append(el('span',floor+'층 · '+(guide?.name||'농장')+'의 안내'));
 const content=el('div',undefined,'product-bubble-content'),picture=el('div',undefined,'popover-picture'),info=el('div'),title=el('h2',p.name);title.id='selected-product-title';
 productPicture(picture,p,shopSlots[p.display_slot]?.wall,true);
 const details=el('p',(p.option||'옵션 확인')+' · '+money(p.price)+'부터'+(p.stock===0?' · 품절':'')),link=el('a','상세보기','button secondary');link.href='/products/'+p.id;info.append(title,details,link);content.append(picture,info);
 body.append(close,heading,el('p',p.intro||'사진과 옵션을 확인하고 상품을 골라주세요.','product-bubble-speech'),content,productCartControls(p,cart));pop.replaceChildren(body);pop.setAttribute('aria-labelledby',title.id);pop.hidden=false;pop.show();positionPopup();close.focus({preventScroll:true});
}
function positionPopup(){
 if(!selected||!pop.open||!opener)return;const r=opener.getBoundingClientRect(),anchor={x:r.left+r.width/2,y:r.top+r.height*.38},toolbar=$('.farm-sidebar').getBoundingClientRect(),dock=$('.farm-bottom-bar').getBoundingClientRect();
 const bounds={left:10,right:innerWidth-10,top:toolbar.bottom+5,bottom:dock.top-8};pop.querySelector('.product-bubble-body').style.maxHeight=Math.max(140,bounds.bottom-bounds.top)+'px';
 const placed=placeProductBubble(anchor,pop.getBoundingClientRect(),bounds,[]);pop.style.left=placed.left+'px';pop.style.top=placed.top+'px';
 const tether=$('#selection-tether'),{x,y,side}=placed.tail,horizontal=side==='top'||side==='bottom';tether.hidden=false;tether.setAttribute('viewBox','0 0 '+innerWidth+' '+innerHeight);tether.querySelector('polygon').setAttribute('points',`${x-(horizontal?12:0)},${y-(horizontal?0:12)} ${anchor.x},${anchor.y} ${x+(horizontal?12:0)},${y+(horizontal?0:12)}`);
}
pop.addEventListener('cancel',e=>{e.preventDefault();closeProduct(true);});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&selected){e.preventDefault();closeProduct(true);}});
document.addEventListener('pointerdown',e=>{if(selected&&!pop.contains(e.target)&&!e.target.closest('.shop2d-product'))closeProduct();});
document.addEventListener('farm:board-open',()=>closeProduct());document.querySelectorAll('[data-open-cart],[data-farm-dialog]').forEach(button=>button.addEventListener('click',()=>closeProduct()));

function syncPanorama(){
 const r=world.getBoundingClientRect(),area=stage.getBoundingClientRect();
 if(!r.width||!r.height)return;
 const bounds=panoramaBounds({left:r.left-area.left,top:r.top-area.top,width:r.width,height:r.height});
 for(const key of ['left','top','width','height'])backdrop.style[key]=bounds[key]+'px';
}
function sizeRoom(center=false){
 if(mode!=='shop'||!viewport.clientWidth)return;
 const oldWidth=frame.offsetWidth,ratio=(viewport.scrollLeft+viewport.clientWidth/2)/(oldWidth||1),dims=roomDimensions(viewport.clientWidth,viewport.clientHeight,zoom);scale=dims.scale;
 frame.style.width=dims.width+'px';frame.style.height=dims.height+'px';world.style.transform='scale('+scale+')';frame.style.marginTop=Math.max(0,(viewport.clientHeight-dims.height)/2)+'px';
 const shown=floorProducts(products,floor),focus=center&&shown.length>0&&shown.length<=2?shown.reduce((sum,p)=>sum+shopSlots[p.display_slot].x,0)/shown.length/1536:.5;
 viewport.scrollLeft=(center?focus:ratio)*dims.width-viewport.clientWidth/2;viewport.scrollTop=0;
 stage.classList.toggle('shop2d-pannable',dims.width>viewport.clientWidth+5);syncPanorama();positionPopup();
}
function setZoom(value){zoom=Math.max(1,Math.min(1.8,value));sizeRoom();}
$('#zoom-in').addEventListener('click',()=>setZoom(zoom+.2));$('#zoom-out').addEventListener('click',()=>setZoom(zoom-.2));
$('#reset-view').addEventListener('click',()=>{zoom=1;sizeRoom(true);});
$('#turn-left').addEventListener('click',()=>viewport.scrollBy({left:-viewport.clientWidth*.65,behavior:motion.matches?'instant':'smooth'}));$('#turn-right').addEventListener('click',()=>viewport.scrollBy({left:viewport.clientWidth*.65,behavior:motion.matches?'instant':'smooth'}));
document.querySelectorAll('[data-store-view]').forEach(button=>button.addEventListener('click',()=>{const which=button.dataset.storeView;zoom=which==='all'?1:1.35;sizeRoom(true);viewport.scrollTop=which==='wall'?0:frame.offsetHeight*.35;document.querySelectorAll('[data-store-view]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));}));
viewport.addEventListener('keydown',e=>{if(e.target!==viewport)return;if(e.key==='Home'){e.preventDefault();zoom=1;sizeRoom(true);}else if(e.key==='+'){e.preventDefault();setZoom(zoom+.2);}else if(e.key==='-'){e.preventDefault();setZoom(zoom-.2);}});
let drag=null;
viewport.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'||e.target.closest('button,a'))return;drag={x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};viewport.setPointerCapture(e.pointerId);});
viewport.addEventListener('pointermove',e=>{if(!drag)return;viewport.scrollLeft=drag.left+drag.x-e.clientX;viewport.scrollTop=drag.top+drag.y-e.clientY;});
for(const event of ['pointerup','pointercancel','lostpointercapture'])viewport.addEventListener(event,()=>{drag=null;});
viewport.addEventListener('scroll',()=>{syncPanorama();positionPopup();placeSpeech();},{passive:true});
document.addEventListener('farm:layout',()=>requestAnimationFrame(()=>sizeRoom()));new ResizeObserver(()=>sizeRoom()).observe(viewport);

let speechActor=null;
function say(c,text,duration=4500){if(selected||mode!=='shop'||!c.announcements)return;speechActor=c.id;spokenUntil=elapsed+duration;const speech=$('#shop2d-speech');speech.querySelector('strong').textContent=c.name;speech.querySelector('span').textContent=text;speech.hidden=false;placeSpeech();}
function placeSpeech(){
 const actor=actors.find(a=>a.c.id===speechActor),speech=$('#shop2d-speech');if(!actor||speech.hidden)return;
 const r=actor.node.getBoundingClientRect(),outer=host.getBoundingClientRect(),h=speech.offsetHeight;
 speech.style.left=Math.max(10,Math.min(outer.width-speech.offsetWidth-10,r.left-outer.left+r.width/2-speech.offsetWidth/2))+'px';
 speech.style.top=Math.max(viewport.offsetTop+10,r.top-outer.top-h-8)+'px';
}
function renderActors(){
 for(const actor of actors){const p=actorPosition(actor.laneId,actor.workTime);actor.node.style.left=p.x+'px';actor.node.style.top=p.y+'px';actor.node.style.setProperty('--lift',-p.lift+'px');actor.node.classList.toggle('is-walking',p.walking&&actor.c.moving&&!paused&&!motion.matches);actor.position=p;}
 placeSpeech();
}
function updateMotion(){host.dataset.motionState=paused?'paused':motion.matches?'reduced-motion':'running';const button=$('#npc-pause');button.textContent=paused?'친구 움직이기':'친구 멈추기';button.setAttribute('aria-pressed',String(!paused));button.setAttribute('aria-label',paused?'캐릭터 움직임 켜기':'캐릭터 움직임 멈추기');renderActors();}
$('#npc-pause').addEventListener('click',()=>{paused=!paused;updateMotion();});motion.addEventListener('change',()=>{syncEffect();updateMotion();});
function tick(now){
 animation=0;if(document.hidden||mode!=='shop')return;
 if(!lastTick)lastTick=now;const delta=Math.min(80,now-lastTick);if(delta>=45){elapsed+=delta;lastTick=now;for(const actor of actors)if(actor.c.moving&&!paused&&!motion.matches)actor.workTime+=delta;renderActors();
  const blocked=!!selected||document.querySelector('dialog[open]')||paused;
  const line=conversation.update({time:elapsed,blocked,actors:actors.map(a=>({...a.c,visible:true,x:a.position.x/150,z:0}))});
  if(line&&elapsed>=spokenUntil&&lastSpeechKey!==line.speaker+line.text){const actor=actors.find(a=>a.c.id===line.speaker);if(actor){say(actor.c,line.text,3400);lastSpeechKey=line.speaker+line.text;}}
  if(!blocked&&!line&&elapsed>nextNewsAt&&elapsed>spokenUntil){const speakers=actors.filter(a=>a.c.announcements),actor=speakers[Math.floor(elapsed/30000)%speakers.length];if(actor){const event=eventAt(events,Date.now()+clockOffset,actor.index),lines=news.messages(actor.c);say(actor.c,event?.phase==='active'&&event.speech?event.speech:lines[Math.floor(elapsed/30000)%lines.length],6500);}nextNewsAt=elapsed+30000;}
  if(elapsed>spokenUntil)$('#shop2d-speech').hidden=true;
 }
 animation=requestAnimationFrame(tick);
}
function run(){cancelAnimationFrame(animation);lastTick=0;if(!document.hidden&&mode==='shop')animation=requestAnimationFrame(tick);}
function applySeason(){const season=['spring','summer','autumn','winter'].includes(document.documentElement.dataset.season)?document.documentElement.dataset.season:'autumn';const path='/assets/images/shop-panorama-v2/shop-'+season+'.webp';if(backdrop.getAttribute('src')!==path)backdrop.src=path;host.dataset.season=season;stage.style.setProperty('--shop-art','url("'+path+'")');}
document.addEventListener('farm:season',applySeason);
backdrop.addEventListener('load',syncPanorama);
backdrop.addEventListener('error',()=>{setMode('list');status.textContent='매장 그림을 불러오지 못했어요. 상품목록에서 계속 이용해주세요.';});
function setMode(next,push=false){
 elevator.cancel();closeProduct();mode=next==='list'?'list':'shop';
 // Keep the established catalog view token for old bookmarks and shared HUD CSS.
 stage.dataset.view=mode==='shop'?'3d':'list';stage.dataset.renderer='2d';host.hidden=mode!=='shop';list.hidden=mode==='shop';
 $('#mode-3d').setAttribute('aria-pressed',String(mode==='shop'));$('#mode-list').setAttribute('aria-pressed',String(mode==='list'));
 if(mode==='shop'){sizeRoom(true);run();}else cancelAnimationFrame(animation);if(push)saveLocation(true);
}
$('#mode-3d').disabled=false;$('#mode-3d').addEventListener('click',()=>setMode('shop',true));$('#mode-list').addEventListener('click',()=>setMode('list',true));
function readCatalog(refresh=false){
 elevator.cancel();products=readProducts();characters=characterSettings(data().characters);news.settings(characters);floor=resolveFloor(products,new URL(location.href).searchParams.get('page')||1);renderRoom();setMode(new URL(location.href).searchParams.get('view')==='list'?'list':'shop');if(refresh)status.textContent='관리자가 저장한 최신 상품과 재고를 반영했어요.';
}
document.addEventListener('farm:category',()=>readCatalog());document.addEventListener('farm:catalog-refresh',()=>readCatalog(true));
$('#catalog-search').addEventListener('submit',()=>elevator.cancel());document.addEventListener('click',e=>{if(e.target.closest('[data-category],[data-category-reset]'))elevator.cancel();});
async function refreshNews(){if(document.hidden)return;try{const response=await fetch('/scene-events',{cache:'no-store'});if(response.ok){const latest=await response.json();events=latest.events;clockOffset=latest.now-Date.now();characters=characterSettings(latest.characters);news.settings(characters);refreshActors();}await news.refresh();}catch{}}
let newsTimer=setInterval(refreshNews,60000);
document.addEventListener('visibilitychange',()=>{if(document.hidden){elevator.finish();cancelAnimationFrame(animation);}else{refreshNews();run();}});

const arrival=$('#farm-arrival');let arrivalTimer;
function finishArrival(){clearTimeout(arrivalTimer);arrival.close();arrival.classList.remove('is-entering');stage.classList.remove('is-arriving');viewport.focus({preventScroll:true});}
function beginArrival(){if(!arrival.open||arrival.classList.contains('is-entering'))return;clearTimeout(arrivalTimer);arrival.dataset.motion=motion.matches?'gentle':'full';arrival.classList.add('is-entering');$('#arrival-enter').disabled=true;$('#arrival-skip').focus({preventScroll:true});arrivalTimer=setTimeout(finishArrival,motion.matches?900:3250);}
function showArrival(){document.querySelectorAll('.farm-dialog[open]').forEach(d=>d.close());closeProduct();setMode('shop');arrival.classList.remove('is-entering');stage.classList.add('is-arriving');$('#arrival-enter').disabled=false;arrival.showModal();$('#arrival-enter').focus({preventScroll:true});clearTimeout(arrivalTimer);arrivalTimer=setTimeout(beginArrival,1800);}
$('#arrival-enter').addEventListener('click',beginArrival);$('#arrival-skip').addEventListener('click',finishArrival);arrival.addEventListener('cancel',e=>{e.preventDefault();finishArrival();});$('#replay-arrival').hidden=false;$('#replay-arrival').addEventListener('click',showArrival);document.querySelectorAll('[data-replay-arrival]').forEach(b=>b.addEventListener('click',showArrival));
window.addEventListener('pagehide',()=>{elevator.cancel();clearInterval(newsTimer);clearTimeout(arrivalTimer);cancelAnimationFrame(animation);if(arrival.open)finishArrival();});window.addEventListener('pageshow',e=>{if(e.persisted){clearInterval(newsTimer);newsTimer=setInterval(refreshNews,60000);refreshNews();run();}});
syncEffect();applySeason();renderRoom();updateMotion();setMode(new URL(location.href).searchParams.get('view')==='list'?'list':'shop');news.refresh();
if(stage.dataset.arrival==='true')showArrival();
