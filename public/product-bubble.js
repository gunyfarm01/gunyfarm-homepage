// Place the speech bubble around the selected produce, within the usable screen.
export function placeProductBubble(anchor,size,bounds,avoid=[]){
 const gap=30,w=Math.min(size.width,bounds.right-bounds.left),h=Math.min(size.height,bounds.bottom-bounds.top);
 const clamp=(n,min,max)=>Math.max(min,Math.min(Math.max(min,max),n));
 const candidates=[
  {left:anchor.x-w/2,top:anchor.y-h-gap,side:'bottom'},
  {left:anchor.x-w/2,top:anchor.y+gap,side:'top'},
  {left:anchor.x+gap,top:anchor.y-h/2,side:'left'},
  {left:anchor.x-w-gap,top:anchor.y-h/2,side:'right'}
 ].map(p=>({...p,left:clamp(p.left,bounds.left,bounds.right-w),top:clamp(p.top,bounds.top,bounds.bottom-h)}));
 const overlap=(p,b)=>Math.max(0,Math.min(p.left+w,b.right)-Math.max(p.left,b.left))*Math.max(0,Math.min(p.top+h,b.bottom)-Math.max(p.top,b.top));
 for(const p of candidates){
  const covered=anchor.x>p.left-14&&anchor.x<p.left+w+14&&anchor.y>p.top-14&&anchor.y<p.top+h+14;
  p.score=avoid.reduce((sum,b)=>sum+overlap(p,b),0)+(covered?1e6:0)+Math.hypot(p.left+w/2-anchor.x,p.top+h/2-anchor.y);
 }
 candidates.sort((a,b)=>a.score-b.score);const p=candidates[0];
 // Pick the nearest edge after clamping. The tail remains attached on resize.
 const edges=[{side:'top',x:clamp(anchor.x,p.left+28,p.left+w-28),y:p.top+2},
  {side:'bottom',x:clamp(anchor.x,p.left+28,p.left+w-28),y:p.top+h-2},
  {side:'left',x:p.left+2,y:clamp(anchor.y,p.top+28,p.top+h-28)},
  {side:'right',x:p.left+w-2,y:clamp(anchor.y,p.top+28,p.top+h-28)}];
 edges.sort((a,b)=>Math.hypot(a.x-anchor.x,a.y-anchor.y)-Math.hypot(b.x-anchor.x,b.y-anchor.y));
 return {...p,width:w,height:h,tail:edges[0]};
}
