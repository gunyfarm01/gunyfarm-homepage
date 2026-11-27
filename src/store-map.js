import {storeCounters,mapPoint,mapSize} from '../public/store-layout.js';
const point=(x,y,z)=>{const p=mapPoint(x,y,z);return `${p.x},${p.y}`;};
const polygon=(points,fill,stroke='#967449')=>`<polygon points="${points.map(p=>point(...p)).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round"/>`;
const line=(a,b,color='#bc9965',width=1)=>`<line x1="${mapPoint(...a).x}" y1="${mapPoint(...a).y}" x2="${mapPoint(...b).x}" y2="${mapPoint(...b).y}" stroke="${color}" stroke-width="${width}"/>`;
const box=(x,y,z,w,h,d,top,front,side)=>{
 const a=[x-w/2,y+h/2,z-d/2],b=[x+w/2,y+h/2,z-d/2],c=[x+w/2,y+h/2,z+d/2],e=[x-w/2,y+h/2,z+d/2];
 return polygon([e,c,[c[0],y-h/2,c[2]],[e[0],y-h/2,e[2]]],front)+polygon([b,c,[c[0],y-h/2,c[2]],[b[0],y-h/2,b[2]]],side)+polygon([a,b,c,e],top);
};
// All SVG text is static. Product names are rendered with EJS escaping / textContent.
export function storeMapSvg(){
 let svg=`<svg class="store-map-art" viewBox="0 0 ${mapSize.width} ${mapSize.height}" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="map-floor" x2="0" y2="1"><stop stop-color="#e8cfa0"/><stop offset="1" stop-color="#cfa471"/></linearGradient><linearGradient id="map-window" x2="0" y2="1"><stop stop-color="#c4e2e5"/><stop offset="1" stop-color="#c8d6a4"/></linearGradient></defs>`;
 svg+=polygon([[-4.8,-.15,-4],[4.8,-.15,-4],[4.8,-.15,6.1],[-4.8,-.15,6.1]],'#b38a58');
 svg+=polygon([[-4.8,0,-4],[4.8,0,-4],[4.8,0,6.1],[-4.8,0,6.1]],'url(#map-floor)');
 for(let x=-4.5;x<4.8;x+=.45)svg+=line([x,0,-4],[x,0,6.1]);
 svg+=polygon([[-4.78,0,-3.75],[-4.78,3.8,-3.75],[4.8,3.8,-3.75],[4.8,0,-3.75]],'#f0e5ca');
 svg+=polygon([[-4.78,0,5],[-4.78,3.8,5],[-4.78,3.8,-3.75],[-4.78,0,-3.75]],'#deccaa');
 svg+=line([-4.72,3.65,5],[-4.72,3.65,-3.65],'#a48153',10)+line([-4.72,3.65,-3.65],[4.72,3.65,-3.65],'#a48153',10);
 for(const z of [-3.65,4.9])svg+=line([-4.7,0,z],[-4.7,3.65,z],'#9c784c',9);
 svg+=line([4.65,0,-3.65],[4.65,3.65,-3.65],'#9c784c',9);
 for(const x of [-2.65,2.65]){
  svg+=polygon([[x-1.25,1.4,-3.6],[x-1.25,3.2,-3.6],[x+1.25,3.2,-3.6],[x+1.25,1.4,-3.6]],'url(#map-window)','#967347');
  svg+=polygon([[x-1.2,1.45,-3.59],[x-1.2,1.9,-3.59],[x-.3,2.1,-3.59],[x+.4,1.8,-3.59],[x+1.2,2,-3.59],[x+1.2,1.45,-3.59]],'#9db47b','none');
  svg+=line([x,1.4,-3.55],[x,3.2,-3.55],'#967347',5)+line([x-1.25,2.3,-3.55],[x+1.25,2.3,-3.55],'#967347',4);
 }
 const sign=mapPoint(0,2.7,-3.6);svg+=`<g transform="translate(${sign.x} ${sign.y}) rotate(27.5)"><rect x="-65" y="-20" width="130" height="40" rx="5" fill="#315740"/><text text-anchor="middle" y="6" font-size="18" fill="#fff9e8" font-family="sans-serif" font-weight="700">GUNY FARM</text></g>`;
 // Draw far furniture first so the illustration follows the physical room.
 for(const c of storeCounters){svg+=box(c.x,.67,c.z,c.width,1.08,c.depth,'#d7ae70','#ac7d46','#be9057');svg+=box(c.x,1.2,c.z,c.width+.08,.17,c.depth+.08,'#ecd2a1','#bb915d','#caa372');}
 svg+=box(0,.5,5.55,2.8,.96,.88,'#e8cc99','#bfa06e','#ac8759');
 const checkout=mapPoint(0,1.1,5.55);svg+=`<text x="${checkout.x}" y="${checkout.y}" text-anchor="middle" font-size="15" fill="#67583e" font-family="sans-serif">계산대</text>`;
 const entrance=mapPoint(2.5,0,5.8);svg+=`<g transform="translate(${entrance.x} ${entrance.y})"><rect x="-66" y="-15" width="132" height="32" rx="16" fill="#fffaf0" fill-opacity=".85"/><text text-anchor="middle" y="6" font-size="16" fill="#67583e" font-family="sans-serif">입구 · 고객 방향</text></g></svg>`;
 return svg;
}
