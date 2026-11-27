// SVG parts are shared by the compact card and the large weather window.
// Conditions come from observations; rainfall totals never imply a condition.
export function weatherSymbolParts(state){
 const parts=[],add=(tag,attributes)=>parts.push({tag,attributes});
 if(state.fresh){
  if(state.phase==='night')add('path',{d:'M25 3A12 12 0 1 0 35 22A12 12 0 0 1 25 3',fill:'#f3cd72'});
  else {add('circle',{cx:20,cy:15,r:8,fill:'#f0ba4f'});add('path',{d:'M20 2v2m0 22v2M7 15H4m32 0h-3M9 4l2 3m18-3-2 3',stroke:'#db9a35','stroke-width':2,'stroke-linecap':'round'});}
 }
 if(state.precipitation!=='none'||['cloudy','fog'].includes(state.sky)||!state.fresh)add('path',{d:'M9 25A6 6 0 0 1 10 13A9 9 0 0 1 27 13A6 6 0 1 1 29 25Z',fill:'#d5e2df',stroke:'#819e9f','stroke-width':1.2});
 if(['rain','sleet'].includes(state.precipitation))add('path',{d:state.precipitation==='sleet'?'M10 29l-2 5m10-5-2 5':'M11 29l-2 5m12-5-2 5m12-5-2 5',stroke:'#528caf','stroke-width':2.6,'stroke-linecap':'round'});
 if(['snow','sleet'].includes(state.precipitation))for(const x of state.precipitation==='sleet'?[29]:[10,21,32])add('path',{d:`M${x} 28v9m-4-7 8 5m-8 0 8-5`,stroke:'#648da3','stroke-width':1.5,'stroke-linecap':'round'});
 if(state.precipitation==='hail')for(const [cx,cy]of [[10,30],[21,34],[31,29]])add('circle',{cx,cy,r:2.8,fill:'#f5fcff',stroke:'#5984a1','stroke-width':1.5});
 if(state.thunder)add('path',{d:'M23 19l-6 11h5l-2 9 10-14h-6l3-6Z',fill:'#efbb43',stroke:'#b9842b','stroke-width':.8});
 if(state.sky==='fog')add('path',{d:'M5 28h30M8 32h23M5 36h27',stroke:'#899f98','stroke-width':2,'stroke-linecap':'round'});
 if(state.wind!=='calm')add('path',{d:'M4 20h19q6 0 6-4t-5-1M3 24h31M8 28h10q5 0 5 4',fill:'none',stroke:'#658a7b','stroke-width':1.6,'stroke-linecap':'round'});
 return parts;
}
export function weatherIcon(state){
 const ns='http://www.w3.org/2000/svg',icon=document.createElementNS(ns,'svg');
 icon.setAttribute('viewBox','0 0 40 40');icon.setAttribute('aria-hidden','true');
 for(const {tag,attributes}of weatherSymbolParts(state)){const node=document.createElementNS(ns,tag);for(const [key,value]of Object.entries(attributes))node.setAttribute(key,String(value));icon.append(node);}
 return icon;
}
