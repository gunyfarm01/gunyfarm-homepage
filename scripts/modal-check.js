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
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 db.prepare('UPDATE products SET name=?,photo=? WHERE id=1').run('긴 상품 이름 '.repeat(10),'missing.jpg');db.prepare('UPDATE options SET stock=0 WHERE product_id=1').run();
 await page.goto(base);await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.npcs==='2');
 for(const width of [360,390,1280]){await page.setViewportSize({width,height:844});await page.locator('#scene-stage').scrollIntoViewIfNeeded();await page.locator('#turn-right').click();await page.waitForTimeout(150);const before=await page.locator('#three-experience').getAttribute('data-yaw');const height=await page.locator('#scene-stage').evaluate(e=>e.clientHeight);const scroll=await page.evaluate(()=>scrollY);await page.locator('.scene-pin').first().press('Enter');await page.waitForTimeout(250);
 const box=await page.locator('#product-popover').boundingBox();assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=width+1&&box.y+box.height<=844);assert.equal(await page.locator('#scene-stage').evaluate(e=>e.clientHeight),height);assert.equal(await page.evaluate(()=>scrollY),scroll);assert.equal(await page.locator('#three-experience').getAttribute('data-yaw'),before);assert.equal(await page.locator('.popover-close').evaluate(e=>e===document.activeElement),true);assert.match(await page.locator('#product-popover').innerText(),/품절/);assert.match(await page.locator('.popover-picture').innerText(),/사진 준비 중/);assert.equal(await page.locator('#selection-tether').evaluate(e=>getComputedStyle(e).display),'none');
 for(let i=0;i<5;i++){await page.keyboard.press('Tab');assert.ok(await page.evaluate(()=>document.querySelector('#product-popover').contains(document.activeElement)));}
 const overlap=await page.evaluate(()=>{const b=document.querySelector('#npc-bubble'),p=document.querySelector('#product-popover');if(b.hidden)return false;const x=b.getBoundingClientRect(),y=p.getBoundingClientRect();return x.left<y.right&&x.right>y.left&&x.top<y.bottom&&x.bottom>y.top;});assert.equal(overlap,false);
 await page.keyboard.press('Escape');assert.equal(await page.locator('#product-popover').isVisible(),false);assert.equal(await page.locator('.scene-pin').first().evaluate(e=>e===document.activeElement),true);assert.notEqual(await page.evaluate(()=>document.body.style.overflow),'hidden');assert.equal(await page.locator('#three-experience').getAttribute('data-yaw'),before);
 await page.locator('.scene-pin').nth(1).press('Enter');assert.equal(await page.locator('#product-popover a').getAttribute('href'),'/products/2');await page.mouse.click(2,2);assert.equal(await page.locator('#product-popover').isVisible(),false);
 await page.locator('.scene-pin').nth(8).press('Enter');await page.locator('#product-popover a').focus();if(width===390||width===1280)await page.screenshot({path:'test-results/guny-modal-'+width+'.png'});await page.locator('.popover-close').click();
 }
 for(let i=0;i<5;i++){await page.locator('.scene-pin').nth(i).press('Enter');await page.locator('.popover-close').click();}
 await page.locator('.scene-pin').first().press('Enter');await page.evaluate(()=>dispatchEvent(new PopStateEvent('popstate')));assert.equal(await page.locator('#product-popover').isVisible(),false);
 assert.deepEqual(errors,[]);console.log('PASS centered modal 360/390/PC, long name/broken photo/stock, focus trap/restore, Escape/backdrop/back, stable scene/camera/scroll, repeated selection, NPC non-overlap and purchase links');
}finally{await browser?.close();await new Promise(r=>server.close(r));db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-3d-'))fs.rmSync(dir,{recursive:true,force:true});}
