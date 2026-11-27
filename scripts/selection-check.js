import {chromium} from 'playwright';
import {createApp} from '../src/app.js';
import {hashPassword} from '../src/security.js';
import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-3d-'));
const {app,db}=createApp({dataDir:dir,production:false,mode:'demo',ai:'mock',sms:'mock'});


import sharp from 'sharp';
await sharp({create:{width:180,height:180,channels:3,background:'#e3d5b4'}}).png().toFile(path.join(dir,'uploads','fixture.png'));
for(let i=1;i<=12;i++){const id=db.prepare('INSERT INTO products(name,category,origin,facts,description,published,sort_order,photo,short_intro,sales_message) VALUES(?,?,?,?,?,1,?,?,?,?)').run('[테스트] 사과 '+i,i%2?'과일':'기타 농산물','예시','예시','테스트 자료',i,i===1?'fixture.png':i===3?'missing.png':null,i===1?'관리자가 확인한 예시 소개':'',i===1?'옵션과 사진을 확인해주세요.':'').lastInsertRowid;db.prepare('INSERT INTO options(product_id,label,price,stock) VALUES(?,?,?,?)').run(id,'1kg',1000+i*100,i===2?0:10);}
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:390,height:1200},isMobile:true,hasTouch:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.npcs==='2');
 assert.equal(await page.locator('#product-popover').isHidden(),true);
 const choose=async id=>{if(await page.locator('#product-popover').isVisible())await page.locator('.popover-close').click();await page.locator('.scene-pin[data-product-id="'+id+'"]').click();await page.waitForFunction(id=>document.querySelector('#three-experience').dataset.selected===String(id),id);};
 await choose(1);assert.equal(await page.locator('#product-popover img').count(),1);await page.waitForFunction(()=>document.querySelector('#product-popover img').naturalWidth>0);assert.match(await page.locator('#npc-bubble').textContent(),/확인한 예시 소개/);
 await page.locator('#scene-stage').screenshot({path:'test-results/guny-product-photo.png'});
 await choose(2);assert.match(await page.locator('#product-popover').textContent(),/사진 준비 중/);assert.match(await page.locator('#product-popover').textContent(),/품절/);
 await choose(3);await page.waitForFunction(()=>document.querySelector('#product-popover').textContent.includes('사진 준비 중'));assert.equal(await page.locator('#product-popover img').count(),0);
 await choose(1);await choose(1);await choose(2);assert.equal(await page.locator('#product-popover a').getAttribute('href'),'/products/2');await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.speech==='1',{},{timeout:10000});assert.match(await page.locator('#npc-bubble').textContent(),/농부 2.*품절/);
 await page.locator('#scene-stage').screenshot({path:'test-results/guny-product-no-photo.png'});
 await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.speech==='general',{},{timeout:10000});
 await page.keyboard.press('Escape');assert.equal(await page.locator('#product-popover').isHidden(),true);
 await choose(1);await page.locator('.popover-close').click();assert.equal(await page.locator('#product-popover').isHidden(),true);assert.equal(await page.locator('.scene-pin[data-product-id="1"]').evaluate(e=>document.activeElement===e),true);
 await choose(1);await page.locator('.popover-close').click();await page.locator('[data-category=other]').click();await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.selected==='');assert.equal(await page.locator('#product-popover').isHidden(),true);
 await page.goBack();await page.waitForFunction(()=>document.querySelectorAll('.scene-pin').length===11);await choose(1);await page.locator('.popover-close').click();await page.locator('#scene-next').click();assert.equal(await page.locator('#product-popover').isHidden(),true);await page.locator('#scene-prev').click();
 for(const width of [360,390,1280]){await page.setViewportSize({width,height:1000});await choose(1);const rect=await page.locator('#product-popover').boundingBox();assert.ok(rect.x>=0&&rect.x+rect.width<=width);assert.ok(rect.y>=0&&rect.y+rect.height<=1000);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.locator('.popover-close').click();}
 await choose(1);await page.locator('#product-popover a').click();await page.waitForURL(base+'/products/1');assert.equal(await page.getByRole('button',{name:'로그인 후 주문하기',exact:true}).count(),1);
 assert.deepEqual(errors,[]);console.log('PASS selection: image/missing/broken, A-B cancellation, intro then sales then general, Escape/close focus, category/back clears, 360/390/1280, accurate purchase route');
}finally{await browser?.close();await new Promise(r=>server.close(r));db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-3d-'))fs.rmSync(dir,{recursive:true,force:true});}
