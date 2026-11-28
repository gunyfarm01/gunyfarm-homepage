// Keep caption drafts in place while photos are uploaded; every form shares the new revision.
(()=>{
 const token=document.querySelector('meta[name="csrf-token"]')?.content;
 let busy=false;
 document.addEventListener('submit',async event=>{
  const form=event.target;if(!(form instanceof HTMLFormElement))return;
  if(busy){event.preventDefault();return;}
  if(!form.matches('[data-detail-upload],[data-photo-remove]'))return;
  event.preventDefault();const uploading=form.hasAttribute('data-detail-upload'),status=form.querySelector('[role="status"]');
  const file=uploading?form.elements.photo.files[0]:null;
  if(uploading&&(!file||file.size>5*1024*1024)){status.textContent='5MB 이하의 사진을 선택해주세요.';status.dataset.error='true';return;}
  busy=true;status.textContent=uploading?'사진을 저장하고 있어요…':'사진을 삭제하고 있어요…';status.dataset.error='false';
  const buttons=[...document.querySelectorAll('button[type="submit"],form button:not([type]),.detail-save-row button')].filter(button=>!button.disabled);buttons.forEach(button=>button.disabled=true);
  try{
   const headers={'x-csrf-token':token,accept:'application/json'};let body;
   if(uploading){headers['x-resource-version']=form.dataset.version;body=new FormData();body.append('photo',file);}else{body=new URLSearchParams(new FormData(form));}
   const response=await fetch(form.action,{method:'POST',headers,body});
   if(response.redirected||!response.headers.get('content-type')?.includes('application/json'))throw Error('로그인이 만료됐을 수 있습니다. 작성한 내용을 복사한 뒤 다시 로그인해주세요.');
   const result=await response.json();if(!response.ok)throw Error(result.error||'저장하지 못했습니다. 다시 시도해주세요.');
   document.querySelectorAll('input[name="version"]').forEach(input=>input.value=String(result.version));
   document.querySelectorAll('[data-detail-upload]').forEach(upload=>upload.dataset.version=String(result.version));
   const slot=form.closest('[data-photo-slot]'),image=slot.querySelector('.detail-upload-image img');
   if(result.filename){image.src='/uploads/'+result.filename;}else{image.removeAttribute('src');}
   image.hidden=!result.filename;slot.querySelector('.detail-empty-photo').hidden=!!result.filename;slot.querySelector('[data-photo-remove]').hidden=!result.filename;
   if(result.farmEnabled===false){const enabled=document.querySelector('#farm-detail-copy input[name="enabled"]');if(enabled)enabled.checked=false;}
   if(uploading)form.reset();status.textContent=uploading?'사진 저장 완료 · 작성 중인 제목과 설명도 저장해주세요.':'사진을 삭제했습니다.';
  }catch(error){status.textContent=error.message;status.dataset.error='true';}
  finally{buttons.forEach(button=>button.disabled=false);busy=false;}
 });
})();
