import {layoutProducts,wallModel} from '../../public/placement.js';
import {fail} from '../security.js';
export async function placementForStore(store,model,body,id=null){
 const rows=await store.find('products',id?{id:{$ne:id}}:{},{sort:{sort_order:1,id:1}});
 if(body.display_slot===undefined||body.display_slot===''){
  const old=id?await store.one('products',{id}):null;
  if(old&&old.display_slot!=null&&wallModel({model_type:model})===(old.display_slot>=11))return [old.display_page,old.display_slot];
  const p=layoutProducts([...rows,{model_type:model}]).at(-1);return [p.display_page,p.display_slot];
 }
 const page=Number(body.display_page),slot=Number(body.display_slot);
 if(!Number.isInteger(page)||page<1||page>10000||!Number.isInteger(slot)||slot<0||slot>15)throw fail('매장 층과 위치를 확인해 주세요.');
 if(wallModel({model_type:model})!==(slot>=11))throw fail('벽걸이 모형은 벽 슬롯, 일반 모형은 매대 슬롯을 선택해 주세요.');
 if(rows.some(p=>p.display_page===page&&p.display_slot===slot))throw fail('이미 다른 상품이 사용 중인 자리입니다.',409);
 return [page,slot];
}
