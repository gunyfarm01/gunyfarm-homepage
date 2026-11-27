import {z} from 'zod';
import {rateLimit} from 'express-rate-limit';
import {fail,text} from './security.js';

const categories=['문의','후기','이야기'];
const postInput=z.object({category:z.enum(categories),title:text(1,100),body:text(1,3000)});
const idInput=z.coerce.number().int().positive();
const versionInput=z.coerce.number().int().positive();
const authorLabel=(name,admin)=>admin?'농장 주인장':Array.from(name||'고객')[0]+'**';
export function mountBoard(app,data){
 const signedIn=(req,res,next)=>req.user?next():next(fail('로그인 후 글을 남길 수 있어요.',401));
 const manager=(req,res,next)=>req.user?.role==='admin'?next():next(fail('관리자만 답변과 게시글 관리를 할 수 있어요.',403));
 const writes=rateLimit({windowMs:15*60*1000,limit:12,standardHeaders:'draft-8',legacyHeaders:false,keyGenerator:req=>String(req.user.id),handler:(req,res)=>res.status(429).json({error:'잠시 후 다시 글을 남겨주세요.'})});
 const publicPost=post=>({id:post.id,category:post.category,title:post.title,author:post.author_name,created:post.created,answered:!!post.reply,hidden:!!post.hidden,version:post.version});
 const fullPost=post=>({...publicPost(post),body:post.body,reply:post.reply,replyUpdated:post.reply_updated});
 const findPost=async(req)=>{
  const post=await data.one('board_posts',{id:idInput.parse(req.params.id)});
  if(!post||(post.hidden&&req.user?.role!=='admin'))throw fail('게시글을 찾을 수 없어요.',404);
  return post;
 };
 app.get('/api/board',async(req,res)=>{
  const category=z.enum(['all',...categories]).parse(req.query.category||'all');
  const hidden=req.query.scope==='hidden';if(hidden&&req.user?.role!=='admin')throw fail('숨긴 글은 관리자만 확인할 수 있어요.',403);
  const filter={hidden:hidden?1:0,...(category==='all'?{}:{category})};
  if(req.query.before)filter.id={$lt:idInput.parse(req.query.before)};
  const rows=await data.find('board_posts',filter,{sort:{id:-1},limit:13}),posts=rows.slice(0,12);
  res.json({posts:posts.map(publicPost),next:rows.length>12?posts.at(-1).id:null,viewer:req.user?{canWrite:true,isAdmin:req.user.role==='admin'}:null,csrf:res.locals.csrf});
 });
 app.get('/api/board/:id',async(req,res)=>res.json({post:fullPost(await findPost(req))}));
 app.post('/api/board',signedIn,writes,async(req,res)=>{
  const fields=postInput.parse(req.body);
  const result=await data.insert('board_posts',{...fields,user_id:req.user.id,author_name:authorLabel(req.user.name,req.user.role==='admin'),created:new Date().toISOString()});
  res.status(201).json({post:fullPost(await data.one('board_posts',{id:result.id}))});
 });
 app.post('/api/board/:id/reply',signedIn,manager,async(req,res)=>{
  const post=await findPost(req),reply=text(1,3000).parse(req.body.reply),version=versionInput.parse(req.body.version);
  const result=await data.update('board_posts',{id:post.id,version},{reply,reply_user_id:req.user.id,reply_updated:new Date().toISOString()},{version:1});
  if(!result.changes)throw fail('다른 창에서 글이 변경됐어요. 글을 다시 열어 확인해주세요.',409);
  res.json({post:fullPost(await data.one('board_posts',{id:post.id}))});
 });
 app.post('/api/board/:id/visibility',signedIn,manager,async(req,res)=>{
  const post=await findPost(req),hidden=z.boolean().parse(req.body.hidden),version=versionInput.parse(req.body.version);
  const result=await data.update('board_posts',{id:post.id,version},{hidden:hidden?1:0},{version:1});
  if(!result.changes)throw fail('다른 창에서 글이 변경됐어요. 글을 다시 열어 확인해주세요.',409);
  res.json({post:fullPost(await data.one('board_posts',{id:post.id}))});
 });
}
