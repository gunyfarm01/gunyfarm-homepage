import {musicTracks,createMusicQueue,musicTime} from './music-playlist.js';

const toggles=[...document.querySelectorAll('[data-music-toggle]')];
if(toggles.length){
 const audio=document.querySelector('#farm-music-audio'),dialog=document.querySelector('#farm-music');
 const slider=document.querySelector('#farm-music-volume'),output=document.querySelector('#farm-music-volume-value');
 const feedback=document.querySelector('[data-music-feedback]'),progress=document.querySelector('#farm-music-progress');
 const shuffleButton=document.querySelector('[data-music-shuffle]');
 let target=.2,wanted=true,request=0,fadeTimer,waitingForGesture=false,starting=false,failed=new Set();
 // Only one storefront tab owns playback; pausing also stops other open players.
 const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('guny-farm-music'):null;
 function announce(action){channel?.postMessage(action);remember('guny-music-action',`${Date.now()}:${Math.random()}:${action}`);}
 if(channel)channel.onmessage=()=>stop('다른 화면에서 음악을 조절해 재생을 멈췄어요.');
 window.addEventListener('storage',event=>{if(event.key==='guny-music-action'&&event.newValue)stop('다른 화면에서 음악을 조절해 재생을 멈췄어요.');});
 let savedTrack=null,shuffle=true;
 try{
  wanted=localStorage.getItem('guny-music-enabled')!=='off';
  const volume=localStorage.getItem('guny-music-volume');
  if(volume!==null&&Number.isFinite(Number(volume)))target=Math.max(0,Math.min(1,Number(volume)));
  savedTrack=localStorage.getItem('guny-music-track');
  shuffle=localStorage.getItem('guny-music-shuffle')!=='false';
 }catch{}
 const initial=musicTracks.findIndex(t=>t.id===savedTrack);
 const queue=createMusicQueue(musicTracks.length,{initial:initial<0?Math.floor(Math.random()*musicTracks.length):initial,shuffle});
 function remember(key,value){try{localStorage.setItem(key,String(value));}catch{}}
 const list=document.querySelector('[data-music-playlist]');
 const trackButtons=musicTracks.map((track,index)=>{
  const item=document.createElement('li'),button=document.createElement('button');button.type='button';
  button.setAttribute('aria-label',`${index+1}. ${track.title} 재생`);
  const number=document.createElement('span');number.className='music-list-number';number.textContent=String(index+1).padStart(2,'0');
  const copy=document.createElement('span');copy.className='music-list-copy';
  const title=document.createElement('strong');title.lang='en';title.textContent=track.title;
  const mood=document.createElement('small');mood.textContent=track.mood;copy.append(title,mood);
  const time=document.createElement('span');time.className='music-list-duration';time.textContent=musicTime(track.duration);
  button.append(number,copy,time);item.append(button);list.append(item);
  button.addEventListener('click',()=>{failed.clear();remember('guny-music-enabled','on');loadTrack(queue.select(index),true);});return button;
 });
 function reflect(message){
  for(const button of toggles){
   const inPlayer=button.closest('.farm-music-dialog');
   button.setAttribute('aria-pressed',String(wanted));button.setAttribute('aria-label',wanted?'배경음악 일시정지':'배경음악 재생');
   button.querySelector('[data-music-label]').textContent=inPlayer?(wanted?'일시정지':'재생'):(wanted?'음악 켬':'음악 끔');
  }
  document.querySelector('[data-music-play-icon]').textContent=wanted?'Ⅱ':'▶';
  document.querySelector('.farm-music-controls').dataset.playing=String(wanted);dialog.dataset.playing=String(wanted);
  if(message)feedback.textContent=message;
 }
 function reflectTime(){
  const duration=Number.isFinite(audio.duration)&&audio.duration>0?audio.duration:musicTracks[queue.current].duration;
  progress.max=String(duration);progress.value=String(audio.currentTime||0);
  progress.disabled=!Number.isFinite(audio.duration)||audio.duration<=0;
  progress.setAttribute('aria-valuetext',`${musicTime(audio.currentTime)} / ${musicTime(duration)}`);
  document.querySelector('[data-music-elapsed]').textContent=musicTime(audio.currentTime);
  document.querySelector('[data-music-duration]').textContent=musicTime(duration);
 }
 function fade(value,onDone){
  clearInterval(fadeTimer);const from=audio.volume,start=performance.now();
  fadeTimer=setInterval(()=>{const t=Math.min(1,(performance.now()-start)/500);audio.volume=from+(value-from)*t;if(t===1){clearInterval(fadeTimer);onDone?.();}},30);
 }
 function stop(message){request++;wanted=false;waitingForGesture=false;starting=false;clearInterval(fadeTimer);audio.pause();audio.volume=0;reflect(message);}
 function skipUnavailable(){
  failed.add(queue.current);
  if(failed.size===musicTracks.length){stop('음악을 불러오지 못했어요. 연결을 확인한 뒤 다시 재생해주세요.');return;}
  let index=queue.next();while(failed.has(index))index=queue.next();
  loadTrack(index,true,'이 곡은 잠시 불러올 수 없어 다음 곡을 준비하고 있어요.');
 }
 async function play(message){
  const token=++request;wanted=true;starting=true;clearInterval(fadeTimer);reflect(message||'음악을 준비하고 있어요…');
  try{await audio.play();if(token!==request){if(!wanted)audio.pause();return;}starting=false;waitingForGesture=false;announce('play');fade(target);reflect('농장의 음악이 흐르고 있어요.');}
  catch(error){
   if(token!==request)return;
   starting=false;
   if(error.name==='NotAllowedError'){waitingForGesture=true;reflect('음악이 켜져 있어요. 매장에 입장하거나 화면을 누르면 시작해요.');}
   else skipUnavailable();
  }
 }
 function loadTrack(index,autoplay,message){
  request++;clearInterval(fadeTimer);audio.pause();audio.volume=0;
  const track=musicTracks[index];audio.src=track.src;audio.load();
  document.querySelector('[data-music-title]').textContent=track.title;
  document.querySelector('[data-music-mood]').textContent=track.mood;
  document.querySelector('[data-music-track-number]').textContent=`${index+1} / ${musicTracks.length}`;
  document.querySelector('[data-music-credit-title]').textContent=track.title;
  document.querySelector('[data-music-source]').href=track.source;
  document.querySelector('.music-info-trigger').title=`음악 플레이어 · ${track.title}`;
  for(const [i,button] of trackButtons.entries()){
   if(i===index)button.setAttribute('aria-current','true');else button.removeAttribute('aria-current');
  }
  remember('guny-music-track',track.id);reflectTime();wanted=autoplay;reflect(autoplay?message:'곡을 골랐어요. 재생 버튼으로 들어보세요.');
  if(autoplay)void play(message);
 }
 function toggle(){
  failed.clear();
  if(wanted||!audio.paused){remember('guny-music-enabled','off');stop('잠시 쉬고 있어요. 재생하면 이어서 들을 수 있어요.');announce('pause');}
  else{remember('guny-music-enabled','on');void play();}
 }
 function reflectMode(){
  shuffleButton.setAttribute('aria-pressed',String(queue.shuffle));
  document.querySelector('[data-music-shuffle-label]').textContent=queue.shuffle?'랜덤 재생':'순서대로 재생';
  document.querySelector('[data-music-mode-description]').textContent=queue.shuffle?'10곡을 골고루 섞어 들려드려요':'목록 순서대로 이어서 들려드려요';
 }
 for(const button of toggles)button.addEventListener('click',toggle);
 document.querySelector('[data-music-next]').addEventListener('click',()=>{failed.clear();loadTrack(queue.next(),wanted);});
 document.querySelector('[data-music-previous]').addEventListener('click',()=>{
  failed.clear();if(audio.currentTime>3){audio.currentTime=0;reflectTime();}else loadTrack(queue.previous(),wanted);
 });
 shuffleButton.addEventListener('click',()=>{queue.setShuffle(!queue.shuffle);remember('guny-music-shuffle',queue.shuffle);reflectMode();});
 slider.value=String(Math.round(target*100));output.value=slider.value+'%';
 slider.addEventListener('input',()=>{target=Number(slider.value)/100;output.value=slider.value+'%';remember('guny-music-volume',target);if(wanted&&!audio.paused)fade(target);});
 progress.addEventListener('input',()=>{if(Number.isFinite(audio.duration)){audio.currentTime=Math.min(audio.duration,Number(progress.value));reflectTime();}});
 audio.addEventListener('timeupdate',reflectTime);audio.addEventListener('loadedmetadata',reflectTime);audio.addEventListener('durationchange',reflectTime);
 audio.addEventListener('ended',()=>{if(wanted){failed.clear();loadTrack(queue.next(),true);}});
 audio.addEventListener('error',()=>{if(wanted&&audio.error)skipUnavailable();});
 window.addEventListener('pagehide',()=>stop('듣고 싶을 때 재생해주세요. 작은 소리로 시작해요.'));
 // A blocked autoplay remains enabled, but only a trusted gesture may retry it.
 function resumeOnGesture(event){
  if(!event.isTrusted||!wanted||!waitingForGesture||starting)return;
  if(event.type==='keydown'&&!['Enter',' '].includes(event.key))return;
  if(event.target.closest?.('[data-music-toggle],[data-music-playlist],[data-music-next],[data-music-previous]'))return;
  void play();
 }
 document.addEventListener('click',resumeOnGesture);document.addEventListener('keydown',resumeOnGesture);
 window.addEventListener('pageshow',event=>{if(event.persisted){let enabled=true;try{enabled=localStorage.getItem('guny-music-enabled')!=='off';}catch{}if(enabled)void play();}});
 loadTrack(queue.current,wanted);reflectMode();
}
