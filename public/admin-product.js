const publication = document.querySelector('#publication-section');
const publish = document.querySelector('#publish-product');
if(publication && publish){
 const form=publication.closest('form'),description=form.querySelector('#description'),reviewed=form.querySelector('#publish-reviewed');
 const feedback=form.querySelector('#publication-feedback'),status=form.querySelector('#publication-status');
 const optionCount=Number(publication.dataset.optionCount);
 let attempted=!feedback.hidden;
 const errors=()=>!publish.checked?[]:[
  ...(!description.value.trim()?[{field:'description',message:'고객에게 보여줄 최종 소개 문구를 입력해주세요.'}]:[]),
  ...(!optionCount?[{field:'options',message:'판매 옵션이 없습니다. 게시 체크를 해제하고 정보를 저장한 뒤 판매 옵션을 추가해주세요.'}]:[]),
  ...(!reviewed.checked?[{field:'publish-reviewed',message:'‘소개 내용을 직접 확인했습니다’ 항목에 체크해주세요. 관리자 로그인과 별도의 게시 확인 항목입니다.'}]:[])
 ];
 function refresh(){
  description.required=publish.checked;reviewed.required=publish.checked;
  description.setCustomValidity(publish.checked&&!description.value.trim()?'고객에게 보여줄 최종 소개 문구를 입력해주세요.':'');
  reviewed.setCustomValidity(publish.checked&&!reviewed.checked?'소개 내용을 직접 확인한 뒤 이 항목에 체크해주세요.':'');
  status.textContent=!publish.checked?'비공개로 저장합니다. 내용 확인 체크는 필요하지 않습니다.':
   [description.value.trim()?'소개 입력 완료':'소개 입력 필요','판매 옵션 '+optionCount+'개',reviewed.checked?'내용 확인 완료':'내용 확인 체크 필요'].join(' · ');
  const missing=errors();
  feedback.hidden=!attempted||!missing.length;
  const list=feedback.querySelector('ul');list.replaceChildren();
  for(const error of missing){const item=document.createElement('li'),link=document.createElement('a');link.href='#'+error.field;link.textContent=error.message;item.append(link);list.append(item);}
 }
 for(const input of [publish,reviewed,description])input.addEventListener('input',refresh);
 form.addEventListener('invalid',()=>{attempted=true;refresh();},true);
 form.addEventListener('submit',event=>{
  attempted=true;refresh();
  if(errors().length){event.preventDefault();feedback.scrollIntoView({block:'center'});}
 });
 window.addEventListener('pageshow',refresh);
 refresh();
}
