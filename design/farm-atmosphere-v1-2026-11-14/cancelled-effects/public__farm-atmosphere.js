import {farmAtmosphere} from './farm-atmosphere-state.js';

const NS='http://www.w3.org/2000/svg';
const svgNode=(tag,attributes={})=>{const node=document.createElementNS(NS,tag);for(const [key,value]of Object.entries(attributes))node.setAttribute(key,String(value));return node;};
// Continuous outside silhouettes avoid visible seams where seasonal foliage crosses
// the glass. The central wall and counters stay clear; the sill fades into warm light.
const panes=[
 'M0 0H511Q436 33 409 119L407 450H0Z',
 'M1025 0H1536V450H1129L1127 119Q1100 33 1025 0Z',
 'M450 93Q485 20 619 19H915Q1049 20 1086 93H835V49H701V93Z'
];
function makeScene(backdrop){
 const scene=svgNode('svg',{viewBox:'0 0 1536 1024','aria-hidden':'true',focusable:'false',class:'farm-atmosphere'}),defs=svgNode('defs'),clip=svgNode('clipPath',{id:'farm-window-glass'});
 for(const d of panes)clip.append(svgNode('path',{d}));defs.append(clip);
 const fade=svgNode('linearGradient',{id:'farm-window-fade',x1:0,y1:0,x2:0,y2:1});fade.append(svgNode('stop',{offset:0,'stop-color':'white'}),svgNode('stop',{offset:.76,'stop-color':'white'}),svgNode('stop',{offset:1,'stop-color':'black'}));defs.append(fade);
 const mask=svgNode('mask',{id:'farm-window-light'});mask.append(svgNode('rect',{width:1536,height:450,fill:'url(#farm-window-fade)'}));defs.append(mask);
 const glow=svgNode('radialGradient',{id:'farm-lantern-glow'});glow.append(svgNode('stop',{offset:0,'stop-color':'#ffe5a0','stop-opacity':.75}),svgNode('stop',{offset:1,'stop-color':'#ffcb69','stop-opacity':0}));defs.append(glow);scene.append(defs);
 const outside=svgNode('g',{'clip-path':'url(#farm-window-glass)',mask:'url(#farm-window-light)'}),image=svgNode('image',{href:backdrop.getAttribute('src'),width:1536,height:1024,class:'farm-outside-image'});
 outside.append(image,svgNode('rect',{width:1536,height:480,class:'farm-sky-tint'}));
 const moon=svgNode('g',{class:'farm-moon'});moon.append(svgNode('circle',{cx:215,cy:180,r:26,fill:'#fff2c9'}),svgNode('circle',{cx:225,cy:170,r:24,fill:'#283c63'}));outside.append(moon);
 const stars=svgNode('g',{class:'farm-stars',fill:'#fff7ce'});for(let i=0;i<25;i++)stars.append(svgNode('circle',{cx:35+(i*197)%1490,cy:25+(i*79)%175,r:i%3===0?2:1}));outside.append(stars);
 const rain=svgNode('g',{class:'farm-rain'});let drops='';for(let y=-170;y<690;y+=150)for(let x=-120;x<1650;x+=82){const offset=(Math.floor(x/82)%3)*25;drops+=`M${x} ${y+offset}l-14 48`;}
 rain.append(svgNode('path',{d:drops,fill:'none',stroke:'#d7edff','stroke-width':2,'stroke-linecap':'round'}));outside.append(rain);
 for(let layer=0;layer<2;layer++){
  const snow=svgNode('g',{class:'farm-snow farm-snow-'+layer});
  for(let i=0;i<100;i++)snow.append(svgNode('circle',{cx:(i*149+layer*47)%1720-90,cy:(i*83)%930-230,r:layer===0?3.3:1.7,fill:'#fffaf0',opacity:layer===0?.9:.65}));outside.append(snow);
 }
 const wind=svgNode('g',{class:'farm-wind'});
 for(let i=0;i<9;i++){
  const leaf=svgNode('g',{class:'farm-wind-piece',style:`--wind-delay:${-i*1.23}s;--wind-x:${95+(i*173)%1400}px;--wind-y:${90+(i*61)%310}px;--wind-duration:${8+i%3}s`});
  leaf.append(svgNode('path',{d:'M-52 1Q-25 -9 -6 0',fill:'none',stroke:'#f5edcf','stroke-width':1.6,opacity:.45}),svgNode('path',{d:'M0 0Q12 -15 24 -7Q19 8 0 0Z',class:'farm-wind-leaf'}));wind.append(leaf);
 }outside.append(wind);scene.append(outside);
 const lights=svgNode('g',{class:'farm-warm-lights'});for(const x of [443,1092])lights.append(svgNode('ellipse',{cx:x,cy:210,rx:75,ry:105,fill:'url(#farm-lantern-glow)'}));scene.append(lights);
 return {scene,image};
}
function weatherIcon(state){
 const icon=svgNode('svg',{viewBox:'0 0 40 40','aria-hidden':'true'});
 if(state.phase==='night')icon.append(svgNode('path',{d:'M24 4A13 13 0 1 0 36 23A13 13 0 0 1 24 4',fill:'#f5d98e'}));
 else icon.append(svgNode('circle',{cx:20,cy:16,r:10,fill:'#efbc55'}));
 if(state.precipitation!=='none'||state.sky==='cloudy'||!state.fresh)icon.append(svgNode('path',{d:'M9 26A6 6 0 0 1 10 14A9 9 0 0 1 27 14A6 6 0 1 1 29 26Z',fill:'#d2e0df',stroke:'#99afb5','stroke-width':1}));
 if(['rain','sleet'].includes(state.precipitation))icon.append(svgNode('path',{d:'M12 29l-2 5m11-5-2 5m11-5-2 5',stroke:'#80b8d1','stroke-width':2.6,'stroke-linecap':'round'}));
 if(['snow','sleet'].includes(state.precipitation))for(const x of [12,21,30])icon.append(svgNode('circle',{cx:x,cy:35,r:2,fill:'#f5fbff'}));
 return icon;
}
export function createFarmAtmosphere({stage,world,backdrop,now=Date.now}){
 const {scene,image}=makeScene(backdrop);backdrop.after(scene);
 let weather=null,timer,lastIcon='',lastImage='';
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 function render(){
  if(document.hidden)return;
  const stamp=now(),state=farmAtmosphere(weather,stamp),date=new Date(stamp);
  for(const [name,value]of Object.entries({daypart:state.phase,precipitation:state.precipitation,sky:state.sky,wind:state.wind,weatherFresh:String(state.fresh)}))stage.dataset[name]=value;
  scene.style.setProperty('--outside-exposure',state.exposure);stage.style.setProperty('--outside-backdrop-exposure',state.backdropExposure);
  const source=backdrop.getAttribute('src');if(source!==lastImage){image.setAttribute('href',source);lastImage=source;}
  const dateNode=document.querySelector('#farm-date'),clockNode=document.querySelector('#farm-clock');
  if(dateNode){dateNode.textContent=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',weekday:'short'}).format(date);dateNode.dateTime=date.toISOString();}
  if(clockNode){clockNode.textContent=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:true}).format(date);clockNode.dateTime=date.toISOString();}
  document.querySelectorAll('[data-atmosphere-summary]').forEach(node=>node.textContent=state.label);
  document.querySelectorAll('[data-atmosphere-description]').forEach(node=>node.textContent=state.fresh?'농장 날씨와 한국 시간에 맞춰 창밖 풍경이 함께 바뀌어요.':'날씨 자료를 기다리는 동안 한국 시간에 맞춰 창밖의 빛을 보여드려요.');
  const iconKey=state.phase+state.precipitation+state.sky+state.fresh;
  if(iconKey!==lastIcon){document.querySelectorAll('[data-atmosphere-symbol]').forEach(node=>node.replaceChildren(weatherIcon(state)));lastIcon=iconKey;}
  stage.dataset.atmosphereMotion=document.hidden||motion.matches?'paused':'running';
 }
 function receive(event){weather=event.detail;render();}
 const refresh=()=>render();
 document.addEventListener('farm:weather',receive);document.addEventListener('farm:season',refresh);backdrop.addEventListener('load',refresh);
 function visibility(){stage.dataset.atmosphereMotion=document.hidden||motion.matches?'paused':'running';if(!document.hidden)render();}
 document.addEventListener('visibilitychange',visibility);motion.addEventListener('change',visibility);
 function start(){clearInterval(timer);timer=setInterval(render,30000);render();}
 const stop=()=>{clearInterval(timer);stage.dataset.atmosphereMotion='paused';};
 window.addEventListener('pagehide',stop);window.addEventListener('pageshow',event=>{if(event.persisted)start();});start();
 return {refresh,setWeather(value){weather=value;render();}};
}
