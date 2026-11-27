// Stable actor order preserves the existing timetable's actor 0 / actor 1.
export const characterDefaults = [
 {id:'blueberry',model:'Blueberry',name:'블루베리',color:'#6964ac',role:'weather'},
 {id:'plum',model:'Plum',name:'자두',color:'#ad506d',role:'produce'},
 {id:'peach',model:'Peach',name:'복숭아',color:'#e59a97',role:'delivery'},
 {id:'bee',model:'Bee',name:'꿀벌',color:'#e3b44f',role:'owner'}
].map(character=>({...character,enabled:true,moving:true,announcements:true,size:'normal',greeting:'어서 오세요! 오늘도 만나서 반가워요.',message:''}));

export function characterSettings(raw){
 let saved;try{saved=typeof raw==='string'?JSON.parse(raw):raw;}catch{}
 return characterDefaults.map(base=>{
  const item=Array.isArray(saved)?saved.find(c=>c?.id===base.id):null;
  if(!item)return {...base};
  const result={...base};
  for(const key of ['enabled','moving','announcements'])if(typeof item[key]==='boolean')result[key]=item[key];
  for(const [key,max] of [['name',20],['greeting',100],['message',100]])if(typeof item[key]==='string'&&(key!=='name'||item[key].trim()))result[key]=item[key].trim().slice(0,max);
  if(['small','normal','large'].includes(item.size))result.size=item.size;
  if(Object.hasOwn(characterRoles,item.role))result.role=item.role;
  return result;
 });
}

export const characterRoutes = [
 [[-3.9,3.75,0],[-3.9,.1,Math.PI/2],[-3.9,-2.25,0],[-1.8,-2.25,0],[-3.9,-2.25,0]],
 [[3.95,1.5,-Math.PI/2],[3.95,3.8,0],[3.95,-1.95,0]],
 [[-.9,3.65,0],[1.4,3.65,0]],
 [[1.8,-2.25,0],[.1,-2.25,0]]
];
export const characterSize = {small:.85,normal:1,large:1.1};

export const characterRoles={owner:'주인장 · 농장 소개·공지',weather:'날씨 · 현지 환경',produce:'제철상품 · 상품 현황',delivery:'내 주문 · 배송 안내'};
