// A browser-only draft: no message, request or customer data is sent or stored.
const dialog=document.querySelector('#product-inquiry');
if(dialog){
 const form=dialog.querySelector('#inquiry-form');
 const product=form.elements.product,request=form.elements.request;
 const preview=dialog.querySelector('#inquiry-preview');
 let opener;
 function screen(name){
  form.hidden=name!=='compose';preview.hidden=name!=='preview';
  dialog.querySelectorAll('[data-inquiry-step]').forEach(step=>{
   if(step.dataset.inquiryStep===name)step.setAttribute('aria-current','step');
   else step.removeAttribute('aria-current');
  });
  dialog.scrollTop=0;
 }
 document.querySelectorAll('[data-open-inquiry]').forEach(button=>button.addEventListener('click',()=>{
  opener=button;
  document.dispatchEvent(new Event('farm:board-open'));
  document.querySelectorAll('.farm-dialog[open]').forEach(other=>{if(other!==dialog)other.close();});
  screen('compose');if(!dialog.open)dialog.showModal();product.focus({preventScroll:true});
 }));
 for(const field of [product,request])field.addEventListener('input',()=>{
  field.setCustomValidity('');
  dialog.querySelector('[data-inquiry-count]').textContent=request.value.length.toLocaleString('ko-KR');
 });
 form.addEventListener('submit',event=>{
  event.preventDefault();
  product.setCustomValidity(product.value.trim()?'':'상품명을 입력해주세요.');
  request.setCustomValidity(request.value.trim()?'':'문의·요청사항을 입력해주세요.');
  if(!form.reportValidity())return;
  const channel=form.elements.channel.value==='kakao'?'카카오톡':'문자';
  dialog.querySelector('[data-inquiry-channel]').textContent=channel;
  dialog.querySelector('[data-inquiry-send]').textContent=channel+' 보내기 · 준비 중';
  dialog.querySelector('[data-inquiry-message]').textContent='[농장 상품 문의·요청]\n\n상품명: '+product.value.trim()+'\n\n문의·요청사항\n'+request.value.trim();
  screen('preview');dialog.querySelector('#inquiry-preview-title').focus({preventScroll:true});
 });
 dialog.querySelector('[data-edit-inquiry]').addEventListener('click',()=>{screen('compose');request.focus({preventScroll:true});});
 dialog.querySelectorAll('[data-close-inquiry]').forEach(button=>button.addEventListener('click',()=>dialog.close()));
 dialog.addEventListener('click',event=>{
  if(event.target!==dialog)return;
  const rect=dialog.getBoundingClientRect();
  if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();
 });
 dialog.addEventListener('close',()=>{
  if(document.querySelector('dialog[open]'))return;
  const target=opener?.getClientRects().length?opener:document.querySelector('.farm-dock [data-open-board]');
  target?.focus({preventScroll:true});
 });
}
