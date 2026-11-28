export const productDetailTemplates=Object.freeze([
 {id:'classic',name:'기본 안내형',note:'상품 사진과 설명을 차례대로 읽기 좋은 기본형입니다.'},
 {id:'benefits',name:'특징 강조형',note:'맛·식감·특징을 큰 안내 카드로 먼저 보여줍니다.'},
 {id:'specs',name:'규격 안내형',note:'중량·수량·구성과 구매 정보를 한눈에 정리합니다.'},
 {id:'visual',name:'사진 중심형',note:'상품 사진을 넓게 펼치고 설명을 붙여 보여줍니다.'},
 {id:'origin',name:'산지 강조형',note:'상품의 생산지·재배 방식과 수확 과정을 강조합니다.'}
]);
export const productDetailFields=Object.freeze([
 {id:'headline',label:'상세정보 제목',max:100,rows:1,placeholder:'예: 우리 농장에서 소개하는 제철 사과'},
 {id:'summary',label:'상품 소개',max:1500,rows:3,placeholder:'어떤 상품인지, 어떤 고객에게 알맞은지 설명해주세요.'},
 {id:'features',label:'상품 특징',max:1500,rows:3,placeholder:'맛·식감·품종 등 확인한 특징을 한 줄에 하나씩 적어주세요.'},
 {id:'specs',label:'구성·규격',max:1500,rows:3,placeholder:'중량, 수량, 크기, 등급, 구성품과 옵션별 차이를 적어주세요.'},
 {id:'growing',label:'생산지·재배 방식',max:1500,rows:3,placeholder:'이 상품을 재배한 곳과 재배 환경·방식을 알려주세요.'},
 {id:'harvest',label:'수확·선별',max:1500,rows:3,placeholder:'수확 시기와 선별 기준, 출고 과정을 알려주세요.'},
 {id:'storage',label:'보관·섭취 방법',max:1500,rows:3,placeholder:'보관 장소·온도·기간, 세척·손질·섭취 방법을 안내해주세요.'},
 {id:'delivery',label:'포장·배송 안내',max:1500,rows:3,placeholder:'포장 구성, 출고 일정, 배송 시 참고사항을 안내해주세요.'},
 {id:'notice',label:'구매 전 확인사항',max:1500,rows:3,placeholder:'자연스러운 크기·색상 차이 등 구매 전에 알아야 할 내용을 적어주세요.'}
]);
export const productTemplateId=(value,fallback='classic')=>productDetailTemplates.some(t=>t.id===value)?value:productDetailTemplates.some(t=>t.id===fallback)?fallback:'classic';
export function productDetailContent(value){let raw;try{raw=typeof value==='string'?JSON.parse(value):value;}catch{}return Object.fromEntries(productDetailFields.map(field=>[field.id,typeof raw?.[field.id]==='string'?raw[field.id].slice(0,field.max):'']));}
