import {layoutProducts} from '../public/placement.js';
import {ConfigurationError} from './config.js';
import {hashPassword,password} from './security.js';

const catalog=[
 ['자두','plum'],['백도 복숭아','peach'],['신비 복숭아','sinbi_peach'],['천도 복숭아','nectarine'],
 ['블루베리','blueberry'],['아삭 사과','apple'],['달콤 배','pear'],['감귤','citrus'],['포도','grapes'],
 ['쌈채소','leafy'],['당근','carrot'],['감자','potato'],['고구마','sweet_potato'],['오이','cucumber'],
 ['가지','eggplant'],['과일청','jar'],['건고추','dried_chili'],['줄기 마늘','garlic_braid'],['곶감','dried_persimmon'],['말린 시래기','dried_greens']
];

async function seedPreviewWeather(data){
 // Restore missing preview setup without replacing an administrator's saved choices.
 if(await data.one('settings',{key:'scene_info_v1'}))return;
 const value=JSON.stringify({weatherEnabled:true,weatherProvider:'met',location:'의성군 안평면 신안2길 일대',latitude:36.348,longitude:128.6132});
 await data.upsert('settings',{key:'scene_info_v1'},{key:'scene_info_v1',value});
}

export async function seedPreview(data){
 if(!['sqlite','mongodb'].includes(data.kind))throw new ConfigurationError('지원하지 않는 테스트 저장소입니다.');
 if(await data.one('settings',{key:'preview_seed_v1'})){await seedPreviewWeather(data);return;}
 if(await data.count('products')||await data.count('users')||await data.count('orders'))throw new ConfigurationError('테스트 전용 저장소에 기존 데이터가 있어 자동 초기화를 중단했습니다. 기존 파일을 삭제하거나 덮어쓰지 않습니다.');
 await data.transaction(async()=>{
  const products=layoutProducts(catalog.map(([name,model_type],i)=>({name:'[테스트] '+name,model_type,category:i<9?'과일':'기타 농산물',origin:'테스트용 · 실제 판매 상품 아님',facts:'화면·장바구니·주문 기능 확인용 가상 상품입니다.',description:'시험용 상품입니다. 실제 주문이나 입금을 하지 마세요.',short_intro:'테스트용 상품이에요. 편하게 둘러보세요.',sales_message:'장바구니와 주문 과정을 시험해 보세요.',published:1,shipping:3000,sort_order:i})));
  for(const [i,product] of products.entries()){
   const {id}=await data.insert('products',product);
   await data.insert('options',{product_id:id,label:'테스트 1상자',price:10000+i*1000,stock:100});
  }
  for(const [key,value] of Object.entries({farm_name:'천등산 건이네 농원 · 테스트',bank:'테스트용 · 입금하지 마세요',account:'실제 계좌 없음',holder:'테스트 농장',preview_seed_v1:'complete'}))await data.upsert('settings',{key},{key,value});
  await seedPreviewWeather(data);
 });
}

export async function seedPreviewAdmin(data,secret){
 // Only create an absent account. Never reset a password or promote a customer.
 if(!secret)return;
 password.parse(secret);
 await data.transaction(async()=>{
  const existing=await data.one('users',{phone:'admin'});
  if(existing){
   if(existing.role!=='admin')throw new ConfigurationError('admin 아이디가 이미 사용 중이라 관리자 자동 생성을 중단했습니다.');
   return;
  }
  await data.insert('users',{phone:'admin',name:'농장 관리자',hash:await hashPassword(secret),role:'admin'});
 });
}
