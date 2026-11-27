// Enhance the same live order content into the farm's game screen.
const gameUI=document.querySelector('.order-game-ui'),gameDialog=document.querySelector('#order-game-dialog');
if(gameUI&&gameDialog?.showModal){
 const workshop=document.querySelector('#delivery-workshop'),panels=[...gameDialog.querySelectorAll('[data-order-panel]')];
 const titles={parcels:'나의 꾸러미들',summary:'친구가 전하는 배송 소식',history:'배송 발자국',details:'주문·입금 정보'};
 const panel=name=>panels.find(el=>el.dataset.orderPanel===name);
 for(const [selector,name] of [['.parcel-list-section','parcels'],['.delivery-notebook','summary'],['#delivery-log','history'],['.order-details','details']]){
  const content=document.querySelector(selector);if(content)panel(name).append(content);
 }
 const details=panel('details').querySelector('.order-details');
 if(details){gameDialog.querySelector('[data-game-detail-link]').hidden=true;const heading=document.querySelector('.workshop-page-heading');panel('details').prepend(heading);}
 let opener,detailsRequest;
 async function loadDetails(){
  if(details)return;
  detailsRequest?.abort();const request=new AbortController();detailsRequest=request;
  const id=workshop.dataset.orderId,mount=gameDialog.querySelector('[data-game-detail-content]'),status=gameDialog.querySelector('[data-game-detail-status]'),fallback=gameDialog.querySelector('[data-game-detail-link]');
  mount.replaceChildren();fallback.hidden=false;status.hidden=!id;if(!id)return;
  status.textContent='꾸러미 정보를 가져오고 있어요.';
  try{
   // Reuse the authenticated, owner-only order page; keep its escaped detail markup.
   const response=await fetch('/orders/'+encodeURIComponent(id),{cache:'no-store',signal:request.signal});
   if(!response.ok||response.redirected)throw Error('주문 정보를 가져오지 못했어요. 아래 링크에서 다시 확인해주세요.');
   const page=new DOMParser().parseFromString(await response.text(),'text/html'),content=page.querySelector('.order-details');
   if(!content)throw Error('주문 정보를 가져오지 못했어요. 아래 링크에서 다시 확인해주세요.');
   if(request.signal.aborted||id!==workshop.dataset.orderId)return;
   const heading=page.querySelector('.workshop-page-heading');if(heading)mount.append(document.importNode(heading,true));mount.append(document.importNode(content,true));status.hidden=true;fallback.hidden=true;
  }catch(error){if(error.name!=='AbortError')status.textContent='주문 정보를 가져오지 못했어요. 아래 링크에서 다시 확인해주세요.';}
 }
 function closePanel(){gameDialog.close();}
 document.querySelectorAll('[data-open-order-panel]').forEach(button=>button.addEventListener('click',()=>{
  const name=button.dataset.openOrderPanel;opener=button;
  panels.forEach(el=>el.hidden=el.dataset.orderPanel!==name);
  document.querySelector('#order-game-dialog-title').textContent=titles[name];gameDialog.showModal();gameDialog.scrollTop=0;gameDialog.querySelector('[data-close-order-panel]').focus();if(name==='details')loadDetails();
 }));
 gameDialog.querySelector('[data-close-order-panel]').addEventListener('click',closePanel);
 gameDialog.addEventListener('close',()=>{detailsRequest?.abort();opener?.focus({preventScroll:true});});
 document.querySelector('#parcel-list')?.addEventListener('click',event=>{if(event.target.closest('[data-select-order]'))closePanel();});
 function syncGame(){
  document.querySelector('[data-game-status]').textContent=document.querySelector('#delivery-stage').textContent;
  document.querySelector('[data-game-product]').textContent=document.querySelector('#parcel-title').textContent;
  const count=document.querySelector('[data-game-count]');if(count)count.textContent=document.querySelector('#parcel-count')?.textContent||'0';
  const id=workshop.dataset.orderId,link=gameDialog.querySelector('[data-game-order-link]');
  link.hidden=!id;if(id)link.href='/orders/'+encodeURIComponent(id);
  gameDialog.querySelector('[data-game-no-order]').hidden=!!id;gameDialog.querySelector('[data-game-history-empty]').hidden=!!id;
 }
 const observer=new MutationObserver(syncGame);
 for(const selector of ['#delivery-stage','#parcel-title','#parcel-count']){const el=document.querySelector(selector);if(el)observer.observe(el,{childList:true,subtree:true,characterData:true});}
 observer.observe(workshop,{attributes:true,attributeFilter:['data-order-id']});
 syncGame();gameUI.hidden=false;document.body.classList.add('order-game-ready');
}
