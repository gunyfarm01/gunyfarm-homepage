const form=document.querySelector('[data-login-form]');
if(form){
 const phone=form.elements.phone,remember=form.querySelector('[data-remember-phone]'),key='guny-remembered-phone';
 try{const saved=localStorage.getItem(key);if(saved==='admin'||/^01[016789]\d{7,8}$/.test(saved||'')){phone.value=saved;remember.checked=true;}}catch{}
 remember.addEventListener('change',()=>{if(!remember.checked){try{localStorage.removeItem(key);}catch{}}});
 form.addEventListener('submit',()=>{
  try{if(remember.checked&&phone.validity.valid)localStorage.setItem(key,phone.value);else localStorage.removeItem(key);}catch{}
 });
 // Passwords are handled by the browser password manager, never web storage.
}
