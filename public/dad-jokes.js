export const dadJokeCast=[
 {id:'pear',name:'배 아재',file:'01-pear',description:'능청스러운 동네 이야기꾼'},
 {id:'chestnut',name:'밤톨 삼촌',file:'02-chestnut',description:'자기 농담에 먼저 웃는 유쾌한 삼촌'},
 {id:'peanut',name:'땅콩 부장',file:'03-peanut',description:'윙크와 말장난이 특기인 수다쟁이'},
 {id:'potato',name:'감자 아저씨',file:'04-potato',description:'툭 던지는 농담이 매력인 농장 이웃'},
 {id:'mushroom',name:'표고 선생',file:'05-mushroom',description:'진지한 표정으로 엉뚱한 농담 한마디'}
].map(c=>({...c,image:'/assets/images/dad-jokes-v1/'+c.id+'.webp'}));
export const dadJokeDefaults={enabled:true,mode:'fixed',character:'chestnut',interval:15,moving:true,announcements:true,jokes:[]};
export function dadJokeSettings(raw){
 let v;try{v=typeof raw==='string'?JSON.parse(raw):raw;}catch{}v=v&&typeof v==='object'?v:{};
 return {...dadJokeDefaults,...Object.fromEntries(['enabled','moving','announcements'].filter(k=>typeof v[k]==='boolean').map(k=>[k,v[k]])),mode:v.mode==='random'?'random':'fixed',character:dadJokeCast.some(c=>c.id===v.character)?v.character:'chestnut',interval:[15,25,40].includes(Number(v.interval))?Number(v.interval):15,jokes:Array.isArray(v.jokes)?v.jokes.filter(s=>typeof s==='string'&&s.trim()).slice(0,20).map(s=>s.trim().slice(0,120)):[]};
}
export function chooseDadJokeCharacter(config,previous='',random=Math.random){
 if(config.mode!=='random')return config.character;
 const choices=dadJokeCast.filter(c=>c.id!==previous);return choices[Math.min(choices.length-1,Math.max(0,Math.floor(random()*choices.length)))].id;
}
export const dadJokeEventDefaults={enabled:false,title:'',text:'',link:'',linkLabel:'이벤트 자세히 보기',target:'all',starts:'',ends:''};
export function dadJokeEventSettings(raw){let v;try{v=typeof raw==='string'?JSON.parse(raw):raw;}catch{}return {...dadJokeEventDefaults,...(v&&typeof v==='object'?v:{})};}
export function activeDadJokeEvent(event,now=Date.now(),character){
 if(!event?.enabled||!event.title||!event.text)return null;
 if(event.starts&&(!Number.isFinite(Date.parse(event.starts))||Date.parse(event.starts)>now))return null;
 if(event.ends&&(!Number.isFinite(Date.parse(event.ends))||Date.parse(event.ends)<=now))return null;
 if(character&&event.target!=='all'&&event.target!==character)return null;
 return event;
}
const common=[
 '왕이 넘어지면? 킹콩! 방금 내 웃음도 넘어갔네. 허허!',
 '세상에서 가장 뜨거운 과일은? 천도복숭아! 복숭아야, 화난 건 아니지?',
 '사과가 웃으면? 풋사과! 풋, 하고 웃어주면 되는 거야.',
 '신발이 화가 나면? 신발끈! 오늘도 끈기 있게 농담해 볼게.',
 '세상에서 가장 큰 코는? 멕시코! 내 농담은 국경도 넘네.',
 '자동차를 톡 치면? 카톡! 우리 농장 소식도 톡톡 전해줄게.',
 '소가 웃으면? 우하하! 나는 밤톨이어도 우하하!',
 '오리가 얼면? 언덕! 오리야, 따뜻한 데서 쉬렴.',
 '아몬드가 죽으면? 다이아몬드! 견과류 농담도 반짝반짝하지?',
 '고양이가 지옥에 가면? 헬로키티! 웃음은 천국으로 가자.',
 '세상에서 가장 지루한 중학교는? 로딩중! 내 농담도 웃음 로딩 중이네.',
 '가장 착한 사자는? 자원봉사자! 농장 청소도 같이 할래?',
 '세상에서 가장 쉬운 숫자는? 십구만! 참 쉽구만~',
 '딸기가 직장을 잃으면? 딸기시럽! 달콤한 농담 한 숟갈이야.',
 '햄버거가 가장 좋아하는 색은? 버건디! 나는 밤색이 좋더라.',
 '비가 한 시간 동안 내리면? 추적 60분! 우산은 꼭 챙기고.',
 '바나나가 웃으면? 바나나킥! 웃음 한 번 빵 차 볼까?',
 '세상에서 가장 가벼운 과일은? 배! 둥둥 떠다니잖아. 허허!',
 '소가 계단을 올라가면? 소오름! 농담도 한 층 올라갔네.',
 '신사가 자기소개하면? 신사임당! 나는 농담 담당이당~'
];
const personal={
 pear:['배가 두 개면? 배배! 인사는 바이바이 말고 배배~','배 아재가 배달하면? 배가 배달! 배로 웃어줘.'],
 chestnut:['밤에 일하는 나는? 야근 밤톨! 그래도 웃음은 주간에도 영업이야.','밤이 무서워하는 말은? 굿나잇! 잠들면 농담을 못 하잖아.'],
 peanut:['땅콩이 땅에 콩 떨어지면? 이름값 한 거지! 허허!','내 농담이 작다고? 작은 땅콩에도 큰 웃음이 들어 있지!'],
 potato:['감자가 감사 인사하면? 감자합니다! 웃어주셔서 감자해요.','감자가 멋있어지면? 감자기 분위기 미남! 어허, 도망가지 마~'],
 mushroom:['버섯이 옷을 벗으면? 버섯! 하지만 모자는 못 벗겠는걸.','내 농담 실력이 표가 난다고? 당연하지, 나는 표고 선생!']
};
export function dadJokeLines(id){return [...(personal[id]||personal.chestnut),...common];}
// Five guests fit the free foreground aisle with their largest sprite bounds.
export function companionPosition(index,count,id,time,moving=true){
 const crowded=count>4,left=crowded?460+index*170:460+index*220,width=crowded?14:45;
 const cycle=time/1000%64,progress=!moving?0:id==='bee'?(cycle<44?0:(1-Math.cos((cycle-44)/20*Math.PI*2))/2):(1-Math.cos(time/16000))/2;
 return {x:left+width*progress,y:984,lift:id==='bee'&&progress>.02?18+Math.sin(time/220)*3:0,walking:moving&&(id!=='bee'||progress>.02)};
}
