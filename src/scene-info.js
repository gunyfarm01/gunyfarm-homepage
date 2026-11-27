import {repository} from './storage/repository.js';
export function sceneInfoSettings(raw){
 let value={};try{value=JSON.parse(raw||'{}');}catch{}
 return {intro:typeof value.intro==='string'?value.intro:'',environment:typeof value.environment==='string'?value.environment:'',shipping:typeof value.shipping==='string'?value.shipping:'',weatherProvider:value.weatherProvider==='met'?'met':'kma',weatherEnabled:value.weatherEnabled===true,location:typeof value.location==='string'?value.location:'',latitude:Number.isFinite(value.latitude)?value.latitude:null,longitude:Number.isFinite(value.longitude)?value.longitude:null};
}

export async function sceneInsights(db,user,settings,now=Date.now()){
 const data=repository(db);
 const info=sceneInfoSettings(settings.scene_info_v1),month=new Date(now+9*3600000).getUTCMonth()+1;
 const products=(await data.catalog());
 const available=products.filter(p=>p.stock>0),seasonal=available.filter(p=>(p.season_months||'').split(',').includes(String(month)));
 const promos=(await data.find('promotions',{enabled:1},{sort:{id:-1}})).filter(p=>(!p.starts||Date.parse(p.starts)<=now)&&(!p.ends||Date.parse(p.ends)>now));
 const farm=settings.farm_name||'Guny Farm';
 const owner=[info.intro||`${farm}에 오신 걸 환영해요. 저는 이 매장의 주인장 꿀벌이에요.`,...promos.map(p=>p.text)];
 const produce=[seasonal.length?`이번 달 제철상품은 ${seasonal.slice(0,3).map(p=>p.name).join(', ')}${seasonal.length>3?' 등이에요.':'이에요.'}`:'이번 달 제철상품 안내를 준비하고 있어요.',products.length?`현재 판매 가능한 상품은 ${available.length}종, 품절 상품은 ${products.length-available.length}종이에요.`:'등록된 판매 상품을 준비하고 있어요. 예시 진열은 주문할 수 없어요.'];
 const delivery=[];
 if(!user)delivery.push('로그인하면 고객님의 주문·발송 현황을 알려드릴게요.');
 else{
  // Only the signed-in customer's aggregates are returned; no addresses, phone
  // numbers, other customers' orders, or tracking identifiers enter the scene.
  const counts=(await data.orderCounts(user.id));
  const total=(counts.pending||0)+(counts.preparing||0)+(counts.shipped||0);
  delivery.push(total?`고객님 주문은 입금 대기 ${counts.pending||0}건, 발송 준비 ${counts.preparing||0}건, 발송 완료 ${counts.shipped||0}건이에요.`:'아직 진행 중인 주문이 없어요. 상품을 골라보세요.');
  delivery.push('발송 완료는 농장의 출고 상태예요. 운송장과 상세 내역은 내 주문에서 확인하세요.');
 }
 if(info.shipping)delivery.push(info.shipping);
 return {updatedAt:new Date(now).toISOString(),messages:{owner,weather:[info.environment||'농장 주변 환경 소식을 준비하고 있어요.'],produce,delivery},links:{owner:'/about',weather:'#farm-news',produce:'/?catalog=registered',delivery:user?'/orders':'/login'},location:info.location};
}
