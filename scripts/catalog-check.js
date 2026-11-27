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
 browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:390,height:1000},isMobile:true,hasTouch:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.webgl==='ready');
 const ids=[];for(let n=0;n<3;n++){
 if(n)await page.locator('#scene-next').click();
 const links=await page.locator('.scene-pin').evaluateAll(es=>es.map(e=>e.textContent));assert.equal(links.length,n===2?8:11);
 for(let k=0;k<links.length;k++){await page.locator('.scene-pin').nth(k).press('Enter');ids.push(Number((await page.locator('#product-popover a').getAttribute('href')).split('/').pop()));}
 }
 assert.deepEqual(ids,Array.from({length:30},(_,i)=>i+1));assert.equal(await page.locator('#scene-next').isDisabled(),true);
 for(const id of ids){const r=await page.request.get(base+'/products/'+id);assert.equal(r.status(),200);}
 await page.reload();await page.waitForFunction(()=>document.querySelector('#three-experience')?.dataset.page==='3');
 while(!(await page.locator('#scene-prev').isDisabled()))await page.locator('#scene-prev').click();await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:'test-results/guny-farm-30-shop.png'});
 await page.locator('#mode-list').click();assert.equal(await page.locator('.list-product').count(),30);
 await page.locator('#catalog-q').fill('사과');await page.locator('#catalog-search button').click();await page.waitForFunction(()=>document.querySelectorAll('.list-product').length===15);
 await page.locator('[data-category=other]').click();await page.waitForFunction(()=>document.querySelectorAll('.list-product').length===0);assert.equal(await page.locator('.counter-empty').count(),1);
 await page.goBack();await page.waitForFunction(()=>document.querySelectorAll('.list-product').length===15);assert.equal(await page.locator('#stall-list').isVisible(),true);assert.equal(await page.locator('#catalog-q').inputValue(),'사과');
 await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:'test-results/guny-farm-30-search.png'});
 for(const width of [360,390,1280]){await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
 await page.goto(base+'/?q=31&view=list');assert.equal(await page.locator('.list-product').count(),0);
 db.prepare('UPDATE products SET published=1 WHERE id=31').run();await page.reload();assert.equal(await page.locator('.list-product').count(),1);
 await page.goto(base+'/?view=3d&page=3');await page.waitForFunction(()=>document.querySelector('#three-experience')?.dataset.page==='3');assert.equal(await page.locator('.scene-pin').count(),9);
 await page.goto(base+'/login');await page.getByLabel('휴대폰 번호',{exact:true}).fill('01011112222');await page.getByLabel('비밀번호',{exact:true}).fill('test-password-12345');await page.getByRole('button',{name:'로그인',exact:true}).click();await page.waitForURL(base+'/admin');
 await page.goto(base+'/admin/products/31');await page.locator('[name=sort_order]').fill('0');await page.locator('[name=reviewed]').check();await page.getByRole('button',{name:'정보 저장',exact:true}).click();await page.waitForLoadState();
 assert.equal(db.prepare('SELECT sort_order FROM products WHERE id=31').get().sort_order,0);
 await page.goto(base+'/?view=list');assert.equal(await page.locator('.list-product').first().getAttribute('href'),'/products/31');
 assert.deepEqual(errors,[]);console.log('PASS: 30 unique purchases; 31 allowed; last page; search/category/history; empty/one; admin order; widths360/390/1280');
}finally{await browser?.close();await new Promise(r=>server.close(r));db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-3d-'))fs.rmSync(dir,{recursive:true,force:true});}
