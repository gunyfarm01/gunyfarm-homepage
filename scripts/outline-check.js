import {chromium} from 'playwright';
import {createApp} from '../src/app.js';
import {hashPassword} from '../src/security.js';
import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-3d-'));
const {app,db}=createApp({dataDir:dir,production:false,mode:'demo',ai:'mock',sms:'mock'});


import sharp from 'sharp';
await sharp({create:{width:180,height:180,channels:3,background:'#e3d5b4'}}).png().toFile(path.join(dir,'uploads','fixture.png'));
for(let i=1;i<=8;i++){const id=db.prepare('INSERT INTO products(name,category,origin,facts,description,published,sort_order,photo,short_intro,sales_message) VALUES(?,?,?,?,?,1,?,?,?,?)').run('[예시] '+['사과','배','감자','고구마','옥수수','복숭아','포도','자두'][i-1],i%2?'과일':'기타 농산물','예시','예시','테스트 자료',i,i===1?'fixture.png':i===3?'missing.png':null,i===1?'관리자가 확인한 예시 소개':'',i===1?'옵션과 사진을 확인해주세요.':'').lastInsertRowid;db.prepare('INSERT INTO options(product_id,label,price,stock) VALUES(?,?,?,?)').run(id,'1kg',1000+i*100,i===2?0:10);}


const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:1280,height:1100},reducedMotion:'reduce'});
 await page.goto(base+'/?view=3d');await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.npcs==='2');
 const point=async id=>{const rect=await page.locator('#farm-canvas').boundingBox();const p=await page.locator('.scene-pin[data-product-id="'+id+'"]').evaluate(e=>({x:+e.dataset.pickX,y:+e.dataset.pickY}));return{x:rect.x+p.x,y:rect.y+p.y};};
 const hover=async id=>{const p=await point(id);await page.mouse.move(p.x,p.y);await page.waitForFunction(id=>document.querySelector('#three-experience').dataset.hovered===String(id),id);};
 await page.locator('.scene-pin').first().press('Enter');await page.locator('.popover-close').click();await page.mouse.move(5,5);await page.waitForTimeout(150);
 const baseline=await page.locator('#farm-canvas').screenshot();await hover(1);const highlighted=await page.locator('#farm-canvas').screenshot();assert.ok(!baseline.equals(highlighted),'hover must visibly change rendered pixels');assert.equal(await page.locator('#product-popover').isHidden(),true);
 await page.locator('#scene-stage').screenshot({path:'test-results/guny-product-hover-outline.png'});
 await page.mouse.move(5,5);await page.waitForFunction(()=>!document.querySelector('#three-experience').dataset.hovered);await page.waitForTimeout(100);const cleared=await page.locator('#farm-canvas').screenshot();assert.ok(baseline.equals(cleared),'leave restores actual pixels');
 await hover(1);await page.mouse.down();await page.mouse.up();await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.selected==='1');await page.mouse.move(5,5);assert.equal(await page.locator('#three-experience').getAttribute('data-selected'),'1');
 assert.equal(await page.locator('.popover-picture').evaluate(e=>getComputedStyle(e).borderTopWidth),'4px');
 await page.setViewportSize({width:390,height:1000});await page.waitForTimeout(100);await page.locator('#scene-stage').screenshot({path:'test-results/guny-product-selected-outline.png'});
 await page.locator('.scene-pin[data-product-id="2"]').press('Enter');assert.equal(await page.locator('#three-experience').getAttribute('data-selected'),'2');await page.locator('.popover-close').click();assert.equal(await page.locator('#three-experience').getAttribute('data-selected'),'');assert.equal(await page.locator('#selection-tether').evaluate(e=>getComputedStyle(e).display),'none');
 const rect=await page.locator('#farm-canvas').boundingBox();await page.mouse.move(rect.x+rect.width/2,rect.y+20);assert.equal(await page.locator('#three-experience').getAttribute('data-hovered'),'');
 await page.locator('.scene-pin').first().focus();await page.keyboard.press('Enter');assert.equal(await page.locator('#three-experience').getAttribute('data-selected'),'1');await page.keyboard.press('Escape');
 const mobile=await browser.newContext({viewport:{width:390,height:1000},hasTouch:true,isMobile:true,reducedMotion:'reduce'});const mp=await mobile.newPage();await mp.goto(base+'/?view=3d');await mp.waitForFunction(()=>document.querySelector('#three-experience').dataset.npcs==='2');await mp.locator('.scene-pin').first().tap();assert.equal(await mp.locator('#three-experience').getAttribute('data-selected'),'1');assert.equal(await mp.locator('#three-experience').getAttribute('data-hovered'),'');await mobile.close();
 console.log('PASS hover visible pixel change and exact leave restore; click persists; photo border4px; other/close; background ignored; keyboard + touch');
}finally{await browser?.close();await new Promise(r=>server.close(r));db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-3d-'))fs.rmSync(dir,{recursive:true,force:true});}
