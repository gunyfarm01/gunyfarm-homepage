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
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:390,height:1000},reducedMotion:'no-preference'});
 await page.goto(base+'/?view=3d');await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.npcs==='2');await page.locator('#scene-stage').scrollIntoViewIfNeeded();
 const samples=[];for(let i=0;i<11;i++){samples.push(await page.locator('#three-experience').evaluate(e=>({x:Number(e.dataset.npcX),positions:e.dataset.npcPositions,frames:Number(e.dataset.frames)})));if(i===3||i===9)await page.locator('#scene-stage').screenshot({path:'test-results/guny-motion-'+(i===3?'start':'later')+'.png'});await page.waitForTimeout(500);}
 console.log(JSON.stringify({samples}));
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(150);const before=await page.locator('#three-experience').getAttribute('data-npc-x');await page.locator('#npc-pause').click();await page.waitForTimeout(500);const after=await page.locator('#three-experience').getAttribute('data-npc-x');console.log(JSON.stringify({reducedToggle:{before,after,button:await page.locator('#npc-pause').textContent()}}));
 if(!process.argv.includes('--repro')){
 assert.notEqual(before,after,'explicit movement override must move');
 const positions=samples.map(s=>JSON.parse(s.positions));for(let i=0;i<2;i++){const xs=positions.map(p=>p[i].x);assert.ok(Math.max(...xs)-Math.min(...xs)>1.4);const deltas=xs.slice(1).map((x,n)=>x-xs[n]);assert.ok(deltas.some(x=>x>0)&&deltas.some(x=>x<0),'both reverse direction');}
 const changed=async()=>{const a=await page.locator('#three-experience').getAttribute('data-npc-x');await page.waitForTimeout(350);assert.notEqual(await page.locator('#three-experience').getAttribute('data-npc-x'),a);};
 await page.locator('.scene-pin').first().press('Enter');await changed();await page.locator('.popover-close').click();await changed();
 await page.locator('#npc-pause').click();await page.waitForTimeout(100);const stopped=await page.locator('#three-experience').getAttribute('data-npc-x');await page.waitForTimeout(350);assert.equal(await page.locator('#three-experience').getAttribute('data-npc-x'),stopped);
 await page.reload();await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.npcs==='2');assert.equal(await page.locator('#three-experience').getAttribute('data-motion-state'),'paused');await page.locator('#npc-pause').click();await changed();
 await page.locator('#mode-list').click();const f=await page.locator('#three-experience').getAttribute('data-frames');await page.waitForTimeout(300);assert.equal(await page.locator('#three-experience').getAttribute('data-frames'),f);await page.locator('#mode-3d').click();await changed();
 await page.setViewportSize({width:390,height:400});await page.evaluate(()=>scrollTo(0,document.body.scrollHeight));await page.waitForTimeout(250);assert.ok(await page.locator('#scene-stage').evaluate(e=>e.getBoundingClientRect().bottom<0));const off=await page.locator('#three-experience').getAttribute('data-frames');await page.waitForTimeout(350);assert.equal(await page.locator('#three-experience').getAttribute('data-frames'),off);await page.locator('#scene-stage').scrollIntoViewIfNeeded();await changed();
 console.log('PASS default two-way motion, direction reversal, selection/close, pause/resume, reduced-motion override, offscreen/list stop and resume');
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-3d-'))fs.rmSync(dir,{recursive:true,force:true});}
