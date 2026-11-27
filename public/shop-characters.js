// The authored Idle/Wave clips remain untouched. Procedural work gestures use
// parent pivots, so they do not overwrite the animation mixer's quaternion tracks.
export function mountCharacter(THREE,group,gltf,character){
 const previous=group.userData;
 group.clear();group.scale.setScalar(1);
 const upper=new THREE.Group();upper.position.y=.35;group.add(upper);
 const visual=new THREE.Group();visual.position.y=-.35;upper.add(visual);
 const model=gltf.scene,scale=character.id==='bee'?.55:.62;
 const bounds=new THREE.Box3().setFromObject(model),height=(bounds.max.y-bounds.min.y)*scale;
 let collisionRadius=0;const vertex=new THREE.Vector3();model.updateMatrixWorld(true);
 model.traverse(o=>{if(o.isMesh){const positions=o.geometry.attributes.position;for(let i=0;i<positions.count;i++){vertex.fromBufferAttribute(positions,i).applyMatrix4(o.matrixWorld);collisionRadius=Math.max(collisionRadius,Math.hypot(vertex.x,vertex.z)*scale);}}});
 model.scale.setScalar(scale);model.position.y=-bounds.min.y*scale+.015;visual.add(model);
 const root=model.children[0];
 const node=suffix=>root.getObjectByName(character.model+'_•_'+suffix);
 const arms=['wave_control','guide_control'].map(suffix=>{
  const part=node(suffix),pivot=new THREE.Group();root.add(pivot);
  if(part){pivot.position.copy(part.position);root.remove(part);part.position.set(0,0,0);pivot.add(part);}
  return pivot;
 });
 const legs=['','001'].map(suffix=>{
  const pivot=new THREE.Group();root.add(pivot);
  const leg=node('leg'+suffix),foot=node((character.id==='bee'?'boot':'foot')+suffix);
  if(leg){pivot.position.set(leg.position.x,.72,leg.position.z);for(const part of [leg,foot])if(part){root.remove(part);part.position.sub(pivot.position);pivot.add(part);}}
  return pivot;
 });
 const headAnchor=new THREE.Object3D();headAnchor.position.set(0,bounds.max.y+.12,0);root.add(headAnchor);
 const broom=previous.broom,cloth=previous.cloth;
 group.add(broom);arms[1].add(cloth);cloth.position.set(.24,-.29,.25);
 // The legacy relief shift uses the same mascot, with a small blue work badge.
 const badge=previous.substitute[0];upper.add(badge);badge.scale.set(.18,.16,.04);badge.position.set(.25,.28,.48);badge.visible=false;
 group.userData={...previous,upper,arms,legs,headAnchor,substitute:[badge],character,modelLoaded:true,height,collisionRadius:collisionRadius+.065};
 model.traverse(object=>{if(object.isMesh){object.castShadow=false;object.receiveShadow=false;object.frustumCulled=true;}});
 const mixer=new THREE.AnimationMixer(model);
 const idle=mixer.clipAction(gltf.animations.find(clip=>clip.name==='Idle'));
 const wave=mixer.clipAction(gltf.animations.find(clip=>clip.name==='Wave'));
 idle.play();let active=idle;
 const wings=character.id==='bee'?[-1,1].map(side=>root.getObjectByName('Bee_•_wing_control_'+side)).filter(Boolean):[];
 const wingBase=wings.map(wing=>wing.rotation.clone());let flightTime=0;
 const controller={
  update(seconds,waving,flying=false){
   const next=waving?wave:idle;
   if(next!==active){active.fadeOut(.25);next.reset().fadeIn(.25).play();active=next;}
   mixer.update(seconds);
   flightTime+=seconds;wings.forEach((wing,i)=>{wing.rotation.copy(wingBase[i]);if(flying)wing.rotation.z+=Math.sin(flightTime*38)*(i?1:-1)*.24;});
   group.userData.clip=active.getClip().name;
   group.userData.clipTime=active.time;
  },
  dispose(){mixer.stopAllAction();mixer.uncacheRoot(model);disposeModel(model);}
 };
 group.userData.characterController=controller;
 controller.update(0,false);
 return controller;
}

export function disposeModel(model){
 const geometries=new Set(),materials=new Set(),textures=new Set();
 model.traverse(object=>{if(object.geometry)geometries.add(object.geometry);for(const material of Array.isArray(object.material)?object.material:object.material?[object.material]:[]){materials.add(material);for(const value of Object.values(material))if(value?.isTexture)textures.add(value);}});
 geometries.forEach(item=>item.dispose());materials.forEach(item=>item.dispose());textures.forEach(item=>item.dispose());
}
