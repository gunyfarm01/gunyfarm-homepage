// Read the latest public profile when an already-open shop opens its introduction.
let profileRequest;
async function refreshFarmProfile(){
 const dialog=document.querySelector('#farm-about'),target=dialog?.querySelector('[data-farm-profile]'),status=dialog?.querySelector('[data-profile-status]');
 if(!target)return;
 profileRequest?.abort();const request=profileRequest=new AbortController();
 target.setAttribute('aria-busy','true');status.hidden=false;status.textContent='농장 정보를 확인하고 있어요…';
 try{
  const response=await fetch('/farm-profile',{cache:'no-store',signal:request.signal});if(!response.ok)throw Error('profile unavailable');
  const content=await response.text();if(request!==profileRequest)return;
  target.innerHTML=content;status.hidden=true;
  const brand=document.querySelector('.farm-brand strong');if(brand)brand.textContent=target.querySelector('[data-farm-name]').textContent;
 }catch(error){if(error.name!=='AbortError')status.textContent='최신 정보를 불러오지 못했어요. 잠시 후 농장 소개를 다시 열어주세요.';}
 finally{if(request===profileRequest)target.removeAttribute('aria-busy');}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&document.querySelector('#farm-about')?.open)refreshFarmProfile();});
// Several invitations can open the same dialog; restore focus to the actual opener.
document.querySelectorAll('.farm-dialog').forEach(dialog=>{
 if(!dialog.showModal)return;
 let opener;
 document.querySelectorAll('[data-farm-dialog="'+dialog.id+'"]').forEach(link=>{
  link.addEventListener('click',event=>{
   if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   event.preventDefault();opener=link;dialog.showModal();
   if(dialog.id==='farm-about')refreshFarmProfile();
   dialog.querySelector('[data-close-farm-dialog]')?.focus({preventScroll:true});
  });
 });
 dialog.querySelectorAll('[data-close-farm-dialog]').forEach(button=>button.addEventListener('click',()=>dialog.close()));
 dialog.addEventListener('click',event=>{
  if(event.target!==dialog)return;
  const r=dialog.getBoundingClientRect();
  if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();
 });
 dialog.addEventListener('close',()=>{if(opener)(opener.getClientRects().length?opener:document.querySelector('#farm-canvas'))?.focus({preventScroll:true});});
});

const filterToggle=document.querySelector('#farm-filter-toggle'),filterBody=document.querySelector('#farm-filter-body');
const farmStage=document.querySelector('#scene-stage'),farmToolbar=document.querySelector('.farm-toolbar');
if(farmStage&&farmToolbar){
 const sidebar=document.querySelector('.farm-sidebar'),topbar=document.querySelector('.farm-topbar'),dock=document.querySelector('.farm-bottom-bar');
 const syncPanelSpace=()=>{
  const headerBottom=topbar.getBoundingClientRect().bottom;
  const hudTop=Math.ceil(headerBottom-farmStage.getBoundingClientRect().top+6)+'px';
  if(farmStage.style.getPropertyValue('--farm-hud-top')!==hudTop)farmStage.style.setProperty('--farm-hud-top',hudTop);
  const top=Math.ceil(sidebar.getBoundingClientRect().bottom-farmStage.getBoundingClientRect().top+8)+'px';
  const dockSpace=Math.ceil(farmStage.getBoundingClientRect().bottom-dock.getBoundingClientRect().top+8)+'px';
  if(farmStage.style.getPropertyValue('--farm-dock-space')!==dockSpace){farmStage.style.setProperty('--farm-dock-space',dockSpace);document.dispatchEvent(new Event('farm:layout'));}
  if(farmStage.style.getPropertyValue('--farm-content-top')!==top){farmStage.style.setProperty('--farm-content-top',top);document.dispatchEvent(new Event('farm:layout'));}
 };
 const panelObserver=new ResizeObserver(syncPanelSpace);panelObserver.observe(sidebar);panelObserver.observe(topbar);panelObserver.observe(filterBody);panelObserver.observe(dock);window.addEventListener('resize',syncPanelSpace);syncPanelSpace();
}
if(filterToggle&&filterBody){
 function setExpanded(expanded){
  filterToggle.setAttribute('aria-expanded',String(expanded));filterBody.hidden=!expanded;
  filterToggle.replaceChildren(document.createTextNode(expanded?'분류 ⌃':'분류 ⌄'));
  filterToggle.setAttribute('aria-label',expanded?'상품 분류 접기':'상품 분류 펼치기');
  document.querySelector('#scene-stage').classList.toggle('filters-collapsed',!expanded);
  document.dispatchEvent(new Event('farm:layout'));
 }
 filterToggle.hidden=false;
 filterToggle.addEventListener('click',()=>setExpanded(filterToggle.getAttribute('aria-expanded')!=='true'));
 filterBody.addEventListener('keydown',event=>{if(event.key==='Escape'){setExpanded(false);filterToggle.focus();}});
 document.addEventListener('farm:category',()=>{const fromToolbar=farmToolbar?.contains(document.activeElement);setExpanded(false);if(fromToolbar)filterToggle.focus({preventScroll:true});});
 document.addEventListener('pointerdown',event=>{if(!farmToolbar.contains(event.target))setExpanded(false);});
 setExpanded(false);
}
// The controls open on demand, leaving the shop clear during normal browsing.
const toolsToggle=document.querySelector('#scene-tools-toggle'),toolsPanel=document.querySelector('#scene-tools-panel');
if(toolsToggle&&toolsPanel){
 const closeTools=(restore=false)=>{
  toolsPanel.hidden=true;toolsToggle.setAttribute('aria-expanded','false');
  if(restore)toolsToggle.focus({preventScroll:true});
  document.dispatchEvent(new Event('farm:layout'));
 };
 toolsToggle.hidden=false;
 toolsToggle.addEventListener('click',()=>{
  if(!toolsPanel.hidden){closeTools();return;}
  toolsPanel.hidden=false;toolsToggle.setAttribute('aria-expanded','true');
  document.querySelector('#scene-tools-close').focus({preventScroll:true});
  document.dispatchEvent(new Event('farm:layout'));
 });
 document.querySelector('#scene-tools-close').addEventListener('click',()=>closeTools(true));
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!toolsPanel.hidden){event.preventDefault();closeTools(true);}});
 document.addEventListener('pointerdown',event=>{if(!toolsPanel.hidden&&!toolsPanel.contains(event.target)&&!toolsToggle.contains(event.target))closeTools();});
 toolsPanel.querySelectorAll('[data-store-view]').forEach(button=>button.addEventListener('click',()=>closeTools(true)));
 document.addEventListener('farm:category',()=>closeTools());
 document.querySelectorAll('#mode-list,#scene-prev,#scene-next').forEach(button=>button.addEventListener('click',()=>closeTools()));
 document.querySelector('#store-floor').addEventListener('change',()=>closeTools());
}
const farmDate=document.querySelector('#farm-date'),farmClock=document.querySelector('#farm-clock');
if(farmDate&&farmClock){
 function updateClock(){
  if(document.hidden)return;const now=new Date();
  farmDate.textContent=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',weekday:'short'}).format(now);
  farmClock.textContent=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:true}).format(now);
  farmDate.dateTime=farmClock.dateTime=now.toISOString();
 }
 let clockTimer=setInterval(updateClock,30000);updateClock();
 document.addEventListener('visibilitychange',updateClock);
 window.addEventListener('pagehide',()=>clearInterval(clockTimer));
 window.addEventListener('pageshow',event=>{if(event.persisted){clearInterval(clockTimer);clockTimer=setInterval(updateClock,30000);updateClock();}});
}

// Background preference is local to this browser; catalog and account settings are independent.
const backgroundButtons=[...document.querySelectorAll('[data-farm-background]')];
if(farmStage&&backgroundButtons.length){
 const preferenceKey='guny-farm-background-v1';
 function chooseBackground(value,persist=false){
  const selected=value==='window'?'window':'farm';
  farmStage.dataset.background=selected;
  backgroundButtons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.farmBackground===selected)));
  const preview=document.querySelector('[data-background-preview]');if(preview)preview.className='background-preview background-preview-'+selected;
  document.querySelector('.farm-background-trigger')?.setAttribute('aria-label','배경 변경 · 현재 '+(selected==='window'?'포근한 조명':'햇살 가득'));
  let stored=true;
  if(persist){try{localStorage.setItem(preferenceKey,selected);}catch{stored=false;}}
  const message=document.querySelector('#farm-background-status');
  if(message&&persist)message.textContent=(selected==='window'?'포근한 조명':'햇살 가득')+' 배경을 적용했어요.'+(stored?'':' 이 브라우저에서는 선택을 저장할 수 없어 이번 방문에만 적용합니다.');
  document.dispatchEvent(new Event('farm:background'));
 }
 let initial='farm';try{initial=localStorage.getItem(preferenceKey)||'farm';}catch{}
 chooseBackground(initial);
 backgroundButtons.forEach(button=>button.addEventListener('click',()=>{chooseBackground(button.dataset.farmBackground,true);document.querySelector('#farm-background')?.close();}));
 window.addEventListener('storage',event=>{if(event.key===preferenceKey||event.key===null)chooseBackground(event.newValue);});
}
