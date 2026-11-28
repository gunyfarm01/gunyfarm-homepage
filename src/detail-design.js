import multer from 'multer';
import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {text,fail} from './security.js';
import {detailSettings,detailTemplates,productPhotos,activeDetailBanner} from '../public/detail-design.js';
import {seasonForMonth} from '../public/farm-seasons.js';

const key='farm_detail_v1';
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:5*1024*1024,files:1,fields:0},fileFilter:(req,file,cb)=>cb(null,['image/jpeg','image/png','image/webp'].includes(file.mimetype))});
const version=value=>{const n=Number(value);if(value===undefined||!Number.isInteger(n)||n<0)throw fail('화면을 새로고침한 뒤 다시 저장해주세요.',409);return n;};
const slotNumber=value=>{const n=Number(value);if(!Number.isInteger(n)||n<1||n>5)throw fail('사진은 최대 5장까지 등록할 수 있습니다.');return n-1;};
const checkTemplate=value=>{if(value&&!detailTemplates.some(t=>t.id===value))throw fail('상세페이지 디자인을 선택해주세요.');return value||'';};
function eventDate(value){const v=text(0,16).parse(value||'');if(v&&(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)||!Number.isFinite(Date.parse(v+':00+09:00'))))throw fail('이벤트 날짜와 시간을 확인해주세요.');return v;}
export function eventLink(value){const v=text(0,1000).parse(value||'');if(v&&!(/^\/(?!\/)/.test(v)&&!/[\\\r\n]/.test(v))){try{const url=new URL(v);if(url.protocol!=='https:'||url.username||url.password)throw Error();}catch{throw fail('연결 주소는 /로 시작하는 홈페이지 경로나 https 주소를 입력해주세요.');}}return v;}
export function mountDetailDesign(app,{data,c,render}){
 async function saveImage(file){
  if(!file)throw fail('JPG·PNG·WebP 사진 1장(5MB 이하)을 선택해주세요.');
  let buffer;try{const image=sharp(file.buffer,{limitInputPixels:20000000,animated:false});const meta=await image.metadata();if(!['jpeg','png','webp'].includes(meta.format)||meta.pages>1)throw Error();buffer=await image.rotate().resize(1800,1800,{fit:'inside',withoutEnlargement:true}).webp({quality:86}).toBuffer();}catch{throw fail('유효한 JPG·PNG·WebP 사진이 아닙니다. 2천만 화소 이하 사진을 사용해주세요.');}
  const filename=randomUUID()+'.webp';if(data.kind==='mongodb')await data.savePhoto(filename,buffer);else await fs.writeFile(path.join(c.dataDir,'uploads',filename),buffer,{flag:'wx'});return filename;
 }
 async function updateFarm(expected,change){return data.transaction(async()=>{const current=detailSettings((await data.settings())[key]);if(current.version!==expected)throw fail('다른 화면에서 수정됐습니다. 새로고침 후 다시 저장해주세요.',409);const next=await change(current);next.version=current.version+1;await data.upsert('settings',{key},{value:JSON.stringify(next)});return next;});}
 async function updateGallery(id,expected,change){return data.transaction(async()=>{const p=await data.product(id);if(!p)throw fail('상품을 찾을 수 없습니다.',404);if(p.version!==expected)throw fail('상품이 수정됐습니다. 새로고침 후 다시 저장해주세요.',409);const photos=productPhotos(p),extra=await change(photos,p)||{};const result=await data.update('products',{id:p.id,version:expected},{...extra,detail_photos:JSON.stringify(photos),photo:photos.find(photo=>photo.filename)?.filename||null},{version:1});if(!result.changes)throw fail('상품이 수정됐습니다. 새로고침 후 다시 저장해주세요.',409);return {version:expected+1};});}
 app.get('/admin/detail-design',async(req,res)=>render(res,'detail-design-admin',{saved:req.query.saved==='1'}));
 app.get('/admin/detail-design/preview',async(req,res)=>{
  const design=checkTemplate(req.query.template)||res.locals.detailConfig.template;
  const selected=['spring','summer','autumn','winter'].includes(req.query.season)?req.query.season:res.locals.season.id;
  res.locals.season=seasonForMonth({spring:4,summer:7,autumn:10,winter:1}[selected]);
  const config={...res.locals.detailConfig,enabled:true,template:design};
  const banner=activeDetailBanner(config.banner,res.locals.seasonNow)||{title:'이벤트 소식을 담는 자리',body:'혜택과 기간을 안내하고 원하는 페이지로 연결할 수 있어요.',href:'',filename:'',starts:'',ends:''};
  render(res,'product',{detailPreview:true,detailConfig:config,detailBanner:banner,p:{id:0,name:'우리 농장의 제철 상품',category:'과일',origin:'실제 원산지가 표시됩니다',facts:'품종 · 중량 · 보관 방법 등 등록한 상품 정보가 이곳에 표시됩니다.',description:'상품별로 등록한 소개가 표시됩니다. 사진 아래에 특징과 구성, 포장 정보를 차근차근 안내해보세요.',photo:null,detail_template:design,display_page:1,model_type:'apple',shipping:0,options:[]}});
 });
 app.post('/admin/detail-design',async(req,res)=>{
  const expected=version(req.body.version),template=checkTemplate(req.body.template)||'garden';
  const title=text(1,100).parse(req.body.title),intro=text(0,1200).parse(req.body.intro||'');
  const captions=Array.from({length:5},(_,i)=>({title:text(1,80).parse(req.body['title_'+i]),body:text(0,800).parse(req.body['body_'+i]||'')}));
  await updateFarm(expected,current=>{const photos=current.photos.map((photo,i)=>({...photo,...captions[i]}));if(req.body.enabled==='yes'&&photos.filter(photo=>photo.filename).length<3)throw fail('공통 농장 소개를 표시하려면 사진을 3장 이상 등록해주세요.');return {...current,template,title,intro,photos,enabled:req.body.enabled==='yes'};});
  res.redirect('/admin/detail-design?saved=1');
 });
 app.post('/admin/detail-design/banner',async(req,res)=>{
  const expected=version(req.body.version),title=text(0,100).parse(req.body.title||''),body=text(0,500).parse(req.body.body||''),href=eventLink(req.body.href),starts=eventDate(req.body.starts),ends=eventDate(req.body.ends);
  if(req.body.enabled==='yes'&&!title)throw fail('이벤트 배너 제목을 입력해주세요.');
  if(starts&&ends&&starts>=ends)throw fail('종료일은 시작일 이후로 지정해주세요.');
  await updateFarm(expected,current=>({...current,banner:{...current.banner,enabled:req.body.enabled==='yes',title,body,href,starts,ends}}));res.redirect('/admin/detail-design?saved=1#event-banner');
 });
 app.post('/admin/detail-design/photos/:slot',upload.single('photo'),async(req,res)=>{const slot=slotNumber(req.params.slot),expected=version(req.get('x-resource-version')),filename=await saveImage(req.file);const next=await updateFarm(expected,current=>{current.photos[slot].filename=filename;return current;});res.json({ok:true,version:next.version,filename});});
 app.post('/admin/detail-design/photos/:slot/remove',async(req,res)=>{const slot=slotNumber(req.params.slot);const next=await updateFarm(version(req.body.version),current=>{current.photos[slot].filename='';if(current.photos.filter(photo=>photo.filename).length<3)current.enabled=false;return current;});if(req.get('accept')==='application/json')return res.json({ok:true,version:next.version,filename:'',farmEnabled:next.enabled});res.redirect('/admin/detail-design#farm-photos');});
 app.post('/admin/detail-design/banner/photo',upload.single('photo'),async(req,res)=>{const expected=version(req.get('x-resource-version')),filename=await saveImage(req.file);const next=await updateFarm(expected,current=>{current.banner.filename=filename;return current;});res.json({ok:true,version:next.version,filename});});
 app.post('/admin/detail-design/banner/photo/remove',async(req,res)=>{const next=await updateFarm(version(req.body.version),current=>{current.banner.filename='';return current;});if(req.get('accept')==='application/json')return res.json({ok:true,version:next.version,filename:''});res.redirect('/admin/detail-design#event-banner');});
 app.post('/admin/products/:id/detail-photos/:slot',upload.single('photo'),async(req,res)=>{const slot=slotNumber(req.params.slot),expected=version(req.get('x-resource-version'));if(!await data.one('products',{id:req.params.id}))throw fail('상품을 찾을 수 없습니다.',404);const filename=await saveImage(req.file);const next=await updateGallery(req.params.id,expected,photos=>{photos[slot].filename=filename;});res.json({ok:true,version:next.version,filename});});
 app.post('/admin/products/:id/detail-photos/:slot/remove',async(req,res)=>{const slot=slotNumber(req.params.slot);const next=await updateGallery(req.params.id,version(req.body.version),photos=>{photos[slot].filename='';});if(req.get('accept')==='application/json')return res.json({ok:true,version:next.version,filename:''});res.redirect('/admin/products/'+req.params.id+'#product-photo');});
 app.post('/admin/products/:id/detail-design',async(req,res)=>{
  const design=checkTemplate(req.body.detail_template),captions=Array.from({length:5},(_,i)=>({title:text(1,80).parse(req.body['title_'+i]),body:text(0,800).parse(req.body['body_'+i]||'')}));
  await updateGallery(req.params.id,version(req.body.version),photos=>{photos.forEach((photo,i)=>Object.assign(photo,captions[i]));return {detail_template:design};});res.redirect('/admin/products/'+req.params.id+'#product-photo');
 });
}
