const workshop=document.querySelector('#delivery-workshop');
if(workshop){
 const $=id=>document.getElementById(id),list=$('parcel-list'),refresh=$('delivery-refresh'),note=$('delivery-poll-note');
 let selected=workshop.dataset.orderId,sequence=0,timer,controller,signature='',parcels=[],focusedJourney='';
 const journey=$('delivery-journey-scroll'),large=$('delivery-large-dialog'),expand=$('delivery-expand'),motion=matchMedia('(prefers-reduced-motion: reduce)');
 const position=document.createComment('delivery-workshop-position');workshop.before(position);
 let motionPaused=motion.matches;
 const sceneButtons=[...workshop.querySelectorAll('[data-journey-stage]')],overview=workshop.querySelector('[data-journey-overview]');
 workshop.querySelector('.journey-mobile-nav').hidden=false;
 function syncMobileStatus(){
  const steps=[...workshop.querySelectorAll('[data-delivery-step]')];
  workshop.querySelector('[data-mobile-delivery-status]').textContent=$('delivery-stage').textContent;
  sceneButtons.forEach((button,index)=>{const current=steps[index].getAttribute('aria-current')==='step';button.classList.toggle('is-current',current);button.classList.toggle('is-reached',steps[index].classList.contains('reached'));button.setAttribute('aria-label',steps[index].querySelector('strong').textContent+' 장면 보기'+(current?' · 현재 진행 단계':''));});
 }
 function setOverview(enabled){
  workshop.classList.toggle('journey-overview',enabled);overview.setAttribute('aria-pressed',String(enabled));overview.textContent=enabled?'장면 확대':'전체 풍경';
  syncJourneyControls();
 }
 overview.addEventListener('click',()=>{const enabled=!workshop.classList.contains('journey-overview');setOverview(enabled);if(!enabled)focusJourney(true);});
 function scrollToStage(index){journey.scrollTo({left:Math.max(0,(index+.5)*journey.scrollWidth/4-journey.clientWidth/2),behavior:motion.matches?'auto':'smooth'});}
 sceneButtons.forEach((button,index)=>button.addEventListener('click',()=>{setOverview(false);scrollToStage(index);}));
 function syncMotion(){workshop.classList.toggle('motion-paused',motionPaused||document.hidden);workshop.classList.toggle('motion-allowed',motion.matches&&!motionPaused);const button=workshop.querySelector('[data-motion-toggle]');button.setAttribute('aria-pressed',String(motionPaused));button.textContent=motionPaused?'움직임 재생':'움직임 멈춤';}
 function focusJourney(force=false){
  const current=workshop.querySelector('.delivery-steps [aria-current="step"]'),key=selected+'/'+(current?.dataset.deliveryStep||'idle');
  if(!force&&key===focusedJourney)return;focusedJourney=key;
  const index=current?[...workshop.querySelectorAll('[data-delivery-step]')].indexOf(current):0;
  scrollToStage(index);
 }
 function syncJourneyControls(){
  const overflow=journey.scrollWidth>journey.clientWidth+2;
  workshop.querySelector('.journey-scroll-controls').hidden=!overflow;
  workshop.querySelector('[data-journey-scroll="prev"]').disabled=journey.scrollLeft<=2;
  workshop.querySelector('[data-journey-scroll="next"]').disabled=journey.scrollLeft+journey.clientWidth>=journey.scrollWidth-2;
  const viewing=!overflow?-1:journey.scrollLeft<=2?0:journey.scrollLeft+journey.clientWidth>=journey.scrollWidth-2?3:Math.min(3,Math.floor((journey.scrollLeft+journey.clientWidth/2)/(journey.scrollWidth/4)));
  sceneButtons.forEach((button,index)=>button.setAttribute('aria-pressed',String(index===viewing)));
 }
 workshop.querySelectorAll('[data-journey-scroll]').forEach(button=>button.addEventListener('click',()=>journey.scrollBy({left:(button.dataset.journeyScroll==='next'?1:-1)*journey.scrollWidth/4,behavior:motion.matches?'auto':'smooth'})));
 journey.addEventListener('scroll',syncJourneyControls,{passive:true});
 const resizeObserver=new ResizeObserver(()=>{syncJourneyControls();focusJourney(true);});resizeObserver.observe(journey);
 workshop.querySelector('[data-motion-toggle]').hidden=false;workshop.querySelector('[data-motion-toggle]').addEventListener('click',()=>{motionPaused=!motionPaused;syncMotion();});
 motion.addEventListener('change',()=>{motionPaused=motion.matches;syncMotion();});syncMotion();
 if(large.showModal){expand.hidden=false;expand.addEventListener('click',()=>{setOverview(false);large.querySelector('[data-delivery-large-mount]').append(workshop);expand.hidden=true;document.body.classList.add('delivery-expanded');large.showModal();large.querySelector('[data-close-delivery-large]').focus();requestAnimationFrame(()=>focusJourney(true));});
  large.querySelector('[data-close-delivery-large]').addEventListener('click',()=>large.close());
  large.addEventListener('close',()=>{position.after(workshop);expand.hidden=false;document.body.classList.remove('delivery-expanded');expand.focus({preventScroll:true});requestAnimationFrame(()=>focusJourney(true));});
 }
 const node=(tag,text,className)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el;};
 function show(delivery){
  for(const stage of ['idle','pending','preparing','handoff','transit','delivered','cancelled'])workshop.classList.remove('stage-'+stage);
  workshop.classList.add('stage-'+delivery.stage);workshop.dataset.orderId=selected;
  if($('delivery-stage').textContent!==delivery.label)$('delivery-stage').textContent=delivery.label;$('delivery-message').textContent=delivery.message;
  $('delivery-record').hidden=false;$('delivery-log').hidden=false;refresh.hidden=false;$('empty-shop-link').hidden=true;
  $('delivery-origin').textContent=delivery.source==='epost'?'우체국 조회 내역':'농장 확인 내역';
  $('delivery-update').textContent='최근 처리 · '+delivery.updatedLabel;$('delivery-checked').textContent=delivery.checked?'우체국 확인 · '+delivery.checkedLabel:'';
  $('delivery-issue').textContent=delivery.issue;$('tracking-number').textContent=delivery.number?(delivery.carrier==='우체국택배'?'등기번호 ':'운송장 ')+delivery.number:'등기번호 등록을 기다리고 있어요.';
  const link=$('postal-tracking-link');link.hidden=!delivery.trackingUrl;link.href=delivery.trackingUrl||'#';
  workshop.querySelectorAll('[data-delivery-step]').forEach((el,index)=>{el.classList.toggle('reached',index<=delivery.index);if(el.dataset.deliveryStep===delivery.stage)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');});
  syncMobileStatus();focusJourney();
  const events=$('delivery-events');events.replaceChildren();
  for(const event of delivery.events){const row=node('li'),text=node('div');text.append(node('strong',event.status),node('p',(event.location?event.location+' · ':'')+event.when),node('small',event.source==='epost'?'우체국 확인':'농장 확인'));row.append(node('span',undefined,'event-dot'),text);events.append(row);}
  if(!delivery.events.length)events.append(node('li',delivery.stage==='cancelled'?'취소된 주문으로 배송이 진행되지 않았어요.':'아직 배송 처리 기록이 없어요. 입금 확인 후 준비가 시작됩니다.','event-empty'));
  note.textContent=delivery.automatic?'주문은 30초마다, 우체국 기록은 최소 5분 간격으로 확인해요.':delivery.trackingUrl?'주문 상태는 30초마다 확인해요. 우체국 상세조회도 이용할 수 있어요.':'주문 상태를 30초마다 확인해요.';
 }
 function renderList(){
  if(!list)return;const next=JSON.stringify(parcels.map(p=>[p.id,p.product,p.option,p.quantity,p.total,p.delivery.label]));
  if(next!==signature){signature=next;list.replaceChildren();for(const parcel of parcels){
   const card=node('article',undefined,'parcel-card');card.dataset.parcelCard=parcel.id;
   const button=node('button',undefined,'parcel-select');button.type='button';button.dataset.selectOrder=parcel.id;
   const icon=node('span',undefined,'parcel-icon'),info=node('span');icon.setAttribute('aria-hidden','true');icon.append($('parcel-icon-template').content.cloneNode(true));
   info.append(node('small',parcel.created+' · '+parcel.id.slice(0,8)),node('strong',parcel.product),node('span',parcel.option+' · '+parcel.quantity+'개 · '+Number(parcel.total).toLocaleString('ko-KR')+'원'),node('b',parcel.delivery.label));button.append(icon,info);
   const link=node('a','주문·입금 정보 →');link.href='/orders/'+encodeURIComponent(parcel.id);card.append(button,link);list.append(card);
  }}
  for(const button of list.querySelectorAll('[data-select-order]')){const active=button.dataset.selectOrder===selected;button.setAttribute('aria-pressed',String(active));button.closest('.parcel-card').classList.toggle('selected',active);}
  $('parcel-count').textContent=String(parcels.length);$('parcel-list-empty').hidden=!!parcels.length;
 }
 async function read(url,signal){const response=await fetch(url,{cache:'no-store',signal});if(response.status===401)throw Error('로그인이 만료되었어요. 다시 로그인해주세요.');if(!response.ok)throw Error('새 소식을 가져오지 못했어요. 마지막 확인 내역을 유지합니다.');return response.json();}
 async function update(){
  if(document.hidden)return;clearTimeout(timer);controller?.abort();controller=new AbortController();const ticket=++sequence;
  refresh.disabled=true;
  try{
   if(list){const result=await read('/api/orders',controller.signal);if(ticket!==sequence)return;parcels=result.orders;if(!selected||!parcels.some(p=>p.id===selected))selected=parcels[0]?.id||'';renderList();}
   if(selected){const result=await read('/api/orders/'+encodeURIComponent(selected)+'/tracking',controller.signal);if(ticket!==sequence)return;show(result.delivery);const parcel=parcels.find(p=>p.id===selected);if(parcel){parcel.delivery=result.delivery;$('parcel-title').textContent=parcel.product;renderList();}}
  }catch(error){if(ticket===sequence&&error.name!=='AbortError')note.textContent=error.message;}
  finally{if(ticket===sequence){refresh.disabled=false;timer=setTimeout(update,30000);}}
 }
 list?.addEventListener('click',event=>{const button=event.target.closest('[data-select-order]');if(!button)return;selected=button.dataset.selectOrder;const parcel=parcels.find(p=>p.id===selected);if(parcel){show(parcel.delivery);$('parcel-title').textContent=parcel.product;renderList();}workshop.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});update();});
 refresh.addEventListener('click',update);
 document.addEventListener('visibilitychange',()=>{syncMotion();if(document.hidden){clearTimeout(timer);controller?.abort();}else update();});
 addEventListener('pagehide',()=>{clearTimeout(timer);controller?.abort();});
 addEventListener('pageshow',event=>{if(event.persisted){syncMotion();update();}});
 syncMobileStatus();update();
}
