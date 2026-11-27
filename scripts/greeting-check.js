import {chromium} from 'playwright';
import {createApp} from '../src/app.js';
import {hashPassword} from '../src/security.js';
import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-3d-'));
const {app,db}=createApp({dataDir:dir,production:false,mode:'demo',ai:'mock',sms:'mock'});


import sharp from 'sharp';
await sharp({create:{width:180,height:180,channels:3,background:'#e3d5b4'}}).png().toFile(path.join(dir,'uploads','fixture.png'));
for(let i=1;i<=12;i++){const id=db.prepare('INSERT INTO products(name,category,origin,facts,description,published,sort_order,photo,short_intro,sales_message) VALUES(?,?,?,?,?,1,?,?,?,?)').run('[예시] '+['사과','배','감자','고구마','옥수수','복숭아','포도','자두'][i%8],i%2?'과일':'기타 농산물','예시','예시','테스트 자료',i,i===1?'fixture.png':i===3?'missing.png':null,i===1?'관리자가 확인한 예시 소개':'',i===1?'옵션과 사진을 확인해주세요.':'').lastInsertRowid;db.prepare('INSERT INTO options(product_id,label,price,stock) VALUES(?,?,?,?)').run(id,'1kg',1000+i*100,i===2?0:10);}

const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});const ctx=await browser.newContext({viewport:{width:390,height:1100},isMobile:true,hasTouch:true});const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.speech==='greeting');
 assert.match(await page.locator('#npc-bubble').textContent(),/어서오세요/);
 assert.ok((await page.locator('.scene-pin').allTextContents()).every(t=>t===''));assert.ok((await page.locator('.scene-pin').allTextContents()).every(t=>!/^\d+\./.test(t)));
 assert.ok(await page.locator('.scene-pin').first().getAttribute('aria-label'));
 await page.locator('#scene-stage').screenshot({path:'test-results/guny-welcome-no-badges.png'});
 await page.locator('.scene-pin[data-product-id="2"]').press('Enter');await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.speech==='0');assert.ok(!(await page.locator('#npc-bubble').textContent()).includes('어서오세요'));
 await page.locator('#scene-stage').screenshot({path:'test-results/guny-selected-no-badges.png'});
 await page.waitForTimeout(6200);assert.equal(await page.locator('#three-experience').getAttribute('data-speech'),'0');
 await page.locator('.popover-close').click();await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.speech==='general');
 await page.locator('[data-category=fruit]').click();await page.waitForFunction(()=>document.querySelector('[data-category=fruit]').getAttribute('aria-current')==='page');assert.notEqual(await page.locator('#three-experience').getAttribute('data-speech'),'greeting');
 await page.reload();await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.npcs==='2');assert.equal(await page.locator('#three-experience').getAttribute('data-speech'),'general');
 const reduced=await browser.newContext({reducedMotion:'reduce',viewport:{width:360,height:900}});const qp=await reduced.newPage();await qp.goto(base);await qp.locator('#mode-3d').click();await qp.waitForFunction(()=>document.querySelector('#three-experience').dataset.speech==='greeting');await qp.locator('#npc-pause').click();await qp.locator('#npc-pause').click();await qp.waitForFunction(()=>document.querySelector('#three-experience').dataset.speech==='general',{},{timeout:9000});await reduced.close();
 assert.deepEqual(errors,[]);console.log('PASS greeting: no visible slot numbers, named access targets, first visit, selection interrupts greeting, close/category/reload no repeat, reduced-motion + pause greeting completion');
}finally{await browser?.close();await new Promise(r=>server.close(r));db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-3d-'))fs.rmSync(dir,{recursive:true,force:true});}
