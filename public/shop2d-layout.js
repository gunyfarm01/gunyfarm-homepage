// Coordinates in the approved 1536 × 1024 front-facing shop illustration.
// Slot IDs remain identical to the administrator's placement editor.
export const sceneSize={width:1536,height:1024};
const slotLabels=[
 '중앙 매대 · 윗단 왼쪽','중앙 매대 · 윗단 가운데','중앙 매대 · 윗단 오른쪽',
 '왼쪽 매대 · 앞쪽','오른쪽 매대 · 앞쪽','왼쪽 매대 · 뒤쪽','오른쪽 매대 · 뒤쪽',
 '중앙 매대 · 아랫단 첫째','중앙 매대 · 아랫단 둘째','중앙 매대 · 아랫단 셋째','중앙 매대 · 아랫단 넷째',
 '정면 벽 · 왼쪽 위','정면 벽 · 오른쪽 위','정면 벽 · 왼쪽 아래','정면 벽 · 오른쪽 아래','왼쪽 창가 · 걸이'
];
export const shopSlots=[
 [550,520,170],[768,520,170],[986,520,170],
 [145,555,164],[1390,555,164],[240,462,150],[1230,462,150],
 [514,672,158],[684,672,158],[854,672,158],[1024,672,158],
 // Leave room for each wall item's caption before the next row or counter.
 [550,198,144],[985,198,144],[550,364,144],[985,364,144],[280,245,144]
].map(([x,y,width],id)=>({id,x,y,width,artHeight:id>=11?104:90,wall:id>=11,labelAbove:id===5||id===6,label:slotLabels[id],code:(id>=11?'W':'S')+String(id>=11?id-10:id+1).padStart(2,'0')}));
export const occupiedFloors=products=>[...new Set(products.map(p=>Number(p.display_page)).filter(n=>Number.isInteger(n)&&n>0))].sort((a,b)=>a-b);
export function resolveFloor(products,requested=1){const floors=occupiedFloors(products);return floors.find(f=>f>=Number(requested))??floors.at(-1)??1;}
export function floorProducts(products,floor){return products.filter(p=>Number(p.display_page)===floor&&shopSlots[p.display_slot]);}
export function roomDimensions(width,height,zoom=1){
 const compact=width<700;
 const fit=compact?Math.max(width/1536,Math.min(height,600)/1024):Math.min(width/1536,height/1024);
 const scale=Math.max(.2,fit)*Math.max(1,Math.min(1.8,zoom));
 return {scale,width:1536*scale,height:1024*scale};
}
// Separate clear sections of the foreground aisle. No routes cross furniture or
// another resident's section; the bee has its own short route by the checkout.
export const actorLanes={bee:[460,505],blueberry:[680,725],peach:[900,945],plum:[1120,1165]};
export function actorPosition(id,time,moving=true){
 const [left,right]=actorLanes[id]||actorLanes.blueberry;
 const cycle=(time/1000)%64;
 const progress=!moving?0:id==='bee'?(cycle<44?0:(1-Math.cos((cycle-44)/20*Math.PI*2))/2):(1-Math.cos(time/16000))/2;
 return {x:left+(right-left)*progress,y:984,lift:id==='bee'&&progress>.02?18+Math.sin(time/220)*3:0,walking:moving&&(id!=='bee'||progress>.02)};
}
