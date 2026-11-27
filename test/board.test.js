import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import request from 'supertest';
import {createApp} from '../src/app.js';
import {hashPassword} from '../src/security.js';
import {migrationPlan} from '../src/storage/migrate.js';

test('customer board: public reading, authenticated writing, owner replies and reversible moderation',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'guny-board-test-'));
 const {app,data}=createApp({dataDir:dir,production:false,mode:'demo',ai:'mock',sms:'mock',secret:'board-test-only-'.repeat(5)});
 try{
  const customer=request.agent(app),admin=request.agent(app),visitor=request.agent(app),password='board-test-only-password';
  const hash=await hashPassword(password);
  const user=(await data.insert('users',{name:'검사 고객',phone:'01012340000',hash,role:'customer'})).id;
  await data.insert('users',{name:'검사 관리',phone:'01012340001',hash,role:'admin'});
  const post=async(agent,url,body)=>{const state=await agent.get('/api/board');return agent.post(url).set('x-csrf-token',state.body.csrf).send(body);};
  const empty=await visitor.get('/api/board');assert.equal(empty.status,200);assert.deepEqual(empty.body.posts,[]);assert.equal(empty.body.viewer,null);
  assert.equal((await post(visitor,'/api/board',{category:'문의',title:'제목',body:'내용'})).status,401);
  assert.equal((await post(customer,'/login',{phone:'01012340000',password})).status,302);
  assert.equal((await post(admin,'/login',{phone:'01012340001',password})).status,302);
  assert.equal((await customer.post('/api/board').send({category:'문의',title:'제목',body:'내용'})).status,403);
  assert.equal((await post(customer,'/api/board',{category:'문의',title:' ',body:'내용'})).status,400);
  assert.equal((await post(customer,'/api/board',{category:'문의',title:'제목',body:'a'.repeat(3001)})).status,400);
  const made=await post(customer,'/api/board',{category:'문의',title:'배송 문의',body:'<img src=x onerror=alert(1)>\n보관 방법이 궁금해요.',user_id:999,reply:'위조 답변',hidden:1});
  assert.equal(made.status,201);const id=made.body.post.id;assert.equal(made.body.post.author,'검**');assert.equal(made.body.post.hidden,false);assert.equal(made.body.post.reply,'');
  assert.equal((await data.one('board_posts',{id})).user_id,user);
  const seen=await visitor.get('/api/board/'+id);assert.equal(seen.status,200);assert.equal(seen.body.post.body,made.body.post.body);assert.equal(seen.body.post.user_id,undefined);assert.equal(seen.body.post.reply_user_id,undefined);
  assert.equal((await post(customer,'/api/board/'+id+'/reply',{reply:'위조 답변',version:1})).status,403);
  const answered=await post(admin,'/api/board/'+id+'/reply',{reply:'서늘한 곳에 보관해주세요.',version:1});assert.equal(answered.status,200);assert.equal(answered.body.post.version,2);
  assert.equal((await post(admin,'/api/board/'+id+'/reply',{reply:'오래된 수정',version:1})).status,409);
  assert.equal((await visitor.get('/api/board')).body.posts[0].answered,true);
  assert.equal((await post(customer,'/api/board/'+id+'/visibility',{hidden:true,version:2})).status,403);
  assert.equal((await post(admin,'/api/board/'+id+'/visibility',{hidden:true,version:2})).status,200);
  assert.equal((await visitor.get('/api/board/'+id)).status,404);assert.equal((await visitor.get('/api/board?scope=hidden')).status,403);
  assert.deepEqual((await visitor.get('/api/board')).body.posts,[]);assert.equal((await admin.get('/api/board?scope=hidden')).body.posts[0].id,id);
  assert.equal((await post(admin,'/api/board/'+id+'/visibility',{hidden:false,version:3})).status,200);
  assert.equal((await visitor.get('/api/board/'+id)).body.post.reply,'서늘한 곳에 보관해주세요.');
  for(let n=0;n<14;n++)await data.insert('board_posts',{user_id:user,author_name:'검**',category:'후기',title:'후기 '+n,body:'내용',created:new Date().toISOString()});
  const first=(await visitor.get('/api/board?category=후기')).body,second=(await visitor.get('/api/board?category=후기&before='+first.next)).body;
  assert.equal(first.posts.length,12);assert.equal(second.posts.length,2);assert.equal(second.next,null);assert.equal(new Set([...first.posts,...second.posts].map(p=>p.id)).size,14);
  const source=path.join(dir,'farm.sqlite'),plan=await migrationPlan(source,path.join(dir,'uploads'));assert.equal(plan.summary.counts.board_posts,15);
  // Read-only migration of a backup from before the board was introduced.
  await data.locked(()=>data.db.exec('DROP TABLE board_posts'));
  assert.equal((await migrationPlan(source,path.join(dir,'uploads'))).summary.counts.board_posts,0);
 }finally{await data.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-board-test-'))await fs.rm(dir,{recursive:true,force:true});}
});
