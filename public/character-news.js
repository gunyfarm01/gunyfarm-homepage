import {characterRoles} from './character-settings.js';
import {renderFarmWeather} from './farm-weather.js';

const koreanTime=value=>new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(value));
export function roleMessages(character,insights){
 const messages=[...(insights?.messages?.[character.role]||[])];
 if(character.role==='weather'){
  const weather=insights?.weather;
  if(weather?.status==='ready')messages.unshift(`${weather.location} ${koreanTime(weather.observedAt||weather.forecastAt)} ${weather.provider==='kma'?'실황':'예보'}: ${weather.condition}, ${weather.temperature}℃. ${weather.stale?'이전 자료 기준이에요. ':''}(${weather.source})`);
  else messages.unshift(weather?.status==='key_required'?'기상청 날씨 연결을 준비하고 있어요.':weather?.status==='unconfigured'?'날씨 기준 지역을 준비하고 있어요.':weather?.status==='unavailable'?'지금은 날씨 자료를 가져오지 못했어요. 잠시 후 다시 확인할게요.':'지역 날씨 자료를 확인하고 있어요.');
 }
 if(character.message)messages.push(character.message);
 return messages.length?messages:['새로운 농장 소식을 준비하고 있어요.'];
}

export function createCharacterNews(initialCharacters,initialInsights,onChange,portrait=id=>'/assets/models/characters/v1/'+id+'.webp'){
 let characters=initialCharacters,insights=initialInsights,busy=false;
 const cards=document.querySelector('#character-news-cards'),updated=document.querySelector('#character-news-updated');
 function render(){
  renderFarmWeather(insights?.weather);
  if(!cards)return;
  cards.replaceChildren();
  for(const character of [...characters].sort((a,b)=>(b.role==='owner')-(a.role==='owner'))){
   if(!character.enabled||!character.announcements)continue;
   const card=document.createElement('section');card.className='character-news-card';card.dataset.character=character.id;
   const heading=document.createElement('div');heading.className='character-news-heading';
   const picture=document.createElement('img');picture.src=portrait(character.id);picture.alt='';picture.width=picture.height=64;
   const title=document.createElement('div'),name=document.createElement('h3'),role=document.createElement('small');name.textContent=character.name;role.textContent=characterRoles[character.role];title.append(name,role);heading.append(picture,title);card.append(heading);
   for(const text of roleMessages(character,insights)){const p=document.createElement('p');p.textContent=text;card.append(p);}
   if(character.role==='weather'&&insights?.weather?.status==='ready'){
    const w=insights.weather,p=document.createElement('p'),time=document.createElement('time'),details=[];
    if(Number.isFinite(w.humidity))details.push(`습도 ${Math.round(w.humidity)}%`);if(Number.isFinite(w.wind))details.push(`바람 ${w.wind}m/s`);if(Number.isFinite(w.rainfall))details.push(`1시간 강수량 ${w.rainfall}mm`);
    p.textContent=details.join(' · ');time.dateTime=w.updatedAt;time.textContent=(w.provider==='kma'?'관측 기준 ':'기상자료 발표 ')+koreanTime(w.updatedAt);card.append(p,time);
   }
   if(character.role!=='weather'){
    const link=document.createElement('a');link.href={owner:'/about',produce:'/?catalog=registered',delivery:insights?.links?.delivery==='/orders'?'/orders':'/login'}[character.role];link.textContent={owner:'농장 소개 자세히 보기 →',produce:'등록 상품 둘러보기 →',delivery:'내 주문 확인하기 →'}[character.role];card.append(link);
   }
   cards.append(card);
  }
  if(!cards.children.length)cards.textContent='지금은 친구들이 쉬고 있어요. 잠시 후 다시 들러주세요.';
  updated.textContent=insights?.updatedAt?'매장 정보 확인 '+koreanTime(insights.updatedAt):'매장 소식을 확인하고 있어요.';
  const credit=document.querySelector('#weather-credit'),weather=insights?.weather;credit.replaceChildren();
  credit.hidden=weather?.status!=='ready'||!characters.some(c=>c.enabled&&c.announcements&&c.role==='weather');
  if(!credit.hidden){
   const link=document.createElement('a');link.target='_blank';link.rel='noopener';
   link.href=weather.provider==='kma'?'https://apihub.kma.go.kr/apiList.do?seqApi=10':'https://www.met.no/en';link.textContent=weather.provider==='kma'?'기상청 · 초단기실황':'MET Norway';credit.append('날씨 자료: ',link);
   if(weather.provider!=='kma'){const licence=document.createElement('a');licence.href='https://creativecommons.org/licenses/by/4.0/';licence.textContent='CC BY 4.0';licence.target='_blank';licence.rel='noopener';credit.append(' · ',licence);}
   credit.append(document.createElement('br'),weather.provider==='kma'?'지역 대표 관측값으로 농장 현장 상태와 차이가 날 수 있습니다.':'현재 시각의 예보이며, 현장 관측값과 다를 수 있습니다.');
  }
 }
 async function refresh(){
  if(busy||document.hidden)return;busy=true;
  try{const response=await fetch('/scene-insights',{cache:'no-store'});if(!response.ok)throw Error('Unavailable');insights=await response.json();render();onChange();}
  catch{insights={...insights,weather:{status:'unavailable'}};render();updated.textContent+=' · 새 소식을 확인하지 못했어요';onChange();}
  finally{busy=false;}
 }
 render();
 document.querySelectorAll('[data-farm-dialog="farm-news"],[data-farm-dialog="farm-weather"]').forEach(link=>link.addEventListener('click',refresh));
 return {refresh,settings(value){characters=value;render();},messages(character){return roleMessages(character,insights);}};
}
