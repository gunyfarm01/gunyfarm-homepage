import {chromium} from 'playwright';
import {createApp} from '../src/app.js';
import {hashPassword} from '../src/security.js';
import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-3d-'));
const {app,db}=createApp({dataDir:dir,production:false,mode:'demo',ai:'mock',sms:'mock'});
for(const [name,cat,label,price] of [['[예시] 가을 배','과일','가정용 3kg',18000],['[예시] 햇고구마','기타 농산물','한 상자 2kg',12000],['[예시] 제철 사과','과일','가정용 3kg',22000]]){
 const id=db.prepare('INSERT INTO products(name,category,origin,facts,description,published,shipping) VALUES(?,?,?,?,?,1,3000)').run(name,cat,'데모 원산지','확인용 예시 정보','실제 판매용 상품이 아닙니다.').lastInsertRowid;
 db.prepare('INSERT INTO options(product_id,label,price,stock) VALUES(?,?,?,?)').run(id,label,price,10);
}
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.webgl);
 const state=await page.locator('#three-experience').getAttribute('data-webgl');
 if(state!=='ready')throw Error('REAL WEBGL UNAVAILABLE: '+await page.locator('#scene-status').textContent());
 await page.waitForFunction(()=>Number(document.querySelector('#three-experience').dataset.frames)>0);
 fs.mkdirSync('test-results',{recursive:true});
 const initialMetrics=await page.locator('#three-experience').evaluate(e=>({calls:Number(e.dataset.drawCalls),triangles:Number(e.dataset.triangles)}));assert.ok(initialMetrics.calls<300&&initialMetrics.triangles<100000);
 await page.screenshot({path:'test-results/guny-farm-3d-front.png'});
 const initial=await page.locator('#three-experience').getAttribute('data-yaw');
 const bounds=await page.locator('#farm-canvas').boundingBox();
 // Real pointer drag: rotation must change, selection must not accidentally navigate.
 const selected=await page.locator('#three-experience').getAttribute('data-selected');
 await page.mouse.move(bounds.x+bounds.width*.25,bounds.y+bounds.height*.12);await page.mouse.down();await page.mouse.move(bounds.x+bounds.width*.90,bounds.y+bounds.height*.20,{steps:12});await page.mouse.up();
 await page.waitForFunction(y=>document.querySelector('#three-experience').dataset.yaw!==y,initial);
 assert.equal(await page.locator('#three-experience').getAttribute('data-selected'),selected);assert.equal(page.url(),base+'/');
 await page.screenshot({path:'test-results/guny-farm-3d-angle.png'});
 // Canvas touch raycast at an actual product projected pin, slightly below pin center.
 const second=page.locator('.scene-pin').nth(1);const box=await second.boundingBox();const pick=await second.evaluate(e=>({x:Number(e.dataset.pickX),y:Number(e.dataset.pickY)}));const canvasRect=await page.locator('#farm-canvas').boundingBox();
 const cdp=await context.newCDPSession(page);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:canvasRect.x+pick.x,y:canvasRect.y+pick.y}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.equal(await page.locator('#three-experience').getAttribute('data-selected'),'2','actual canvas raycast tap');
 // Accessible product selectors are always available regardless of ray occlusion.
 await second.tap();assert.equal(await page.locator('#three-experience').getAttribute('data-selected'),'2');
 assert.equal(await page.locator('#product-popover a').getAttribute('href'),'/products/2');
 await page.locator('#product-popover a').click();await page.waitForURL(base+'/products/2');assert.equal(await page.getByRole('button',{name:'로그인 후 주문하기',exact:true}).count(),1);
 await page.goBack();await page.waitForFunction(()=>document.querySelector('#three-experience')?.dataset.webgl==='ready');
 // Touch drag separately verifies tap/drag distinction on mobile pointers.
 const stageBox=await page.locator('#farm-canvas').boundingBox();const previousSelection=await page.locator('#three-experience').getAttribute('data-selected');
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:stageBox.x+stageBox.width*.8,y:stageBox.y+stageBox.height*.75}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:stageBox.x+stageBox.width*.2,y:stageBox.y+stageBox.height*.5}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.equal(await page.locator('#three-experience').getAttribute('data-selected'),previousSelection);
 // Native category replacement preserves the same actual WebGL canvas.
 await page.evaluate(()=>{window.originalCanvas=document.querySelector('#farm-canvas');});
 await page.locator('[data-category=fruit]').click();await page.waitForURL('**/?category=fruit');
 assert.equal(await page.locator('.scene-pin').count(),2);assert.equal(await page.locator('.scene-pin[data-product-id="2"]').count(),0);
 assert.ok(await page.evaluate(()=>window.originalCanvas===document.querySelector('#farm-canvas')));
 await page.locator('[data-category=other]').click();await page.waitForURL('**/?category=other');
 assert.equal(await page.locator('.scene-pin').count(),1);await page.locator('.scene-pin').press('Enter');assert.equal(await page.locator('#product-popover a').getAttribute('href'),'/products/2');
 await page.goBack();await page.waitForFunction(()=>document.querySelector('[data-category=fruit]').getAttribute('aria-current')==='page');assert.equal(await page.locator('.scene-pin').count(),2);
 for(const viewport of [{width:360,height:800},{width:390,height:844},{width:844,height:390},{width:1280,height:900}]){
  await page.setViewportSize(viewport);await page.locator('#farm-canvas').scrollIntoViewIfNeeded();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+JSON.stringify(viewport));
 }
 await page.setViewportSize({width:390,height:844});await page.locator('#farm-canvas').scrollIntoViewIfNeeded();
 await page.locator('#npc-pause').click();
 // Verify paused animation settles. This is a measurement, not an animation wait.
 await page.waitForTimeout(200);const frames=await page.locator('#three-experience').getAttribute('data-frames');await page.waitForTimeout(450);assert.equal(await page.locator('#three-experience').getAttribute('data-frames'),frames);
 const hiddenCheck=await context.newPage();await hiddenCheck.goto('about:blank');await hiddenCheck.bringToFront();
 const actuallyHidden=await page.evaluate(()=>document.hidden);const backgroundFrames=await page.locator('#three-experience').getAttribute('data-frames');
 if(actuallyHidden){await page.evaluate(()=>document.dispatchEvent(new CustomEvent('farm:category')));await page.waitForTimeout(100);assert.equal(await page.locator('#three-experience').getAttribute('data-frames'),backgroundFrames);}
 await hiddenCheck.close();await page.bringToFront();await page.waitForTimeout(100);
 const metrics=await page.locator('#three-experience').evaluate(e=>({frames:e.dataset.frames,drawCalls:e.dataset.drawCalls,triangles:e.dataset.triangles,webgl:e.dataset.webgl}));
 assert.ok(Number(metrics.drawCalls)<300);assert.ok(Number(metrics.triangles)<100000);
 // More than three products are paged, keeping GPU work bounded.
 const extra=db.prepare('INSERT INTO products(name,category,origin,facts,description,published,shipping) VALUES(?,?,?,?,?,1,3000)').run('추가 예시','기타 농산물','예시','예시','예시').lastInsertRowid;db.prepare('INSERT INTO options(product_id,label,price,stock) VALUES(?,?,?,?)').run(extra,'예시 옵션',5000,1);
 await page.locator('[data-category=all]').click();await page.waitForURL('**/?category=all');assert.equal(await page.locator('.scene-pin').count(),4);assert.equal(await page.locator('#scene-next').isDisabled(),true);
 // Bounded keyboard viewpoint never flips or crosses the configured volume.
 await page.locator('#farm-canvas').focus();for(let i=0;i<20;i++)await page.keyboard.press('ArrowRight');
 for(let i=0;i<20;i++)await page.keyboard.press('ArrowUp');await page.waitForTimeout(60);
 const limited=await page.locator('#three-experience').evaluate(e=>({yaw:Number(e.dataset.yaw),pitch:Number(e.dataset.pitch)}));assert.ok(limited.yaw<=.36&&limited.pitch>=.18);
 await page.locator('#mode-list').click();assert.ok(await page.locator('#stall-list').isVisible());assert.ok(!await page.locator('#three-experience').isVisible());
 const frozen=await page.locator('#three-experience').getAttribute('data-frames');await page.waitForTimeout(150);assert.equal(await page.locator('#three-experience').getAttribute('data-frames'),frozen);
 await page.reload();assert.ok(await page.locator('#stall-list').isVisible());assert.equal(await page.locator('#three-experience').getAttribute('data-webgl'),null);
 // WebGL failure simulation verifies fallback without weakening browser restrictions.
 const fallback=await browser.newContext({viewport:{width:390,height:844}});
 await fallback.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){if(String(type).startsWith('webgl'))return null;return get.call(this,type,...args);};});
 const fp=await fallback.newPage();await fp.goto(base);await fp.waitForFunction(()=>document.querySelector('#three-experience').dataset.webgl==='unavailable');
 assert.ok(await fp.locator('#stall-list').isVisible());await fp.locator('.game-product').first().click();await fp.waitForURL(base+'/products/'+extra);await fallback.close();
 const quiet=await browser.newContext({reducedMotion:'reduce'});const qp=await quiet.newPage();await qp.goto(base);assert.ok(await qp.locator('#stall-list').isVisible());assert.equal(await qp.locator('#three-experience').getAttribute('data-webgl'),null);await quiet.close();
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({result:'PASS',actualWebGL:metrics,threeProducts:initialMetrics,drag:'mouse + touch, bounded',category:'all/fruit/other + history + stable canvas',fallback:'simulated missing WebGL + list preference + reduced motion',viewports:'360/390/844 landscape/1280',idle:'paused NPC stops frames',backgroundTab:actuallyHidden?'paused (real hidden tab)':'headless tab visibility not exposed',screenshots:['guny-farm-3d-front.png','guny-farm-3d-angle.png']}));
}finally{await browser?.close();await new Promise(r=>server.close(r));db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-3d-'))fs.rmSync(dir,{recursive:true,force:true});}
