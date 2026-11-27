import {createHash} from 'node:crypto';
import {repository} from './storage/repository.js';
import {fail} from './security.js';
import {fetchPostalTracking,postalNumber} from './epost-tracking.js';

export const deliverySteps=[{id:'preparing',label:'상품 준비 중',short:'작은 작업장'},{id:'handoff',label:'배송업체 전달',short:'우체국'},{id:'transit',label:'배송 중',short:'우체국 택배 차량'},{id:'delivered',label:'상품 전달 완료',short:'고객님의 집'}];
const rank=stage=>deliverySteps.findIndex(step=>step.id===stage);
export function koreaTime(value){if(!value)return '아직 확인 전';const date=new Date(value.length===10?value+'T00:00:00+09:00':value.includes('T')?value:value.replace(' ','T')+'Z');if(Number.isNaN(date.getTime()))return '확인 시각 없음';return new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',...(value.length===10?{}:{hour:'2-digit',minute:'2-digit'})}).format(date);}
async function addEvent(data,id,values){
 const event_key=createHash('sha256').update(JSON.stringify(values)).digest('hex');
 await data.upsert('shipment_events',{order_id:id,event_key},values);
}
export async function recordDelivery(db,o,stage,input={}){
 const data=repository(db),old=await data.one('shipments',{order_id:o.id}),now=new Date().toISOString();
 let carrier=old?.carrier||'epost',number=old?.tracking_number||'';
 if(input.tracking!==undefined){carrier=input.carrier==='epost'?'epost':'other';number=carrier==='epost'?postalNumber(input.tracking):String(input.tracking);if(carrier==='epost'&&!number)throw fail('우체국 등기번호 13자리를 입력해주세요.');}
 const values={carrier,tracking_number:number,stage,source:'admin',updated:now,error:'',...(input.tracking!==undefined?{checked:'',attempted:''}:{})};
 if(old){const filter={order_id:o.id,revision:old.revision};if(input.revision!==undefined&&Number(input.revision)!==old.revision)throw fail('다른 창에서 배송 정보가 바뀌었어요. 새로 열어 확인해주세요.',409);if(!(await data.update('shipments',filter,values,{revision:1})).changes)throw fail('배송 정보가 변경됐어요. 다시 확인해주세요.',409);}
 else await data.insert('shipments',{order_id:o.id,...values});
 await addEvent(data,o.id,{tracking_number:number,at:now,status:deliverySteps.find(s=>s.id===stage)?.label||stage,stage,source:'admin',location:stage==='preparing'?'농장 포장 작업장':''});
}
const messages={pending:'입금이 확인되면 정성껏 포장을 시작할게요.',preparing:'상품을 살펴보고, 안전하게 도착하도록 포장하고 있어요.',handoff:'택배사에 상품을 전달했어요. 다음 배송 소식을 기다리고 있어요.',transit:'상품이 고객님께 가고 있어요. 아래에서 최근 처리 장소를 확인하세요.',delivered:'상품 전달이 완료되었어요. 맛있게 드세요!',cancelled:'취소된 주문이에요. 배송 작업이 진행되지 않습니다.'};
export function createDeliveryService(data,c){
 const enabled=!!(c.epostEnabled&&c.epostKey),now=c.deliveryNow||Date.now;
 async function sync(o){
  if(!enabled||o.fulfillment!=='shipped')return;
  const s=await data.one('shipments',{order_id:o.id});
  if(!s||s.carrier!=='epost'||!postalNumber(s.tracking_number)||s.stage==='delivered'||now()-Date.parse(s.attempted||'1970-01-01')<300000)return;
  const attempted=new Date(now()).toISOString();
  const claim=await data.update('shipments',{order_id:o.id,revision:s.revision,attempted:s.attempted},{attempted});if(!claim.changes)return;
  try{
   const result=await fetchPostalTracking(s.tracking_number,c.epostKey,c.epostFetch||fetch,{allowHttp:c.epostAllowHttp});
   await data.transaction(async()=>{
    const current=await data.one('shipments',{order_id:o.id});if(current.revision!==s.revision||current.tracking_number!==s.tracking_number)return;
    for(const event of result.events)await addEvent(data,o.id,{...event,tracking_number:s.tracking_number,source:'epost'});
    const next=rank(result.stage)>rank(current.stage)?result.stage:current.stage;
    await data.update('shipments',{order_id:o.id,revision:s.revision},{stage:next,source:rank(result.stage)>=rank(current.stage)?'epost':current.source,checked:attempted,error:result.stage==='exception'?'delivery_exception':'',updated:rank(result.stage)>=rank(current.stage)?result.events.at(-1).at:current.updated},{revision:1});
   });
  }catch(error){
   const code=['credentials','no_records'].includes(error.message)?error.message:'unavailable';
   await data.update('shipments',{order_id:o.id,revision:s.revision},{error:code});
  }
 }
 async function read(o,{refresh=false}={}){
  if(refresh)await sync(o);
  const s=await data.one('shipments',{order_id:o.id});
  const stage=o.fulfillment==='cancelled'?'cancelled':o.payment_status==='pending'?'pending':s?.stage||(o.fulfillment==='shipped'?'handoff':'preparing');
  const records=await data.find('shipment_events',{order_id:o.id},{sort:{at:-1,id:-1},limit:150});
  const events=records.filter(e=>!e.tracking_number||e.tracking_number===s?.tracking_number).map(({at,location,status,stage,source})=>({at,when:koreaTime(at),location,status,stage,source}));
  const number=s?.tracking_number||'',link=s?.carrier==='epost'&&postalNumber(number)?'https://service.epost.go.kr/trace.RetrieveDomRigiTraceList.comm?sid1='+number:'';
  const issue={no_records:'우체국 접수 내역을 기다리고 있어요.',credentials:'우체국 자동 조회가 준비 중이에요. 상세조회에서 확인할 수 있어요.',unavailable:'우체국 조회가 지연되어 마지막 확인 내역을 보여드려요.',delivery_exception:'배송 중 확인이 필요한 내역이 있어요. 우체국 상세조회를 확인해주세요.'}[s?.error]||'';
  return {stage,index:rank(stage),label:stage==='pending'?'입금 확인 대기':stage==='cancelled'?'주문 취소':deliverySteps.find(x=>x.id===stage)?.label||'상품 준비 중',message:messages[stage],number,carrier:s?.carrier==='other'?'등록 택배사':'우체국택배',trackingUrl:link,events,checked:s?.checked||'',checkedLabel:koreaTime(s?.checked),updated:s?.updated||o.created,updatedLabel:koreaTime(s?.updated||o.created),source:s?.source||'admin',issue,automatic:enabled&&s?.carrier==='epost',revision:s?.revision||0};
 }
 return {read,enabled,steps:deliverySteps};
}
