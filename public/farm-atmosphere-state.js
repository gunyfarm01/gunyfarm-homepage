// Visual daylight schedule, not astronomical sunrise/sunset predictions.
// Every visitor sees the farm's Korean time, independently of their device zone.
const HOUR=3600000;
const daylight=[[7.5,17.5],[7,18],[6.5,18.5],[6,19],[5.5,19.5],[5,19.8],[5.5,19.7],[6,19.2],[6,18.5],[6.5,17.7],[7,17.3],[7.5,17.2]];
export function farmDaypart(now=Date.now()){
 const date=new Date(Number(now)+9*HOUR);
 if(!Number.isFinite(date.getTime()))throw new RangeError('Invalid farm time');
 const hour=date.getUTCHours()+date.getUTCMinutes()/60,[morning,evening]=daylight[date.getUTCMonth()];
 const phase=hour<morning-.5||hour>=evening+.5?'night':hour<morning+.5?'dawn':hour>=evening-.7?'dusk':'day';
 return {phase,label:{night:'밤',dawn:'아침',day:'낮',dusk:'노을'}[phase]};
}
export function farmAtmosphere(weather,now=Date.now()){
 const w=weather||{},time=farmDaypart(now),stamp=Date.parse(w.observedAt||w.forecastAt||w.updatedAt);
 const fresh=w.status==='ready'&&Number.isFinite(w.temperature)&&Number.isFinite(stamp)&&stamp<=now+5*60000&&now-stamp<=(w.provider==='kma'?2:3)*HOUR;
 let precipitation='none',sky='unknown',wind='calm',thunder=false;
 if(fresh){
  const condition=String(w.condition||'');
  thunder=/뇌우|천둥|번개|thunder/i.test(condition);
  if(/우박|hail/i.test(condition))precipitation='hail';
  else if(/진눈깨비|비와\s*눈|빗방울과\s*눈|sleet/i.test(condition))precipitation='sleet';
  else if(/눈|snow/i.test(condition))precipitation='snow';
  else if(/비|빗방울|소나기|뇌우|rain|thunder/i.test(condition))precipitation='rain';
  // RN1 is the past hour's total. Do not make it rain after PTY says rain stopped.
  sky=/안개|fog/i.test(condition)?'fog':/흐림|구름|cloud/i.test(condition)?'cloudy':/맑음|clear|fair/i.test(condition)?'clear':'unknown';
  if(Number.isFinite(w.wind)&&w.wind>=3)wind=w.wind>=7?'strong':'breeze';
 }
 const precipitationLabel={rain:thunder?'뇌우':'비',snow:'눈',sleet:'비와 눈',hail:'우박',none:''}[precipitation];
 const weatherLabel=fresh?(precipitationLabel||(sky==='cloudy'?'구름':sky==='fog'?'안개':sky==='clear'?'맑음':'강수 없음')):'날씨 확인 중';
 const label='농장의 '+time.label+' · '+weatherLabel+(wind!=='calm'?' · 바람':'')+(fresh&&w.stale?' · 이전 자료':'');
 const exposure={night:.26,dawn:.76,day:1,dusk:.68}[time.phase]*(precipitation!=='none'?.78:sky==='cloudy'?.84:sky==='fog'?.9:1);
 return {...time,precipitation,sky,wind,thunder,fresh,label,exposure,backdropExposure:time.phase==='night'?.48:time.phase==='dusk'?.78:.95,stale:fresh&&!!w.stale};
}
