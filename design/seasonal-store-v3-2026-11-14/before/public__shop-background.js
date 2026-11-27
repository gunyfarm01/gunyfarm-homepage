// Extend the same room beyond the display area; farm scenery remains inside its windows.
export function createIndoorSurround(THREE,{scene,box,geometry,materials,textures}){
 const surround=new THREE.Group();surround.name='indoor-surround';surround.visible=false;scene.add(surround);
 box(surround,100,36,.12,40,17.8,-3.87,'#efb54d',false);
 box(surround,.12,36,100,-4.90,17.8,40,'#f2dfb0',false);
 const canvas=document.createElement('canvas');canvas.width=256;canvas.height=512;
 const ctx=canvas.getContext('2d'),colors=['#b9ccba','#c8d8c5','#b2c8b7'];
 for(let i=0;i<6;i++){
  const x=i*256/6;ctx.fillStyle=colors[i%3];ctx.fillRect(x,0,256/6,512);
  ctx.fillStyle='rgba(92,113,93,.22)';ctx.fillRect(x,0,1.3,512);
  ctx.strokeStyle='rgba(255,255,235,.16)';ctx.lineWidth=1;
  for(let n=0;n<3;n++){const gx=x+9+n*10;ctx.beginPath();ctx.moveTo(gx,0);ctx.bezierCurveTo(gx+5,150,gx-5,350,gx,512);ctx.stroke();}
 }
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
 map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(100/(6*.355),100/9.2);textures.add(map);
 const material=new THREE.MeshStandardMaterial({map,roughness:.96});materials.set('indoor-floor',material);
 const floor=new THREE.Mesh(geometry('plane',()=>new THREE.PlaneGeometry(1,1)),material);
 floor.scale.set(100,100,1);floor.rotation.x=-Math.PI/2;floor.position.set(40,-.012,40);floor.receiveShadow=true;surround.add(floor);
 return surround;
}
