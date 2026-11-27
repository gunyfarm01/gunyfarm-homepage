document.querySelectorAll('[data-back]').forEach(el=>el.addEventListener('click',()=>history.back()));
document.querySelectorAll('[data-confirm]').forEach(el=>el.addEventListener('click',e=>{if(!confirm(el.dataset.confirm))e.preventDefault();}));
document.querySelectorAll('form').forEach(form=>form.addEventListener('submit',()=>{const b=form.querySelector('[data-once]');if(b){b.dataset.submitting='true';b.disabled=true;b.textContent='처리 중…';}}));
window.addEventListener('pageshow',()=>document.querySelectorAll('[data-once][data-submitting]').forEach(b=>{if(b.disabled)location.reload();}));
document.querySelector('#copy-draft')?.addEventListener('click',()=>{const area=document.querySelector('#description');area.value=document.querySelector('#draft-text').textContent;area.focus();area.scrollIntoView({behavior:'smooth',block:'center'});});
document.querySelector('#photo-form')?.addEventListener('submit',async e=>{
 e.preventDefault();const form=e.currentTarget,status=document.querySelector('#upload-status'),button=form.querySelector('button');
 const file=form.querySelector('input[type=file]').files[0];if(!file||file.size>5*1024*1024){status.textContent='5MB 이하 사진을 선택해주세요.';return;}
 button.disabled=true;status.textContent='사진 저장 중…';
 try{const r=await fetch(form.action,{method:'POST',headers:{'x-csrf-token':document.querySelector('meta[name=csrf-token]').content},body:new FormData(form)});
 if(!r.ok){status.textContent='저장 실패: JPG·PNG·WebP 형식, 5MB / 2천만 화소 이하인지 확인해주세요.';return;}location.reload();
 }catch{status.textContent='네트워크 오류입니다. 사진 상태를 확인한 후 다시 시도해주세요.';}finally{button.disabled=false;}
});

// Category links remain usable without JavaScript. With JS, only the counter changes.
if(document.querySelector('.category-tabs')){
 let controller,fetching=false;
 async function showCategory(url,push,refresh=false){
  if(refresh&&(fetching||document.hidden))return;
  fetching=true;
  controller?.abort();controller=new AbortController();const current=controller;
  const list=document.querySelector('#stall-list'),status=document.querySelector('#category-status');
  list.setAttribute('aria-busy','true');
  try{
   const response=await fetch(url,{cache:'no-store',signal:controller.signal,headers:{Accept:'text/html'}});
   if(!response.ok)throw Error('category response');
   const doc=new DOMParser().parseFromString(await response.text(),'text/html');
   const next=doc.querySelector('#stall-list');if(!next)throw Error('missing counter');if(current!==controller)return;
   document.querySelector('meta[name=csrf-token]').content=doc.querySelector('meta[name=csrf-token]').content;
   const brand=document.querySelector('.farm-brand strong');if(brand)brand.textContent=doc.querySelector('.farm-brand strong').textContent;
   if(refresh&&next.querySelector('.scene-data').dataset.products===list.querySelector('.scene-data').dataset.products)return;
   list.replaceChildren(...Array.from(next.childNodes));list.scrollTop=0;
   status.textContent=doc.querySelector('#category-status').textContent;
   document.querySelectorAll('.category-tabs a').forEach(a=>{
    const replacement=doc.querySelector('.category-tabs a[data-category="'+a.dataset.category+'"]');
    a.innerHTML=replacement.innerHTML;a.href=replacement.href;
    if(replacement.hasAttribute('aria-current'))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
   });
   if(!refresh)document.querySelector('#catalog-q').value=doc.querySelector('#catalog-q').value;
   if(push)history.pushState({},'',url);
   document.dispatchEvent(new CustomEvent(refresh?'farm:catalog-refresh':'farm:category'));
  }catch(error){if(!refresh&&error.name!=='AbortError')location.assign(url);}
  finally{if(current===controller){list.removeAttribute('aria-busy');fetching=false;}}
 }
 document.addEventListener('click',event=>{
  const a=event.target.closest('.category-tabs a,[data-category-reset]');
  if(!a||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();const url=new URL(location.href);if(a.hasAttribute('data-category-reset')){url.searchParams.delete('q');url.searchParams.set('category','all');}else url.searchParams.set('category',a.dataset.category);url.searchParams.delete('page');showCategory(url.href,true);
 });
 document.querySelector('#catalog-search').addEventListener('submit',e=>{e.preventDefault();const url=new URL(location.href);url.searchParams.set('q',document.querySelector('#catalog-q').value.trim());url.searchParams.delete('page');showCategory(url.href,true);});
 window.addEventListener('popstate',()=>showCategory(location.href,false));
 const refreshCatalog=()=>showCategory(location.href,false,true);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshCatalog();});
 window.addEventListener('focus',refreshCatalog);
 let catalogTimer=setInterval(refreshCatalog,60000);
 window.addEventListener('pagehide',()=>clearInterval(catalogTimer));
 window.addEventListener('pageshow',event=>{if(event.persisted){catalogTimer=setInterval(refreshCatalog,60000);refreshCatalog();}});
}

