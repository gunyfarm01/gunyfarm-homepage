import {createApp} from '../src/app.js';
import {hashPassword} from '../src/security.js';
import {chromium} from 'playwright';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'guny-category-'));
const {app,db}=createApp({dataDir:tmp,production:false,mode:'demo',ai:'mock',sms:'mock'});
for(const [name,category,label,price,stock] of [['[예시] 가을 배','과일','가정용 3kg',18000,8],['[예시] 햇고구마','작물','한 상자 2kg',12000,0],['[예시] 제철 사과','과일','가정용 3kg',22000,10]]){
 const id=db.prepare('INSERT INTO products(name,category,origin,facts,description,published,shipping) VALUES(?,?,?,?,?,1,3000)').run(name,category,'데모 원산지','예시 정보','실제 판매 상품이 아닌 테스트용 예시입니다.').lastInsertRowid;
 db.prepare('INSERT INTO options(product_id,label,price,stock) VALUES(?,?,?,?)').run(id,label,price,stock);
}
db.prepare("INSERT INTO users(name,phone,hash,role) VALUES(?,?,?,'admin')").run('테스트 관리자','01011112222',await hashPassword('test-password-12345'));
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
 fs.mkdirSync('test-results',{recursive:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base,{waitUntil:'networkidle'});await page.locator('#mode-list').click();assert.equal(await page.locator('.game-product').count(),3);assert.equal(await page.locator('.list-product').count(),3);assert.match(await page.locator('.list-product[href="/products/2"]').textContent(),/품절/);
 await page.evaluate(()=>{window.originalSky=document.querySelector('#scene-stage');});
 await page.screenshot({path:'test-results/guny-farm-counter-v4-all.png'});

 await page.locator('[data-category=fruit]').click();await page.waitForURL(u=>u.searchParams.get('category')==='fruit');assert.equal(await page.locator('.game-product').count(),2);
 assert.ok(await page.evaluate(()=>window.originalSky===document.querySelector('#scene-stage')));
 assert.equal(await page.locator('[data-category=fruit]').getAttribute('aria-current'),'page');
 assert.equal(await page.locator('.game-product[href="/products/2"]').count(),0);
 await page.evaluate(()=>{document.activeElement?.blur();window.scrollTo(0,0);});await page.screenshot({path:'test-results/guny-farm-counter-v4-fruit.png'});
 await page.locator('[data-category=other]').click();await page.waitForURL(u=>u.searchParams.get('category')==='other');assert.equal(await page.locator('.game-product').count(),1);assert.equal(await page.locator('.game-product').getAttribute('href'),'/products/2');assert.equal(db.prepare('SELECT category FROM products WHERE id=2').get().category,'작물');
 await page.goBack();await page.waitForFunction(()=>document.querySelector('[data-category=fruit]').getAttribute('aria-current')==='page');assert.equal(await page.locator('.game-product').count(),2);
 await page.reload();assert.equal(await page.locator('.game-product').count(),2);
 await page.locator('[data-category=all]').click();await page.waitForURL(u=>u.searchParams.get('category')==='all');
 const metrics=await page.evaluate(()=>{
 const rgb=s=>s.match(/[\d.]+/g).slice(0,3).map(Number);
 const lum=c=>{const a=c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return a[0]*.2126+a[1]*.7152+a[2]*.0722;};
 return ['.category-tabs a[aria-current]','.list-product h2','.list-product strong','.list-product p','.list-product span'].map(sel=>{
 const e=document.querySelector(sel);let a=e,bg;while(a){bg=getComputedStyle(a).backgroundColor;if(bg!=='rgba(0, 0, 0, 0)'&&bg!=='transparent')break;a=a.parentElement;}
 const f=lum(rgb(getComputedStyle(e).color)),b=lum(rgb(bg));return {selector:sel,contrast:+((Math.max(f,b)+.05)/(Math.min(f,b)+.05)).toFixed(2)};});
 });
 assert.ok(metrics.every(x=>x.contrast>=4.5));
 for(const width of [360,390,1280]){await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width);}
 await page.setViewportSize({width:390,height:844});
 const targets=await page.locator('.category-tabs a,.game-product').evaluateAll(es=>es.map(e=>({width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height})));assert.ok(targets.every(x=>x.width>=44&&x.height>=44));
 await page.locator('.game-product').first().focus();await page.keyboard.press('Enter');await page.waitForURL(base+'/products/3');assert.equal(await page.getByRole('button',{name:'로그인 후 주문하기',exact:true}).count(),1);
 // Progressive fallback remains functional without JavaScript.
 const plain=await browser.newContext({javaScriptEnabled:false});const fallback=await plain.newPage();await fallback.goto(base+'/?category=fruit');assert.equal(await fallback.locator('.game-product').count(),2);await fallback.locator('[data-category=other]').click();assert.equal(await fallback.locator('.game-product').count(),1);await plain.close();
 // Admin save normalizes only the explicitly edited legacy product.
 await page.goto(base+'/login');await page.getByLabel('휴대폰 번호',{exact:true}).fill('01011112222');await page.getByLabel('비밀번호',{exact:true}).fill('test-password-12345');await page.getByRole('button',{name:'로그인',exact:true}).click();await page.waitForURL(base+'/admin');
 await page.goto(base+'/admin/products/2');assert.equal(await page.locator('select[name=category]').inputValue(),'기타 농산물');
 await page.locator('select[name=category]').selectOption('과일');await page.locator('input[name=reviewed]').check();await page.getByRole('button',{name:'정보 저장',exact:true}).click();assert.equal(db.prepare('SELECT category FROM products WHERE id=2').get().category,'과일');
 await page.goto(base+'/?category=other');assert.equal(await page.locator('.counter-empty').count(),1);assert.equal(await page.locator('.game-product').count(),0);
 // New product classification is persisted too.
 await page.goto(base+'/admin/products/new');await page.locator('[name=name]').fill('분류 생성 테스트');await page.locator('[name=category]').selectOption('기타 농산물');await page.locator('[name=origin]').fill('테스트 원산지');await page.locator('[name=facts]').fill('테스트 사실');await page.getByRole('button',{name:'정보 저장 후 옵션·사진 추가',exact:true}).click();
 assert.equal(db.prepare("SELECT category FROM products WHERE name='분류 생성 테스트'").get().category,'기타 농산물');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({result:'PASS',category:'all/fruit/other, legacy preserved, empty state, admin create/edit',history:'push/back/reload, stable scene DOM, no-JS fallback',product:'keyboard correct target',contrast:metrics,touch:'>=44px',overflow:'360/390/1280'}));
}finally{await browser?.close();await new Promise(r=>server.close(r));db.close();if(path.dirname(tmp)===os.tmpdir()&&path.basename(tmp).startsWith('guny-category-'))fs.rmSync(tmp,{recursive:true,force:true});}

