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
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:390,height:1100},reducedMotion:'no-preference'});
 await page.addInitScript(()=>{sessionStorage.setItem('farm-npc-paused','1');sessionStorage.setItem('farm-view','list');});
 await page.goto(base);await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.npcs==='2');
 const read=()=>page.locator('#three-experience').evaluate(e=>JSON.parse(e.dataset.npcPositions));assert.equal(await page.locator('#three-experience').getAttribute('data-motion-state'),'running');
 let captured=false;const samples=[];for(let i=0;i<20;i++){samples.push(await read());if(!captured&&samples.at(-1).some(p=>p.state==='tidy'&&p.bend>.3)){await page.locator('#scene-stage').screenshot({path:'test-results/guny-farmers-tidying.png'});captured=true;}await page.waitForTimeout(450);}
 for(let n=0;n<2;n++){assert.ok(samples.some(p=>p[n].state==='walk'));assert.ok(samples.some(p=>p[n].state==='tidy'&&Math.abs(p[n].bend)>.1&&Math.abs(p[n].arm)>.5));assert.ok(samples.some(p=>p[n].state==='recover'));assert.ok(Math.hypot(Math.max(...samples.map(p=>p[n].x))-Math.min(...samples.map(p=>p[n].x)),Math.max(...samples.map(p=>p[n].z))-Math.min(...samples.map(p=>p[n].z)))>.7);}
 assert.ok(samples.some(p=>p[0].state!==p[1].state));console.log(JSON.stringify({workSamples:samples}));
 await page.locator('.scene-pin').first().press('Enter');await page.waitForFunction(()=>JSON.parse(document.querySelector('#three-experience').dataset.npcPositions)[0].state==='introduce');const x=(await read())[0].x;await page.waitForTimeout(500);assert.equal((await read())[0].x,x);
 await page.locator('.popover-close').click();await page.waitForFunction(()=>JSON.parse(document.querySelector('#three-experience').dataset.npcPositions)[0].state!=='introduce');
 await page.locator('#npc-pause').click();await page.waitForTimeout(100);const frozen=await read();await page.waitForTimeout(400);assert.deepEqual(await read(),frozen);
 await page.locator('[data-category=fruit]').click();await page.waitForFunction(()=>document.querySelector('[data-category=fruit]').getAttribute('aria-current')==='page');assert.equal(await page.locator('#three-experience').getAttribute('data-motion-state'),'paused');
 await page.reload();await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.npcs==='2');assert.equal(await page.locator('#three-experience').getAttribute('data-motion-state'),'running');
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(150);assert.equal(await page.locator('#three-experience').getAttribute('data-motion-state'),'running');await page.reload();await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.npcs==='2');const gentle=await read();await page.waitForTimeout(1500);assert.notDeepEqual(await read(),gentle);await page.locator('#npc-pause').click();await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));await page.waitForTimeout(500);assert.equal(await page.locator('#three-experience').getAttribute('data-motion-state'),'running');
 await page.locator('#mode-list').click();const count=await page.locator('#three-experience').getAttribute('data-frames');await page.waitForTimeout(250);assert.equal(await page.locator('#three-experience').getAttribute('data-frames'),count);await page.locator('#mode-3d').click();await page.waitForTimeout(200);assert.ok(Number(await page.locator('#three-experience').getAttribute('data-frames'))>Number(count));
 const reducedPage=await browser.newPage({viewport:{width:390,height:1100},reducedMotion:'reduce'});await reducedPage.addInitScript(()=>{sessionStorage.setItem('farm-view','list');sessionStorage.setItem('farm-npc-paused','1');});await reducedPage.goto(base);await reducedPage.waitForFunction(()=>document.querySelector('#three-experience').dataset.npcs==='2');const points=[];for(let i=0;i<24;i++){points.push(await reducedPage.locator('#three-experience').evaluate(e=>JSON.parse(e.dataset.npcPositions)));await reducedPage.waitForTimeout(450);}for(let n=0;n<2;n++)assert.ok(points.some(p=>Math.hypot(p[n].x-points[0][n].x,p[n].z-points[0][n].z)>.1));console.log('PASS reduced fresh no-input world-position changes',JSON.stringify([points[0],points.at(-1)]));await reducedPage.close();
 console.log('PASS fresh auto start ignores old pause; two independent walk/tidy/recover cycles; gesture changes; speaker pauses then resumes; visit pause retained; reload starts; reduced automatic gentle movement + persisted pageshow restart; list pause/resume');
}finally{await browser?.close();await new Promise(r=>server.close(r));db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-3d-'))fs.rmSync(dir,{recursive:true,force:true});}
