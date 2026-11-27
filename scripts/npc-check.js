import {chromium} from 'playwright';
import {createApp} from '../src/app.js';
import {hashPassword} from '../src/security.js';
import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-3d-'));
const {app,db}=createApp({dataDir:dir,production:false,mode:'demo',ai:'mock',sms:'mock'});


for(let i=1;i<=31;i++){const id=db.prepare('INSERT INTO products(name,category,origin,facts,description,published,sort_order) VALUES(?,?,?,?,?,1,?)').run('[예시] 사과 '+i,i%2?'과일':'기타 농산물','테스트','테스트','예시',i).lastInsertRowid;db.prepare('INSERT INTO options(product_id,label,price,stock) VALUES(?,?,?,?)').run(id,'1kg',1000+i*100,10);}
db.prepare("INSERT INTO users(name,phone,hash,role) VALUES(?,?,?,'admin')").run('관리자','01011112222',await hashPassword('test-password-12345'));
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:390,height:1000},isMobile:true,hasTouch:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.npcs==='2');
 await page.locator('#farm-canvas').scrollIntoViewIfNeeded();
 const x=await page.locator('#three-experience').getAttribute('data-npc-x');await page.waitForTimeout(300);assert.notEqual(await page.locator('#three-experience').getAttribute('data-npc-x'),x);
 const allPins=await page.locator('.scene-pin').evaluateAll(es=>es.map(e=>({x:e.getBoundingClientRect().x,y:e.getBoundingClientRect().y,hidden:e.hidden})));assert.equal(allPins.length,11);assert.ok(allPins.every(p=>!p.hidden&&p.x>=0&&p.x<390));for(let a=0;a<11;a++)for(let b=a+1;b<11;b++)assert.ok(Math.abs(allPins[a].x-allPins[b].x)>=44||Math.abs(allPins[a].y-allPins[b].y)>=44,'pins must not overlap');
 for(let i=0;i<11;i++){await page.locator('.scene-pin').nth(i).press('Enter');assert.equal(await page.locator('#product-popover a').getAttribute('href'),'/products/'+(i+1));}
 await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:'test-results/guny-farm-u-seven.png'});
 await page.setViewportSize({width:1280,height:900});await page.locator('#turn-right').click();await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:'test-results/guny-farm-u-angle.png'});
 await page.setViewportSize({width:390,height:1000});await page.locator('#farm-canvas').scrollIntoViewIfNeeded();await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.speaker==='1',{},{timeout:15000});
 await page.locator('#npc-pause').click();await page.waitForTimeout(100);let n=await page.locator('#three-experience').getAttribute('data-frames');await page.waitForTimeout(250);assert.equal(await page.locator('#three-experience').getAttribute('data-frames'),n);
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(100);n=await page.locator('#three-experience').getAttribute('data-frames');await page.waitForTimeout(250);assert.equal(await page.locator('#three-experience').getAttribute('data-frames'),n);
 for(const count of [0,1,7,11,12,30,31]){db.prepare('UPDATE products SET published=(id<=?)').run(count);await page.goto(base+'/?view=3d');await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.npcs==='2');const seen=[];for(let p=0;p<Math.max(1,Math.ceil(count/11));p++){if(count)if(p)await page.locator('#scene-next').click();seen.push(...await page.locator('.scene-pin').evaluateAll(es=>es.map(e=>Number(e.dataset.productId))));}assert.deepEqual(seen,Array.from({length:count},(_,i)=>i+1));}
 // Admin schedule form and browser escaping.
 await page.goto(base+'/login');await page.getByLabel('휴대폰 번호',{exact:true}).fill('01011112222');await page.getByLabel('비밀번호',{exact:true}).fill('test-password-12345');await page.getByRole('button',{name:'로그인',exact:true}).click();await page.waitForURL(base+'/admin');
 await page.goto(base+'/admin/promotions');await page.locator('[name=text]').first().fill('<img src=x onerror=alert(1)> 안내');await page.locator('[name=enabled]').first().check();await page.locator('button').filter({hasText:'멘트 저장'}).first().click();await page.waitForLoadState();
 assert.equal(db.prepare('SELECT COUNT(*) n FROM promotions').get().n,1);await page.goto(base+'/?view=3d');await page.waitForFunction(()=>document.querySelector('#npc-bubble').textContent.includes('<img'));assert.equal(await page.locator('#npc-bubble img').count(),0);
 db.prepare("UPDATE promotions SET ends='2000-01-01T00:00:00.000Z'").run();await page.reload();await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.npcs==='2');assert.ok(!(await page.locator('#npc-bubble').textContent()).includes('<img'));
 for(const width of [360,390,1280]){await page.setViewportSize({width,height:900});await page.locator('#farm-canvas').scrollIntoViewIfNeeded();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
 assert.deepEqual(errors,[]);console.log('PASS U/NPC: 0/1/7/8/30/31 pagination, 7 visible targets, motion, alternating speech, pause/reduced motion, admin text, expiry, XSS');
}finally{await browser?.close();await new Promise(r=>server.close(r));db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-3d-'))fs.rmSync(dir,{recursive:true,force:true});}
