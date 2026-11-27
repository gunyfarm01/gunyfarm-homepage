import {farmAtmosphere} from './farm-atmosphere-state.js';
import {weatherIcon} from './farm-weather-symbol.js';
export function createFarmWeatherCard({now=Date.now}={}){
 let weather=null,timer,lastIcon='';
 function render(){
  if(document.hidden)return;
  const stamp=now(),state=farmAtmosphere(weather,stamp),date=new Date(stamp);
  const card=document.querySelector('.farm-weather-card');if(card)card.dataset.daypart=state.phase;
  const dateNode=document.querySelector('#farm-date'),clockNode=document.querySelector('#farm-clock');
  if(dateNode){dateNode.textContent=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',weekday:'short'}).format(date);dateNode.dateTime=date.toISOString();}
  if(clockNode){clockNode.textContent=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:true}).format(date);clockNode.dateTime=date.toISOString();}
  document.querySelectorAll('[data-weather-detail-clock]').forEach(node=>{node.textContent=clockNode?.textContent||'';node.dateTime=date.toISOString();});
  document.querySelectorAll('[data-weather-detail-date]').forEach(node=>node.textContent=dateNode?.textContent||'');
  const dialog=document.querySelector('#farm-weather');if(dialog)dialog.dataset.daypart=state.phase;
  document.querySelectorAll('[data-atmosphere-summary]').forEach(node=>node.textContent=state.label);
  document.querySelectorAll('[data-atmosphere-description]').forEach(node=>node.textContent=state.fresh?'농장 지역의 날씨와 한국 시간을 함께 안내해요.':'한국 시간을 안내하고 있어요. 농장 날씨는 연결을 확인하고 있어요.');
  const iconKey=state.phase+state.precipitation+state.sky+state.wind+state.thunder+state.fresh;
  if(iconKey!==lastIcon){document.querySelectorAll('[data-atmosphere-symbol]').forEach(node=>node.replaceChildren(weatherIcon(state)));lastIcon=iconKey;}
 }
 document.addEventListener('farm:weather',event=>{weather=event.detail;render();});
 document.addEventListener('visibilitychange',render);
 function start(){clearInterval(timer);timer=setInterval(render,30000);render();}
 window.addEventListener('pagehide',()=>clearInterval(timer));
 window.addEventListener('pageshow',event=>{if(event.persisted)start();});start();
}
