// Extend the same room beyond the display area; farm scenery remains inside its windows.
export function createIndoorSurround(THREE,{scene,box,geometry,materials,textures}){
 const surround=new THREE.Group();surround.name='indoor-surround';surround.visible=false;scene.add(surround);
 box(surround,100,36,.12,40,17.8,-3.87,'#efd4b3',false);
 box(surround,.12,36,100,-4.90,17.8,40,'#f2dfc2',false);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
 const ctx=canvas.getContext('2d'),colors=['#c99868','#d8aa77','#cb9e70','#ddb687'];
 ctx.fillStyle='#80654a';ctx.fillRect(0,0,256,256);
 for(let y=0;y<4;y++)for(let x=0;x<4;x++){ctx.fillStyle=colors[(y*7+x*3)%4];ctx.fillRect(x*64+1,y*64+1,62,62);ctx.strokeStyle='#fff1cd44';ctx.strokeRect(x*64+2,y*64+2,60,60);}
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
 map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(100/4.26,100/4.26);textures.add(map);
 const material=new THREE.MeshStandardMaterial({map,roughness:.96});materials.set('indoor-floor',material);
 const floor=new THREE.Mesh(geometry('plane',()=>new THREE.PlaneGeometry(1,1)),material);
 // Keep the surround below the raised shop plinth, avoiding coplanar tile flicker.
 floor.scale.set(100,100,1);floor.rotation.x=-Math.PI/2;floor.position.set(40,-.325,40);floor.receiveShadow=true;surround.add(floor);
 return surround;
}
