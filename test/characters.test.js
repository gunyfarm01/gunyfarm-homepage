import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createApp} from '../src/app.js';
import {hashPassword} from '../src/security.js';
import {characterDefaults,characterSettings} from '../public/character-settings.js';
import {mountCharacter} from '../public/shop-characters.js';

test('캐릭터 관리자 권한·입력 검증·영속 저장·공개 장면 전달',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-characters-'));
 const {app,db}=createApp({dataDir:dir,production:false,mode:'demo',ai:'mock',sms:'mock',secret:'character-test-secret'.repeat(4)});
 const admin=request.agent(app),customer=request.agent(app);
 const csrf=async agent=>(await agent.get('/login')).text.match(/name="csrf-token" content="([^"]+)"/)[1];
 const post=async(agent,url,data)=>{const token=await csrf(agent);return agent.post(url).type('form').send({_csrf:token,...data});};
 try{
  const password='character-test-only-123';
  for(const [phone,role] of [['01000000001','admin'],['01000000002','customer']])db.prepare('INSERT INTO users(name,phone,hash,role) VALUES(?,?,?,?)').run('시험 계정',phone,await hashPassword(password),role);
  await post(admin,'/login',{phone:'01000000001',password});await post(customer,'/login',{phone:'01000000002',password});
  assert.equal((await request(app).get('/admin/characters')).status,302);
  assert.equal((await customer.get('/admin/characters')).status,403);
  assert.equal((await admin.post('/admin/characters').send({id:'bee'})).status,403);
  const value={id:'bee',name:'소식 꿀벌',size:'small',greeting:'반가워요',message:'오늘의 안내 <script>alert(1)</script>',enabled:'yes',announcements:'yes'};
  assert.equal((await post(customer,'/admin/characters',value)).status,403);
  for(const changes of [{id:'unknown'},{size:'huge'},{role:'unknown'},{name:''},{message:'가'.repeat(101)}])assert.equal((await post(admin,'/admin/characters',{...value,...changes})).status,400);
  const saved=await post(admin,'/admin/characters',value);assert.equal(saved.status,302);assert.match(saved.headers.location,/saved=1/);
  const stored=characterSettings(db.prepare('SELECT value FROM settings WHERE key=?').get('characters_v1').value);
  assert.equal(stored[3].name,'소식 꿀벌');assert.equal(stored[3].moving,false);assert.equal(stored[0].enabled,true);
  const page=await admin.get('/admin/characters');assert.equal(page.status,200);assert.match(page.text,/소식 꿀벌/);assert.ok(!page.text.includes('<script>alert(1)</script>'));
  const scene=await request(app).get('/scene-events');assert.equal(scene.body.characters[3].size,'small');assert.equal(scene.body.characters.length,4);assert.ok(Array.isArray(scene.body.promotions));
  assert.match((await request(app).get('/')).text,/data-characters=/);
  const info={intro:'농장 이야기',environment:'현장 안내',shipping:'출고 안내',location:'시험 지역',latitude:36.348,longitude:128.6132};
  assert.equal((await post(customer,'/admin/character-info',info)).status,403);
  assert.equal((await post(admin,'/admin/character-info',{...info,latitude:91})).status,400);
  assert.equal((await post(admin,'/admin/character-info',{...info,latitude:'',weatherEnabled:'yes'})).status,400);
  assert.equal((await post(admin,'/admin/character-info',info)).status,302);
  const insights=await request(app).get('/scene-insights');assert.equal(insights.status,200);assert.ok(insights.body.messages.owner.includes('농장 이야기'));assert.equal(insights.body.weather.status,'unconfigured');assert.match(insights.headers['cache-control'],/no-store/);
  const schedule={actor:3,action:'sweep',starts:'09:00',ends:'10:00',duration_minutes:10,repeat_minutes:0,priority:0,weekdays:'1',speech:'매장 정리',enabled:'yes'};
  assert.equal((await post(admin,'/admin/npc-events',schedule)).status,302);
  assert.equal((await post(admin,'/admin/npc-events',{...schedule,actor:4})).status,400);
  assert.match((await admin.get('/admin/npc-events')).text,/소식 꿀벌/);
  for(const c of characterDefaults)assert.equal((await request(app).get('/assets/models/characters/v1/GunyFarm_'+c.model+'.glb')).status,200);
  assert.equal((await request(app).get('/assets/vendor/three/loaders/GLTFLoader.js')).status,200);
 }finally{db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-characters-'))fs.rmSync(dir,{recursive:true,force:true});}
});

test('실제 네 GLB 모델 정규화·대기/손 흔들기·정지·메모리 정리',async()=>{
 for(const character of characterDefaults){
  const bytes=fs.readFileSync(new URL('../public/models/characters/v1/GunyFarm_'+character.model+'.glb',import.meta.url));
  const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const group=new THREE.Group();group.userData={broom:new THREE.Group(),cloth:new THREE.Group(),substitute:[new THREE.Group()]};
  const controller=mountCharacter(THREE,group,gltf,character);
  const bounds=new THREE.Box3().setFromObject(group);assert.ok(bounds.min.y>=-.001);assert.ok(bounds.max.y>1.4&&bounds.max.y<2.3);
  // The collision envelope includes procedural tidying, Wave and wing motion.
  let radius=0;const point=new THREE.Vector3();
  for(let frame=0;frame<30;frame++){
   controller.update(.1,frame<15,character.id==='bee');group.userData.upper.rotation.x=frame<15?0:.095;
   group.userData.arms.forEach(arm=>arm.rotation.x=frame<15?-.35:-.65);group.updateMatrixWorld(true);
   group.traverse(mesh=>{if(mesh.isMesh){const p=mesh.geometry.attributes.position;for(let i=0;i<p.count;i++){point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);radius=Math.max(radius,Math.hypot(point.x,point.z));}}});
  }
  assert.ok(radius<=group.userData.collisionRadius+.02,character.id+' animated bounds exceed the collision clearance');
  const wave=gltf.scene.getObjectByName(character.model+'_•_wave_control');
  controller.update(.4,true);const first=wave.quaternion.clone();controller.update(.4,true);assert.ok(first.angleTo(wave.quaternion)>.01);
  const frozen=wave.quaternion.clone(),time=group.userData.clipTime;controller.update(0,true);assert.ok(frozen.angleTo(wave.quaternion)<.0001);assert.equal(group.userData.clipTime,time);
  controller.update(.4,false);assert.equal(group.userData.clip,'Idle');assert.ok(Number.isFinite(group.userData.headAnchor.getWorldPosition(new THREE.Vector3()).y));
  controller.dispose();
 }
});
