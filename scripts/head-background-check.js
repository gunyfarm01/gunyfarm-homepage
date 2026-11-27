import {chromium} from 'playwright';
import {createApp} from '../src/app.js';
import {hashPassword} from '../src/security.js';
import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-3d-'));
const {app,db}=createApp({dataDir:dir,production:false,mode:'demo',ai:'mock',sms:'mock'});


const types=['apple','pear','citrus','grapes','leafy','carrot','potato','sweet_potato','jar'];
for(let i=1;i<=31;i++){const id=db.prepare('INSERT INTO products(name,category,origin,facts,description,published,sort_order,model_type) VALUES(?,?,?,?,?,1,?,?)').run('[예시] '+types[(i-1)%9],i%2?'과일':'기타 농산물','예시','예시','모형 검증용',i,types[(i-1)%9]).lastInsertRowid;db.prepare('INSERT INTO options(product_id,label,price,stock) VALUES(?,?,?,?)').run(id,'예시 옵션',1000*i,10);}
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:390,height:1100}});
 db.prepare('UPDATE products SET short_intro=?,sales_message=?').run('상품 설명입니다. '.repeat(9),'상품 정보를 확인하고 선택해 주세요.');
 await page.goto(base);await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.environment==='photo');
 const verify=async()=>{const x=await page.evaluate(()=>{const host=document.querySelector('#three-experience'),b=document.querySelector('#npc-bubble'),p=document.querySelector('#product-popover'),l=document.querySelector('#npc-leader line');return {a:JSON.parse(host.dataset.headAnchor),hidden:b.hidden,b:b.getBoundingClientRect().toJSON(),p:p.hidden?null:p.getBoundingClientRect().toJSON(),x:+l.getAttribute('x1'),y:+l.getAttribute('y1')};});if(!x.hidden){assert.ok(Math.abs(x.x-x.a.x)<1&&Math.abs(x.y-x.a.y)<1);assert.ok(x.b.x>=0&&x.b.right<=page.viewportSize().width+1);if(x.p)assert.ok(x.b.right<=x.p.x||x.b.x>=x.p.right||x.b.bottom<=x.p.y||x.b.y>=x.p.bottom);}return x;};
 let visible=0;const positions=[];for(let n=0;n<28;n++){const x=await verify();if(!x.hidden){visible++;positions.push(x.a.x);}await page.waitForTimeout(500);}assert.ok(visible>4);assert.ok(Math.max(...positions)-Math.min(...positions)>20);
 for(const width of [360,390,1280]){await page.setViewportSize({width,height:1100});await page.locator('#reset-view').click();await page.locator('.scene-pin').first().press('Enter');await page.waitForTimeout(200);await verify();await page.locator('.popover-close').click();await page.locator('#turn-right').click();await page.locator('.scene-pin').first().press('Enter');await verify();await page.locator('.popover-close').click();await page.locator('#turn-left').click();await verify();}
 await page.setViewportSize({width:390,height:1100});await page.locator('#reset-view').click();await page.locator('.scene-pin').nth(8).press('Enter');await page.waitForTimeout(100);await page.locator('#scene-stage').screenshot({path:'test-results/guny-island-selected-head.png'});
 await page.route('**/farm-background-3d-fb088a2a1581.webp',r=>r.abort());await page.reload();await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.environment==='fallback');await page.locator('.scene-pin').first().press('Enter');assert.ok(await page.locator('#product-popover a').isVisible());
 console.log('PASS moving head anchors/leader endpoint, long speech, 360/390/PC, product panel non-overlap, rotation, actual background load and failed-texture purchase fallback');
}finally{await browser?.close();await new Promise(r=>server.close(r));db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-3d-'))fs.rmSync(dir,{recursive:true,force:true});}
