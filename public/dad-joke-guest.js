import {dadJokeCast,dadJokeSettings,chooseDadJokeCharacter,dadJokeLines,activeDadJokeEvent} from './dad-jokes.js';
export function createDadJokeGuest({initialConfig,initialEvent,now=Date.now,onAppearance,say}){
 let config=dadJokeSettings(initialConfig),selected=chooseDadJokeCharacter(config),event=initialEvent,nextJoke=8500,nextAppearance=60000,autoCount=0,opener,lastEventCheck=0;
 const counts=new Map(),dialog=document.querySelector('#dad-joke-dialog');
 const profile=()=>dadJokeCast.find(c=>c.id===selected);
 const character=()=>({id:'dad-joke',name:profile().name,portrait:profile().image,enabled:config.enabled,moving:config.moving,announcements:config.announcements,size:'normal'});
 function nextLine(){const lines=[...config.jokes,...dadJokeLines(selected)],index=counts.get(selected)||0;counts.set(selected,index+1);return lines[index%lines.length];}
 function renderEvent(){
  const active=activeDadJokeEvent(event,now(),selected),card=dialog.querySelector('[data-joke-event]');card.hidden=!active;
  if(active){card.querySelector('[data-joke-event-title]').textContent=active.title;card.querySelector('[data-joke-event-text]').textContent=active.text;const link=card.querySelector('[data-joke-event-link]');link.hidden=!active.link;if(active.link){link.href=active.link;link.textContent=active.linkLabel||'이벤트 자세히 보기';}else link.removeAttribute('href');}
 }
 function renderDialog(newLine=false){const c=profile();dialog.querySelector('[data-joke-portrait]').src=c.image;dialog.querySelector('[data-joke-name]').textContent=c.name;dialog.querySelector('#dad-joke-dialog-title').textContent=c.name+'의 웃음 보따리';if(newLine)dialog.querySelector('[data-joke-line]').textContent=nextLine();renderEvent();}
 dialog.querySelector('#dad-joke-next').addEventListener('click',()=>renderDialog(true));
 dialog.addEventListener('close',()=>{(opener?.isConnected?opener:document.querySelector('[data-character="dad-joke"]'))?.focus({preventScroll:true});});
 function change(time){selected=chooseDadJokeCharacter(config,selected);nextAppearance=time+60000;nextJoke=time+5000;onAppearance();}
 return {
  character,
  open(button){opener=button;renderDialog(true);dialog.showModal();dialog.querySelector('[data-close-farm-dialog]').focus({preventScroll:true});},
  settings(raw,newEvent,time){const before=JSON.stringify(config);config=dadJokeSettings(raw);event=newEvent;if(before!==JSON.stringify(config)){if(config.mode==='fixed'||!config.enabled||selected!==config.character)selected=chooseDadJokeCharacter(config,selected);counts.clear();nextJoke=time+7000;nextAppearance=time+60000;}if(dialog.open){renderDialog(before!==JSON.stringify(config));if(!config.enabled)dialog.close();}},
  visit(time){if(config.mode==='random')selected=chooseDadJokeCharacter(config,selected);nextAppearance=time+60000;nextJoke=time+8500;},
  tick({time,blocked,speaking,visible}){
   if(dialog.open&&time-lastEventCheck>1000){renderEvent();lastEventCheck=time;}
   if(!config.enabled||!visible)return false;
   if(blocked){nextJoke=Math.max(nextJoke,time+4500);return false;}
   if(config.mode==='random'&&time>=nextAppearance&&!speaking){change(time);return false;}
   if(!config.announcements||time<nextJoke||speaking)return false;
   const active=activeDadJokeEvent(event,now(),selected);autoCount++;
   const line=active&&autoCount%4===0?active.title+'! '+active.text.slice(0,95)+' 나를 눌러 자세히 봐요.':nextLine();
   say(character(),line,6500);nextJoke=time+config.interval*1000;return true;
  }
 };
}
