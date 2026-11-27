import {selectedAddress} from './address-result.js';
let sdkPromise;
const postcodeClass=()=>window.kakao?.Postcode;
function loadPostcode(){
 if(postcodeClass())return Promise.resolve(postcodeClass());
 if(sdkPromise)return sdkPromise;
 sdkPromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';script.async=true;script.referrerPolicy='no-referrer';
  const timer=setTimeout(()=>finish(Error('timeout')),12000);
  function finish(error){clearTimeout(timer);script.onload=script.onerror=null;if(error){script.remove();sdkPromise=null;reject(error);}else resolve(postcodeClass());}
  script.onload=()=>finish(postcodeClass()?null:Error('unavailable'));script.onerror=()=>finish(Error('network'));document.head.append(script);
 });
 return sdkPromise;
}
document.querySelectorAll('[data-address-fields]').forEach((fields,index)=>{
 const button=fields.querySelector('[data-search-address]'),panel=fields.querySelector('[data-postcode-panel]'),mount=fields.querySelector('[data-postcode-widget]'),status=fields.querySelector('[data-address-status]');
 const postcode=fields.querySelector('[name=postcode]'),address=fields.querySelector('[name=address]'),detail=fields.querySelector('[name=address_detail]');
 let generation=0;
 panel.id='postcode-panel-'+index;button.setAttribute('aria-controls',panel.id);button.hidden=false;
 function close(focus=true){generation++;panel.hidden=true;mount.replaceChildren();button.disabled=false;button.setAttribute('aria-expanded','false');if(focus)button.focus();}
 fields.querySelector('[data-close-address]').addEventListener('click',()=>{status.textContent='주소 검색을 닫았어요. 입력한 주소는 그대로입니다.';close();});
 panel.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();close();}});
 button.addEventListener('click',async()=>{
  if(!panel.hidden){close();return;}
  const current=++generation;button.disabled=true;button.setAttribute('aria-expanded','true');panel.hidden=false;status.textContent='카카오 주소 검색을 여는 중이에요.';
  try{
   const Postcode=await loadPostcode();if(current!==generation)return;
   new Postcode({width:'100%',height:'100%',minWidth:200,hideMapBtn:true,hideEngBtn:true,
    onresize:size=>{if(current===generation)mount.style.height=Math.max(400,Number(size.height)||400)+'px';},
    oncomplete:data=>{
     if(current!==generation)return;const selected=selectedAddress(data);
     if(!selected){status.textContent='선택한 주소를 확인할 수 없어요. 주소를 다시 선택하거나 직접 입력해주세요.';return;}
     if(address.value!==selected.address||postcode.value!==selected.postcode)detail.value='';
     postcode.value=selected.postcode;address.value=selected.address;
     for(const field of [postcode,address,detail]){field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));}
     close(false);status.textContent='주소를 불러왔어요. 동·호수 등 상세 주소를 확인해주세요.';detail.focus();detail.scrollIntoView({block:'center',behavior:'auto'});
    }
   }).embed(mount,{autoClose:false});
   status.textContent='검색어는 카카오 주소 검색에서 처리합니다. 이름·전화번호·상세 주소를 검색어로 입력하지 마세요.';
   mount.querySelector('iframe')?.setAttribute('title','카카오 우편번호 검색');panel.scrollIntoView({block:'start',behavior:'auto'});
  }catch{if(current===generation){close(false);status.textContent='주소 검색에 연결하지 못했어요. 다시 시도하거나 우편번호와 주소를 직접 입력해주세요.';}}
  finally{if(current===generation)button.disabled=false;}
 });
});
