import {XMLParser,XMLValidator} from 'fast-xml-parser';

// Official domestic registered-mail specification, data.go.kr dataset 15000390.
// Default to HTTPS. The documented legacy HTTP transport needs explicit opt-in;
// a failed HTTPS request is never silently retried over HTTP.
export const EPOST_ENDPOINT='https://openapi.epost.go.kr/trace/retrieveLongitudinalService/retrieveLongitudinalService/getLongitudinalDomesticList';
export function postalNumber(value){const number=String(value||'').replace(/[\s-]/g,'');return /^\d{13}$/.test(number)?number:'';}
export function postalStage(status){
 if(/미배달|반송|배달불가|보관|수취거절|배달실패/.test(status))return 'exception';
 if(/배달완료|배달 완료|수령완료/.test(status))return 'delivered';
 if(/배달준비|배달 준비|운송|발송|도착|집배|배달출발|배송중/.test(status))return 'transit';
 if(/접수|인수|집하/.test(status))return 'handoff';
 return '';
}
function stamp(date,time=''){
 const digits=String(date||'').replace(/[^0-9]/g,'');if(!/^\d{8}$/.test(digits))return '';
 const day=digits.slice(0,4)+'-'+digits.slice(4,6)+'-'+digits.slice(6,8);
 const clock=String(time).replace(/[^0-9]/g,'');
 if(!clock)return day;
 if(!/^\d{4}(\d{2})?$/.test(clock)||Number(clock.slice(0,2))>23||Number(clock.slice(2,4))>59)return '';
 const value=day+'T'+clock.slice(0,2)+':'+clock.slice(2,4)+':'+(clock.slice(4)||'00')+'+09:00';
 return Number.isNaN(Date.parse(value))?'':new Date(value).toISOString();
}
export function parsePostalXml(xml,number){
 if(typeof xml!=='string'||xml.length>524288||/<!DOCTYPE|<!ENTITY/i.test(xml)||XMLValidator.validate(xml)!==true)throw Error('invalid_response');
 const tree=new XMLParser({parseTagValue:false,trimValues:true,ignoreAttributes:true,removeNSPrefix:true,processEntities:false}).parse(xml);
 const stack=[tree],events=[];let count=0,summary='',summaryDate='',matched=false;
 while(stack.length){
  const row=stack.pop();if(!row||typeof row!=='object')continue;if(++count>5000)throw Error('invalid_response');
  if(Array.isArray(row)){stack.push(...row);continue;}
  for(const field of ['returnReasonCode','resultCode','returnCode','error_code'])if(row[field]&&!/^0+$/.test(String(row[field])))throw Error(['20','30','31'].includes(String(row[field]))?'credentials':'service_error');
  if(row.successYN==='N')throw Error('service_error');
  if(row.rgist){if(String(row.rgist)!==number)throw Error('mismatched_number');matched=true;}
  if(row.dlvySttus){summary=String(row.dlvySttus).slice(0,100);summaryDate=stamp(row.dlvyDe);}
  if(row.processSttus&&row.dlvyDate){
   const at=stamp(row.dlvyDate,row.dlvyTime);if(at)events.push({at,status:String(row.processSttus).slice(0,100),location:String(row.nowLc||'').slice(0,100),stage:postalStage(String(row.processSttus))});
  }
  // No sender/recipient names, phone numbers or detailed delivery notes are retained.
  for(const value of Object.values(row))if(value&&typeof value==='object')stack.push(value);
 }
 if(!matched)throw Error('no_records');
 if(summaryDate&&postalStage(summary)==='delivered'&&!events.some(e=>e.stage==='delivered'))events.push({at:summaryDate,status:summary,location:'',stage:'delivered'});
 events.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 if(!events.length)throw Error('no_records');
 if(events.length>150)throw Error('invalid_response');
 return {events,stage:[...events].reverse().find(e=>e.stage)?.stage||''};
}
export async function fetchPostalTracking(number,key,fetcher=fetch,{allowHttp=false}={}){
 if(!postalNumber(number))throw Error('invalid_number');
 let decoded=key.trim();if(/%[0-9a-f]{2}/i.test(decoded)){try{decoded=decodeURIComponent(decoded);}catch{throw Error('credentials');}}
 const url=new URL(EPOST_ENDPOINT);if(allowHttp)url.protocol='http:';url.searchParams.set('serviceKey',decoded);url.searchParams.set('rgist',number);
 const response=await fetcher(url,{signal:AbortSignal.timeout(10000),redirect:'error',headers:{Accept:'application/xml'}});
 if(!response.ok)throw Error('service_error');
 if(Number(response.headers.get('content-length'))>524288)throw Error('invalid_response');
 const reader=response.body.getReader(),chunks=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>524288){await reader.cancel();throw Error('invalid_response');}chunks.push(value);}}finally{reader.releaseLock();}
 return parsePostalXml(Buffer.concat(chunks).toString('utf8'),number);
}
