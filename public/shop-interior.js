// Shared warm walnut, plaster and brass finishes, without changing product slots.
export function paintedWood(THREE,materials,textures,color){
 const key='cottage-wood-'+color;if(materials.has(key))return materials.get(key);
 const canvas=document.createElement('canvas');canvas.width=128;canvas.height=256;
 const ctx=canvas.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,128,256);
 for(let i=0;i<23;i++){const x=(i*37)%128;ctx.strokeStyle=i%3?'rgba(255,255,235,.13)':'rgba(101,89,64,.075)';ctx.lineWidth=i%4?1:2;ctx.beginPath();ctx.moveTo(x,0);ctx.bezierCurveTo(x+7,70,x-7,175,x+2,256);ctx.stroke();}
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;textures.add(map);
 const material=new THREE.MeshStandardMaterial({color:'#ffffff',map,roughness:.96});materials.set(key,material);return material;
}

export function cottagePlaster(THREE,materials,textures,color){
 const key='cottage-plaster-'+color;if(materials.has(key))return materials.get(key);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
 const ctx=canvas.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,128,128);
 for(let i=0;i<1600;i++){const x=(i*53+i*i)%128,y=(i*71+Math.floor(i/7))%128;ctx.fillStyle=i%2?'rgba(255,249,227,.12)':'rgba(117,76,43,.055)';ctx.fillRect(x,y,1+(i%3),1);}
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(5,3);textures.add(map);
 const material=new THREE.MeshStandardMaterial({map,roughness:1});materials.set(key,material);return material;
}

export function decorateOrchardRoom(THREE,{scene,box,ball,cylinder,mat,geometry,materials,textures,storybook}){
 const walnut=storybook.palette.wood;
 const brass=new THREE.MeshStandardMaterial({color:'#ca9949',roughness:.36,metalness:.55});materials.set('orchard-brass',brass);
 const glass=new THREE.MeshStandardMaterial({color:'#ffe3a0',emissive:'#ffc66a',emissiveIntensity:.65,roughness:.35});materials.set('orchard-lantern',glass);
 // Rounded river-stone wainscot stays against the walls, outside all walking lanes.
 const stoneColors=['#b5a08a','#c5ae92','#ad9580','#d1bda2'];
 const stones=stoneColors.map(()=>[]);
 for(let row=0;row<2;row++){
  for(let i=0;i<17;i++){const x=-4.44+i*.54+(row?.12:0);if(x>4.5)continue;stones[(i+row)%4].push([x,.20+row*.25,-3.56,.27,.15,.10]);}
  for(let i=0;i<15;i++)stones[(i+row+1)%4].push([-4.65,.20+row*.25,-3.2+i*.54,.10,.15,.27]);
 }
 stones.forEach((positions,index)=>{const mesh=new THREE.InstancedMesh(geometry('sphere',()=>new THREE.SphereGeometry(1,16,10)),mat(stoneColors[index]),positions.length),pose=new THREE.Object3D();positions.forEach(([x,y,z,sx,sy,sz],i)=>{pose.position.set(x,y,z);pose.scale.set(sx,sy,sz);pose.updateMatrix();mesh.setMatrixAt(i,pose.matrix);});mesh.receiveShadow=true;scene.add(mesh);});
 for(const [w,d,x,z] of [[9.35,.16,0,-3.53],[.16,8.65,-4.63,.68]]){const trim=box(scene,w,.09,d,x,.58,z,'#805237',false);trim.material=walnut;}
 // Compact glowing lanterns mounted high on the back wall, never on a counter.
 for(const x of [-4.28,4.28]){
  const z=-3.40,y=2.65;
  box(scene,.18,.42,.10,x,y+.08,z-.07,'#654329',false);
  cylinder(scene,.11,.11,.07,x,y+.48,z+.09,'#9b6835');
  const body=box(scene,.32,.48,.29,x,y,z+.12,'#ffe3a0',false);body.material=glass;
  for(const dx of [-.17,.17])for(const dz of [-.15,.15]){const rail=box(scene,.025,.50,.025,x+dx,y,z+.12+dz,'#ca9949',false);rail.material=brass;}
  const cap=cylinder(scene,.10,.28,.19,x,y+.34,z+.12,'#805237');cap.material=walnut;
  const foot=cylinder(scene,.25,.18,.08,x,y-.29,z+.12,'#ca9949');foot.material=brass;
 }
 const glow=new THREE.PointLight('#ffd395',.6,7,2);glow.position.set(0,3.1,-2.8);scene.add(glow);
 // Small glazed jars beside the bookcase; store-navigation includes their footprint.
 for(const [x,size] of [[1.34,.25],[1.84,.21]]){
  const glaze=new THREE.MeshStandardMaterial({color:'#70452e',roughness:.3,metalness:.08});materials.set('orchard-jar-'+x,glaze);
  const jar=ball(scene,x,size*.9,-3.29,size,size*1.05,size*.85,'#70452e');jar.material=glaze;
  const lid=cylinder(scene,size*.82,size*.9,.06,x,size*1.93,-3.29,'#805237');lid.material=walnut;
  cylinder(scene,size*.87,size*.87,.025,x,size*1.65,-3.29,'#d3af68');
 }
}

export function decorateCottage(THREE,{scene,box,ball,cylinder,mat,geometry,materials,textures,storybook}){
 function canvasMaterial(name,draw,{transparent=false}={}){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  draw(canvas.getContext('2d'));const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;textures.add(map);
  const material=new THREE.MeshStandardMaterial({map,transparent,roughness:1,depthWrite:!transparent});
  materials.set('cottage-'+name,material);return material;
 }
 // Cream walls with a shallow carved skirting, leaving the produce rail readable.
 box(scene,9.4,.16,.07,0,.10,-3.61,'#d0a774',false);
 box(scene,.07,.16,8.6,-4.67,.10,.62,'#d0a774',false);

 const gingham=canvasMaterial('gingham',ctx=>{
  ctx.fillStyle='#f3e8c9';ctx.fillRect(0,0,256,256);
  ctx.fillStyle='rgba(115,145,102,.32)';
  for(let n=0;n<8;n+=2){ctx.fillRect(n*32,0,32,256);ctx.fillRect(0,n*32,256,32);}
 });
 const runner=new THREE.Mesh(geometry('plane',()=>new THREE.PlaneGeometry(1,1)),gingham);
 runner.scale.set(1.98,.38,1);runner.rotation.x=-Math.PI/2;runner.position.set(0,1.281,2.12);runner.receiveShadow=true;scene.add(runner);

 // A small cream bookcase occupies the rear wall, behind the existing walking route.
 const ivory=storybook.palette.cream,oak=storybook.palette.wood,shelfZ=-3.27;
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

 // The same farm emblem welcomes shoppers above the customer book.
 storybook.wallBadge();

 for(const x of [-4.25,4.15]){
  const z=5.5;cylinder(scene,.24,.18,.35,x,.18,z,'#d4aa86');cylinder(scene,.26,.26,.06,x,.36,z,'#ebc5a2');
  for(let i=0;i<3;i++){const fx=x+(i-1)*.13,fy=.62+(i%2)*.12,fz=z+(i%2)*.10;cylinder(scene,.016,.016,fy-.35,fx,(fy+.35)/2,fz,'#8b9f6b');
   for(let j=0;j<5;j++){const a=j*Math.PI*2/5;ball(scene,fx+Math.cos(a)*.07,fy+Math.sin(a)*.07,fz,.055,.065,.03,['#f6e9b6','#e7ad94','#fff1d0'][i]);}
   ball(scene,fx,fy,fz+.03,.04,.04,.025,'#c5a057');
  }
 }
 return {book:{targets:[bookCover,bookPages,bookRibbon],anchor:new THREE.Vector3(-.45,1.53,shelfZ),pick:new THREE.Vector3(-.45,1.44,shelfZ)}};
}
