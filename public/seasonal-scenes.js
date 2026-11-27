import {seasonAt} from './farm-seasons.js';
const root=document.documentElement,serverTime=Number(root.dataset.seasonNow)||Date.now(),started=performance.now();
let timer;
function refreshSeason(){
 if(document.hidden)return;
 const season=seasonAt(serverTime+performance.now()-started),changed=root.dataset.seasonMonth!==String(season.month);
 root.dataset.season=season.id;root.dataset.seasonMonth=String(season.month);
 document.querySelectorAll('[data-season-label]').forEach(el=>{el.textContent=season.label;});
 for(const img of document.querySelectorAll('[data-season-delivery]'))if(img.getAttribute('src')!==season.deliveryImage)img.src=season.deliveryImage;
 for(const img of document.querySelectorAll('[data-season-gate]'))if(img.getAttribute('src')!==season.gateImage)img.src=season.gateImage;
 if(changed)document.dispatchEvent(new CustomEvent('farm:season',{detail:season}));
}
refreshSeason();timer=setInterval(refreshSeason,60000);
document.addEventListener('visibilitychange',refreshSeason);
addEventListener('pagehide',()=>clearInterval(timer));
addEventListener('pageshow',event=>{if(event.persisted){clearInterval(timer);timer=setInterval(refreshSeason,60000);refreshSeason();}});
