// Shared by server rendering and the browser: seasons follow Korea's calendar.
const months=[
 ['winter','포근한 겨울'],['winter','겨울 끝자락'],['spring','봄이 오는 농장'],
 ['spring','꽃 피는 봄'],['spring','싱그러운 봄'],['summer','초여름의 초록'],
 ['summer','푸르른 여름'],['summer','햇살 가득 여름'],['autumn','가을의 시작'],
 ['autumn','무르익는 가을'],['autumn','깊어가는 가을'],['winter','눈 내리는 겨울']
];
export function seasonForMonth(month){
 if(!Number.isInteger(month)||month<1||month>12)throw new RangeError('Month must be 1–12');
 const [id,name]=months[month-1];
 return {month,id,name,label:month+'월 · '+name,farmImage:id==='summer'?'/assets/farm-background-3d-fb088a2a1581.webp':'/assets/images/seasons/farm-'+id+'.webp',deliveryImage:'/assets/images/seasons/delivery-'+id+'.webp',gateImage:'/assets/images/doorway-v3/gate-'+id+'.png'};
}
export function seasonAt(now=Date.now()){
 const date=new Date(Number(now)+9*60*60*1000);
 if(!Number.isFinite(date.getTime()))throw new RangeError('Invalid season time');
 return seasonForMonth(date.getUTCMonth()+1);
}
