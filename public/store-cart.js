const money=n=>Number(n).toLocaleString('ko-KR')+'원';
const element=(tag,text,className)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node;};
export function createStoreCart(onChange){
 const dialog=document.querySelector('#farm-cart'),content=dialog.querySelector('[data-cart-content]'),status=dialog.querySelector('[data-cart-status]');
 let state={items:[],count:0,total:0,canCheckout:false},opener,busy=false,refreshing;
 function render(next){
  state=next;document.querySelectorAll('[data-cart-count]').forEach(n=>n.textContent=String(state.count));
  const checkout=dialog.querySelector('[data-cart-checkout]');checkout.hidden=!state.canCheckout;
  content.replaceChildren();
  if(!state.items.length)content.append(element('p','아직 담은 상품이 없어요. 상품 말풍선에서 장바구니에 담아주세요.','notice'));
  for(const item of state.items){
   const row=element('article',undefined,'farm-cart-line');row.append(element('h3',item.name),element('p',item.label+' · '+money(item.price)+' × '+item.quantity+'개'));
   if(item.problem)row.append(element('p',item.problem,'error-text'));
   const controls=element('div',undefined,'farm-cart-controls');
   for(const [label,quantity] of [['−',item.quantity-1],['+',item.quantity+1]]){
    const button=element('button',label);button.type='button';button.setAttribute('aria-label',item.name+(label==='+'?' 수량 늘리기':' 수량 줄이기'));button.disabled=label==='+'&&(!item.available||item.quantity>=Math.min(100,item.stock));button.addEventListener('click',()=>change(item.optionId,quantity));controls.append(button);
    if(label==='−')controls.append(element('output',String(item.quantity)));
   }
   const remove=element('button','삭제','cart-remove');remove.type='button';remove.setAttribute('aria-label',item.name+' 삭제');remove.addEventListener('click',()=>change(item.optionId,0));controls.append(remove);row.append(controls);content.append(row);
  }
  if(state.items.length){content.append(element('p','상품 '+money(state.subtotal)+' + 배송비 '+money(state.shipping),'muted'));const total=element('div',undefined,'farm-cart-total');total.append(element('span','주문 예정 금액'),element('strong',money(state.total)));content.append(total,element('p','배송비는 상품별 한 번씩 합산합니다. 주문 접수 전까지 재고가 예약되지는 않아요.','muted'));}
  onChange(state);
 }
 async function refresh(){
  if(refreshing)return refreshing;
  refreshing=(async()=>{try{const response=await fetch('/cart/state',{cache:'no-store'});if(!response.ok)throw Error('장바구니를 불러오지 못했어요. 다시 열어주세요.');render(await response.json());}catch(e){status.textContent=e.message;}finally{refreshing=null;}})();return refreshing;
 }
 async function mutate(url,data){
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','x-csrf-token':document.querySelector('meta[name=csrf-token]').content},body:JSON.stringify(data)});
  const result=await response.json();if(!response.ok)throw Error(result.error||'장바구니를 저장하지 못했어요.');render(result);return result;
 }
 async function change(id,quantity){
  if(busy)return;busy=true;status.textContent='장바구니를 변경하고 있어요…';content.setAttribute('aria-busy','true');
  try{await mutate('/cart/items/'+id,{quantity});status.textContent='장바구니를 변경했어요.';}catch(e){status.textContent=e.message;}finally{busy=false;content.removeAttribute('aria-busy');}
 }
 async function open(source=document.activeElement){opener=source;status.textContent='';if(!dialog.open)dialog.showModal();dialog.querySelector('[data-close-cart]').focus({preventScroll:true});await refresh();}
 document.querySelectorAll('[data-open-cart]').forEach(link=>link.addEventListener('click',event=>{if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();open(link);}));
 dialog.querySelector('[data-close-cart]').addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>{
  const target=opener?.getClientRects().length?opener:document.querySelector('#checkout-counter-link');
  target?.focus({preventScroll:true});
 });
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});window.addEventListener('focus',refresh);refresh();
 return {open,refresh,add:(optionId,quantity)=>mutate('/cart/items',{optionId,quantity}),get state(){return state;},get isOpen(){return dialog.open;}};
}

export function productCartControls(product,cart){
 const form=element('form',undefined,'product-cart-controls'),optionLabel=element('label','옵션'),select=element('select'),quantityLabel=element('label','수량'),quantity=element('input');
 select.setAttribute('aria-label','담을 상품 옵션');select.required=true;
 for(const item of product.options||[]){const option=element('option',item.label+' · '+money(item.price)+(item.stock===0?' · 품절':''));option.value=String(item.id);option.disabled=item.stock===0;select.append(option);}
 const first=product.options?.find(o=>o.stock>0);select.value=String(first?.id??product.options?.[0]?.id??'');select.disabled=!first;quantity.disabled=!first;
 quantity.type='number';quantity.min='1';quantity.max=String(Math.min(100,first?.stock||1));quantity.value='1';quantity.required=true;quantity.setAttribute('aria-label','담을 상품 수량');
 select.addEventListener('change',()=>{quantity.max=String(Math.min(100,product.options.find(o=>o.id===Number(select.value))?.stock||1));quantity.value='1';});
 optionLabel.append(select);quantityLabel.append(quantity);const button=element('button',first?'장바구니 담기':'품절','button full'),message=element('p','','product-cart-status');button.disabled=!first;message.setAttribute('role','status');
 form.append(optionLabel,quantityLabel,button,message);form.addEventListener('submit',async event=>{event.preventDefault();button.disabled=true;message.textContent='계산대에 담고 있어요…';try{await cart.add(Number(select.value),Number(quantity.value));message.textContent='계산대 옆 포장 상자에 담았어요.';}catch(e){message.textContent=e.message;}finally{button.disabled=!first;}});return form;
}
