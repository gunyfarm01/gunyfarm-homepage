import {productTemplateId} from './product-information.js';
export const detailTemplates=Object.freeze([
 {id:'garden',name:'온실 이야기',note:'큰 농장 전경과 단정한 사진 카드로 소개해요.'},
 {id:'journal',name:'농장 일지',note:'사진과 글을 번갈아 배치해 재배 과정을 풀어내요.'},
 {id:'magazine',name:'산지 매거진',note:'넓은 사진과 굵은 제목으로 생산지를 강조해요.'},
 {id:'gallery',name:'수확 갤러리',note:'사진을 고르게 펼쳐 상품을 빠르게 살펴봐요.'},
 {id:'letter',name:'농부의 편지',note:'넉넉한 여백과 큰 글씨로 차분하게 안내해요.'}
]);
export const farmPhotoTopics=['농장 일대','생산지 이야기','농작 현황','재배 환경과 방식','수확과 선별'];
export const productPhotoTopics=['대표 사진','상품 전체 모습','크기와 단면','구성과 포장','보관과 활용'];
const object=value=>{try{const parsed=typeof value==='string'?JSON.parse(value):value;return parsed&&typeof parsed==='object'?parsed:{};}catch{return {};}};
export const photoName=value=>typeof value==='string'&&/^[a-zA-Z0-9-]+\.webp$/.test(value)?value:'';
const clean=(value,max)=>typeof value==='string'?value.slice(0,max):'';
export const templateId=value=>detailTemplates.some(t=>t.id===value)?value:'garden';
function slots(value,topics){const rows=Array.isArray(value)?value:[];return topics.map((title,i)=>({filename:photoName(rows[i]?.filename),title:clean(rows[i]?.title,80)||title,body:clean(rows[i]?.body,800)}));}
export function productPhotos(p){
 const photos=slots(object(p.detail_photos),productPhotoTopics);
 if(photoName(p.photo)&&!photos.some(photo=>photo.filename===p.photo))photos[0].filename=p.photo;
 return photos;
}
export function detailSettings(value){
 const raw=object(value),banner=object(raw.banner);
 return {version:Number.isInteger(raw.version)?raw.version:0,template:templateId(raw.template),productTemplate:productTemplateId(raw.productTemplate),enabled:raw.enabled===true,title:clean(raw.title,100)||'농장을 소개합니다',intro:clean(raw.intro,1200),photos:slots(raw.photos,farmPhotoTopics),banner:{enabled:banner.enabled===true,filename:photoName(banner.filename),title:clean(banner.title,100),body:clean(banner.body,500),href:clean(banner.href,1000),starts:clean(banner.starts,16),ends:clean(banner.ends,16)}};
}
export function activeDetailBanner(banner,now=Date.now()){
 if(!banner.enabled||!banner.title)return null;
 const start=banner.starts?Date.parse(banner.starts+':00+09:00'):-Infinity,end=banner.ends?Date.parse(banner.ends+':00+09:00'):Infinity;
 return now>=start&&now<end?banner:null;
}
