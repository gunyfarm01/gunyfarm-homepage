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
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:390,height:1100}});await page.goto(base);await page.waitForFunction(()=>document.querySelector('#three-experience').dataset.environment==='photo');
 for(const width of [360,390,1280]){await page.setViewportSize({width,height:1100});await page.locator('#reset-view').click();await page.waitForTimeout(200);assert.equal(await page.locator('#three-experience').getAttribute('data-pitch'),'0.610');const boxes=await page.locator('.scene-controls button').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().toJSON()));const stage=await page.locator('#scene-stage').boundingBox();assert.equal(boxes.length,6);for(let i=0;i<6;i++){assert.ok(boxes[i].width>=44&&boxes[i].height>=44);assert.ok(boxes[i].right<=stage.x+stage.width&&boxes[i].bottom<=stage.y+stage.height);if(i)assert.ok(boxes[i].top>=boxes[i-1].bottom&&Math.abs(boxes[i].left-boxes[0].left)<1);}
 const pins=await page.locator('.scene-pin').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().toJSON()));for(const p of pins)for(const b of boxes)assert.ok(p.right<=b.left||p.left>=b.right||p.bottom<=b.top||p.top>=b.bottom);
 await page.locator('#turn-right').click();await page.waitForTimeout(100);assert.notEqual(await page.locator('#three-experience').getAttribute('data-yaw'),'0.785');await page.locator('#reset-view').click();await page.waitForTimeout(100);assert.equal(await page.locator('#three-experience').getAttribute('data-yaw'),'0.785');await page.locator('#zoom-in').click();await page.locator('#zoom-out').click();await page.locator('#npc-pause').click();assert.equal(await page.locator('#three-experience').getAttribute('data-motion-state'),'paused');await page.locator('#npc-pause').click();
 if(width!==360)await page.locator('#scene-stage').screenshot({path:'test-results/guny-controls-'+width+'.png'});await page.locator('.scene-pin').first().press('Enter');assert.ok(await page.locator('#product-popover').isVisible());await page.keyboard.press('Escape');}
 await page.setViewportSize({width:1280,height:1100});await page.locator('#reset-view').click();await page.waitForTimeout(150);const canvas=await page.locator('#farm-canvas').boundingBox();for(const index of [0,4,8]){const p=await page.locator('.scene-pin').nth(index).evaluate(e=>({id:e.dataset.productId,x:+e.dataset.pickX,y:+e.dataset.pickY}));await page.mouse.click(canvas.x+p.x,canvas.y+p.y);assert.equal(await page.locator('#three-experience').getAttribute('data-selected'),p.id);await page.keyboard.press('Escape');}
 console.log('PASS actual canvas raycast rear/side/island; six vertical upper-right controls >=44px, no product overlap, 360/390/1280, reset pitch .61, rotation/zoom/pause/modal');
}finally{await browser?.close();await new Promise(r=>server.close(r));db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-3d-'))fs.rmSync(dir,{recursive:true,force:true});}
