// Procedural cottage props: no external images, model downloads, or product-slot changes.
export function paintedWood(THREE,materials,textures,color){
 const key='cottage-wood-'+color;if(materials.has(key))return materials.get(key);
 const canvas=document.createElement('canvas');canvas.width=128;canvas.height=256;
 const ctx=canvas.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,128,256);
 for(let i=0;i<23;i++){const x=(i*37)%128;ctx.strokeStyle=i%3?'rgba(255,255,235,.13)':'rgba(101,89,64,.075)';ctx.lineWidth=i%4?1:2;ctx.beginPath();ctx.moveTo(x,0);ctx.bezierCurveTo(x+7,70,x-7,175,x+2,256);ctx.stroke();}
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;textures.add(map);
 const material=new THREE.MeshStandardMaterial({color:'#ffffff',map,roughness:.96});materials.set(key,material);return material;
}

export function decorateCottage(THREE,{scene,box,ball,cylinder,mat,geometry,materials,textures}){
 function canvasMaterial(name,draw,{transparent=false}={}){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  draw(canvas.getContext('2d'));const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;textures.add(map);
  const material=new THREE.MeshStandardMaterial({map,transparent,roughness:1,depthWrite:!transparent});
  materials.set('cottage-'+name,material);return material;
 }
 // Honey-coloured skirting and a sparse, hand-painted floral stencil.
 box(scene,9.4,.16,.07,0,.10,-3.61,'#d0a774',false);
 box(scene,.07,.16,8.6,-4.67,.10,.62,'#d0a774',false);
 const floral=canvasMaterial('wall-flowers',ctx=>{
  for(const [x,y] of [[46,55],[170,180]]){ctx.fillStyle='#d6ab64';for(let j=0;j<5;j++){const a=j*Math.PI*2/5;ctx.beginPath();ctx.ellipse(x+Math.cos(a)*11,y+Math.sin(a)*11,7,10,a,0,Math.PI*2);ctx.fill();}ctx.fillStyle='#e4c68a';ctx.beginPath();ctx.arc(x,y,5,0,Math.PI*2);ctx.fill();}
 },{transparent:true});
 floral.map.wrapS=floral.map.wrapT=THREE.RepeatWrapping;floral.map.repeat.set(4,1.8);
 const wallFlowers=new THREE.Mesh(geometry('plane',()=>new THREE.PlaneGeometry(1,1)),floral);
 wallFlowers.scale.set(8.6,3.55,1);wallFlowers.rotation.y=Math.PI/2;wallFlowers.position.set(-4.685,1.88,.62);scene.add(wallFlowers);

 const gingham=canvasMaterial('gingham',ctx=>{
  ctx.fillStyle='#f3e8c9';ctx.fillRect(0,0,256,256);
  ctx.fillStyle='rgba(115,145,102,.32)';
  for(let n=0;n<8;n+=2){ctx.fillRect(n*32,0,32,256);ctx.fillRect(0,n*32,256,32);}
 });
 const matBase=box(scene,2.8,.028,1.25,0,.012,3.98,'#efe2bf',false);
 const rug=new THREE.Mesh(geometry('plane',()=>new THREE.PlaneGeometry(1,1)),gingham);
 rug.scale.set(2.64,1.11,1);rug.rotation.x=-Math.PI/2;rug.position.set(0,.031,3.98);rug.receiveShadow=true;scene.add(rug);
 const runner=new THREE.Mesh(geometry('plane',()=>new THREE.PlaneGeometry(1,1)),gingham);
 runner.scale.set(1.98,.38,1);runner.rotation.x=-Math.PI/2;runner.position.set(0,1.281,2.12);runner.receiveShadow=true;scene.add(runner);

 // A small cream bookcase occupies the rear wall, behind the existing walking route.
 const ivory='#ece4cf',oak='#d2b083',shelfZ=-3.27;
 box(scene,2.0,1.16,.08,0,.65,shelfZ-.22,ivory);
 for(const x of [-.96,0,.96])box(scene,.08,1.2,.50,x,.65,shelfZ,ivory);
 for(const y of [.10,.67,1.29])box(scene,2.06,.09,.58,0,y,shelfZ,y>1?oak:ivory);
 const books=['#9aaf9f','#dfb17f','#c98f7c','#acb8c7','#e2ce9d'];
 for(let i=0;i<7;i++){const h=.32+(i%3)*.07,x=-.78+i*.11;box(scene,.085,h,.24,x,.15+h/2,shelfZ+.10,books[i%books.length],false);box(scene,.055,.025,.006,x,.30,shelfZ+.224,'#f6e7bf',false);}
 box(scene,.53,.07,.29,.45,.76,shelfZ+.06,'#d7b88a',false);box(scene,.48,.065,.27,.43,.83,shelfZ+.07,'#b0bfaa',false);
 const bookCover=box(scene,.62,.055,.40,-.45,1.37,shelfZ,'#9c7757',false),bookPages=box(scene,.56,.035,.35,-.45,1.415,shelfZ,'#f2e5bf',false);
 const bookRibbon=box(scene,.07,.018,.40,-.32,1.44,shelfZ+.035,'#8ba270',false);
 for(const part of [bookCover,bookPages,bookRibbon])part.userData.productId='board';
 cylinder(scene,.12,.105,.19,.43,1.43,shelfZ+.04,'#afc9c2');
 cylinder(scene,.095,.095,.012,.43,1.53,shelfZ+.04,'#987b58');
 const handle=new THREE.Mesh(geometry('cup-handle',()=>new THREE.TorusGeometry(.07,.022,6,12)),mat('#afc9c2'));handle.position.set(.56,1.44,shelfZ+.04);scene.add(handle);

 // Original, generic plush bear; it is decoration, not a new shop assistant.
 const bear=new THREE.Group();bear.position.set(-4.02,0,-3.4);bear.scale.setScalar(.8);bear.rotation.y=.28;scene.add(bear);
 const fur='#bd8b65',muzzle='#dec09b',dark='#59453b';
 ball(bear,0,.70,0,.42,.57,.33,fur);ball(bear,0,1.43,.015,.37,.37,.32,fur);
 for(const side of [-1,1]){
  ball(bear,side*.28,1.72,.005,.145,.16,.10,fur);ball(bear,side*.28,1.72,.09,.085,.10,.027,'#d4aa86');
  const arm=ball(bear,side*.42,.72,.015,.17,.40,.18,fur);arm.rotation.z=side*.24;
  ball(bear,side*.24,.20,.26,.23,.22,.30,fur);ball(bear,side*.24,.21,.51,.13,.14,.026,muzzle);
  ball(bear,side*.13,1.47,.303,.035,.043,.025,dark);
  const bow=ball(bear,side*.13,1.13,.31,.15,.085,.035,'#c7ac65');bow.rotation.z=side*.4;
 }
 ball(bear,0,1.30,.30,.18,.13,.07,muzzle);ball(bear,0,1.34,.37,.055,.04,.025,dark);
 box(bear,.014,.055,.018,0,1.285,.378,dark,false);ball(bear,0,1.13,.35,.05,.055,.035,'#b29247');
 const ribbon=box(bear,.09,.25,.035,.06,1.0,.34,'#c7ac65',false);ribbon.rotation.z=.17;

 // Framed harvest print, drawn locally rather than copied from the reference.
 const art=canvasMaterial('harvest-print',ctx=>{
  ctx.fillStyle='#e5e5b9';ctx.fillRect(0,0,256,256);ctx.strokeStyle='#f5efd2';ctx.lineWidth=10;ctx.strokeRect(14,14,228,228);
  ctx.fillStyle='#bf7757';for(const [x,y,r] of [[96,127,35],[153,141,30]]){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
  ctx.strokeStyle='#7a6843';ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(97,95);ctx.lineTo(106,74);ctx.stroke();
  ctx.fillStyle='#7f9b65';ctx.beginPath();ctx.ellipse(127,82,23,10,-.4,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#596849';ctx.textAlign='center';ctx.font='bold 20px Georgia';ctx.fillText('GUNY FARM',128,207);
 });
 box(scene,1.18,1.30,.09,0,2.67,-3.55,'#a67b51',false);
 const print=new THREE.Mesh(geometry('plane',()=>new THREE.PlaneGeometry(1,1)),art);print.scale.set(1.02,1.13,1);print.position.set(0,2.67,-3.498);scene.add(print);

 // Linen drum lamp stays at the rear edge, clear of the produce and camera.
 const linen=canvasMaterial('linen',ctx=>{
  ctx.fillStyle='#fff0c9';ctx.fillRect(0,0,256,256);ctx.strokeStyle='rgba(169,143,100,.10)';ctx.lineWidth=1;
  for(let n=0;n<256;n+=5){ctx.beginPath();ctx.moveTo(n,0);ctx.lineTo(n,256);ctx.moveTo(0,n);ctx.lineTo(256,n);ctx.stroke();}
 });linen.emissive=new THREE.Color('#f1cb80');linen.emissiveIntensity=.14;
 cylinder(scene,.025,.025,.64,3.9,3.61,-3.03,'#65523f');
 const shade=new THREE.Mesh(geometry('linen-shade',()=>new THREE.CylinderGeometry(.34,.37,.42,24)),linen);shade.position.set(3.9,3.08,-3.03);shade.castShadow=false;scene.add(shade);
 cylinder(scene,.37,.37,.025,3.9,2.86,-3.03,'#f4dfac');
 const lamp=new THREE.PointLight('#ffdf9d',.65,4);lamp.position.set(3.9,2.80,-3.03);scene.add(lamp);

 for(const x of [-4.25,4.15]){
  const z=5.5;cylinder(scene,.24,.18,.35,x,.18,z,'#d4aa86');cylinder(scene,.26,.26,.06,x,.36,z,'#ebc5a2');
  for(let i=0;i<3;i++){const fx=x+(i-1)*.13,fy=.62+(i%2)*.12,fz=z+(i%2)*.10;cylinder(scene,.016,.016,fy-.35,fx,(fy+.35)/2,fz,'#8b9f6b');
   for(let j=0;j<5;j++){const a=j*Math.PI*2/5;ball(scene,fx+Math.cos(a)*.07,fy+Math.sin(a)*.07,fz,.055,.065,.03,['#f6e9b6','#e7ad94','#fff1d0'][i]);}
   ball(scene,fx,fy,fz+.03,.04,.04,.025,'#c5a057');
  }
 }
 return {book:{targets:[bookCover,bookPages,bookRibbon],anchor:new THREE.Vector3(-.45,1.53,shelfZ),pick:new THREE.Vector3(-.45,1.44,shelfZ)}};
}
