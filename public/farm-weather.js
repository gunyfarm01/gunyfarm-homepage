const timeText=value=>Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(value)):'';
const metric=(value,unit)=>Number.isFinite(value)?`${value}${unit}`:'—';

export function weatherCardState(weather){
 const w=weather||{},ready=w.status==='ready'&&Number.isFinite(w.temperature),kma=w.provider==='kma';
 const time=timeText(w.observedAt||w.forecastAt||w.updatedAt);
 const unavailable=w.status==='unavailable'?'날씨 연결을 잠시 확인하고 있어요.':w.status==='key_required'||w.status==='unconfigured'?'날씨 안내를 준비하고 있어요.':'날씨를 확인하고 있어요.';
 return {
  ready,location:w.location||'',temperature:ready?metric(w.temperature,'°'):'—',
  caption:ready?`${w.condition||'날씨 정보'}${w.stale?' · 이전 자료':''}`:unavailable,
  condition:ready?w.condition||'날씨 정보':unavailable,
  humidity:ready?metric(w.humidity,'%'):'—',wind:ready?metric(w.wind,'m/s'):'—',rainfall:ready?metric(w.rainfall,'mm'):'—',
  rainfallLabel:kma?'1시간 강수량':'1시간 예상 강수량',
  observation:ready?`${kma?'관측':'예보'} 기준 ${time||'확인 중'}${w.stale?' · 최신 자료 갱신 대기':''}`:unavailable,
  source:kma?'기상청 · 초단기실황':'MET Norway · 현재 시각 예보',
  sourceUrl:kma?'https://apihub.kma.go.kr/apiList.do?seqApi=10':'https://www.met.no/en',
  licence:!kma&&ready,
  note:ready?(kma?'지역 대표 관측값으로 농장 현장 상태와 차이가 날 수 있어요.':'현재 시각의 예보로, 농장 현장 관측값과 다를 수 있어요.'):'연결되면 기온·습도·바람을 이곳에서 확인할 수 있어요.'
 };
}

export function renderFarmWeather(weather){
 document.dispatchEvent(new CustomEvent('farm:weather',{detail:weather}));
 const card=document.querySelector('.farm-weather-card');if(!card)return;
 const state=weatherCardState(weather),put=(selector,text)=>{const node=document.querySelector(selector);if(node)node.textContent=text;};
 if(state.location){put('[data-weather-location]',state.location);put('[data-weather-detail-location]',state.location);document.querySelector('[data-weather-location]').title=state.location;}
 put('[data-weather-temperature]',state.temperature);put('[data-weather-detail-temperature]',state.ready?state.temperature+'C':'—');
 put('[data-weather-caption]',state.caption);put('[data-weather-condition]',state.condition);
 put('[data-weather-humidity]',state.humidity);put('[data-weather-wind]',state.wind);put('[data-weather-rainfall]',state.rainfall);
 put('[data-weather-rainfall-label]',state.rainfallLabel);
 put('[data-weather-observation]',state.observation);put('[data-weather-note]',state.note);
 card.dataset.weatherState=state.ready?'ready':'pending';
 const source=document.querySelector('[data-weather-source]');if(source){
  source.replaceChildren();
  if(state.ready){
   const link=document.createElement('a');link.href=state.sourceUrl;link.textContent=state.source;link.target='_blank';link.rel='noopener noreferrer';source.append(link);
   if(state.licence){const licence=document.createElement('a');licence.href='https://creativecommons.org/licenses/by/4.0/';licence.textContent='CC BY 4.0';licence.target='_blank';licence.rel='noopener noreferrer';source.append(' · ',licence);}
  }
 }
}
