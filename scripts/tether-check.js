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
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:390,height:1000},reducedMotion:'reduce'});
 await page.goto(base+'/?view=3d');await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.npcs==='2');
 const choose=async id=>{await page.locator('.scene-pin[data-product-id="'+id+'"]').click();await page.waitForTimeout(100);};
 const state=()=>page.locator('#selection-tether').evaluate(e=>({attribute:e.getAttribute('hidden'),property:e.hidden,display:getComputedStyle(e).display,rects:e.getClientRects().length}));
 const verify=async(label)=>{
 await page.waitForTimeout(180);
 assert.equal(await page.locator('#three-experience').getAttribute('data-selected'),'');
 const before=await page.locator('#scene-stage').screenshot();
 const normal=await state();
 await page.locator('#selection-tether').evaluate(e=>e.style.display='none');const after=await page.locator('#scene-stage').screenshot();
 await page.locator('#selection-tether').evaluate(e=>e.style.removeProperty('display'));
 const a=await sharp(before).ensureAlpha().raw().toBuffer(),b=await sharp(after).ensureAlpha().raw().toBuffer();let changed=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])changed++;
 console.log(JSON.stringify({label,normal,changedPixels:changed}));
 if(!process.argv.includes('--repro')){assert.equal(changed,0,'closed tether has painted pixels');assert.equal(normal.display,'none');}
 };
 await choose(1);await page.locator('.popover-close').click();await verify('close');
 if(process.argv.includes('--repro')){await page.locator('#scene-stage').screenshot({path:'test-results/tether-before-fix.png'});}
 else{
 await page.waitForTimeout(7500);await page.locator('#turn-right').click();await verify('after wait and camera');
 await choose(2);await page.keyboard.press('Escape');await verify('Escape');
 await choose(1);await choose(2);await page.locator('.popover-close').click();await verify('fast A B close');
 await choose(1);await page.locator('[data-category=other]').click();await page.waitForFunction(()=>document.querySelector('[data-category=other]').getAttribute('aria-current')==='page');await verify('category');
 await page.locator('[data-category=all]').click();await page.waitForFunction(()=>document.querySelectorAll('.scene-pin').length===11);await choose(1);await page.locator('#scene-next').click();await verify('page');
 await page.locator('#scene-prev').click();await choose(1);await page.locator('#mode-list').click();assert.equal((await state()).display,'none');await page.locator('#mode-3d').click();await verify('list round trip');
 await page.emulateMedia({reducedMotion:'no-preference'});await page.locator('#npc-pause').click();await choose(1);await page.locator('.popover-close').click();await verify('paused animation');
 await page.setViewportSize({width:1280,height:1000});await choose(2);await page.locator('.popover-close').click();await verify('desktop');
 await page.setViewportSize({width:390,height:1000});await page.locator('#reset-view').click();await page.waitForTimeout(200);await page.locator('#scene-stage').screenshot({path:'test-results/guny-closed-no-tether.png'});
 console.log('PASS closed tether visibility/pixel checks across dismissal paths');
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-3d-'))fs.rmSync(dir,{recursive:true,force:true});}
