import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';

const MINUTE=60000,HOUR=60*MINUTE;
const source={source:'기상청',sourceUrl:'https://apihub.kma.go.kr/apiList.do?seqApi=10',kind:'초단기실황',provider:'kma'};
const error=(reason,details={})=>Object.assign(Error('KMA weather unavailable'),{reason,...details});
const safeCode=value=>/^\d{1,3}$/.test(String(value??''))?String(value).padStart(2,'0'):undefined;
const reasonForCode=code=>({'20':'access_denied','21':'key_suspended','30':'invalid_key','31':'key_expired','32':'ip_restricted','33':'authentication','22':'quota','03':'no_data','10':'request','11':'request','12':'service_unavailable'}[code]||'response');

// KMA API guide, 2026-06-23: Lambert projection, 5 km, one-based grid.
export function kmaGrid(latitude,longitude){
 if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||latitude<31||latitude>44||longitude<123||longitude>133)throw error('location');
 const rad=Math.PI/180,re=6371.00877/5,s1=30*rad,s2=60*rad;
 const sn=Math.log(Math.cos(s1)/Math.cos(s2))/Math.log(Math.tan(Math.PI/4+s2/2)/Math.tan(Math.PI/4+s1/2));
 const sf=Math.pow(Math.tan(Math.PI/4+s1/2),sn)*Math.cos(s1)/sn;
 const ro=re*sf/Math.pow(Math.tan(Math.PI/4+38*rad/2),sn),ra=re*sf/Math.pow(Math.tan(Math.PI/4+latitude*rad/2),sn),theta=(longitude-126)*rad*sn;
 const nx=Math.floor(ra*Math.sin(theta)+43+.5),ny=Math.floor(ro-ra*Math.cos(theta)+136+.5);
 if(nx<1||nx>149||ny<1||ny>253)throw error('location');return {nx,ny};
}

// The JSON endpoint takes HH00. Its hourly data is available after HH:10.
export function kmaBase(now){
 const date=new Date(now+9*HOUR-10*MINUTE);date.setUTCMinutes(0,0,0);
 const iso=date.toISOString();return {base_date:iso.slice(0,10).replaceAll('-',''),base_time:iso.slice(11,13)+'00'};
}
function observationTime(date,time){
 if(!/^\d{8}$/.test(String(date))||!/^\d{4}$/.test(String(time)))throw error('response');
 const iso=String(date).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3')+'T'+time.slice(0,2)+':'+time.slice(2)+':00+09:00';
 const stamp=Date.parse(iso);if(!Number.isFinite(stamp)||new Date(stamp+9*HOUR).toISOString().slice(0,16)!==iso.slice(0,16))throw error('response');return stamp;
}
export function summarizeKma(data,grid,base,now=Date.now()){
 const code=safeCode(data?.response?.header?.resultCode);if(code!=='00')throw error(reasonForCode(code),{apiCode:code});
 const raw=data.response?.body?.items?.item,items=Array.isArray(raw)?raw:raw?[raw]:[];
 const matching=items.filter(row=>String(row.baseDate)===base.base_date&&String(row.baseTime).padStart(4,'0')===base.base_time&&Number(row.nx)===grid.nx&&Number(row.ny)===grid.ny);
 const stamp=observationTime(base.base_date,base.base_time);if(stamp>now||now-stamp>2*HOUR)throw error('no_data');
 const values=Object.fromEntries(matching.map(row=>[row.category,row.obsrValue]));
 const number=(key,min,max)=>{const raw=values[key];if(raw===undefined||raw===null||String(raw).trim()==='')return null;const n=Number(raw);return Number.isFinite(n)&&n>=min&&n<=max?n:null;};
 const temperature=number('T1H',-90,65);if(temperature===null)throw error('no_data');
 const pty=number('PTY',0,7),conditions=['강수 없음','비','비와 눈','눈','소나기','빗방울','빗방울과 눈날림','눈날림'];
 return {status:'ready',...source,temperature,humidity:number('REH',0,100),wind:number('WSD',0,150),rainfall:number('RN1',0,2000),condition:Number.isInteger(pty)?conditions[pty]:'강수 정보 없음',observedAt:new Date(stamp).toISOString(),updatedAt:new Date(stamp).toISOString()};
}

export function createKmaWeatherService({dataDir,keyProvider=async()=>'',fetcher=fetch,now=Date.now}){
 const cache=new Map(),pending=new Map(),file=path.join(dataDir,'kma-weather-cache.json');
 let writeQueue=Promise.resolve();
 const loaded=fs.readFile(file,'utf8').then(text=>{const entry=JSON.parse(text);if(typeof entry.key==='string'&&Number.isFinite(entry.retryAt)&&entry.weather?.provider==='kma')cache.set(entry.key,entry);}).catch(()=>{});
 async function fetchObservation(grid,base,authKey){
  const url=new URL('https://apihub.kma.go.kr/api/typ02/openApi/VilageFcstInfoService_2.0/getUltraSrtNcst');
  url.search=new URLSearchParams({authKey,pageNo:'1',numOfRows:'100',dataType:'JSON',...base,nx:String(grid.nx),ny:String(grid.ny)});
  let response;try{response=await fetcher(url,{signal:AbortSignal.timeout(7000),redirect:'error',headers:{Accept:'application/json'}});}catch(e){throw error(e.name==='TimeoutError'||e.name==='AbortError'?'timeout':'connection');}
  const httpStatus=Number.isInteger(response.status)&&response.status>=100&&response.status<=599?response.status:undefined;
  let text;try{text=await response.text();}catch{throw error('connection',{httpStatus});}
  if(text.length>256000)throw error('response',{httpStatus});
  let data;try{data=JSON.parse(text);}catch{}
  const apiCode=safeCode(data?.response?.header?.resultCode??text.match(/<(?:returnReasonCode|resultCode)>\s*(\d{1,3})\s*<\//)?.[1]);
  // API Hub also returns {result:{status:401,message:...}}, outside the forecast schema.
  // Only fixed categories and numeric codes leave this function; never echo provider text or URLs.
  const hubStatus=Number(data?.result?.status);
  if(!response.ok||hubStatus>=400){
   const status=hubStatus>=400&&hubStatus<=599?hubStatus:response.status;
   const reason=apiCode&&apiCode!=='00'?reasonForCode(apiCode):status===401?(data?.result?.message==='유효한 인증키가 아닙니다.'?'invalid_key':'authentication'):status===403?'access_denied':status===429?'quota':status===400?'request':status>=500?'service_unavailable':'connection';
   throw error(reason,{httpStatus,apiCode});
  }
  if(!data)throw error(reasonForCode(apiCode),{httpStatus,apiCode});
  try{return summarizeKma(data,grid,base,now());}catch(e){throw error(e.reason||'response',{httpStatus,apiCode:e.apiCode??apiCode});}
 }
 return async function weather(info,overrideKey,{forceRefresh=false}={}){
  if(!info.weatherEnabled)return {status:'unconfigured',location:info.location,...source};
  let grid;try{grid=kmaGrid(info.latitude,info.longitude);}catch{return {status:'unconfigured',reason:'location',location:info.location,...source};}
  let authKey;try{authKey=overrideKey??await keyProvider();}catch{return {status:'unavailable',reason:'credentials',location:info.location,...source};}
  if(!authKey)return {status:'key_required',location:info.location,...source};
  await loaded;
  // The cache never contains the authentication key or an authenticated URL.
  const key=grid.nx+','+grid.ny+':'+createHash('sha256').update(authKey).digest('hex'),time=now();
  let entry=cache.get(key);
  // An explicit administrator check must see newly approved API permissions immediately.
  if(forceRefresh||!entry||time>=entry.retryAt){
   if(!pending.has(key)){
    const old=entry;
    const task=(async()=>{
     let next;
     try{
      const base=kmaBase(time);let data;
      try{data=await fetchObservation(grid,base,authKey);}catch(e){if(e.reason!=='no_data')throw e;data=await fetchObservation(grid,kmaBase(time-HOUR),authKey);}
      next={key,weather:{...data,fetchedAt:new Date(now()).toISOString()},retryAt:now()+10*MINUTE};
     }catch(e){next={key,weather:old?.weather||null,retryAt:now()+(e.reason==='quota'?HOUR:5*MINUTE),reason:e.reason||'response',httpStatus:e.httpStatus,apiCode:e.apiCode};}
     cache.set(key,next);while(cache.size>8)cache.delete(cache.keys().next().value);
     if(next.weather){writeQueue=writeQueue.then(()=>fs.writeFile(file,JSON.stringify(next))).catch(()=>{});await writeQueue;}
     return next;
    })().finally(()=>pending.delete(key));pending.set(key,task);
   }
   entry=await pending.get(key);
  }
  const diagnostics=forceRefresh?{httpStatus:entry.httpStatus,apiCode:entry.apiCode}:{};
  if(entry.weather&&now()-Date.parse(entry.weather.observedAt)<=2*HOUR&&Date.parse(entry.weather.observedAt)<=now()){
   const latest=kmaBase(now());return {...entry.weather,location:info.location,stale:!!entry.reason||Date.parse(entry.weather.observedAt)<observationTime(latest.base_date,latest.base_time),...(entry.reason?{reason:entry.reason}:{}),...diagnostics};
  }
  return {status:'unavailable',reason:entry.reason||'no_data',location:info.location,...source,...diagnostics};
 };
}
