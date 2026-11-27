import {aisleTarget} from './store-guide.js';
export const beeHome={x:2.05,z:4.05};
export function beeWorkTarget(time,serving=false){
 const visit=time%80000>=60000&&time%80000<70000;
 return aisleTarget(!serving&&visit?{x:3.65,z:1.3}:beeHome);
}
export function createCheckoutCounter(THREE,{scene,box,textBoard,materials,storybook}){
 const group=new THREE.Group();scene.add(group);group.position.set(0,0,5.55);
 box(group,2.6,.8,.75,0,.5,0,'#bfa06e');box(group,2.8,.14,.88,0,.96,0,'#e8cc99');
 box(group,2.55,.10,.78,0,.15,0,'#8f754c');
 for(const x of [-1.1,-.55,0,.55,1.1])box(group,.04,.62,.02,x,.5,.39,'#977b52',false);
 if(storybook){const {wood,oak,brass}=storybook.palette;group.children.slice(0,3).forEach((part,i)=>part.material=i===1?oak:wood);for(const x of [-1.14,1.14]){storybook.sphere(group,x,.18,.28,.12,.15,.12,wood);storybook.sphere(group,x,.78,.405,.04,.04,.02,brass);}}
 const sign=textBoard(group,'계산대','장바구니',1.1,.42,0,.57,.405);materials.set('checkout-sign',sign.material);
 box(group,.45,.22,.32,.91,1.12,0,'#6f8962');const screen=box(group,.4,.27,.06,.91,1.33,-.04,'#e8ebc9');screen.rotation.x=-.25;
 const crates=[];
 for(let n=0;n<3;n++){
  const crate=new THREE.Group();group.add(crate);crate.position.set(-.50+(n===1?.07:0),1.08+n*.40,0);crate.rotation.y=n===1?-.08:.04;
  box(crate,.86,.055,.58,0,0,0,'#ae8153');
  for(const z of [-.29,.29])for(const y of [.10,.27])box(crate,.90,.13,.06,0,y,z,n===1?'#d0aa6c':'#c49a63');
  for(const x of [-.42,.42]){box(crate,.07,.38,.59,x,.19,0,'#d5b584');box(crate,.04,.08,.28,x*1.04,.25,0,'#795d3b');}
  for(const z of [-.31,.31])for(const x of [-.35,.35])box(crate,.035,.035,.02,x,.27,z,'#805d3e',false);
  crate.visible=false;crates.push(crate);
 }
 const targets=[];group.traverse(object=>{if(object.isMesh){object.userData.productId='cart';targets.push(object);}});
 // Speech bubbles should also leave the counter and stacked crates visible.
 const speechBounds=[];for(const x of [-1.45,1.45])for(const y of [0,2.35])for(const z of [5.1,6])speechBounds.push(new THREE.Vector3(x,y,z));
 const signSurface=[];for(const x of [-1.4,1.4])for(const z of [-.44,.44])signSurface.push(new THREE.Vector3(x,1.03,z));
 return {group,targets,crates,speechBounds,signSurface,update(count){crates.forEach((crate,index)=>crate.visible=index<Math.min(3,count));}};
}
