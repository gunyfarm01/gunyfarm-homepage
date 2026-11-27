// Isolated preview fixture. No records are written to the real farm database.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createApp} from '../src/app.js';
import {placementFor} from '../src/placement.js';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-floor-preview-'));
const {app,db}=createApp({dataDir:dir,production:false,mode:'demo',secret:'isolated-floor-preview-secret'.repeat(3)});
const insert=db.prepare('INSERT INTO products(name,category,origin,facts,description,model_type,display_page,display_slot,published) VALUES(?,?,?,?,?,?,?,?,1)');
const names=['사과','배','자두','복숭아','블루베리','고구마','청·절임 병','오이','가지','당근','감자'];
const models=['apple','pear','plum','peach','blueberry','sweet_potato','jar','cucumber','eggplant','carrot','potato'];
for(let n=0;n<48;n++){
 const model=n<33?models[n%11]:['dried_chili','garlic_braid','dried_greens','dried_persimmon','garlic_braid'][(n-33)%5];
 const name=n<33?names[n%11]:['건고추','마늘','시래기','곶감','마늘'][(n-33)%5];
 const position=placementFor(db,model,{display_slot:''});
 const id=insert.run('[검증용] '+name+' '+(n+1),n<33?'과일':'기타 농산물','테스트','테스트 정보','화면 검증용 상품입니다.',model,...position).lastInsertRowid;
 db.prepare('INSERT INTO options(product_id,label,price,stock) VALUES(?,?,1000,10)').run(id,'테스트 1kg');
}
const server=app.listen(0,'127.0.0.1',()=>console.log('Floor preview: http://127.0.0.1:'+server.address().port+'/?view=3d  PID '+process.pid));
function stop(){server.close(()=>{db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-floor-preview-'))fs.rmSync(dir,{recursive:true,force:true});process.exit(0);});}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
