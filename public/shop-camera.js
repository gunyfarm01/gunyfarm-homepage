// Keep the store readable on a phone; the overview remains one tap away.
export const compactStore = (width,height) => width<=700 || (height<=500 && width<=1000);
export const storeFitRadius = (width,height) => Math.max(compactStore(width,height)&&width>height?34:25,30*height/Math.max(1,width));
export function storeView(name,width,height,hasWall=false){
 const fit=storeFitRadius(width,height),compact=compactStore(width,height),landscape=width>height;
 if(!compact || name==='all')return {yaw:Math.PI/4,pitch:.61,radius:fit,focus:{x:hasWall?-1.15:0,y:1,z:-.4}};
 if(name==='wall')return {yaw:1.08,pitch:.55,radius:fit*(landscape?.88:.57),focus:{x:-3.5,y:2.05,z:.1}};
 return {yaw:.72,pitch:.67,radius:fit*(landscape?.92:.63),focus:{x:-.15,y:1.2,z:.75}};
}
export function storeZoom(radius,fit,compact){
 return Math.max(fit*(compact?.42:.82),Math.min(fit*1.28,radius));
}
// Translate along the camera's screen axes, so dragging follows the finger.
export function panStore(focus,dx,dy,{yaw,pitch,radius,height}){
 const unit=2*radius*Math.tan(14*Math.PI/180)/Math.max(1,height);
 const x=focus.x-unit*(dx*Math.cos(yaw)+dy*Math.sin(pitch)*Math.sin(yaw));
 const y=focus.y+unit*dy*Math.cos(pitch);
 const z=focus.z+unit*(dx*Math.sin(yaw)-dy*Math.sin(pitch)*Math.cos(yaw));
 return {x:Math.max(-4.8,Math.min(4.8,x)),y:Math.max(.4,Math.min(3.6,y)),z:Math.max(-2.8,Math.min(4.2,z))};
}
