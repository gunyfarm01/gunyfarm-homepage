// Raster illustrations are shared by the shelves and product previews.
export const produceModels=Object.freeze(["plum","peach","sinbi_peach","nectarine","blueberry","apple","pear","citrus","grapes","leafy","carrot","potato","sweet_potato","cucumber","eggplant","jar","dried_chili","garlic_braid","dried_persimmon","dried_greens"]);
export function produceImagePath(model){
 return produceModels.includes(model)?'/assets/images/produce-v1/'+model+'.webp':null;
}
// Native drawings remain available if an illustration cannot load.
// Only known model types are interpolated; product text is set via textContent.
let serial=0;
const colors={apple:['#ecaa67','#b94738'],pear:['#f2d570','#b58a35'],peach:['#ffd1a0','#e88a77'],plum:['#bb5975','#73344e'],blueberry:['#7e96c8','#354d84'],citrus:['#ffd158','#e08b22'],persimmon:['#ffc85b','#d77725'],tomato:['#f68856','#c33e30'],potato:['#e3c28e','#ac8051'],sweet_potato:['#c18b91','#885161'],eggplant:['#97719a','#513b67'],cucumber:['#96b95c','#47734b'],carrot:['#ffba57','#d77d32'],grapes:['#b880ac','#674669'],leafy:['#a5c269','#4e7947'],jar:['#f6ce77','#ae722d']};
export function produceSvg(model='apple',wall=false){
 model=({sinbi_peach:'peach',nectarine:'persimmon'})[model]||model;
 const id='produce2d-'+(++serial),type=Object.hasOwn(colors,model)?model:'leafy',[light,dark]=colors[type],fill='url(#'+id+')';
 let body='';
 const leaf='<path d="M0-17q6-15 19-10q-1 13-19 10" fill="#638543"/><path d="M0-14l2-13" stroke="#785432" stroke-width="3" stroke-linecap="round"/>';
 if(wall){
  const chili=model==='dried_chili',garlic=model==='garlic_braid',greens=model==='dried_greens';
  body='<path d="M45 3L45 110M95 3L95 110" stroke="#b99a6c" stroke-width="2"/>';
  for(let j=0;j<2;j++)for(let i=0;i<5;i++){
   const x=44+j*50+(i%2?7:-6),y=17+i*19;
   body+=`<g transform="translate(${x} ${y})">`+(chili?'<path d="M-13-5Q23-8 20 4Q6 10-18 13Q1 2-13-5" fill="#a93925" stroke="#763320" stroke-width="1.5"/>':garlic?'<path d="M-5-12L0-5Q19-5 16 12Q0 21-15 11Q-18-3-5-6Z" fill="#fff0ca" stroke="#c3aa7a" stroke-width="1.6"/><path d="M0-5Q-8 3-2 15M2-5Q9 2 6 15M-7 17l-6 8M0 17v9M6 17l6 8" stroke="#c3aa7a" fill="none"/>':greens?'<path d="M0-14Q-24 7-11 22Q-3 14 0 24Q10 10 12 22Q28 1 0-14Z" fill="#4d653a" stroke="#354c2d" stroke-width="2"/><path d="M0-13v31M0 1l-9 12M0 4l11 6" stroke="#809052"/>':'<circle cy="5" r="13" fill="#e5a343" stroke="#bb7e32" stroke-width="1.5"/><path d="M-5-8l5-4 5 4" stroke="#8b6030" fill="none"/>')+'</g>';
  }
 }else{
  const items=type==='jar'?[[42,54],[94,54],[68,34]]:type==='blueberry'||type==='grapes'?[[36,64],[56,65],[78,65],[101,63],[45,46],[67,44],[89,46],[65,26]]:[[37,63],[68,63],[99,63],[53,38],[84,38]];
  for(const [x,y] of items){
   body+=`<g transform="translate(${x} ${y})">`;
   if(type==='jar')body+=`<rect x="-17" y="-25" width="34" height="48" rx="9" fill="${fill}" stroke="#ae813a" stroke-width="2"/><rect x="-17" y="-29" width="34" height="8" rx="3" fill="#7a6043"/><rect x="-14" y="-9" width="28" height="21" rx="3" fill="#fff3cf"/><path d="M0-5l5 3v6l-5 3-5-3v-6Z" fill="#c5a45d"/>`;
   else if(['sweet_potato','cucumber','carrot','eggplant'].includes(type))body+=`<ellipse rx="27" ry="12" transform="rotate(-22)" fill="${fill}" stroke="${dark}" stroke-width="1.5"/><path d="M-15-2l18-7" stroke="${light}" stroke-width="3" stroke-linecap="round"/>`;
   else if(type==='leafy')body+=`<path d="M0 20Q-35 0-20-18Q-7-28 0-8Q12-36 24-17Q35 2 0 20Z" fill="${fill}" stroke="${dark}" stroke-width="2"/><path d="M0 18V-10M0 6l-14-12M0 1l15-12" stroke="#c4d58b" fill="none" stroke-width="2"/>`;
   else if(type==='pear')body+=`<path d="M-8-17Q0-29 8-17L12-4Q32 21 0 23Q-32 21-12-4Z" fill="${fill}" stroke="${dark}" stroke-width="1.4"/>`+leaf;
   else{body+=`<ellipse rx="${type==='blueberry'?15:21}" ry="${type==='blueberry'?14:20}" fill="${fill}" stroke="${dark}" stroke-width="1.3"/><ellipse cx="-7" cy="-8" rx="6" ry="3.5" transform="rotate(-28)" fill="${light}" opacity=".75"/>`;
    if(type==='blueberry')body+='<path d="M-5-11l5-4 3 4 5 2-5 3-1 4-4-4-5-1Z" fill="#2e4773"/>';
    else if(!['potato','grapes'].includes(type))body+=leaf;
    if(type==='peach')body+='<path d="M2-14Q-7 0 1 17" stroke="#df826a" stroke-width="1.6" fill="none"/>';
   }body+='</g>';
  }
  body+='<path d="M9 72Q68 91 128 72L119 105Q67 121 19 105Z" fill="#c99c57" stroke="#956d38" stroke-width="2"/><ellipse cx="68" cy="74" rx="60" ry="11" fill="none" stroke="#efcd88" stroke-width="6"/><path d="M16 85Q68 105 123 85M18 94Q68 112 121 94M22 102Q68 120 117 102" stroke="#e6bf79" stroke-width="3" fill="none"/>';
  for(let x=25;x<120;x+=11)body+=`<path d="M${x} 82l2 26" stroke="#a57940" stroke-width="2" opacity=".65"/>`;
 }
 return `<svg viewBox="0 0 140 125" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><defs><radialGradient id="${id}" cx="32%" cy="25%" r="75%"><stop stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></radialGradient></defs><ellipse cx="70" cy="116" rx="57" ry="6" fill="#694428" opacity=".18"/>${body}</svg>`;
}
