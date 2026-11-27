import {chromium} from 'playwright';
import {createApp} from '../src/app.js';
import {hashPassword} from '../src/security.js';
import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-3d-'));
const {app,db}=createApp({dataDir:dir,production:false,mode:'demo',ai:'mock',sms:'mock'});

for(let i=1;i<=31;i++){
 const id=db.prepare('INSERT INTO products(name,category,origin,facts,description,published,sort_order) VALUES(?,?,?,?,?,1,?)').run('[예시] '+(i%2?'사과':'감자')+' '+String(i).padStart(2,'0'),i%2?'과일':'기타 농산물','테스트','테스트','실제 판매 상품 아님',i).lastInsertRowid;
 db.prepare('INSERT INTO options(product_id,label,price,stock) VALUES(?,?,?,?)').run(id,'1kg',1000+i*100,i===2?0:10);
}
db.prepare('UPDATE products SET published=0 WHERE id=31').run();
db.prepare("INSERT INTO users(name,phone,hash,role) VALUES(?,?,?,'admin')").run('테스트 관리자','01011112222',await hashPassword('test-password-12345'));

const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:390,height:1000},isMobile:true,hasTouch:true});
 await page.goto(base);await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.webgl==='ready');
 assert.equal(await page.locator('#scene-selection,#scene-jump,#product-choices,.scene-paging').count(),0);
 assert.equal(await page.locator('#scene-stage #scene-next').count(),1);
 const box=await page.locator('#scene-next').boundingBox();assert.ok(box.width>=44&&box.height>=44);
 await page.locator('.scene-pin').first().focus();await page.keyboard.press('Enter');assert.equal(await page.locator('#product-popover a').getAttribute('href'),'/products/1');
 await page.locator('#scene-next').focus();await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.page==='2');assert.equal(await page.locator('#product-popover').isHidden(),true);assert.equal(await page.locator('#selection-tether').evaluate(e=>getComputedStyle(e).display),'none');
 await page.goBack();await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.page==='1');
 for(const width of [360,390,1280]){await page.setViewportSize({width,height:1000});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
 await page.setViewportSize({width:390,height:1000});await page.evaluate(()=>scrollTo(0,0));await page.setViewportSize({width:390,height:1500});await page.mouse.click(5,5);await page.locator('.three-shop').screenshot({path:'test-results/guny-scene-only-navigation.png'});
 await page.locator('#mode-list').click();assert.equal(await page.locator('.list-product').count(),30);await page.locator('.list-product').first().click();await page.waitForURL(base+'/products/1');
 for(const count of [0,1,7,11]){db.prepare('UPDATE products SET published=(id<=?)').run(count);await page.goto(base+'/?view=3d');await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.webgl==='ready');assert.equal(await page.locator('#scene-prev').isHidden(),true);assert.equal(await page.locator('#scene-next').isHidden(),true);}
 console.log('PASS no duplicate lower UI; scene arrow keyboard/touch>=44; history and selection cleanup; 360/390/PC; list purchase; arrows hidden 0/1/7');
}finally{await browser?.close();await new Promise(r=>server.close(r));db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-3d-'))fs.rmSync(dir,{recursive:true,force:true});}
