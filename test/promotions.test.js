
import {test} from 'node:test';import assert from 'node:assert/strict';import request from 'supertest';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {createApp} from '../src/app.js';import {hashPassword} from '../src/security.js';
test('NPC promotion schedule, validation and permissions',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-promos-'));const {app,db}=createApp({dataDir:dir,production:false,mode:'demo',ai:'mock',sms:'mock'});const a=request.agent(app),user=request.agent(app);
 const post=async(agent,url,body)=>{const r=await agent.get('/login');const csrf=r.text.match(/name="csrf-token" content="([^"]+)"/)[1];return agent.post(url).type('form').send({_csrf:csrf,...body});};
 try{
 for(const [phone,role] of [['01011112222','admin'],['01033334444','customer']])db.prepare('INSERT INTO users(name,phone,hash,role) VALUES(?,?,?,?)').run(role,phone,await hashPassword('test-password-12345'),role);
 assert.equal((await request(app).get('/admin/promotions')).status,302);
 await post(user,'/login',{phone:'01033334444',password:'test-password-12345'});assert.equal((await user.get('/admin/promotions')).status,403);assert.equal((await post(user,'/admin/promotions',{text:'금지'})).status,403);
 await post(a,'/login',{phone:'01011112222',password:'test-password-12345'});
 assert.equal((await a.post('/admin/promotions').send({text:'no csrf'})).status,403);
 for(const data of [{text:'x'.repeat(101)},{text:'안내',starts:'2027-02-30T09:00'},{text:'안내',starts:'2027-11-02T10:00',ends:'2027-11-01T10:00'},{text:'안내',enabled:'yes',ends:'2000-01-01T00:00'}])assert.equal((await post(a,'/admin/promotions',data)).status,400);
 assert.equal((await post(a,'/admin/promotions',{text:'미래 안내',enabled:'yes',starts:'2099-01-01T09:00',ends:'2099-01-02T09:00'})).status,302);
 const p=db.prepare('SELECT * FROM promotions').get();assert.equal(p.starts,'2099-01-01T00:00:00.000Z');assert.equal(p.ends,'2099-01-02T00:00:00.000Z');
 assert.equal((await post(a,'/admin/promotions',{id:p.id,text:'수정 안내',starts:'',ends:''})).status,302);assert.equal(db.prepare('SELECT enabled FROM promotions').get().enabled,0);

 const schedule={actor:0,action:'sweep',starts:'09:00',ends:'18:00',duration_minutes:10,repeat_minutes:120,priority:3,weekdays:['1','3'],speech:'<script>unsafe</script>',enabled:'yes'};
 assert.equal((await post(user,'/admin/npc-events',schedule)).status,403);assert.equal((await a.post('/admin/npc-events').send(schedule)).status,403);
 for(const bad of [{weekdays:[]},{starts:'25:00'},{ends:'09:00'},{duration_minutes:121},{actor:4},{action:'unknown'},{speech:'x'.repeat(101)}])assert.equal((await post(a,'/admin/npc-events',{...schedule,...bad})).status,400);
 assert.equal((await post(a,'/admin/npc-events',schedule)).status,302);const event=db.prepare('SELECT * FROM npc_events').get();assert.equal(event.weekdays,'1,3');assert.equal(event.repeat_minutes,120);assert.equal((await post(a,'/admin/npc-events',{...schedule,id:event.id,action:'substitute',starts:'23:00',ends:'01:00',duration_minutes:60})).status,302);assert.equal(db.prepare('SELECT action FROM npc_events').get().action,'substitute');const eventForm=await a.get('/admin/npc-events');assert.ok(eventForm.text.includes('&lt;script&gt;unsafe&lt;/script&gt;'));assert.ok(!eventForm.text.includes('<script>unsafe</script>'));
 const fields={name:'상품 안내 테스트',category:'과일',origin:'테스트',facts:'확인용',description:'확인용',shipping:0,short_intro:'<script>alert(1)</script>',sales_message:'옵션을 확인해주세요.',model_type:'jar'};
 assert.equal((await post(user,'/admin/products',fields)).status,403);
 assert.equal((await post(a,'/admin/products',{...fields,short_intro:'x'.repeat(101)})).status,400);
 assert.equal((await post(a,'/admin/products',fields)).status,302);
 const product=db.prepare('SELECT * FROM products').get();assert.equal(product.short_intro,fields.short_intro);assert.equal(product.sales_message,fields.sales_message);assert.equal(product.model_type,'jar');
 assert.equal((await post(a,'/admin/products',{...fields,model_type:'<script>alert(1)</script>'})).status,400);
 assert.equal((await post(a,'/admin/products/'+product.id,{...fields,model_type:'carrot',version:product.version})).status,302);assert.equal(db.prepare('SELECT model_type FROM products WHERE id=?').get(product.id).model_type,'carrot');
 for(const model_type of ['plum','peach','sinbi_peach','nectarine','blueberry','cucumber','eggplant','dried_chili','garlic_braid','dried_greens']){const version=db.prepare('SELECT version FROM products WHERE id=?').get(product.id).version;assert.equal((await post(a,'/admin/products/'+product.id,{...fields,model_type,version})).status,302);assert.equal(db.prepare('SELECT model_type FROM products WHERE id=?').get(product.id).model_type,model_type);}
 const latest=db.prepare('SELECT version FROM products WHERE id=?').get(product.id).version;
 assert.equal((await post(a,'/admin/products/'+product.id,{...fields,model_type:'dried_greens',display_page:4,display_slot:12,version:latest})).status,302);
 assert.equal((await post(a,'/admin/products',{...fields,model_type:'dried_chili',display_page:4,display_slot:12})).status,409);
 assert.equal((await post(a,'/admin/products',{...fields,model_type:'apple',display_page:4,display_slot:11})).status,400);
 assert.equal((await post(a,'/admin/products',{...fields,model_type:'dried_chili',display_page:4,display_slot:0})).status,400);
 assert.equal((await post(a,'/admin/products',{...fields,model_type:'dried_chili',display_page:-1,display_slot:11})).status,400);
 const placed=db.prepare('SELECT display_page,display_slot FROM products WHERE id=?').get(product.id);assert.equal(placed.display_page,4);assert.equal(placed.display_slot,12);
 const form=await a.get('/admin/products/'+product.id);assert.ok(form.text.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));assert.ok(!form.text.includes('<script>alert(1)</script>'));
 }finally{db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-promos-'))fs.rmSync(dir,{recursive:true,force:true});}
});
