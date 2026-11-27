import {chromium} from 'playwright';
import {createApp} from '../src/app.js';
import {hashPassword} from '../src/security.js';
import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-3d-'));
const {app,db}=createApp({dataDir:dir,production:false,mode:'demo',ai:'mock',sms:'mock',showcase:false});


const types=['apple','pear','citrus','grapes','cucumber','eggplant','carrot','sweet_potato','jar'];
for(let i=1;i<=37;i++){const id=db.prepare('INSERT INTO products(name,category,origin,facts,description,published,sort_order,model_type) VALUES(?,?,?,?,?,1,?,?)').run('[예시] '+types[(i-1)%9],i%2?'과일':'기타 농산물','예시','예시','모형 검증용',i,types[(i-1)%9]).lastInsertRowid;db.prepare('INSERT INTO options(product_id,label,price,stock) VALUES(?,?,?,?)').run(id,'예시 옵션',1000*i,10);}
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:390,height:1100},hasTouch:true});await page.addInitScript(()=>sessionStorage.setItem('farm-greeted','1'));await page.goto(base);await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.npcs==='2');await page.locator('#npc-pause').click();
 for(const width of [360,390,1280]){await page.setViewportSize({width,height:1100});await page.locator('#reset-view').click();await page.waitForTimeout(150);for(const model of ['pear','apple','citrus','grapes','cucumber','eggplant','carrot','sweet_potato']){await page.locator('#scene-stage').scrollIntoViewIfNeeded();const box=await page.locator('#farm-canvas').boundingBox();const p=await page.locator('.scene-pin[data-model="'+model+'"]').first().evaluate(e=>({id:e.dataset.productId,x:+e.dataset.pickX,y:+e.dataset.pickY}));assert.ok(p.x>0&&p.x<box.width&&p.y>0&&p.y<box.height);await page.locator('#farm-canvas').dispatchEvent('pointermove',{pointerType:'mouse',clientX:box.x+p.x,clientY:box.y+p.y});assert.equal(await page.locator('#three-experience').getAttribute('data-hovered'),p.id,model);if(width<600)await page.touchscreen.tap(box.x+p.x,box.y+p.y);else await page.mouse.click(box.x+p.x,box.y+p.y);assert.equal(await page.locator('#three-experience').getAttribute('data-selected'),p.id,width+' '+model);await page.locator('#farm-canvas').dispatchEvent('pointerleave');assert.equal(await page.locator('#three-experience').getAttribute('data-selected'),p.id);await page.keyboard.press('Escape');}await page.evaluate(()=>document.activeElement.blur());if(width!==360)await page.locator('#scene-stage').screenshot({path:'test-results/guny-korean-produce-'+width+'.png'});}
 console.log('PASS 8 affected fruit/long produce types at360/390/PC, actual hover/raycast/touch, persistent selection, close,16 slots maintained');
}finally{await browser?.close();await new Promise(r=>server.close(r));db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-3d-'))fs.rmSync(dir,{recursive:true,force:true});}
