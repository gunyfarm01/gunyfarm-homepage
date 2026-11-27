// Run in the head, before the fallback catalog can paint. No imports or network work.
(()=>{
 const root=document.documentElement;
 if(new URL(location.href).searchParams.get('view')==='list')return;
 let enabled=true,seen=false;
 try{enabled=localStorage.getItem('guny-farm-arrival-effect-v1')!=='off';}catch{}
 try{seen=sessionStorage.getItem('guny-farm-arrival-seen-v1')==='yes';}catch{}
 const forced=document.currentScript?.dataset.arrival==='true';
 root.dataset.shopStart=enabled&&(!seen||forced)?'arrival':'loading';
 let pending=true;
 const timer=setTimeout(()=>{
  if(!pending)return;
  pending=false;root.dataset.shopStart='failed';
  // A failed/slow module must leave the server-rendered catalog usable.
  const stage=document.querySelector('#scene-stage'),host=document.querySelector('#three-experience'),list=document.querySelector('#stall-list');
  if(stage)stage.dataset.view='list';
  if(host)host.hidden=true;
  if(list)list.hidden=false;
  const status=document.querySelector('#scene-status');
  if(status)status.textContent='매장을 불러오는 데 시간이 걸려 상품목록을 먼저 열었어요.';
  document.dispatchEvent(new Event('farm:shop-start-failed'));
 },15000);
 document.addEventListener('farm:shop-ready',()=>{
  pending=false;clearTimeout(timer);delete root.dataset.shopStart;
 },{once:true});
})();
