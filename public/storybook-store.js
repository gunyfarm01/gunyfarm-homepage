// Rounded joinery and woven displays share the existing shop coordinates.
export function createStorybookStore(THREE,RoundedBoxGeometry,{scene,geometry,materials,textures,requestDraw,isDisposed}){
 const keep=(name,material)=>{materials.set('storybook-'+name,material);return material;};
 const wood=keep('walnut',new THREE.MeshStandardMaterial({color:'#af7643',roughness:.84}));
 const oak=keep('honey-oak',new THREE.MeshStandardMaterial({color:'#d7ad73',roughness:.76}));
 const cream=keep('cream',new THREE.MeshStandardMaterial({color:'#f0dfbc',roughness:.9}));
 const brass=keep('brass',new THREE.MeshStandardMaterial({color:'#d4a143',roughness:.3,metalness:.62}));
 const dark=keep('dark-wood',new THREE.MeshStandardMaterial({color:'#68462e',roughness:.8}));
 const palette={wood,oak,cream,brass,dark};
 const seasonalTrim=new THREE.Group();scene.add(seasonalTrim);let trimSeason='';
 new THREE.TextureLoader().load('/assets/images/storybook-v4/walnut-grain.png',map=>{
  if(isDisposed()){map.dispose();return;}map.colorSpace=THREE.SRGBColorSpace;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=2;textures.add(map);
  for(const material of [wood,dark]){material.map=map;material.bumpMap=map;material.bumpScale=.012;material.needsUpdate=true;}
  wood.color.set('#ffffff');dark.color.set('#b19a7b');requestDraw();
 });
 const resolve=color=>{if(typeof color!=='string')return color;const key='storybook-color-'+color;if(!materials.has(key))materials.set(key,new THREE.MeshStandardMaterial({color,roughness:.8}));return materials.get(key);};
 function softBox(parent,w,h,d,x,y,z,material=wood,shadow=true,r=.055){
  const radius=Math.min(r,w*.22,h*.28,d*.22),key=['rounded',w,h,d,radius].join('-');
  const mesh=new THREE.Mesh(geometry(key,()=>new RoundedBoxGeometry(w,h,d,2,radius)),resolve(material));mesh.position.set(x,y,z);mesh.castShadow=shadow;mesh.receiveShadow=true;parent.add(mesh);return mesh;
 }
 function tube(parent,points,radius,material=wood,closed=false){
  const key='storybook-tube-'+radius+'-'+closed+'-'+points.map(p=>p.join(',')).join(';');
  const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)),closed,'centripetal');
  const mesh=new THREE.Mesh(geometry(key,()=>new THREE.TubeGeometry(curve,closed?40:20,radius,6,closed)),material);parent.add(mesh);mesh.castShadow=true;mesh.receiveShadow=true;return mesh;
 }
 function sphere(parent,x,y,z,sx,sy,sz,material){const mesh=new THREE.Mesh(geometry('storybook-sphere',()=>new THREE.SphereGeometry(1,18,12)),material);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);parent.add(mesh);return mesh;}
 function arch(w,h){const shape=new THREE.Shape(),r=Math.min(w*.48,h*.35),l=-w/2,b=-h/2,t=h/2;shape.moveTo(l,b);shape.lineTo(-l,b);shape.lineTo(-l,t-r);shape.quadraticCurveTo(-l,t,0,t);shape.quadraticCurveTo(l,t,l,t-r);shape.lineTo(l,b);return shape;}
 function archWindow(x,y,z,w,h){
  const group=new THREE.Group();group.position.set(x,y,z);scene.add(group);
  const frameShape=arch(w+.30,h+.30);frameShape.holes.push(arch(w-.04,h-.04));
  const frameGeometry=geometry('storybook-arch-'+w+'-'+h,()=>new THREE.ExtrudeGeometry(frameShape,{depth:.13,bevelEnabled:true,bevelSize:.035,bevelThickness:.03,bevelSegments:3,curveSegments:12,steps:1}));
  const frame=new THREE.Mesh(frameGeometry,wood);frame.castShadow=true;frame.receiveShadow=true;group.add(frame);
  sphere(group,0,h/2+.10,.18,.055,.055,.025,brass);
  const paneGeometry=geometry('storybook-pane-'+w+'-'+h,()=>{const g=new THREE.ShapeGeometry(arch(w,h),16),p=g.attributes.position,uv=g.attributes.uv;for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/w+.5,p.getY(i)/h+.5);return g;});
  const pane=new THREE.Mesh(paneGeometry,resolve('#bfd9c7'));pane.position.z=.015;group.add(pane);
  softBox(group,.085,h-.06,.10,0,0,.16,oak);softBox(group,w-.06,.075,.10,0,-.25,.16,oak);
  softBox(group,w+.5,.15,.44,0,-h/2-.04,.12,wood);
  for(const dx of [-w*.42,w*.42]){softBox(group,.1,.29,.24,dx,-h/2-.20,.03,wood);sphere(group,dx,-h/2-.09,.35,.035,.035,.02,brass);}
  return {pane,hills:[],aspect:w/h};
 }
 // Tile and wicker texture details are native materials, reused by all furniture.
 const weaveCanvas=document.createElement('canvas');weaveCanvas.width=weaveCanvas.height=128;const wc=weaveCanvas.getContext('2d');
 wc.fillStyle='#b68a50';wc.fillRect(0,0,128,128);
 for(let y=0;y<128;y+=8)for(let x=0;x<128;x+=16){const offset=(y/8)%2?8:0;wc.fillStyle=(x/16+y/8)%3?'#d8b476':'#cda56a';wc.fillRect(x+offset,y+1,14,5);wc.fillStyle='#ebcb92';wc.fillRect(x+offset,y+1,14,1);}
 const weaveMap=new THREE.CanvasTexture(weaveCanvas);weaveMap.colorSpace=THREE.SRGBColorSpace;weaveMap.wrapS=weaveMap.wrapT=THREE.RepeatWrapping;weaveMap.repeat.set(3,1);textures.add(weaveMap);
 const wicker=keep('wicker',new THREE.MeshStandardMaterial({map:weaveMap,bumpMap:weaveMap,bumpScale:.018,roughness:.9}));
 function basket(parent,{width=1.78,depth=1.16,y=1.28}={}){
  const ring=(scale,yy)=>Array.from({length:32},(_,i)=>{const a=i*Math.PI/16;return[Math.cos(a)*width/2*scale,yy,Math.sin(a)*depth/2*scale+.10];});
  softBox(parent,width*.86,.07,depth*.85,0,y,.10,oak,false,.03);
  const outer=new THREE.Shape();outer.absellipse(0,0,width/2,depth/2,0,Math.PI*2,false,0);
  const hole=new THREE.Path();hole.absellipse(0,0,width/2-.055,depth/2-.055,0,Math.PI*2,true,0);outer.holes.push(hole);
  const side=new THREE.Mesh(geometry('storybook-basket-'+width+'-'+depth,()=>new THREE.ExtrudeGeometry(outer,{depth:.27,bevelEnabled:false,curveSegments:20,steps:1})),wicker);side.rotation.x=-Math.PI/2;side.position.set(0,y,.10);side.castShadow=true;side.receiveShadow=true;parent.add(side);
  tube(parent,ring(1,y+.28),.036,oak,true);tube(parent,ring(.99,y+.045),.025,wood,true);
  for(const side of [-1,1])tube(parent,[[side*width*.43,y+.23,-.12],[side*width*.5,y+.47,.10],[side*width*.43,y+.23,.32]],.025,oak);
 }
 function cabinet(w,d,x,z,index){
  // Logical display zones overlap at the U's corners. Trim the physical wings
  // to meet the rear counter, so their wooden tops never occupy the same plane.
  if(index>0&&z-d/2<.35){const overlap=.35-(z-d/2);d-=overlap;z+=overlap/2;}
  const group=new THREE.Group();group.position.set(x,0,z);scene.add(group);
  softBox(group,w-.13,.72,d-.14,0,.66,0,index===3?wood:cream,true,.10);
  softBox(group,w-.03,.13,d-.03,0,.25,0,wood);
  softBox(group,w,.18,d,0,1.18,0,wood,true,.09);
  for(const zz of [-d/2+.055,d/2-.055])softBox(group,w-.10,.018,.025,0,1.277,zz,oak,false,.006);
  for(const xx of [-w/2+.055,w/2-.055])softBox(group,.025,.018,d-.10,xx,1.277,0,oak,false,.006);
  for(const xx of [-w/2+.16,w/2-.16])for(const zz of [-d/2+.16,d/2-.16]){sphere(group,xx,.17,zz,.11,.14,.11,wood);softBox(group,.17,.12,.17,xx,.10,zz,wood);}
  const sections=Math.max(1,Math.round(w/1.15)),pw=(w-.30)/sections;
  for(let i=0;i<sections;i++){
   const xx=-w/2+.15+pw*(i+.5);
   softBox(group,pw-.07,.54,.06,xx,.68,d/2-.055,wood,false,.05);
   softBox(group,pw-.17,.42,.035,xx,.68,d/2-.013,cream,false,.04);
   sphere(group,xx,.79,d/2+.025,.045,.045,.028,brass);
  }
  // Visible side panels are framed too, so the shelves look finished when rotated.
  for(const side of [-1,1]){softBox(group,.045,.54,d-.32,side*(w/2-.055),.68,0,wood,false,.02);softBox(group,.025,.41,d-.44,side*(w/2-.022),.68,0,cream,false,.01);}
 }
 function floor(){
  const colors=['#c99868','#d8aa77','#cb9e70','#ddb687'];
  const poses=colors.map(()=>[]);
  for(let row=0;row<10;row++)for(let col=0;col<9;col++)poses[(row*7+col*3)%4].push([-4.26+col*1.065,-.07,-3.64+row*1.065]);
  const tileGeometry=geometry('storybook-floor-tile',()=>new RoundedBoxGeometry(1.045,.12,1.045,2,.025));
  poses.forEach((positions,i)=>{const material=keep('tile-'+i,new THREE.MeshStandardMaterial({color:colors[i],roughness:.94})),mesh=new THREE.InstancedMesh(tileGeometry,material,positions.length),p=new THREE.Object3D();positions.forEach((v,n)=>{p.position.set(...v);p.updateMatrix();mesh.setMatrixAt(n,p.matrix);});mesh.receiveShadow=true;scene.add(mesh);});
  softBox(scene,9.66,.20,10.8,0,-.21,1.15,wood,true,.07);
  softBox(scene,9.50,.04,10.65,0,-.12,1.15,dark,false,.01);
 }
 function rug(){
  const c=document.createElement('canvas');c.width=512;c.height=256;const ctx=c.getContext('2d');ctx.fillStyle='#bd8a51';ctx.fillRect(0,0,512,256);
  ctx.fillStyle='#dfc290';ctx.fillRect(16,16,480,224);ctx.strokeStyle='#846346';ctx.lineWidth=4;ctx.strokeRect(28,28,456,200);
  for(let y=34;y<224;y+=4){ctx.strokeStyle=y%8?'#fff1ce30':'#9b764f20';ctx.beginPath();ctx.moveTo(30,y);ctx.lineTo(482,y);ctx.stroke();}
  ctx.fillStyle='#89916a';for(const x of [100,256,412]){ctx.beginPath();ctx.moveTo(x,70);ctx.lineTo(x+35,128);ctx.lineTo(x,186);ctx.lineTo(x-35,128);ctx.closePath();ctx.fill();}
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;textures.add(map);const material=keep('woven-rug',new THREE.MeshStandardMaterial({map,roughness:1}));
  const mesh=new THREE.Mesh(geometry('plane',()=>new THREE.PlaneGeometry(1,1)),material);mesh.rotation.x=-Math.PI/2;mesh.scale.set(2.7,1.2,1);mesh.position.set(0,.014,3.98);mesh.receiveShadow=true;scene.add(mesh);
 }
 function wallRails(){
  for(const y of [.69,3.54])softBox(scene,.15,.10,8.5,-4.64,y,.65,wood,false,.025);
  // Display backboards sit behind the real hanging products, with brass hooks.
  for(const z of [-2.4,.2,2.8]){
   softBox(scene,.07,.19,1.75,-4.61,3.46,z,wood,false,.025);
   for(const zz of [-.70,.70])sphere(scene,-4.555,3.46,z+zz,.025,.035,.035,brass);
  }
 }
 function wallBadge(){
  new THREE.TextureLoader().load('/assets/brand/gunyfarm-honeycomb-door-v2.png',map=>{if(isDisposed()){map.dispose();return;}map.colorSpace=THREE.SRGBColorSpace;textures.add(map);const material=keep('wall-badge',new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));const mesh=new THREE.Mesh(geometry('plane',()=>new THREE.PlaneGeometry(1,1)),material);mesh.scale.set(1.2,1.2,1);mesh.position.set(0,2.62,-3.48);scene.add(mesh);requestDraw();});
 }
 function setSeason(id){
  if(trimSeason===id)return;trimSeason=id;seasonalTrim.clear();
  const colors={spring:['#e7b4ac','#f8dfc5','#87956a'],summer:['#7b914e','#a6aa57','#627e43'],autumn:['#c77b39','#dbac50','#a85b37'],winter:['#eae5d5','#a0ad94','#738970']}[id]||['#8d9b68'];
  for(const side of [-1,1]){
   const root=side*4.28;
   tube(seasonalTrim,[[root,3.67,-3.32],[root-side*.48,3.59,-3.30],[root-side*1.05,3.45,-3.30]],.022,dark);
   for(let n=0;n<9;n++){
    const x=root-side*(n*.115),y=3.64-n*.022;
    for(const direction of [-1,1]){const leaf=sphere(seasonalTrim,x,y+direction*.10,-3.27,.11,.21,.035,resolve(colors[(n+(direction+1)/2)%colors.length]));leaf.rotation.z=direction*(.55+n*.06);}
   }
  }
  requestDraw();
 }
 return {box:softBox,archWindow,cabinet,basket,floor,rug,wallRails,wallBadge,setSeason,palette,tube,sphere};
}
