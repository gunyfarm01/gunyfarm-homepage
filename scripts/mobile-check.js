// Browser smoke test: one headless Edge process, isolated temporary database.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createApp} from '../src/app.js';
import {hashPassword} from '../src/security.js';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-mobile-'));
const {app,db}=createApp({dataDir:dir,production:false,mode:'demo',ai:'mock',sms:'mock',secret:'mobile-test-'.repeat(8)});
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 db.prepare("INSERT INTO users(name,phone,hash,role) VALUES(?,?,?,'admin')").run('테스트 관리자','01011112222',await hashPassword('test-password-12345'));
 for(const [name,category,price] of [['[예시] 가을 배','과일',18000],['[예시] 햇고구마','작물',12000],['[예시] 제철 사과','과일',22000]]){
 const id=db.prepare("INSERT INTO products(name,category,origin,facts,description,published,shipping) VALUES(?,?,?,?,?,1,3000)").run(name,category,'데모 원산지','테스트용 3kg 상품','화면 확인용 예시 상품입니다. 실제 입금하지 마세요.').lastInsertRowid;
 db.prepare('INSERT INTO options(product_id,label,price,stock) VALUES(?,?,?,20)').run(id,'가정용 3kg',price);
 }
 browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',msg=>{if(msg.type()==='error'&&msg.text().includes('Content Security Policy'))errors.push(msg.text());});
 fs.mkdirSync('test-results',{recursive:true});
 const checkWidth=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'mobile horizontal overflow '+page.url());
 await page.goto(base);await page.locator('#mode-list').click();await checkWidth();await page.screenshot({path:'test-results/mobile-home.png',fullPage:true});
 await page.getByRole('link',{name:'로그인',exact:true}).click();
 await page.getByRole('link',{name:'처음 오셨나요? 회원가입'}).click();
 await page.getByLabel('이름',{exact:true}).fill('모바일고객');await page.getByLabel('휴대폰 번호',{exact:true}).fill('01033334444');
 await page.getByLabel('비밀번호',{exact:true}).fill('test-password-12345');await page.locator('input[name=consent]').check();await page.getByRole('button',{name:'회원가입',exact:true}).click();
 await page.getByLabel('휴대폰 번호',{exact:true}).fill('01033334444');await page.getByLabel('비밀번호',{exact:true}).fill('test-password-12345');await page.getByRole('button',{name:'로그인',exact:true}).click();
 await page.locator('.game-product').first().click();await checkWidth();await page.getByRole('button',{name:'주문서 작성',exact:true}).click();await checkWidth();
 await page.getByLabel('우편번호',{exact:true}).fill('12345');await page.getByLabel('기본 주소',{exact:true}).fill('테스트시 모바일로 123');await page.getByLabel('상세 주소',{exact:true}).fill('101호');
 await page.screenshot({path:'test-results/mobile-checkout.png',fullPage:true});
 await page.locator('input[name=consent]').check();await page.getByRole('button',{name:/주문 접수/}).click();
 await page.waitForURL(/\/orders\//);assert.ok(await page.getByText('테스트시 모바일로 123',{exact:false}).count());await checkWidth();
 await page.screenshot({path:'test-results/mobile-order.png',fullPage:true});
 await page.getByRole('button',{name:'로그아웃',exact:true}).click();
 await page.goto(base+'/login');await page.getByLabel('휴대폰 번호',{exact:true}).fill('01011112222');await page.getByLabel('비밀번호',{exact:true}).fill('test-password-12345');await page.getByRole('button',{name:'로그인',exact:true}).click();
 await page.waitForURL(base+'/admin');await checkWidth();await page.screenshot({path:'test-results/mobile-admin.png',fullPage:true});
 await page.goto(base+'/admin/products/1');await checkWidth();
 await page.getByRole('button',{name:'데모 초안 만들기 (AI 호출 없음)',exact:true}).click();
 await page.getByRole('button',{name:'소개 편집란에 가져오기',exact:true}).click();
 assert.match(await page.locator('#description').inputValue(),/가을 배/);
 await page.locator('#description').fill('모바일에서 검토하고 수정한 소개');
 await page.locator('input[name=reviewed]').check();await page.getByRole('button',{name:'정보 저장',exact:true}).click();
 assert.equal(db.prepare('SELECT description FROM products WHERE id=1').get().description,'모바일에서 검토하고 수정한 소개');
 await page.screenshot({path:'test-results/mobile-product-admin.png',fullPage:true});
 await page.goto(base+'/admin/orders');await page.locator('.order-card').first().click();
 await page.getByRole('button',{name:'실제 입금 확인 완료',exact:true}).click();
 await page.getByLabel('택배사 + 운송장 번호',{exact:true}).fill('테스트택배 123456789');await page.getByRole('button',{name:'발송 완료 처리',exact:true}).click();
 assert.equal(db.prepare('SELECT fulfillment FROM orders LIMIT 1').get().fulfillment,'shipped');await checkWidth();
 await page.goto(base+'/admin/settings');await checkWidth();await page.screenshot({path:'test-results/mobile-settings.png',fullPage:true});
 await page.setViewportSize({width:360,height:800});await page.goto(base);await checkWidth();
 await page.setViewportSize({width:1280,height:900});await page.reload();await checkWidth();await page.screenshot({path:'test-results/desktop-home.png',fullPage:true});
 assert.deepEqual(errors,[]);
 console.log('PASS: 390px customer signup/login/order + admin AI edit/payment/shipping; 360px/1280px overflow; no browser JS/CSP errors.');
}finally{
 await browser?.close();await new Promise(r=>server.close(r));db.close();
 // The only removed directory is the verified task-owned temporary test folder.
 if(path.dirname(dir)!==os.tmpdir()||!path.basename(dir).startsWith('guny-mobile-'))throw Error('Unsafe cleanup path');
 fs.rmSync(dir,{recursive:true,force:true});
}
