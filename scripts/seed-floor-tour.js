// Explicit local-only catalog fixture. Existing products and saved slots stay intact.
import fs from 'node:fs';
import path from 'node:path';
import {config} from '../src/config.js';
import {openDb,transaction} from '../src/db.js';
import {placementFor} from '../src/placement.js';
import {productInput} from '../src/security.js';

const c=config();
if(c.mode!=='demo'||c.production||c.databaseProvider!=='sqlite')throw Error('층 체험 상품은 로컬 SQLite 데모에서만 등록할 수 있습니다.');
const fixtures=[
 ['자두','plum','과일','1kg',12000],
 ['백도 복숭아','peach','과일','2kg',18000],
 ['신비 복숭아','sinbi_peach','과일','1kg',15000],
 ['천도 복숭아','nectarine','과일','2kg',16000],
 ['블루베리','blueberry','과일','500g',14000],
 ['아삭 사과','apple','과일','2kg',17000],
 ['달콤 배','pear','과일','3kg',21000],
 ['감귤','citrus','과일','3kg',13000],
 ['포도','grapes','과일','2kg',19000],
 ['잎채소 꾸러미','leafy','기타 농산물','500g',5000],
 ['당근','carrot','기타 농산물','1kg',6000],
 ['감자','potato','기타 농산물','2kg',8000],
 ['밤고구마','sweet_potato','기타 농산물','2kg',11000],
 ['오이','cucumber','기타 농산물','5개',5000],
 ['가지','eggplant','기타 농산물','5개',6000],
 ['과일청','jar','기타 농산물','500g',10000],
 ['건고추','dried_chili','기타 농산물','600g',18000],
 ['줄기 마늘','garlic_braid','기타 농산물','1접',25000],
 ['곶감','dried_persimmon','과일','10개',20000],
 ['말린 시래기','dried_greens','기타 농산물','300g',7000]
];
const db=openDb(c.dataDir);
try{
 const pending=fixtures.filter(([name])=>!db.prepare('SELECT id FROM products WHERE name=?').get('[테스트] '+name));
 if(!pending.length){console.log('층 체험 상품이 이미 등록되어 있습니다.');}
 else{
  const backupDir=path.join(c.dataDir,'backups','before-floor-tour-'+new Date().toISOString().replaceAll(':','-'));
  fs.mkdirSync(backupDir,{recursive:true});
  db.prepare('VACUUM INTO ?').run(path.join(backupDir,'farm.sqlite'));
  const added=transaction(db,()=>pending.map(([label,model_type,category,option,price],i)=>{
   const v=productInput.parse({name:'[테스트] '+label,model_type,category,origin:'화면 체험용 · 실제 원산지 정보 아님',facts:'층 이동과 상품 선택을 확인하는 테스트 상품입니다. 가격·재고·용량은 모두 임의의 체험 값입니다.',description:'매장 진열과 장바구니 체험을 위해 등록한 상품입니다. 실제 판매·배송 상품이 아니며 주문이나 입금을 하지 마세요. 관리자 상품 관리에서 수정하거나 비공개로 전환할 수 있습니다.',short_intro:'층 이동 확인용 · 임의의 테스트 가격과 재고',sales_message:'실제 판매 상품이 아닙니다.',shipping:3000,sort_order:100+i});
   const position=placementFor(db,v.model_type,{display_slot:''});
   const id=db.prepare('INSERT INTO products(name,category,origin,facts,description,short_intro,sales_message,shipping,sort_order,model_type,display_page,display_slot,published) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,1)').run(v.name,v.category,v.origin,v.facts,v.description,v.short_intro,v.sales_message,v.shipping,v.sort_order,v.model_type,...position).lastInsertRowid;
   db.prepare('INSERT INTO options(product_id,label,price,stock) VALUES(?,?,?,20)').run(id,'테스트 '+option,price);
   return {id:Number(id),name:v.name,floor:position[0],slot:position[1]};
  }));
  console.log(JSON.stringify({added,backup:path.join(backupDir,'farm.sqlite')},null,2));
 }
 console.log(JSON.stringify({floors:db.prepare('SELECT display_page floor,COUNT(*) count FROM products WHERE published=1 GROUP BY display_page ORDER BY display_page').all()}));
}finally{db.close();}
