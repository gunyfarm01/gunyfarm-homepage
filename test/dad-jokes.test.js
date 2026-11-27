import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import {dadJokeCast,dadJokeSettings,chooseDadJokeCharacter,activeDadJokeEvent,companionPosition,dadJokeLines} from '../public/dad-jokes.js';
import {safeEventPath} from '../src/dad-joke-admin.js';
import {createApp} from '../src/app.js';
import {hashPassword} from '../src/security.js';
import {CharacterDialogue} from '../public/character-dialogue.js';

test('복숭아와 아재개그 친구가 이름으로 서로 대화함',()=>{
 const dialogue=new CharacterDialogue(),actors=[{id:'dad-joke',name:'밤톨 삼촌',announcements:true,x:1,z:0},{id:'peach',name:'복숭아',announcements:true,x:0,z:0}];
 const first=dialogue.update({time:7000,actors});assert.equal(first.speaker,'dad-joke');assert.match(first.text,/복숭아야/);
 const reply=dialogue.update({time:10800,actors});assert.equal(reply.speaker,'peach');assert.match(reply.text,/밤톨 삼촌,/);assert.doesNotMatch(reply.text,/삼촌아|undefined/);
 assert.equal(dialogue.update({time:12000,actors,blocked:true}),null);
});

test('밤톨 기본 지정, 무작위 5종 선택 및 연속 중복 방지',()=>{
 const fixed=dadJokeSettings(null);assert.equal(fixed.character,'chestnut');assert.equal(fixed.mode,'fixed');assert.equal(chooseDadJokeCharacter(fixed),'chestnut');
 const random={...fixed,mode:'random'};
 assert.equal(new Set([0,.2,.4,.6,.8].map(n=>chooseDadJokeCharacter(random,'',()=>n))).size,5);
 for(const c of dadJokeCast){for(const n of [0,.24,.49,.74,.99])assert.notEqual(chooseDadJokeCharacter(random,c.id,()=>n),c.id);assert.ok(dadJokeLines(c.id).length>=20);}
 assert.equal(dadJokeSettings('{bad').character,'chestnut');assert.equal(dadJokeSettings({character:'unknown',interval:0}).interval,15);
});
test('혼잡한 층에서도 다섯 친구가 매대·책상·서로를 가리지 않음',()=>{
 for(const count of [2,3,4,5])for(let time=0;time<128000;time+=137){
  const width=150*(count>4?.95:1.1),height=160*(count>4?.95:1.1);
  const positions=Array.from({length:count},(_,i)=>companionPosition(i,count,i===0?'bee':'other',time+i*7139));
  for(const p of positions){assert.ok(p.x-width/2>375&&p.x+width/2<1250);assert.ok(p.y-height-p.lift>783);}
  for(let i=1;i<count;i++)assert.ok(positions[i].x-positions[i-1].x>width);
 }
});
test('예약·종료·캐릭터 대상과 안전한 이벤트 링크',()=>{
 const e={enabled:true,title:'웃음 한마당',text:'참여 안내',target:'chestnut',starts:'2026-11-15T01:00:00Z',ends:'2026-11-15T02:00:00Z'};
 assert.equal(activeDadJokeEvent(e,Date.parse('2026-11-15T00:59:59Z')),null);assert.ok(activeDadJokeEvent(e,Date.parse(e.starts),'chestnut'));
 assert.equal(activeDadJokeEvent(e,Date.parse(e.starts),'pear'),null);assert.equal(activeDadJokeEvent(e,Date.parse(e.ends)),null);
 for(const url of ['/?board=open','/products/21','/policy#returns',''])assert.equal(safeEventPath(url),true);
 for(const url of ['javascript:alert(1)','https://elsewhere.test','//elsewhere.test','/%2felsewhere.test','/\\elsewhere.test','/%0afoo'])assert.equal(safeEventPath(url),false);
});
test('관리자 권한·CSRF·저장 검증, 공개 설정 갱신 및 비공개 예약 이벤트',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-dad-jokes-'));
 const {app,db}=createApp({dataDir:dir,databaseProvider:'sqlite',mode:'demo',production:false,ai:'mock',sms:'mock',secret:'dad-jokes-test-'.repeat(5)});
 const admin=request.agent(app),customer=request.agent(app),post=async(agent,url,value)=>{const csrf=(await agent.get('/login')).text.match(/name="csrf-token" content="([^"]+)"/)[1];return agent.post(url).type('form').send({_csrf:csrf,...value});};
 try{
  const password='dad-jokes-test-12345';for(const [phone,role]of [['01000000111','admin'],['01000000222','customer']])db.prepare('INSERT INTO users(name,phone,hash,role) VALUES(?,?,?,?)').run('테스트',phone,await hashPassword(password),role);
  await post(admin,'/login',{phone:'01000000111',password});await post(customer,'/login',{phone:'01000000222',password});
  const settings={enabled:'yes',announcements:'yes',moving:'yes',mode:'fixed',character:'chestnut',interval:15};
  assert.equal((await request(app).post('/admin/dad-jokes').send(settings)).status,403);
  assert.equal((await post(customer,'/admin/dad-jokes',settings)).status,403);assert.equal((await admin.post('/admin/dad-jokes').send(settings)).status,403);
  for(const invalid of [{character:'unknown'},{mode:'all'},{interval:1},{jokes:'가'.repeat(121)},{jokes:Array(21).fill('농담').join('\n')}])assert.equal((await post(admin,'/admin/dad-jokes',{...settings,...invalid})).status,400);
  assert.equal((await post(admin,'/admin/dad-jokes',settings)).status,302);
  let scene=(await request(app).get('/scene-events')).body;assert.equal(scene.dadJokes.character,'chestnut');assert.equal(scene.characters.length,4);
  assert.equal((await post(admin,'/admin/dad-jokes',{...settings,mode:'random',jokes:'첫 농담\n두 번째 농담'})).status,302);scene=(await request(app).get('/scene-events')).body;assert.equal(scene.dadJokes.mode,'random');assert.deepEqual(scene.dadJokes.jokes,['첫 농담','두 번째 농담']);
  const event={enabled:'yes',title:'새 이벤트',text:'이벤트 안내 <script>bad()</script>',link:'/?board=open',linkLabel:'참여하기',target:'all',starts:'2099-01-01T09:00',ends:'2099-01-02T09:00'};
  assert.equal((await post(customer,'/admin/dad-joke-event',event)).status,403);
  for(const invalid of [{link:'//evil.test'},{starts:'2099-02-30T09:00'},{ends:'2098-01-01T09:00'},{target:'unknown'}])assert.equal((await post(admin,'/admin/dad-joke-event',{...event,...invalid})).status,400);
  assert.equal((await post(admin,'/admin/dad-joke-event',event)).status,302);assert.equal((await request(app).get('/scene-events')).body.dadJokeEvent,null);
  const stored=JSON.parse(db.prepare('SELECT value FROM settings WHERE key=?').get('dad_joke_event_v1').value);assert.equal(stored.starts,'2099-01-01T00:00:00.000Z');
  const adminPage=await admin.get('/admin/characters');assert.equal(adminPage.status,200);assert.match(adminPage.text,/밤톨 삼촌/);assert.ok(!adminPage.text.includes('<script>bad()</script>'));
  assert.equal((await post(admin,'/admin/dad-joke-event',{...event,starts:'',ends:''})).status,302);assert.equal((await request(app).get('/scene-events')).body.dadJokeEvent.title,'새 이벤트');
  const home=await request(app).get('/');assert.equal(home.status,200);assert.match(home.text,/data-dad-jokes=/);assert.ok(!home.text.includes('<script>bad()</script>'));
  for(const c of dadJokeCast)assert.equal((await request(app).get(c.image)).status,200);
 }finally{db.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-dad-jokes-'))fs.rmSync(dir,{recursive:true,force:true});}
});
