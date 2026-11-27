// Original recordings by Kevin MacLeod, licensed CC BY 4.0. See audio/LICENSE.txt.
export const musicTracks = [
 {id:'dream-culture',title:'Dream Culture',mood:'포근한 피아노와 느긋한 리듬',duration:214,isrc:'USUAN1300046',filename:'Dream Culture.mp3'},
 {id:'morning',title:'Morning',mood:'햇살처럼 맑은 기타와 플루트',duration:153,isrc:'USUAN2300003',filename:'Morning.mp3'},
 {id:'clear-waters',title:'Clear Waters',mood:'맑은 물결 같은 피아노',duration:128,isrc:'USUAN1100290',filename:'Clear Waters.mp3'},
 {id:'easy-lemon',title:'Easy Lemon',mood:'가볍고 산뜻한 오후의 선율',duration:126,isrc:'USUAN1200076',filename:'Easy Lemon.mp3'},
 {id:'summer-day',title:'Summer Day',mood:'느긋한 여름날의 기타',duration:198,isrc:'USUAN1200083',filename:'Summer Day.mp3'},
 {id:'autumn-day',title:'Autumn Day',mood:'따뜻한 차 한 잔 같은 음악',duration:185,isrc:'USUAN1100765',filename:'Autumn Day.mp3'},
 {id:'porch-swing-days',title:'Porch Swing Days - slower',mood:'흔들의자에 앉아 듣는 기타',duration:216,isrc:'USUAN1100715',filename:'Porch Swing Days - slower.mp3'},
 {id:'meditation-impromptu',title:'Meditation Impromptu 01',mood:'잠시 쉬어가는 잔잔한 피아노',duration:213,isrc:'USUAN1100163',filename:'Meditation Impromptu 01.mp3'},
 {id:'light-thought',title:'Light Thought var 1',mood:'조용히 흐르는 전자 피아노',duration:162,isrc:'USUAN1200006',filename:'Light Thought var 1.mp3'},
 {id:'inner-light',title:'Inner Light',mood:'은은하게 울리는 포근한 선율',duration:576,isrc:'USUAN1300021',filename:'Inner Light.mp3'},
].map(track=>({...track,src:`/assets/audio/${track.id}.mp3`,artist:'Kevin MacLeod',source:`https://incompetech.com/music/royalty-free/index.html?isrc=${track.isrc}`}));

export function musicTime(seconds){
 const value=Number.isFinite(seconds)?Math.max(0,Math.floor(seconds)):0;
 return `${Math.floor(value/60)}:${String(value%60).padStart(2,'0')}`;
}

// A shuffle bag plays every track once per round; history supports previous/next.
export function createMusicQueue(size,{initial=0,shuffle=true,random=Math.random}={}){
 if(!Number.isInteger(size)||size<1)throw new RangeError('A playlist needs at least one track.');
 let current=Number.isInteger(initial)&&initial>=0&&initial<size?initial:0;
 let bag=[],history=[current],cursor=0;
 function refill(exclude){
  bag=Array.from({length:size},(_,i)=>i).filter(i=>i!==exclude);
  for(let i=bag.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[bag[i],bag[j]]=[bag[j],bag[i]];}
 }
 refill(current);
 return {
  get current(){return current;},get shuffle(){return shuffle;},
  select(index){
   if(!Number.isInteger(index)||index<0||index>=size)return current;
   current=index;history=history.slice(0,cursor+1);history.push(index);cursor++;refill(current);return current;
  },
  setShuffle(value){shuffle=Boolean(value);history=history.slice(0,cursor+1);refill(current);},
  next(){
   if(cursor<history.length-1)return current=history[++cursor];
   if(shuffle){
    if(!bag.length){refill();if(size>1&&bag.at(-1)===current)[bag[0],bag[size-1]]=[bag[size-1],bag[0]];}
    current=bag.pop()??current;
   }
   else current=(current+1)%size;
   history.push(current);cursor++;return current;
  },
  previous(){if(cursor>0)current=history[--cursor];return current;},
 };
}
