import {shopSlots as storeSlots} from './shop2d-layout.js';
import {hangingTypes} from './placement.js';
import {produceImagePath} from './shop2d-produce.js';

const editor=document.querySelector('.placement-editor');
if(editor){
 const placements=JSON.parse(editor.dataset.placements),id=Number(editor.dataset.product);
 const pageInput=editor.querySelector('[name=display_page]'),model=document.querySelector('[name=model_type]');
 const radios=[...editor.querySelectorAll('[name=display_slot]')],auto=radios.find(input=>input.value==='');
 const select=editor.querySelector('#placement-select'),choice=editor.querySelector('#placement-choice'),note=editor.querySelector('#placement-choice-note');
 const originalPage=Number(editor.dataset.originalPage),originalSlot=editor.dataset.originalSlot;
 const page=()=>Number(pageInput.value);
 const validPage=()=>Number.isInteger(page())&&page()>=1&&page()<=10000;
 function update(){
  const wall=hangingTypes.includes(model.value),rows=placements.filter(p=>p.display_page===page());
  for(const pin of editor.querySelectorAll('.map-pin')){
   const input=pin.querySelector('input'),slot=storeSlots[Number(input.value)],owner=rows.find(p=>p.display_slot===slot.id);
   const incompatible=wall!==slot.wall,occupied=!!owner&&owner.id!==id;
   input.disabled=occupied||incompatible||!validPage();
   if(input.checked&&input.disabled)auto.checked=true;
   pin.classList.toggle('is-occupied',!!owner);pin.classList.toggle('is-incompatible',incompatible);
   const state=owner?(owner.id===id?'현재 상품: ':'사용 중: ')+owner.name:incompatible?(slot.wall?'벽걸이 모형용':'일반 모형용'):'빈자리';
   const label=slot.code+' · '+slot.label+' · '+state;
   input.setAttribute('aria-label',label);pin.title=label;
   const option=select.querySelector('option[value="'+slot.id+'"]');option.textContent=label;option.disabled=input.disabled;
   const image=editor.querySelector('[data-product-slot="'+slot.id+'"] img'),source=owner&&produceImagePath(owner.id===id?model.value:owner.model_type);
   image.hidden=!source;if(source)image.src=source;else image.removeAttribute('src');
  }
  const selected=radios.find(input=>input.checked)||auto;selected.checked=true;select.value=selected.value;
  if(selected===auto){
   const keep=originalSlot!==''&&!!storeSlots[Number(originalSlot)]&&wall===(Number(originalSlot)>=11);
   choice.textContent=keep?originalPage+'층 · '+storeSlots[Number(originalSlot)].code+' 기존 자리 유지':'알맞은 빈자리에 자동 배정';
   note.textContent=keep?'현재 상품의 저장된 자리를 유지합니다. 이동하려면 그림에서 새 자리를 선택하세요.':'모든 층에서 모형에 맞는 첫 빈자리를 찾습니다. ‘정보 저장’을 눌러 적용하세요.';
  }else{
   const slot=storeSlots[Number(selected.value)],same=page()===originalPage&&selected.value===originalSlot;
   choice.textContent=page()+'층 · '+slot.code+' · '+slot.label;
   note.textContent=same?'현재 상품이 놓인 자리입니다. 다른 자리를 눌러 이동할 수 있어요.':'선택한 위치는 아직 저장되지 않았습니다. 아래의 ‘정보 저장’을 눌러 적용하세요.';
  }
  if(!validPage()){choice.textContent='매장 층를 확인해주세요';note.textContent='1부터 10000까지의 정수를 입력해주세요.';}
  editor.querySelector('.placement-preview').href='/?view=3d&page='+(validPage()?page():1);
  editor.querySelector('.placement-floor-plaque').textContent=validPage()?page()+'F':'—';
  editor.querySelectorAll('[data-page-step]').forEach(button=>button.disabled=!validPage()||(Number(button.dataset.pageStep)<0?page()<=1:page()>=10000));
  editor.querySelector('#placement-count').textContent=rows.length;
  const list=editor.querySelector('#placement-occupants');list.replaceChildren();
  for(const item of rows.sort((a,b)=>a.display_slot-b.display_slot)){
   const li=document.createElement('li'),badge=document.createElement('b'),name=document.createElement('span'),status=document.createElement('small');
   badge.textContent=storeSlots[item.display_slot]?.code||'';name.textContent=item.name;status.textContent=item.id===id?'현재 상품':item.published?'게시 중':'비공개 · 자리 예약';li.append(badge,name,status);list.append(li);
  }
  if(!rows.length){const li=document.createElement('li');li.textContent='아직 배치된 상품이 없습니다.';list.append(li);}
 }
 // A page switch must not silently carry the same slot to another page.
 pageInput.addEventListener('input',()=>{auto.checked=true;update();});
 model.addEventListener('change',update);
 radios.forEach(input=>input.addEventListener('change',update));
 select.addEventListener('change',()=>{radios.find(input=>input.value===select.value).checked=true;update();});
 editor.querySelector('.placement-select-label').hidden=false;
 editor.querySelectorAll('[data-page-step]').forEach(button=>{button.hidden=false;button.addEventListener('click',()=>{pageInput.value=String(page()+Number(button.dataset.pageStep));auto.checked=true;update();});});
 const compact=matchMedia('(max-width:700px)'),viewport=editor.querySelector('.placement-viewport');
 function mapMode(mode){
  viewport.dataset.mapMode=mode;
  const overview=compact.matches&&mode==='overview';
  for(const pin of editor.querySelectorAll('.map-pin')){pin.inert=overview;pin.setAttribute('aria-hidden',String(overview));}
  editor.querySelectorAll('button[data-map-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.mapMode===mode)));
  editor.querySelector('#placement-map-help').textContent=overview?'매장 전체 모습입니다. ‘확대 선택’을 누르거나 아래 목록에서 자리를 골라주세요.':'그림을 좌우로 밀고 원하는 자리를 눌러주세요. 아래 목록에서도 선택할 수 있어요.';
 }
 editor.querySelector('.placement-map-controls').hidden=false;
 editor.querySelectorAll('button[data-map-mode]').forEach(button=>button.addEventListener('click',()=>mapMode(button.dataset.mapMode)));
 compact.addEventListener('change',()=>mapMode(compact.matches?'overview':'detail'));
 mapMode(compact.matches?'overview':'detail');
 update();
 editor.dataset.ready='true';
}
