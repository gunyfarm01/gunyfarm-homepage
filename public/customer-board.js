const dialog=document.querySelector('#customer-board');
if(dialog){
 const $=selector=>dialog.querySelector(selector);
 const status=$('#board-status'),browse=$('#board-browse'),compose=$('#board-compose'),detail=$('#board-detail'),posts=$('#board-posts');
 const postForm=$('#board-post-form'),replyForm=$('#board-reply-form'),login=$('#board-login'),more=$('#board-more'),retry=$('#board-retry'),scopeButton=$('#board-hidden-toggle');
 let viewer=null,category='all',scope='public',next=null,current=null,opener=null,sequence=0,writing=false;
 const node=(tag,text,className)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el;};
 const date=value=>new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'short',day:'numeric'}).format(new Date(value));
 async function request(url,body){
  const response=await fetch(url,{cache:'no-store',...(body!==undefined?{method:'POST',headers:{'Content-Type':'application/json','x-csrf-token':document.querySelector('meta[name=csrf-token]').content},body:JSON.stringify(body)}:{})});
  const result=await response.json();if(!response.ok){if(response.status===401){viewer=null;login.hidden=false;}throw Error(result.error||'불러오지 못했어요. 잠시 후 다시 시도해주세요.');}return result;
 }
 function screen(name){browse.hidden=name!=='browse';compose.hidden=name!=='compose';detail.hidden=name!=='detail';status.textContent='';}
 function renderRow(post){
  const button=node('button',undefined,'board-post');button.type='button';
  const labels=node('span',undefined,'board-post-labels');labels.append(node('span',post.category,'board-category'),node('span',post.hidden?'숨긴 글':post.answered?'답변 완료':'',post.answered?'board-answered':''));
  button.append(labels,node('strong',post.title),node('span',post.author+' · '+date(post.created),'board-post-meta'));
  button.addEventListener('click',()=>read(post.id));posts.append(button);
 }
 async function list(append=false){
  const ticket=++sequence;screen('browse');status.textContent='수첩을 펼치고 있어요…';retry.hidden=true;more.disabled=true;
  const query=new URLSearchParams({category,scope});if(append&&next)query.set('before',next);
  try{
   const result=await request('/api/board?'+query);if(ticket!==sequence)return;
   viewer=result.viewer;document.querySelector('meta[name=csrf-token]').content=result.csrf;
   scopeButton.hidden=!viewer?.isAdmin;login.hidden=!!viewer;next=result.next;
   if(!append)posts.replaceChildren();result.posts.forEach(renderRow);
   if(!posts.childElementCount){const empty=node('div',undefined,'board-empty');empty.append(node('span','✎','board-empty-mark'),node('h3',scope==='hidden'?'숨긴 글이 없어요':'첫 이야기를 기다리고 있어요'),node('p',scope==='hidden'?'관리자가 숨긴 글은 여기에서 다시 공개할 수 있어요.':'문의와 후기, 농장에서 나누고 싶은 이야기를 남겨주세요.'));posts.append(empty);}
   more.hidden=!next;status.textContent='';
  }catch(error){if(ticket===sequence){status.textContent=error.message;retry.hidden=false;}}
  finally{if(ticket===sequence)more.disabled=false;}
 }
 function renderDetail(post){
  current=post;screen('detail');const content=$('#board-detail-content');content.replaceChildren();
  content.append(node('span',post.category,'board-category'),node('h3',post.title),node('p',post.author+' · '+date(post.created)+(post.hidden?' · 숨긴 글':''),'board-post-meta'),node('p',post.body,'board-post-body'));
  const answer=node('div',undefined,'board-answer');answer.append(node('strong','농장 주인장의 답변'),node('p',post.reply||'주인장이 확인한 뒤 답변을 남겨드릴게요.',post.reply?'board-post-body':'muted'));if(post.replyUpdated)answer.append(node('small',date(post.replyUpdated)));content.append(answer);
  replyForm.hidden=!viewer?.isAdmin;if(viewer?.isAdmin)replyForm.elements.reply.value=post.reply;
  const visibility=$('#board-visibility');visibility.hidden=!viewer?.isAdmin;visibility.textContent=post.hidden?'이 글 다시 공개하기':'이 글 숨기기';
  dialog.scrollTop=0;
 }
 async function read(id){
  const ticket=++sequence;status.textContent='글을 읽고 있어요…';
  try{const result=await request('/api/board/'+id);if(ticket===sequence)renderDetail(result.post);}catch(error){if(ticket===sequence)status.textContent=error.message;}
 }
 function open(source){
  opener=source||document.activeElement;document.dispatchEvent(new Event('farm:board-open'));
  document.querySelectorAll('.farm-dialog[open]').forEach(other=>{if(other!==dialog)other.close();});
  if(!dialog.open)dialog.showModal();$('[data-close-board]').focus({preventScroll:true});list();
 }
 document.querySelectorAll('[data-open-board]').forEach(button=>button.addEventListener('click',event=>{if(event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;event.preventDefault();open(button);}));
 document.addEventListener('farm:open-board',event=>open(event.detail?.source));
 dialog.querySelectorAll('[data-close-board]').forEach(button=>button.addEventListener('click',()=>dialog.close()));
 dialog.addEventListener('close',()=>{sequence++;const target=opener?.getClientRects().length?opener:document.querySelector('.farm-dock [data-open-board]');target?.focus({preventScroll:true});});
 dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();});
 // Close this notebook before the existing help dialog opens.
 $('[data-board-guide]').addEventListener('click',()=>dialog.close(),true);
 dialog.querySelectorAll('[data-board-category]').forEach(button=>button.addEventListener('click',()=>{category=button.dataset.boardCategory;dialog.querySelectorAll('[data-board-category]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));list();}));
 scopeButton.addEventListener('click',()=>{scope=scope==='hidden'?'public':'hidden';scopeButton.setAttribute('aria-pressed',String(scope==='hidden'));scopeButton.textContent=scope==='hidden'?'공개 글 보기':'숨긴 글 보기';list();});
 more.addEventListener('click',()=>list(true));retry.addEventListener('click',()=>list());
 dialog.querySelectorAll('[data-board-list]').forEach(button=>button.addEventListener('click',()=>list()));
 $('[data-board-compose]').addEventListener('click',()=>{sequence++;if(!viewer){login.hidden=false;login.querySelector('a').focus();return;}screen('compose');postForm.elements.title.focus();});
 postForm.addEventListener('submit',async event=>{
  event.preventDefault();if(writing)return;const fields=Object.fromEntries(new FormData(postForm));
  if(!fields.title.trim()||!fields.body.trim()){status.textContent='제목과 내용을 입력해주세요.';return;}
  writing=true;const button=postForm.querySelector('button[type=submit]');button.disabled=true;status.textContent='글을 저장하고 있어요…';
  try{const result=await request('/api/board',fields);postForm.reset();renderDetail(result.post);status.textContent='글을 등록했어요.';}catch(error){status.textContent=error.message;}finally{writing=false;button.disabled=false;}
 });
 replyForm.addEventListener('submit',async event=>{
  event.preventDefault();if(writing||!current)return;writing=true;const button=replyForm.querySelector('button');button.disabled=true;
  try{const result=await request('/api/board/'+current.id+'/reply',{reply:replyForm.elements.reply.value,version:current.version});renderDetail(result.post);status.textContent='답변을 저장했어요.';}catch(error){status.textContent=error.message;}finally{writing=false;button.disabled=false;}
 });
 $('#board-visibility').addEventListener('click',async event=>{
  if(writing||!current)return;writing=true;event.currentTarget.disabled=true;
  try{const result=await request('/api/board/'+current.id+'/visibility',{hidden:!current.hidden,version:current.version});renderDetail(result.post);status.textContent=current.hidden?'글을 숨겼어요. 숨긴 글 목록에서 다시 공개할 수 있어요.':'글을 다시 공개했어요.';}catch(error){status.textContent=error.message;}finally{writing=false;$('#board-visibility').disabled=false;}
 });
 if(new URL(location.href).searchParams.get('board')==='open')open(document.querySelector('.farm-dock [data-open-board]'));
}
