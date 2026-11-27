import {config} from '../src/config.js';
import {openDb,transaction} from '../src/db.js';
const c=config();if(c.mode!=='demo'||c.production||c.databaseProvider!=='sqlite')throw Error('로컬 SQLite 데모 모드에서만 예시 상품을 만들 수 있습니다.');
const db=openDb(c.dataDir);
if(db.prepare('SELECT COUNT(*) n FROM products').get().n){console.log('이미 상품이 있어 예시 생성을 생략했습니다.');db.close();process.exit(0);}
transaction(db,()=>{for(const [name,category,option,price] of [['[예시] 가을 배','과일','가정용 3kg',18000],['[예시] 햇고구마','작물','한 상자 2kg',12000],['[예시] 제철 사과','과일','가정용 3kg',22000]]){
 const id=db.prepare("INSERT INTO products(name,category,origin,facts,description,published,shipping) VALUES(?,?,?,?,?,1,?)").run(name,category,'데모 원산지 · 실제 상품 아님','로컬 화면 체험용 예시 상품입니다. 실제 상품 정보가 아닙니다.','농장 장터 화면을 미리 보는 예시 상품입니다. 실제 주문이나 입금을 하지 마세요.',3000).lastInsertRowid;
 db.prepare('INSERT INTO options(product_id,label,price,stock) VALUES(?,?,?,?)').run(id,option,price,20);
}});console.log('예시 상품 3개 등록. 실제 계좌·주소·관리자 계정은 생성하지 않았습니다.');db.close();
