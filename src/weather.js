import fs from 'node:fs/promises';
import path from 'node:path';
import {createKmaWeatherService} from './kma-weather.js';

const THREE_HOURS=3*60*60*1000;
const weatherText=code=>code?.includes('thunder')?'뇌우':code?.includes('snow')?'눈':code?.includes('sleet')?'진눈깨비':code?.includes('rain')?'비':code?.includes('fog')?'안개':code?.includes('partlycloudy')?'구름 조금':code?.includes('fair')?'대체로 맑음':code?.includes('clearsky')?'맑음':code?.includes('cloudy')?'흐림':'날씨 확인 중';

export function summarizeWeather(data,location,now=Date.now()){
 const series=data?.properties?.timeseries,updated=data?.properties?.meta?.updated_at;
 if(!Array.isArray(series)||!series.length||!Number.isFinite(Date.parse(updated))||Math.abs(now-Date.parse(updated))>12*3600000)throw Error('Weather is unavailable or outdated');
 const past=series.filter(item=>Date.parse(item.time)<=now),candidates=past.length?past:series;
 const point=candidates.reduce((best,item)=>Math.abs(Date.parse(item.time)-now)<Math.abs(Date.parse(best.time)-now)?item:best);
 const details=point.data?.instant?.details,summary=point.data?.next_1_hours?.summary||point.data?.next_6_hours?.summary||point.data?.next_12_hours?.summary;
 if(!Number.isFinite(details?.air_temperature)||Math.abs(Date.parse(point.time)-now)>3*3600000)throw Error('Invalid current forecast');
 const rain=point.data?.next_1_hours?.details?.precipitation_amount;
 return {status:'ready',provider:'met',location,temperature:details.air_temperature,humidity:details.relative_humidity,wind:details.wind_speed,rainfall:Number.isFinite(rain)&&rain>=0?rain:null,condition:weatherText(summary?.symbol_code),forecastAt:point.time,updatedAt:updated,source:'MET Norway',sourceUrl:'https://www.met.no/en',licenceUrl:'https://creativecommons.org/licenses/by/4.0/',kind:'현재 시각 예보'};
}

function createMetWeatherService({dataDir,fetcher=fetch,now=Date.now,userAgent='GunyFarm/0.1 local-development'}){
 let memory=null,pending=null,pendingKey=null;
 const file=path.join(dataDir,'weather-cache.json');
 return async function weather(info){
  if(!info.weatherEnabled||!Number.isFinite(info.latitude)||!Number.isFinite(info.longitude))return {status:'unconfigured',location:info.location};
  const key=info.latitude.toFixed(4)+','+info.longitude.toFixed(4),time=now();
  if(!memory){try{memory=JSON.parse(await fs.readFile(file,'utf8'));}catch{}}
  if(!memory||memory.key!==key||time>=memory.retryAt){
   if(!pending||pendingKey!==key){
    pendingKey=key;
    pending=(async()=>{
     try{
      const url=new URL('https://api.met.no/weatherapi/locationforecast/2.0/compact');url.search=new URLSearchParams({lat:info.latitude.toFixed(4),lon:info.longitude.toFixed(4)});
      const response=await fetcher(url,{headers:{'User-Agent':userAgent},signal:AbortSignal.timeout(7000)});
      if(!response.ok)throw Error('Weather fetch failed');
      const data=await response.json();summarizeWeather(data,info.location,time);
      const expires=Date.parse(response.headers.get('expires'))||0;
      memory={key,data,retryAt:Math.max(time+THREE_HOURS,expires)};
      await fs.writeFile(file,JSON.stringify(memory));
     }catch{memory={key,data:memory?.key===key?memory.data:null,retryAt:time+5*60000,failed:true};}
    })().finally(()=>{pending=null;pendingKey=null;});
   }
   await pending;
  }
  try{return {...summarizeWeather(memory?.data,info.location,time),stale:!!memory?.failed};}catch{return {status:'unavailable',location:info.location};}
 };
}

export function createWeatherService(options){
 const kma=createKmaWeatherService(options),met=createMetWeatherService(options);
 const weather=info=>info.weatherProvider==='met'?met(info):kma(info);
 weather.checkKma=(info,key)=>kma({...info,weatherEnabled:true},key,{forceRefresh:true});
 return weather;
}
