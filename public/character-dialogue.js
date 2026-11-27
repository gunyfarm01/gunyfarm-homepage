const exchanges=[
 {pair:['dad-joke','peach'],lines:['{friend}, 가장 뜨거운 과일은? 천도복숭아! 허허!','{friend}, 그 농담에 내 얼굴이 더 빨개졌어!','좋아, 웃음 한 바구니 더 얹어줄게!']},
 {pair:['blueberry','plum'],lines:['{friend}, 오늘 바람이 좀 부네. 머리 꼭 잡아!','{friend}, 이건 머리가 아니라 멋진 꼭지거든?','알겠어, 오늘도 꼭지 멋쟁이!']},
 {pair:['peach','bee'],lines:['{friend}, 또 날아다녀? 발자국 청소는 나만 하네!','대신 높은 먼지는 내가 맡을게, {friend}!','좋아. 그럼 날개도 근무 중인 걸로!']},
 {pair:['plum','peach'],lines:['{friend}, 상자 줄이 삐뚤어졌어!','{friend}, 네가 지나가며 살짝 밀었잖아~','앗, 들켰네. 같이 정리하자!']},
 {pair:['bee','blueberry'],lines:['{friend}, 오늘도 날씨 박사님 출근!','{friend}, 박사님도 빗자루는 같이 들어야지.','알았어, 주인장도 청소 당번!']},
 {pair:['blueberry','peach'],lines:['{friend}, 그 상자 안에 간식 숨겨 둔 건 아니지?','아니거든, {friend}! 포장 실력이 달콤할 뿐이지.','그럼 리본 묶는 비법 좀 알려줘!']},
 {pair:['plum','bee'],lines:['{friend}, 날개 달았다고 새치기 금지야!','앗, 먼저 지나가, {friend}. 나는 위에서 응원할게.','응원 말고 상자 하나 들어줘~']},
 {pair:['peach','blueberry'],lines:['{friend}, 방금 나 따라 걸었지?','아니야, {friend}! 내가 먼저 이쪽으로 오려던 참이야.','좋아, 그럼 같이 한 바퀴 돌자.']},
 {pair:['bee','plum'],lines:['{friend}, 진열 정리가 반듯하네!','그렇지, {friend}? 칭찬은 한 번 더 해도 돼.','우리 매장 반듯함 담당, 오늘도 합격!']}
];
const names={blueberry:'블루베리',plum:'자두',peach:'복숭아',bee:'꿀벌'};
function callName(name){if(/삼촌|아재|아저씨|선생|부장$/.test(name))return name;const last=name.codePointAt(name.length-1);return name+(last>=0xac00&&last<=0xd7a3?((last-0xac00)%28?'아':'야'):'');}
function spoken(exchange,step,actors){const speaker=exchange.pair[step%2],listener=exchange.pair[(step+1)%2],name=actors.get(listener)?.name||names[listener];return {...exchange,step,speaker,listener,text:exchange.lines[step].replaceAll('{friend}',callName(name))};}
export class CharacterDialogue{
 constructor(){this.active=null;this.nextAt=6500;this.sequence=0;}
 reset(time=0){this.active=null;this.nextAt=time+6500;}
 update({time,actors,blocked=false}){
  const eligible=actors.filter(a=>a.announcements&&a.visible!==false),byId=new Map(eligible.map(a=>[a.id,a]));
  if(blocked){this.active=null;this.nextAt=Math.max(this.nextAt,time+5500);return null;}
  if(this.active){
   if(this.active.pair.some(id=>!byId.has(id))){this.active=null;this.nextAt=time+10000;return null;}
   const step=Math.floor((time-this.active.started)/3800);
   if(step>=this.active.lines.length){this.active=null;this.nextAt=time+21000;return null;}
   return spoken(this.active,step,byId);
  }
  if(time<this.nextAt)return null;
  for(let offset=0;offset<exchanges.length;offset++){
   const index=(this.sequence+offset)%exchanges.length,entry=exchanges[index],a=byId.get(entry.pair[0]),b=byId.get(entry.pair[1]);
   if(!a||!b||a.onScreen===false||b.onScreen===false||Math.hypot(a.x-b.x,a.z-b.z)>5)continue;
   this.active={...entry,started:time};this.sequence=(index+1)%exchanges.length;
   return spoken(this.active,0,byId);
  }
  this.nextAt=time+2000;return null;
 }
}
