import {storeSlots} from './store-layout.js';

// A primary guide per floor; friends whose floor is empty join an occupied floor.
export function floorGuide(characters,floor,away=[]){
 const guides=characters.map((c,index)=>({c,index})).filter(({c})=>c.id!=='bee'&&c.enabled);
 if(!guides.length)return -1;
 const preferred=(Math.max(1,floor)-1)%guides.length;
 for(let offset=0;offset<guides.length;offset++){
  const guide=guides[(preferred+offset)%guides.length];
  if(!away.includes(guide.index))return guide.index;
 }
 return guides[preferred].index;
}
export function floorTeam(characters,floor,occupied,away=[]){
 const floors=[...new Set(occupied.filter(n=>Number.isInteger(n)&&n>0))].sort((a,b)=>a-b);
 if(!floors.length)floors.push(1);
 if(!floors.includes(floor))return {guide:-1,residents:[]};
 const teams=new Map(floors.map(f=>[f,[]]));
 const guides=characters.map((c,i)=>c.enabled&&c.id!=='bee'?i:-1).filter(i=>i>=0);
 for(const f of floors){const primary=floorGuide(characters,f);if(primary>=0)teams.get(f).push(primary);}
 for(const i of guides){
  if([...teams.values()].some(team=>team.includes(i)))continue;
  const destination=[...teams].sort((a,b)=>a[1].length-b[1].length||a[0]-b[0])[0][1];destination.push(i);
 }
 let residents=teams.get(floor).filter(i=>!away.includes(i));
 if(!residents.length&&guides.length){const substitute=floorGuide(characters,floor,away);residents=[substitute];}
 const preferred=floorGuide(characters,floor,away);
 return {guide:residents.includes(preferred)?preferred:residents[0]??-1,residents};
}
// Follow the outside aisles, never cut across a counter or the central island.
const left=-3.65,right=3.65,back=-1.95,front=4.05,wide=right-left,deep=front-back;
export const aisleLength=2*(wide+deep);
const wrap=n=>(n%aisleLength+aisleLength)%aisleLength;
export function aislePoint(distance){
 let n=wrap(distance);
 if(n<=wide)return {x:left+n,z:back};n-=wide;
 if(n<=deep)return {x:right,z:back+n};n-=deep;
 if(n<=wide)return {x:right-n,z:front};n-=wide;
 return {x:left,z:front-n};
}
export function aisleTarget(point){
 const x=Math.max(left,Math.min(right,point.x)),z=Math.max(back,Math.min(front,point.z));
 const choices=[{x,z:back,t:x-left},{x:right,z,t:wide+z-back},{x,z:front,t:wide+deep+right-x},{x:left,z,t:2*wide+deep+front-z}];
 choices.sort((a,b)=>Math.hypot(a.x-point.x,a.z-point.z)-Math.hypot(b.x-point.x,b.z-point.z));
 return wrap(choices[0].t);
}
export function productGuideTarget(product,focus){
 const slot=product&&storeSlots[product.display_slot];
 if(!slot)return aisleTarget(focus);
 if(slot.wall)return aisleTarget({x:left,z:slot.z});
 if(slot.id<3)return aisleTarget({x:slot.x,z:back});
 if(slot.id<7)return aisleTarget({x:slot.x<0?left:right,z:slot.z});
 return aisleTarget({x:slot.x,z:front});
}
export function advanceGuide(current,target,seconds,speed=1.15){
 const delta=wrap(target-current+aisleLength/2)-aisleLength/2;
 const step=Math.min(Math.abs(delta),Math.max(0,seconds)*speed);
 return {distance:wrap(current+Math.sign(delta)*step),arrived:Math.abs(delta)-step<.03};
}
