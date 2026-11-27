import {z} from 'zod';
import {dadJokeCast} from '../public/dad-jokes.js';
import {fail,text} from './security.js';
const ids=dadJokeCast.map(c=>c.id);
function koreanDate(value){
 if(!value)return '';
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))throw fail('날짜 형식을 확인해주세요.');
 const date=new Date(value+':00+09:00');if(!Number.isFinite(date.getTime())||new Date(date.getTime()+9*3600000).toISOString().slice(0,16)!==value)throw fail('유효한 한국 시간을 입력해주세요.');return date.toISOString();
}
export function safeEventPath(value){
 if(!value)return true;
 try{const decoded=decodeURIComponent(value);return /^\/(?!\/)/.test(decoded)&&!/[\\\s\u0000-\u001f]/.test(decoded)&&new URL(value,'https://farm.example').origin==='https://farm.example';}catch{return false;}
}
export function mountDadJokeAdmin(app,data){
 app.post('/admin/dad-jokes',async(req,res)=>{
  const v=z.object({enabled:z.literal('yes').optional(),moving:z.literal('yes').optional(),announcements:z.literal('yes').optional(),mode:z.enum(['fixed','random']),character:z.enum(ids),interval:z.coerce.number().refine(n=>[15,25,40].includes(n)),jokes:z.string().max(3000).default('').transform(s=>s.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)).refine(lines=>lines.length<=20&&lines.every(s=>s.length<=120),'농담은 한 줄에 120자, 최대 20개까지 입력해주세요.')}).parse(req.body);
  await data.upsert('settings',{key:'dad_jokes_v1'},{value:JSON.stringify({...v,enabled:!!v.enabled,moving:!!v.moving,announcements:!!v.announcements})});
  res.redirect('/admin/characters?saved=1#dad-jokes');
 });
 app.post('/admin/dad-joke-event',async(req,res)=>{
  const v=z.object({enabled:z.literal('yes').optional(),title:text(0,60),text:text(0,200),link:text(0,300).refine(safeEventPath,'농장 안의 페이지 주소를 입력해주세요.'),linkLabel:text(0,30),target:z.enum(['all',...ids]),starts:z.string().max(16).default(''),ends:z.string().max(16).default('')}).parse(req.body);
  const starts=koreanDate(v.starts),ends=koreanDate(v.ends);if(starts&&ends&&starts>=ends)throw fail('이벤트 종료는 시작보다 늦어야 합니다.');
  if(v.enabled&&(!v.title||!v.text))throw fail('이벤트 제목과 안내 문구를 입력해주세요.');
  if(v.enabled&&ends&&Date.parse(ends)<=Date.now())throw fail('종료된 이벤트는 활성화할 수 없습니다.');
  await data.upsert('settings',{key:'dad_joke_event_v1'},{value:JSON.stringify({...v,enabled:!!v.enabled,starts,ends,linkLabel:v.linkLabel||'이벤트 자세히 보기'})});
  res.redirect('/admin/characters?saved=1#dad-joke-event');
 });
}
