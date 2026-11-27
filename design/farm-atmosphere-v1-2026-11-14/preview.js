import {createFarmAtmosphere} from '/assets/farm-atmosphere.js';
const stage=document.querySelector('#scene-stage'),backdrop=document.querySelector('#shop2d-backdrop');
const cases={snow:['winter','2026-12-14T03:00:00Z','눈',0],rain:['autumn','2026-11-14T14:00:00Z','비',0],wind:['spring','2026-04-14T09:30:00Z','강수 없음',8],clear:['summer','2026-07-14T03:00:00Z','맑음',0],offline:['autumn','2026-11-14T14:00:00Z',null,0]};
let time=Date.parse(cases.snow[1]);
const atmosphere=createFarmAtmosphere({stage,backdrop,now:()=>time});
function setCase(key){const [season,stamp,condition,wind]=cases[key];time=Date.parse(stamp);document.documentElement.dataset.season=season;backdrop.src='/assets/images/shop2d-v1/shop-'+season+'.png';atmosphere.setWeather(condition?{status:'ready',provider:'kma',temperature:condition==='눈'?-2:15,condition,wind,observedAt:stamp}:{status:'unavailable'});document.querySelectorAll('[data-case]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.case===key)));}
document.querySelectorAll('[data-case]').forEach(b=>b.addEventListener('click',()=>setCase(b.dataset.case)));
new ResizeObserver(()=>{stage.style.transform='scale('+document.querySelector('#preview').clientWidth/1536+')';}).observe(document.querySelector('#preview'));setCase('snow');
