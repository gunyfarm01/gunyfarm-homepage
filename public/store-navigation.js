import {storeCounters,storeSlots} from './store-layout.js';

const margin=.045,padding=.025;
export const roomBounds={left:-4.63,right:4.72,back:-3.54,front:6.02};
export function storeObstacles(products=[]){
 return [
  ...storeCounters.map((c,i)=>({...c,id:'counter-'+i,height:2.15})),
  {id:'bookcase',x:0,z:-3.27,width:2.1,depth:.62,height:1.6},
  {id:'orchard-jars',x:1.57,z:-3.29,width:.98,depth:.48,height:.55},
  {id:'stone-wall-back',x:0,z:-3.56,width:9.35,depth:.2,height:.63},
  {id:'stone-wall-left',x:-4.65,z:.55,width:.2,depth:8.65,height:.63},
  {id:'bear',x:-4.02,z:-3.4,width:1,depth:.92,height:1.6},
  {id:'rear-plant',x:4.1,z:-2.86,width:.55,depth:.55,height:.75},
  {id:'checkout',x:0,z:5.55,width:2.8,depth:.88,height:2.35},
  ...[-4.25,4.15].map(x=>({id:'flower-'+x,x,z:5.5,width:.65,depth:.6,height:.85})),
  ...[-3.58,4.89].map(z=>({id:'post-'+z,x:-4.63,z,width:.34,depth:.34,height:3.8})),
  ...products.filter(p=>p.display_slot>=11).map(p=>({id:'hanging-'+p.id,x:-4.5,z:storeSlots[p.display_slot].z,width:.7,depth:.92,height:3.7}))
 ];
}
const square=n=>n*n;
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function pointSegment(p,a,b){const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));return square(p.x-a.x-t*dx)+square(p.z-a.z-t*dz);}
function pointRect(p,o){return square(Math.max(0,Math.abs(p.x-o.x)-o.width/2))+square(Math.max(0,Math.abs(p.z-o.z)-o.depth/2));}
function segmentRect(a,b,o){
 let lo=0,hi=1;
 for(const [axis,half] of [['x',o.width/2],['z',o.depth/2]]){
  const d=b[axis]-a[axis],min=o[axis]-half,max=o[axis]+half;
  if(Math.abs(d)<1e-10){if(a[axis]<min||a[axis]>max){lo=2;break;}}
  else{const u=(min-a[axis])/d,v=(max-a[axis])/d;lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));}
 }
 if(lo<=hi)return 0;
 let closest=Math.min(pointRect(a,o),pointRect(b,o));
 for(const x of [o.x-o.width/2,o.x+o.width/2])for(const z of [o.z-o.depth/2,o.z+o.depth/2])closest=Math.min(closest,pointSegment({x,z},a,b));
 return closest;
}
export function clearPath(a,b,radius,obstacles,others=[]){
 const r=radius+padding;
 for(const p of [a,b])if(p.x-r<roomBounds.left||p.x+r>roomBounds.right||p.z-r<roomBounds.back||p.z+r>roomBounds.front)return false;
 if(obstacles.some(o=>segmentRect(a,b,o)<square(r)-1e-8))return false;
 return !others.some(o=>pointSegment(o,a,b)<square(radius+o.radius+margin)-1e-8);
}

export class StoreTraffic{
 constructor(obstacles=storeObstacles()){this.obstacles=obstacles;this.actors=new Map();this.tick=0;}
 reset(obstacles=this.obstacles){this.obstacles=obstacles;this.actors.clear();}
 nearest(point,radius,others=[]){
  if(clearPath(point,point,radius,this.obstacles,others))return {...point};
  let best=null,bestDistance=Infinity;
  // Only used when a destination is occupied or on a layout/size change.
  for(let ring=1;ring<=90;ring++){
   const reach=ring*.12;
   for(let n=0;n<48;n++){
    const angle=n*Math.PI/24,p={x:point.x+Math.cos(angle)*reach,z:point.z+Math.sin(angle)*reach};
    if(clearPath(p,p,radius,this.obstacles,others)&&reach<bestDistance){best=p;bestDistance=reach;}
   }
   if(best)return best;
  }
  return null;
 }
 route(start,wanted,radius,others=[]){
  const goal=this.nearest(wanted,radius,others);if(!goal)return [];
  const clear=(a,b)=>clearPath(a,b,radius,this.obstacles,others);
  if(clear(start,goal))return [goal];
  const nodes=[start,goal],add=p=>{if(clear(p,p)&&!nodes.some(n=>distance(n,p)<.04))nodes.push(p);};
  for(const o of this.obstacles){const r=radius+padding+.015;for(const x of [o.x-o.width/2-r,o.x+o.width/2+r])for(const z of [o.z-o.depth/2-r,o.z+o.depth/2+r])add({x,z});}
  for(const other of others){const r=radius+other.radius+margin+.06;for(let n=0;n<12;n++){const a=n*Math.PI/6;add({x:other.x+Math.cos(a)*r,z:other.z+Math.sin(a)*r});}}
  const costs=nodes.map(()=>Infinity),parents=nodes.map(()=>-1),visited=new Set();costs[0]=0;let closest=0;
  for(let count=0;count<nodes.length;count++){
   let index=-1,score=Infinity;for(let i=0;i<nodes.length;i++){const f=costs[i]+distance(nodes[i],goal);if(!visited.has(i)&&f<score){index=i;score=f;}}
   if(index<0)break;if(distance(nodes[index],goal)<distance(nodes[closest],goal))closest=index;
   if(index===1){closest=1;break;}visited.add(index);
   for(let i=0;i<nodes.length;i++){if(visited.has(i)||i===index)continue;const cost=costs[index]+distance(nodes[index],nodes[i]);if(cost<costs[i]&&clear(nodes[index],nodes[i])){costs[i]=cost;parents[i]=index;}}
  }
  const path=[];for(let i=closest;i>0;i=parents[i]){path.unshift(nodes[i]);if(parents[i]<0)break;}return path;
 }
 update(requests,seconds){
  const dt=Math.min(.1,Math.max(0,seconds));this.tick+=dt;
  for(const id of [...this.actors.keys()])if(!requests.some(r=>r.id===id))this.actors.delete(id);
  for(const r of requests){
   let a=this.actors.get(r.id);
   if(!a||Math.abs(a.radius-r.radius)>.005){
    const others=[...this.actors.values()].filter(o=>o.id!==r.id),position=this.nearest(a||r.start,r.radius,others);
    if(!position)continue;
    a={...position,id:r.id,radius:r.radius,path:[],goal:null,retry:0,wait:0,y:0,flightUntil:0};this.actors.set(r.id,a);
   }
  }
  // Reserve each swept move against every other body, including paused friends.
  for(const r of [...requests].sort((a,b)=>(b.priority||0)-(a.priority||0)||a.id.localeCompare(b.id))){
   const a=this.actors.get(r.id);if(!a)continue;
   a.moved=0;a.arrived=distance(a,r.goal)<.18;a.yielding=false;a.avoiding=null;
   const others=[...this.actors.values()].filter(o=>o.id!==a.id);
   const near=others.filter(o=>distance(a,o)<a.radius+o.radius+.65).sort((u,v)=>distance(a,u)-distance(a,v))[0];
   if(r.fly&&near&&r.moving&&(!a.arrived||near.moved>.005||a.wait>.1))a.flightUntil=this.tick+2.5;
   const altitude=r.fly&&this.tick<a.flightUntil ? .8 : 0;
   if(r.moving)a.y+=Math.max(-dt*.65,Math.min(dt*.85,altitude-a.y));
   if(!r.moving||!dt){a.wait=0;continue;}
   a.retry-=dt;
   if(!a.goal||distance(a.goal,r.goal)>.25||(!a.path.length&&a.retry<=0)){
    a.goal={...r.goal};a.path=this.route(a,r.goal,a.radius,a.wait>.4?others:[]);a.retry=.9;
   }
   while(a.path.length&&distance(a,a.path[0])<.015)a.path.shift();
   const target=a.path[0];if(!target){a.arrived=true;continue;}
   const length=distance(a,target),step=Math.min(length,dt*(r.speed||1.05)),next={x:a.x+(target.x-a.x)*step/length,z:a.z+(target.z-a.z)*step/length};
   if(clearPath(a,next,a.radius,this.obstacles,others)){
    a.vx=next.x-a.x;a.vz=next.z-a.z;a.x=next.x;a.z=next.z;a.moved=step;a.wait=0;if(step===length)a.path.shift();
   }else{
    a.wait+=dt;a.yielding=true;a.avoiding=near?.id||null;
    if(a.wait>.35&&a.retry<=0){a.path=this.route(a,r.goal,a.radius,others);a.retry=.8;}
   }
   if(!a.path.length)a.arrived=true;
  }
  return this.actors;
 }
}
