// Read-only visual QA. Synthetic data in a separate temp DB; never opens the live database.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import express from 'express';
import request from 'supertest';
import {createApp} from '../../src/app.js';
import {hashPassword} from '../../src/security.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-admin-design-'));
const {app,db}=createApp({dataDir:dir,databaseProvider:'sqlite',production:false,mode:'live',ai:'mock',sms:'mock',external:false,epostEnabled:false,epostKey:'',kmaAuthKey:'',credentialsKey:'',secret:randomUUID().repeat(3),weatherFetch:async()=>{throw Error('External calls disabled for preview');}});
const password=randomUUID();
db.prepare("INSERT INTO users(name,phone,hash,role) VALUES(?,?,?,'admin')").run('농장지기','01000000000',await hashPassword(password));
const products=[['가을 햇사과','apple'],['달콤한 자두','plum'],['햇복숭아','peach'],['신선한 블루베리','blueberry'],['햇배','pear'],['제철 감귤','citrus'],['줄기 마늘','garlic_braid'],['말린 시래기','dried_greens']];
for(const [i,[name,model]] of products.entries()){
 const pid=db.prepare('INSERT INTO products(name,category,origin,facts,description,model_type,published) VALUES(?,?,?,?,?,?,?)').run(name,i<6?'과일':'기타 농산물','경북 의성','화면 검증용 가상 상품입니다.','화면 검증용 소개입니다.',model,i===7?0:1).lastInsertRowid;
 db.prepare('INSERT INTO options(product_id,label,price,stock) VALUES(?,?,?,?)').run(pid,'한 상자 2kg',18000,15);
}
const oid='design-preview-order';
db.prepare('INSERT INTO orders(id,user_id,token,request,snapshot,total,shipping,recipient,phone,postcode,address,address_detail,memo) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(oid,1,randomUUID(),'{}',JSON.stringify({product:'가을 햇사과',option:'한 상자 2kg',quantity:1,price:18000,bank:'검증용 은행',account:'미사용',holder:'가상 농장'}),21000,3000,'화면 검증용 고객','01000000000','00000','검증용 주소','검증용 상세주소','실제 주문이 아닙니다.');
const agent=request.agent(app);
const login=await agent.get('/login');
const csrf=login.text.match(/name="csrf-token" content="([^"]+)"/)[1];
if((await agent.post('/login').type('form').send({_csrf:csrf,phone:'01000000000',password})).status!==302)throw Error('Preview login failed');
const routes=['/admin','/admin/products','/admin/products/new','/admin/products/1','/admin/orders','/admin/orders/'+oid,'/admin/notifications','/admin/characters','/admin/promotions','/admin/npc-events','/admin/weather','/admin/settings'];
const preview=express();
preview.use('/assets',express.static(path.join(root,'public')));
preview.use('/vendor/three',express.static(path.join(root,'node_modules/three/build')));
preview.get(routes,async(req,res)=>{
 const result=await agent.get(req.path);res.status(result.status).type('html').send(result.text);
});
preview.use((req,res)=>res.status(405).send('디자인 확인용 미리보기입니다. 저장과 계정 변경은 제공하지 않습니다.'));
const server=preview.listen(3139,'127.0.0.1',()=>console.log('Read-only admin design preview: http://127.0.0.1:3139/admin'));
function stop(){server.close();db.close();process.exit(0);}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
