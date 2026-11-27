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
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:390,height:1100},isMobile:true,hasTouch:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.npcs==='2');
 assert.equal(await page.locator('.scene-pin').count(),11);assert.equal(new Set(await page.locator('.scene-pin').evaluateAll(es=>es.map(e=>e.dataset.model))).size,9);
 for(const width of [360,390,1280]){await page.setViewportSize({width,height:1100});await page.locator('#scene-stage').scrollIntoViewIfNeeded();await page.waitForTimeout(100);const pins=await page.locator('.scene-pin').evaluateAll(es=>es.map(e=>({r:e.getBoundingClientRect().toJSON(),hidden:e.hidden})));assert.ok(pins.every(p=>!p.hidden&&p.r.x>=0&&p.r.right<=width));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
 await page.setViewportSize({width:390,height:1100});await page.locator('#reset-view').click();await page.locator('#scene-stage').screenshot({path:'test-results/guny-island-11-mobile.png'});
 // Real-time route samples: behind, outer ends, and inner side work lanes.
 const samples=[];for(let n=0;n<70;n++){samples.push(await page.locator('#three-experience').evaluate(e=>JSON.parse(e.dataset.npcPositions)));await page.waitForTimeout(500);}
 const collides=(p,c)=>Math.abs(p.x-c.x)<c.w/2+.39&&Math.abs(p.z-c.z)<c.d/2+.39;
 for(const pair of samples){for(const p of pair)for(const c of [{x:0,z:-.85,w:6.8,d:1.3},{x:-2.7,z:1.4,w:1.4,d:3.25},{x:2.7,z:1.4,w:1.4,d:3.25},{x:0,z:1.25,w:2.2,d:2.2}])assert.ok(!collides(p,c),'NPC counter collision '+JSON.stringify(p));assert.ok(Math.hypot(pair[0].x-pair[1].x,pair[0].z-pair[1].z)>.8);}
 for(let i=0;i<2;i++)assert.ok(samples.some(p=>Math.abs(p[i].x-((i?1:-1)*1.55))<.05&&p[i].z>1),'inner side reached '+i);
 console.log(JSON.stringify({npcRanges:[0,1].map(i=>({minX:Math.min(...samples.map(p=>p[i].x)),maxX:Math.max(...samples.map(p=>p[i].x)),maxZ:Math.max(...samples.map(p=>p[i].z))}))}));
 await page.setViewportSize({width:1280,height:1100});await page.locator('#turn-right').click();await page.locator('#scene-stage').screenshot({path:'test-results/guny-island-11-angle.png'});
 for(const count of [0,1,7,11,12,30,31]){db.prepare('UPDATE products SET published=(id<=?)').run(count);await page.goto(base+'/?view=3d');await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.npcs==='2');const ids=[];for(let n=0;n<Math.max(1,Math.ceil(count/11));n++){if(n)await page.locator('#scene-next').click();const items=await page.locator('.scene-pin').count();for(let k=0;k<items;k++){await page.locator('.scene-pin').nth(k).press('Enter');ids.push(Number((await page.locator('#product-popover a').getAttribute('href')).split('/').pop()));await page.locator('.popover-close').click();}}assert.deepEqual(ids,Array.from({length:count},(_,i)=>i+1));}
 assert.deepEqual(errors,[]);console.log('PASS 11 slots + nine models + 0/1/7/11/12/30/31 links + mobile/PC + actual safe NPC side route');
}finally{await browser?.close();await new Promise(r=>server.close(r));db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-3d-'))fs.rmSync(dir,{recursive:true,force:true});}
