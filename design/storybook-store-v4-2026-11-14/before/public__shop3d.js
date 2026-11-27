import {storeSlots,storeCounters} from '/assets/store-layout.js';
import {wallModel} from '/assets/placement.js';
import {mountHangingProduce} from '/assets/hanging-produce.js';
import {paintedWood,cottagePlaster,decorateCottage,decorateOrchardRoom} from '/assets/shop-interior.js';
import {createIndoorSurround} from '/assets/shop-background.js';
import {seasonForMonth} from '/assets/farm-seasons.js';
import {createCharacterNews} from '/assets/character-news.js';
import {characterSettings,characterSize} from '/assets/character-settings.js';
import {mountCharacter,disposeModel} from '/assets/shop-characters.js';
import {eventAt} from '/assets/npc-timetable.js';
import {compactStore,storeFitRadius,storeView,storeZoom,panStore} from '/assets/shop-camera.js';
import {floorTeam,aislePoint,productGuideTarget} from '/assets/store-guide.js';
import {placeProductBubble} from '/assets/product-bubble.js';
import {createStoreCart,productCartControls} from '/assets/store-cart.js';
import {createCheckoutCounter,beeHome,beeWorkTarget} from '/assets/checkout-counter.js';
import {StoreTraffic,storeObstacles} from '/assets/store-navigation.js';
import {CharacterDialogue} from '/assets/character-dialogue.js';
import {createFloorElevator,FLOOR_EFFECT_KEY,floorEffectsEnabled} from '/assets/floor-elevator.js';
// Three.js is loaded only when the customer chooses/enters 3D mode.
// NPC motion capped at 20fps, suspended outside the visible 3D view.
const $=s=>document.querySelector(s);
const host=$('#three-experience'),canvas=$('#farm-canvas'),list=$('#stall-list');
if(host&&canvas&&list){
 let characters=characterSettings(list.querySelector('.scene-data')?.dataset.characters),disposed=false;
 const characterNews=createCharacterNews(characters,JSON.parse(list.querySelector('.scene-data')?.dataset.insights||'{}'),()=>requestDraw());
 let timetable=JSON.parse(list.querySelector('.scene-data')?.dataset.events||'[]'),clockOffset=Number(list.querySelector('.scene-data')?.dataset.serverNow||Date.now())-Date.now();
 async function refreshTimetable(){if(document.hidden)return;try{const r=await fetch('/scene-events',{cache:'no-store'});if(r.ok){const data=await r.json();timetable=data.events;clockOffset=data.now-Date.now();if(data.characters)characters=characterSettings(data.characters);const dataNode=list.querySelector('.scene-data');if(dataNode&&data.promotions)dataNode.dataset.promotions=JSON.stringify(data.promotions);applyCharacterSettings();await characterNews.refresh();requestDraw();}}catch{}}
 let timetableTimer=setInterval(refreshTimetable,60000);

 let THREE,renderer,scene,camera,productsGroup,frame=0,mode='list',desiredMode='3d',page=0,selected=null,loading=false,failed=false;
 let hovered=null,backgroundPhoto=null,indoorSurround=null;const windowViews=[];let npcOccluders=[];
 let seasonLoad=0,loadedSeason='',requestedSeason='';
 let products=[],targets=[],pins=[],yaw=.16,pitch=.28,radius=10.6,visible=true;
 const maxPerPage=11,materials=new Map(),geometries=new Map(),textures=new Set(),activePointers=new Map();
 let focus={x:0,y:1,z:-.4},compactCamera=null,landscapeCamera=null,pinchDistance=0;
 let floorSign=null,backWall=null,lastExploreAt=0,activeGuide=-1;
 let checkoutCounter=null,customerBook=null,cartCount=0,lastCartAt=0;
 const cart=createStoreCart(state=>{if(cartCount!==state.count)lastCartAt=performance.now();cartCount=state.count;checkoutCounter?.update(cartCount);host.dataset.basketCount=String(cartCount);host.dataset.crateCount=String(Math.min(3,cartCount));requestDraw();});
 let greeted=false,greeting=false,greetingTimer=0;try{greeted=sessionStorage.getItem('farm-greeted')==='1';}catch{}
 let selectionVersion=0,speech=null,speechTimers=[],returnFocus=null;
 let animationTimer=0,paused=false,elapsed=0,lastTick=0;const farmers=[];
 const traffic=new StoreTraffic(),conversation=new CharacterDialogue();
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const canMove=()=>!paused;
 function updateMotionControl(){const moving=canMove(),button=$('#npc-pause');button.textContent=moving?'친구\n멈춤':'친구\n재생';button.setAttribute('aria-label',moving?'캐릭터 움직임 멈추기':'캐릭터 움직임 켜기');button.setAttribute('aria-pressed',String(moving));button.title=moving?(motion.matches?'느린 자동 정리 중':'자동 정리 중'):paused?'사용자가 움직임을 멈췄습니다':motion.matches?'동작 줄이기 설정으로 정지 중입니다. 버튼을 누르면 이 페이지에서 움직입니다.':'움직임 정지';host.dataset.motionState=moving?'running':paused?'paused':'reduced-motion';const label=$('#npc-motion-status');if(label)label.textContent=moving?(motion.matches?'친구들이 천천히 정리하고 있어요.':'친구들이 판매대를 정리하고 있어요.'):paused?'캐릭터 움직임을 일시정지했어요.':'동작 줄이기 설정으로 정지 중이에요. 원하면 움직임을 켜주세요.';}
 updateMotionControl();
 const status=$('#scene-status'),stage=$('#scene-stage');
 const arrivalDialog=$('#farm-arrival');
 let fitRadius=25,arrivalTimer=0,arrivalMotion=null,arrivalReady=false,arrivalRequested=false,arrivalPreview=false;
 function finishArrival(){
  clearTimeout(arrivalTimer);arrivalTimer=0;arrivalMotion=null;arrivalRequested=false;arrivalReady=false;
  if(arrivalDialog?.open)arrivalDialog.close();arrivalDialog?.classList.remove('is-entering');stage.classList.remove('is-arriving');
  if(renderer&&mode==='3d'){reset();saveLocation(false);greeted=false;startGreeting();canvas.focus({preventScroll:true});}else $('#mode-list').focus({preventScroll:true});
 }
 function beginArrival(){
  if(!arrivalDialog?.open||arrivalDialog.classList.contains('is-entering'))return;
  if(loading&&!arrivalReady){arrivalRequested=true;$('#arrival-status').textContent='매장을 준비하고 있어요…';return;}
  clearTimeout(arrivalTimer);
  if(failed||!renderer||mode!=='3d'){finishArrival();return;}
  const gentle=motion.matches&&!arrivalPreview;
  $('#arrival-enter').disabled=true;$('#arrival-skip').focus({preventScroll:true});
  arrivalDialog.dataset.motion=gentle?'gentle':'full';
  arrivalDialog.classList.add('is-entering');
  if(!gentle)arrivalMotion={start:performance.now(),duration:3200};
  arrivalTimer=setTimeout(finishArrival,gentle?900:3250);requestDraw();
 }
 function readyArrival(){
  if(!arrivalDialog?.open)return;
  arrivalReady=true;$('#arrival-status').textContent='문 너머, 작은 농장 세상으로.';
  if(arrivalRequested)beginArrival();else{clearTimeout(arrivalTimer);arrivalTimer=setTimeout(beginArrival,1800);}
 }
 function showArrival(preview=false){
  if(!arrivalDialog?.showModal)return;
  document.querySelectorAll('.farm-dialog[open]').forEach(dialog=>dialog.close());
  clearTimeout(arrivalTimer);arrivalMotion=null;arrivalReady=false;arrivalRequested=false;arrivalPreview=preview;
  arrivalDialog.classList.remove('is-entering');$('#arrival-enter').disabled=false;stage.classList.add('is-arriving');
  endGreeting();selectProduct(null);arrivalDialog.showModal();$('#arrival-enter').focus({preventScroll:true});
  if(failed){$('#arrival-status').textContent='상품목록으로 장터에 입장합니다.';arrivalTimer=setTimeout(finishArrival,1800);}
  else if(renderer&&mode==='3d')readyArrival();else{$('#arrival-status').textContent='농장 장터를 준비하고 있어요…';enter3D();}
 }
 $('#arrival-enter')?.addEventListener('click',()=>{arrivalPreview=true;beginArrival();});
 $('#arrival-skip')?.addEventListener('click',finishArrival);
 arrivalDialog?.addEventListener('cancel',event=>{event.preventDefault();finishArrival();});
 const replay=$('#replay-arrival');if(replay){replay.hidden=false;replay.addEventListener('click',()=>showArrival(true));}
 document.querySelectorAll('[data-replay-arrival]').forEach(button=>button.addEventListener('click',()=>showArrival(true)));
 const money=n=>Number(n).toLocaleString('ko-KR')+'원';
 const readProducts=()=>JSON.parse(list.querySelector('.scene-data')?.dataset.products||'[]');
 const persist=value=>{try{sessionStorage.setItem('farm-view',value);}catch{}};
 const saved=()=>{try{return sessionStorage.getItem('farm-view');}catch{return null;}};
 function requestDraw(){if(renderer&&mode==='3d'&&visible&&!document.hidden&&!frame)frame=requestAnimationFrame(draw);}
 function mat(color){if(!materials.has(color))materials.set(color,new THREE.MeshStandardMaterial({color,roughness:.88,metalness:0}));return materials.get(color);}
 function geometry(key,build){if(!geometries.has(key))geometries.set(key,build());return geometries.get(key);}
 function box(parent,w,h,d,x,y,z,color,shadow=true){
  const mesh=new THREE.Mesh(geometry('box',()=>new THREE.BoxGeometry(1,1,1)),mat(color));mesh.scale.set(w,h,d);mesh.position.set(x,y,z);mesh.castShadow=shadow;mesh.receiveShadow=true;parent.add(mesh);return mesh;
 }
 function ball(parent,x,y,z,sx,sy,sz,color){
  const mesh=new THREE.Mesh(geometry('sphere',()=>new THREE.SphereGeometry(1,16,10)),mat(color));mesh.scale.set(sx,sy,sz);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
 }
 function cylinder(parent,r1,r2,h,x,y,z,color){
  const key='cylinder-'+r1+'-'+r2+'-'+h;
  const mesh=new THREE.Mesh(geometry(key,()=>new THREE.CylinderGeometry(r1,r2,h,12)),mat(color));mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
 }
 function textBoard(parent,text,subtitle,w,h,x,y,z){
  const c=document.createElement('canvas');c.width=512;c.height=256;paintBoard(c,text,subtitle);
  const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;textures.add(texture);
  const material=new THREE.MeshStandardMaterial({map:texture,roughness:1});const mesh=new THREE.Mesh(geometry('plane',()=>new THREE.PlaneGeometry(1,1)),material);
  mesh.scale.set(w,h,1);mesh.position.set(x,y,z);mesh.userData.ownMaterial=true;parent.add(mesh);return mesh;
 }
 function paintBoard(c,text,subtitle){const ctx=c.getContext('2d');
  ctx.fillStyle='#f8e8bf';ctx.fillRect(0,0,512,256);ctx.strokeStyle='#8d693b';ctx.lineWidth=16;ctx.strokeRect(8,8,496,240);
  ctx.fillStyle='#2d4c32';ctx.textAlign='center';ctx.font='bold 49px "Malgun Gothic",sans-serif';ctx.fillText(text,256,112,455);
  ctx.fillStyle='#604e33';ctx.font='28px "Malgun Gothic",sans-serif';ctx.fillText(subtitle,256,176,455);
 }
 function plant(parent,x,z,size=1){
  cylinder(parent,.27*size,.20*size,.40*size,x,.2*size,z,'#bb805b');
  for(let i=0;i<5;i++){const a=i*1.25;const leaf=ball(parent,x+Math.cos(a)*.16*size,.6*size,z+Math.sin(a)*.16*size,.13*size,.38*size,.08*size,['#59764a','#718a50'][i%2]);leaf.rotation.z=Math.cos(a)*.45;leaf.rotation.x=Math.sin(a)*.45;}
 }
 function cottageDetails(){
  customerBook=decorateCottage(THREE,{scene,box,ball,cylinder,mat,geometry,materials,textures}).book;
  decorateOrchardRoom(THREE,{scene,box,ball,cylinder,mat,geometry,materials,textures});
 }
 function windowFrame(x,y,z,width,height){
  const pane=box(scene,width,height,.08,x,y,z,'#b9d8d3',false);
  // Simple distant green hills outside the window, with visible mullions.
  const hill1=ball(scene,x-.35,y-height*.26,z+.07,width*.45,height*.20,.03,'#93b77a');
  const hill2=ball(scene,x+.38,y-height*.28,z+.10,width*.43,height*.16,.03,'#adc48b');windowViews.push({pane,hills:[hill1,hill2],aspect:width/height});
  const wood=paintedWood(THREE,materials,textures,'#805237');
  const lintel=box(scene,width+.18,.12,.20,x,y+height/2,z+.10,'#805237');lintel.material=wood;
  const sill=box(scene,width+.26,.15,.32,x,y-height/2,z+.15,'#805237');sill.material=wood;
  for(const offset of [-width/2,0,width/2]){const bar=box(scene,.10,height,.19,x+offset,y,z+.13,'#805237');bar.material=wood;}
  const mullion=box(scene,width,.08,.19,x,y,z+.14,'#805237');mullion.material=wood;
 }
 function applyRoomBackground(){
  if(!scene)return;
  const indoors=stage.dataset.background==='window';
  if(indoorSurround)indoorSurround.visible=indoors;
  scene.background=indoors?new THREE.Color('#f2dfb0'):(backgroundPhoto||new THREE.Color('#b9d8e6'));
  requestDraw();
 }
 function loadSeasonBackground(){
  if(!THREE||!scene||disposed)return;
  const season=seasonForMonth(Number(document.documentElement.dataset.seasonMonth)||1);
  if(loadedSeason===season.id){if(requestedSeason){seasonLoad++;requestedSeason='';}return;}
  if(requestedSeason===season.id)return;
  const ticket=++seasonLoad;requestedSeason=season.id;host.dataset.environment='loading';
  new THREE.TextureLoader().load(season.farmImage,texture=>{
   if(disposed||ticket!==seasonLoad){texture.dispose();return;}
   texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=1;texture.generateMipmaps=true;
   const old=backgroundPhoto;textures.add(texture);backgroundPhoto=texture;
   windowViews.forEach((v,i)=>{
    const previous=materials.get('window-photo-'+i);if(previous){if(previous.map){textures.delete(previous.map);previous.map.dispose();}previous.dispose();}
    const map=texture.clone();map.repeat.set(v.aspect/(texture.image.width/texture.image.height),1);map.offset.set(i===0?0:1-map.repeat.x,0);map.needsUpdate=true;textures.add(map);
    const material=new THREE.MeshBasicMaterial({map,toneMapped:false});materials.set('window-photo-'+i,material);v.pane.material=material;v.hills.forEach(o=>o.visible=false);
   });
   if(old){textures.delete(old);old.dispose();}
   loadedSeason=season.id;requestedSeason='';host.dataset.environment='photo';host.dataset.season=season.id;applyRoomBackground();
  },undefined,()=>{if(ticket===seasonLoad){requestedSeason='';host.dataset.environment=backgroundPhoto?'photo':'fallback';requestDraw();}});
 }
 function createRoom(){
  scene=new THREE.Scene();scene.background=new THREE.Color('#b9d8e6');
  camera=new THREE.PerspectiveCamera(28,1,.1,200);
  const hemi=new THREE.HemisphereLight('#fff7e6','#b0ac91',1.8);scene.add(hemi);
  const roomFill=new THREE.DirectionalLight('#fff2dc',.75);roomFill.position.set(6,5,3);scene.add(roomFill);
  const sun=new THREE.DirectionalLight('#fff0d5',1.8);sun.position.set(-3.5,8,5);sun.castShadow=true;sun.shadow.mapSize.set(512,512);sun.shadow.camera.left=-6;sun.shadow.camera.right=6;sun.shadow.camera.top=6;sun.shadow.camera.bottom=-5;sun.shadow.normalBias=.035;sun.shadow.bias=-.0002;scene.add(sun);
  // Shared geometry and instanced floor boards keep draw calls bounded.
  const colors=['#c99b68','#d7ad7a','#bf8e5e'];
  colors.forEach((color,index)=>{
   const board=new THREE.InstancedMesh(geometry('box',()=>new THREE.BoxGeometry(1,1,1)),paintedWood(THREE,materials,textures,color),9);
   const dummy=new THREE.Object3D();
   for(let i=0;i<9;i++){dummy.scale.set(.34,.12,10.3);dummy.position.set(-4.65+(i*3+index)*.355,-.07,.95);dummy.updateMatrix();board.setMatrixAt(i,dummy.matrix);}
   board.receiveShadow=true;scene.add(board);
  });
  backWall=box(scene,9.6,3.8,.16,0,1.85,-3.75,'#efd4b3',false);backWall.material=cottagePlaster(THREE,materials,textures,'#efd4b3');
  // Standing left wall reaches the floor front edge at z=5.
  const sideWall=box(scene,.15,3.8,8.9,-4.78,1.85,.55,'#f2dfc2',false);sideWall.material=cottagePlaster(THREE,materials,textures,'#f2dfc2');
  // Camera-facing right perimeter is fully open: no leftover low curb.
  for(const x of [-4.63,4.63]){
   for(const z of (x>0?[-3.58]:[-3.58,4.89])){const beam=box(scene,.22,3.75,.22,x,1.83,z,'#805237');beam.material=paintedWood(THREE,materials,textures,'#805237');}
   if(x<0){const beam=box(scene,.24,.22,8.69,x,3.62,.655,'#805237');beam.material=paintedWood(THREE,materials,textures,'#805237');}
  }
  for(const z of [-3.56]){const beam=box(scene,9.5,.22,.20,0,3.62,z,'#805237');beam.material=paintedWood(THREE,materials,textures,'#805237');}
  box(scene,9.5,.14,.17,0,.24,-3.58,'#805237');
  windowFrame(-2.65,2.3,-3.62,2.5,1.8);windowFrame(2.65,2.3,-3.62,2.5,1.8);
  // A framed harvest illustration is installed by decorateCottage().

  // Connected U: rear counter and two forward wings, open towards the shopper.
  const counter=(w,d,x,z,index)=>{
   const top=box(scene,w,.18,d,x,1.18,z,'#b58651');top.material=paintedWood(THREE,materials,textures,'#b58651');
   if(index===3){
    box(scene,w-.08,.90,.08,x,.64,z-d/2+.06,'#eae0c8');
    for(const offset of [-w/2+.07,0,w/2-.07])box(scene,.08,.90,d-.10,x+offset,.64,z,'#efe7d4');
    for(const y of [.25,.65])box(scene,w-.10,.08,d-.10,x,y,z,'#e7dcc3');
    for(let i=0;i<4;i++){const height=.22+(i%2)*.07;box(scene,.10,height,.28,x-.80+i*.12,.30+height/2,z+d/2-.23,['#c69b77','#9fb7ac','#dfc88f','#b3b5c6'][i],false);}
    box(scene,.56,.08,.34,x+.45,.75,z+d/2-.26,'#ceb291',false);box(scene,.50,.05,.30,x+.45,.82,z+d/2-.26,'#b8c5ab',false);
   }else{
    const body=box(scene,w-.08,.9,d-.08,x,.64,z,'#efddbd');body.material=paintedWood(THREE,materials,textures,'#efddbd');
    box(scene,w-.14,.055,.045,x,1.02,z+d/2-.015,'#f8efd9',false);box(scene,w-.14,.055,.045,x,.37,z+d/2-.015,'#f8efd9',false);
    for(let i=0;i<Math.max(2,Math.floor(w/.45));i++)box(scene,.025,.57,.025,x-w/2+.25+i*.45,.70,z+d/2-.005,'#d4c8ae',false);
   }
   box(scene,w,.10,d,x,.20,z,'#b89870');
  };
  storeCounters.forEach((c,index)=>counter(c.width,c.depth,c.x,c.z,index));cottageDetails();
  checkoutCounter=createCheckoutCounter(THREE,{scene,box,textBoard,materials});checkoutCounter.update(cartCount);
  checkoutCounter.group.children.filter(o=>o.isMesh&&o.userData.productId==='cart').slice(0,3).forEach((part,i)=>{part.material=paintedWood(THREE,materials,textures,i===1?'#b58651':'#805237');});
  floorSign=textBoard(scene,'1F','GUNY FARM',1.1,.43,0,3.3,-3.48);materials.set('floor-sign',floorSign.material);
  plant(scene,4.10,-2.86,.72);
  for(let i=0;i<4;i++){
   const g=new THREE.Group();scene.add(g);farmers.push(g);
   cylinder(g,.23,.3,.65,0,.86,0,i?'#a66e45':'#527959');
   ball(g,0,1.42,0,.23,.27,.23,'#e8b88c');
   cylinder(g,.38,.38,.06,0,1.65,0,'#d5b575');cylinder(g,.23,.25,.18,0,1.74,0,'#c7a465');
   for(const x of [-.09,.09])ball(g,x,1.47,.215,.025,.03,.02,'#374634');
   g.userData.legs=[];for(const x of [-.12,.12])g.userData.legs.push(box(g,.16,.48,.19,x,.29,0,'#4a584b'));
   g.userData.arms=[];for(const x of [-.32,.32]){const arm=new THREE.Group();arm.position.set(x,1.12,0);g.add(arm);box(arm,.14,.5,.17,0,-.22,0,'#e8b88c');ball(arm,0,-.49,0,.085,.09,.09,'#e8b88c');g.userData.arms.push(arm);}
   const upper=new THREE.Group();upper.position.y=.65;for(const part of [...g.children])if(!g.userData.legs.includes(part)){g.remove(part);part.position.y-=.65;upper.add(part);}g.add(upper);g.userData.upper=upper;const headAnchor=new THREE.Object3D();headAnchor.position.set(0,1.25,0);upper.add(headAnchor);g.userData.headAnchor=headAnchor;g.userData.workTime=0;g.userData.character=characters[i];
   const broom=new THREE.Group();cylinder(broom,.025,.025,1.05,0,.62,0,'#9e7845');box(broom,.32,.13,.12,0,.09,0,'#c9ad64',false);broom.position.set(.43,0,.2);g.add(broom);g.userData.broom=broom;broom.visible=false;
   const cloth=box(g.userData.arms[1],.2,.18,.07,0,-.58,.03,'#b9dce5',false);cloth.visible=false;g.userData.cloth=cloth;
   const apron=box(upper,.43,.43,.08,0,.2,.31,'#427da5',false),cap=cylinder(upper,.26,.26,.12,0,1.1,0,'#427da5');apron.visible=cap.visible=false;g.userData.substitute=[apron,cap];

   g.scale.setScalar(1.08);g.position.set(i?1.5:-1.5,0,-2.55);g.traverse(o=>{o.castShadow=false;});
  }
  applyCharacterSettings();loadCharacters();
  // Rear-edge linen lamp is decorative; the floor and produce keep their soft daylight.
  productsGroup=new THREE.Group();scene.add(productsGroup);
  npcOccluders=scene.children.filter(o=>o.isMesh);
  indoorSurround=createIndoorSurround(THREE,{scene,box,geometry,materials,textures});applyRoomBackground();
  loadSeasonBackground();

 }
 function applyCharacterSettings(){
  characterNews.settings(characters);
  farmers.forEach((group,index)=>{const character=characters[index];group.userData.character=character;group.scale.setScalar(characterSize[character.size]*(group.userData.modelLoaded?1:1.08));group.visible=character.enabled;});
 }
 async function loadCharacters(){
  host.dataset.characters='loading';
  try{
   const {GLTFLoader}=await import('/assets/vendor/three/loaders/GLTFLoader.js');
   const loader=new GLTFLoader();
   await Promise.all(farmers.map(async(group,index)=>{
    try{
     const gltf=await loader.loadAsync('/assets/models/characters/v1/GunyFarm_'+characters[index].model+'.glb');
     if(disposed){disposeModel(gltf.scene);return;}
     mountCharacter(THREE,group,gltf,characters[index]);applyCharacterSettings();requestDraw();
    }catch(error){group.userData.modelLoaded=false;console.warn('캐릭터를 불러오지 못해 기본 모습으로 표시합니다:',characters[index].id,error);}
   }));
   if(disposed)return;
   host.dataset.characters=farmers.every(group=>group.userData.modelLoaded)?'ready':'fallback';requestDraw();
  }catch(error){host.dataset.characters='fallback';console.warn('캐릭터 로더를 불러오지 못했습니다.',error);}
 }
 function clearProducts(){
  for(const child of [...productsGroup.children]){
   child.traverse(o=>{if(o.isMesh&&o.userData.ownMaterial){if(o.material.map){textures.delete(o.material.map);o.material.map.dispose();}o.material.dispose();}});
   productsGroup.remove(child);
  }
  targets=[];pins=[];$('#scene-pins').replaceChildren();
 }
 function produce(group,p){
  const type=p.model||'apple',apple=type==='apple',pear=type==='pear',potato=type==='sweet_potato'||type==='potato';

  if(['plum','peach','sinbi_peach','nectarine','blueberry'].includes(type)){
   if(type==='blueberry'){
    for(let layer=0;layer<2;layer++)for(let i=0;i<(layer?6:12);i++){
     const x=(i%(layer?3:4)-(layer?1:1.5))*.22,z=(Math.floor(i/(layer?3:4))-1)*.22+.12,y=1.46+layer*.18;
     ball(group,x,y,z,.13,.12,.13,i%2?'#52648c':'#3d4d78');
     for(let j=0;j<5;j++){const a=j*Math.PI*2/5;const tip=ball(group,x+Math.cos(a)*.038,y+.105,z+Math.sin(a)*.038,.018,.025,.018,'#293651');tip.rotation.z=Math.sin(a)*.35;}
    }
   }else for(let i=0;i<6;i++){
    const x=(i%3-1)*.38,z=(Math.floor(i/3)-.5)*.4+.12,y=1.61;
    if(type==='peach'){
     ball(group,x-.075,y,z,.17,.22,.215,'#efb29c');ball(group,x+.075,y,z,.17,.22,.215,'#df9290');
    }else{
     const skin=type==='plum'?'#85364e':type==='sinbi_peach'?'#c6504c':'#e9a34f';
     const fruit=ball(group,x,y,z,.225,type==='plum'?.205:.22,.215,skin);
     if(type!=='plum'){const blush=ball(group,x+.075,y+.02,z+.035,.16,.19,.19,type==='sinbi_peach'?'#df9f72':'#b94139');blush.rotation.z=-.3;}
    }
    cylinder(group,.015,.02,.07,x,1.85,z,'#6c583a');
   }return;
  }
  if(['cucumber','eggplant','carrot','sweet_potato'].includes(type)){
   for(let layer=0;layer<3;layer++)for(let n=0;n<3-layer;n++){
    const z=(n-(2-layer)/2)*.27+.10,y=1.48+layer*.215;
    if(type==='carrot'){const root=cylinder(group,.115,.012,.90,0,y,z,'#dd7d2f');root.rotation.z=Math.PI/2;for(const dz of [-.035,.035]){const leaf=ball(group,-.49,y+.015,z+dz,.12,.025,.035,'#567b3e');leaf.rotation.y=dz*4;}}
    else if(type==='eggplant'){ball(group,.02,y,z,.46,.12,.12,'#50325f');const cap=cylinder(group,.125,.10,.14,-.40,y,z,'#617345');cap.rotation.z=Math.PI/2;const stem=cylinder(group,.027,.035,.12,-.51,y+.015,z,'#53663b');stem.rotation.z=Math.PI/2;}
    else if(type==='cucumber'){ball(group,0,y,z,.52,.095,.10,'#4d7a3c');const stem=cylinder(group,.023,.03,.10,-.53,y,z,'#70834a');stem.rotation.z=Math.PI/2;for(const dx of [-.25,0,.25])ball(group,dx,y+.082,z,.025,.017,.025,'#91a663');}
    else ball(group,0,y,z,.46,.12,.12,'#955c6a');
   }return;
  }
  if(['jar','grapes','leafy'].includes(type)){for(let i=0;i<3;i++){const x=(i-1)*.43,z=i%2?.22:0;if(type==='jar'){cylinder(group,.19,.19,.52,x,1.64,z,'#b9d8c8');cylinder(group,.195,.195,.3,x,1.6,z,'#c88b35');cylinder(group,.21,.21,.09,x,1.94,z,'#7a5634');box(group,.27,.21,.025,x,1.69,z+.19,'#fff0c9');}else if(type==='grapes'){for(let j=0;j<7;j++)ball(group,x+(j%3-1)*.1,1.82-Math.floor(j/3)*.14,z+(j%2)*.08,.12,.13,.12,'#553663');cylinder(group,.02,.02,.13,x,1.95,z,'#527442');}else{for(let j=0;j<4;j++){const leaf=ball(group,x+Math.cos(j*1.6)*.09,1.65,z+Math.sin(j*1.6)*.09,.13,.33,.09,j%2?'#75a856':'#3d7946');leaf.rotation.z=(j-1.5)*.22;}}}return;}
  const color=apple?'#bb4e3d':pear?'#c9a05b':type==='citrus'?'#ef982f':type==='potato'?'#b89964':potato?'#aa7478':'#88a368';
  for(let i=0;i<6;i++){
   const x=(i%3-1)*.34,z=(Math.floor(i/3)-.5)*.34;
   if(pear){
    ball(group,x,1.59,z+.12,.235,.215,.235,color);
   }else{
    const mesh=ball(group,x,1.59,z+.12,potato?.28:.22,potato?.13:type==='citrus'?.18:.20,potato?.14:.22,color);
    if(potato)mesh.rotation.y=.45;
   }
   if(!potato){
    cylinder(group,.018,.022,.12,x,1.82,z+.12,'#6d5833');
    const leaf=ball(group,x+.09,1.84,z+.12,.13,.025,.055,'#537744');leaf.rotation.z=.24;
   }
  }
 }
 function outlineMaterial(chosen){const key=chosen?'outline-selected':'outline-hover';if(!materials.has(key))materials.set(key,new THREE.MeshBasicMaterial({color:chosen?'#ec9a16':'#167eae',side:THREE.BackSide,depthWrite:false}));return materials.get(key);}
 function updateOutlines(){productsGroup?.children.forEach(g=>{const outline=g.children.find(o=>o.userData.productOutline);if(!outline)return;const chosen=g.userData.productId===selected;outline.visible=chosen||g.userData.productId===hovered;if(outline.visible)outline.children.forEach(o=>o.material=outlineMaterial(chosen));});host.dataset.hovered=hovered||'';canvas.style.cursor=hovered?'pointer':'';requestDraw();}
 function setHover(id){if(hovered===id)return;hovered=id;updateOutlines();}
 const isWall=wallModel;
 const groupPages=(items=products)=>[...new Set(items.map(p=>p.display_page))].sort((a,b)=>a-b);
 const pageCount=(items=products)=>Math.max(1,groupPages(items).length);
 const currentFloor=()=>groupPages()[page]||1;
 function updateFloorGuide(index,residents=floorTeam(characters,currentFloor(),groupPages()).residents){
  const guide=characters[index],picture=$('#floor-guide-image');
  if(picture.dataset.guide!==(guide?.id||'')){picture.dataset.guide=guide?.id||'';picture.hidden=!guide;if(guide)picture.src='/assets/models/characters/v1/'+guide.id+'.webp';}
  $('#floor-guide-name').textContent=guide?guide.name+(residents.length>1?' 외 '+(residents.length-1)+'명':''):'자유롭게 구경해요';
  $('#floor-guide-name').title=residents.map(i=>characters[i].name).join(' · ');
  const bubbleGuide=$('.product-bubble-guide');if(bubbleGuide){bubbleGuide.querySelector('span').textContent=currentFloor()+'층 · '+(guide?.name||'상품')+'의 안내';const avatar=bubbleGuide.querySelector('img');if(avatar){avatar.hidden=!guide;if(guide)avatar.src='/assets/models/characters/v1/'+guide.id+'.webp';}}
 }
 function updateFloors(){
  const floor=currentFloor(),picker=$('#store-floor');picker.replaceChildren();
  for(const value of groupPages().length?groupPages():[1]){const option=document.createElement('option');option.value=String(value);option.textContent=value+'층 · '+products.filter(p=>p.display_page===value).length+'개';picker.append(option);}
  picker.value=String(floor);picker.disabled=elevator.busy||pageCount()<=1;
  $('#scene-prev').disabled=elevator.busy||page===0;$('#scene-next').disabled=elevator.busy||page+1>=pageCount();
  host.dataset.floor=String(floor);stage.dataset.floor=String(floor);activeGuide=floorTeam(characters,floor,groupPages()).guide;updateFloorGuide(activeGuide);
  paintBoard(floorSign.material.map.image,floor+'F','GUNY FARM');floorSign.material.map.needsUpdate=true;
  backWall.material=cottagePlaster(THREE,materials,textures,['#efd4b3','#e7d6b8','#e8cdbb'][(floor-1)%3]);
 }
 const elevatorOverlay=$('#floor-transition'),effectToggle=$('#floor-effect-toggle');let floorFocus=null;
 let savedFloorEffect=null;try{savedFloorEffect=localStorage.getItem(FLOOR_EFFECT_KEY);}catch{}
 let floorEffectOn=floorEffectsEnabled(savedFloorEffect,motion.matches);
 const elevator=createFloorElevator({
  onBusy(busy){
   stage.classList.toggle('is-changing-floor',busy);host.inert=busy;host.setAttribute('aria-busy',String(busy));
   if(renderer&&floorSign)updateFloors();
   if(!busy){if(!document.hidden&&document.activeElement===document.body&&floorFocus?.isConnected)floorFocus.focus({preventScroll:true});floorFocus=null;}
  },
  onPhase(phase,trip){
   elevatorOverlay.hidden=phase==='idle';elevatorOverlay.dataset.phase=phase;
   if(!trip)return;
   const up=trip.to>trip.from;
   $('[data-elevator-direction]').textContent=up?'↑':'↓';
   $('[data-elevator-floor]').textContent=(phase==='closing'?trip.from:trip.to)+'F';
   $('[data-elevator-route]').textContent=trip.from+'층 → '+trip.to+'층';
   $('[data-elevator-message]').textContent=phase==='closing'?'문이 닫히고 있어요':phase==='closed'?(up?'위층으로 올라가는 중':'아래층으로 내려가는 중'):trip.to+'층에 도착했어요';
  }
 });
 function syncFloorEffect(){
  floorEffectOn=floorEffectsEnabled(savedFloorEffect,motion.matches);
  effectToggle.hidden=false;effectToggle.setAttribute('aria-pressed',String(floorEffectOn));
  effectToggle.setAttribute('aria-label','층 이동 효과 '+(floorEffectOn?'켜짐':'꺼짐'));
  effectToggle.title='나무 엘리베이터 효과 '+(floorEffectOn?'끄기':'켜기')+' · 이 브라우저에 설정을 저장해요';
  effectToggle.querySelector('[data-floor-effect-label]').textContent=floorEffectOn?'켬':'끔';
  if(!floorEffectOn)elevator.finish();
 }
 effectToggle.addEventListener('click',()=>{
  savedFloorEffect=floorEffectOn?'off':'on';let stored=true;
  try{localStorage.setItem(FLOOR_EFFECT_KEY,savedFloorEffect);}catch{stored=false;}
  syncFloorEffect();$('#floor-effect-feedback').textContent='층 이동 효과를 '+(floorEffectOn?'켰어요.':'껐어요.')+(stored?'':' 이번 방문에만 적용돼요.');
 });
 window.addEventListener('storage',event=>{if(event.key===FLOOR_EFFECT_KEY||event.key===null){savedFloorEffect=event.newValue;syncFloorEffect();}});
 motion.addEventListener('change',syncFloorEffect);syncFloorEffect();
 function cancelFloorTransition(){elevator.cancel();}
 function goToFloor(index){
  if(mode!=='3d'||elevator.busy||index<0||index>=pageCount()||index===page)return;
  const from=currentFloor(),to=groupPages()[index];
  const changeRoom=()=>{page=index;buildProducts();reset();saveLocation();requestDraw();status.textContent=currentFloor()+'층 · '+(characters[activeGuide]?.name||'매장')+' 안내와 함께 둘러보세요.';};
  selectProduct(null);endGreeting();
  if(!floorEffectOn){changeRoom();return;}
  status.textContent=to+'층으로 '+(to>from?'올라가는 중이에요.':'내려가는 중이에요.');
  floorFocus=document.activeElement;
  elevator.start({from,to,commit:changeRoom});
 }
 function hanging(group,type){mountHangingProduce(THREE,group,type,{geometry:geometries,materials});}
 function buildProducts(){
  hovered=null;
  clearProducts();const activePage=groupPages()[page],regular=products.filter(p=>!isWall(p)&&p.display_page===activePage),wall=products.filter(p=>isWall(p)&&p.display_page===activePage),shown=[...regular,...wall];
  const slots=storeSlots.filter(slot=>!slot.wall).map(slot=>[slot.x,slot.z]);
  shown.forEach((p,index)=>{
   const onWall=isWall(p),wi=p.display_slot-11,wallSlots=storeSlots.filter(slot=>slot.wall).map(slot=>[slot.z,slot.y]);const g=new THREE.Group();const [sx,sz]=onWall?[-4.60,wallSlots[wi][0]]:slots[p.display_slot];const island=!onWall&&p.display_slot>=7;g.position.set(sx,island?.2:0,sz);g.scale.set(island?.55:.7,island?.85:1,island?.55:.7);g.userData.model=p.model||'apple';g.userData.productId=p.id;productsGroup.add(g);
   if(!onWall){box(g,1.75,.10,1.10,0,1.31,.10,'#bb965e');
   for(const z of [-.46,.66]){box(g,1.78,.12,.07,0,1.41,z,'#c8a773');box(g,1.78,.10,.07,0,1.55,z,'#bc955e');}
   for(const x of [-.86,.86])box(g,.07,.30,1.16,x,1.47,.10,'#ad864e');
   }
   const produceBody=new THREE.Group();g.add(produceBody);if(onWall){g.position.set(sx,wallSlots[wi][1],sz);g.scale.setScalar(.95);g.rotation.y=Math.PI/2;hanging(produceBody,p.model);}else produce(produceBody,p);
   if(!onWall){const board=textBoard(g,p.name,(p.sample?'주문 불가':money(p.price)+'부터'),1.6,.56,0,island?1.35:.76,island?.6:.975);board.rotation.x=island?-.5:-.08;}
   g.traverse(o=>{if(o.isMesh){o.userData.productId=p.id;targets.push(o);}});
   const outline=new THREE.Group();outline.userData.productOutline=true;outline.visible=false;g.add(outline);produceBody.children.forEach(part=>{if(!part.isMesh||part.userData.skipOutline)return;const hull=new THREE.Mesh(part.geometry,outlineMaterial(false));hull.position.copy(part.position);hull.quaternion.copy(part.quaternion);hull.scale.copy(part.scale).multiplyScalar(1.27);hull.renderOrder=1;outline.add(hull);});
   const pin=document.createElement('button');pin.type='button';pin.className='scene-pin';pin.textContent='';pin.setAttribute('aria-label',p.name+' 선택');pin.dataset.productId=String(p.id);pin.dataset.model=p.model||'apple';pin.addEventListener('click',()=>selectProduct(p.id));pin.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')setHover(p.id);});pin.addEventListener('pointerleave',()=>setHover(null));$('#scene-pins').append(pin);
   pin.dataset.placement=onWall?'wall':'counter';pin.style.pointerEvents='none';pins.push({element:pin,position:onWall?new THREE.Vector3(sx+.15,wallSlots[wi][1]-.47,sz):new THREE.Vector3(sx,2.05,sz+.14),pick:onWall?new THREE.Vector3(sx+.1,wallSlots[wi][1]-.38,sz):new THREE.Vector3(sx,["cucumber","eggplant","carrot","sweet_potato"].includes(p.model)?1.91:1.60,sz+.10),wall:onWall,slot:p.display_slot,id:p.id});
  });
  host.dataset.page=String(page+1);updateFloors();
  traffic.reset(storeObstacles(shown));conversation.reset(elapsed);lastExploreAt=performance.now();
  $('#scene-page').textContent=products.length?(activePage||1)+'층 · '+pageCount()+'개 층 중 '+(page+1)+'번째 · 매대 '+regular.length+'개 · 벽 '+wall.length+'개 · 전체 '+products.length+'개':'진열 준비 중';
  selectProduct(null);status.textContent=products.length?'상품을 누르면 소개와 구매 안내가 열려요.':'이 조건에 맞는 상품이 없어요. 검색어나 분류를 바꿔주세요.';
  renderer.shadowMap.needsUpdate=true;requestDraw();
 }
 function endGreeting(){clearTimeout(greetingTimer);greetingTimer=0;greeting=false;}
 function startGreeting(){if(greeted)return;greeted=true;greeting=true;try{sessionStorage.setItem('farm-greeted','1');}catch{}greetingTimer=setTimeout(()=>{greeting=false;greetingTimer=0;requestDraw();},6000);}
 function positionPopup(){
  const pop=$('#product-popover'),pin=pins.find(p=>p.id===selected);if(!pop.open||!pin||!camera)return;
  const cr=canvas.getBoundingClientRect(),v=pin.pick.clone().project(camera),anchor={x:cr.left+(v.x+1)*cr.width/2,y:cr.top+(1-v.y)*cr.height/2};
  const toolbar=$('.farm-sidebar').getBoundingClientRect(),dock=$('.farm-bottom-bar').getBoundingClientRect();
  const bounds={left:12,right:innerWidth-12,top:Math.max(12,toolbar.bottom+8),bottom:Math.max(toolbar.bottom+140,dock.top-12)};
  pop.querySelector('.product-bubble-body').style.maxHeight=Math.max(100,bounds.bottom-bounds.top)+'px';
  const size=pop.getBoundingClientRect(),avoid=[...document.querySelectorAll('.farm-sidebar,.scene-tools-panel')].filter(el=>el.getClientRects().length).map(el=>el.getBoundingClientRect());
  const placed=placeProductBubble(anchor,size,bounds,avoid);pop.style.left=placed.left+'px';pop.style.top=placed.top+'px';pop.dataset.tail=placed.tail.side;
  const svg=$('#selection-tether'),{x,y,side}=placed.tail,horizontal=side==='top'||side==='bottom';
  const show=v.z>=-1&&v.z<=1&&anchor.x>=0&&anchor.x<=innerWidth&&anchor.y>=0&&anchor.y<=innerHeight;
  svg.toggleAttribute('hidden',!show);svg.setAttribute('viewBox','0 0 '+innerWidth+' '+innerHeight);
  svg.querySelector('polygon').setAttribute('points',`${x-(horizontal?14:0)},${y-(horizontal?0:14)} ${anchor.x},${anchor.y} ${x+(horizontal?14:0)},${y+(horizontal?0:14)}`);
 }
 function selectProduct(id){
  hovered=null;if(id)endGreeting();
  speechTimers.forEach(clearTimeout);speechTimers=[];speech=null;const version=++selectionVersion;const pop=$('#product-popover');if(!id&&pop.open)pop.close();pop.replaceChildren();pop.hidden=!id;const tether=$('#selection-tether');tether.toggleAttribute('hidden',true);if(!id)tether.querySelector('polygon').removeAttribute('points');
  if(id&&!selected)returnFocus=pins.find(p=>p.id===id)?.element||document.activeElement;
  selected=id||null;const p=products.find(p=>p.id===selected);
  if(p){
   const close=document.createElement('button');close.type='button';close.className='popover-close';close.textContent='닫기 ×';close.setAttribute('aria-label','상품 소개 닫기');close.addEventListener('click',()=>closeSelection());
   const picture=document.createElement('div');picture.className='popover-picture';picture.textContent='사진 준비 중';
   if(p.photo){const img=document.createElement('img');img.alt=p.name+' 대표 사진';img.addEventListener('error',()=>{if(version===selectionVersion){picture.replaceChildren();picture.textContent='사진 준비 중';}});img.src='/uploads/'+encodeURIComponent(p.photo);picture.replaceChildren(img);}
   const body=document.createElement('div');body.className='product-bubble-body';
   const heading=document.createElement('div');heading.className='product-bubble-guide';const guide=characters[activeGuide];
   if(guide){const avatar=document.createElement('img');avatar.src='/assets/models/characters/v1/'+guide.id+'.webp';avatar.alt='';heading.append(avatar);}
   const who=document.createElement('span');who.textContent=currentFloor()+'층 · '+(guide?.name||'상품')+'의 안내';heading.append(who);
   const spoken=document.createElement('p');spoken.className='product-bubble-speech';spoken.textContent=p.intro||'이 상품을 함께 살펴볼까요?';
   const content=document.createElement('div');content.className='product-bubble-content';
   const info=document.createElement('div'),label=document.createElement('h2'),details=document.createElement('p'),buy=document.createElement('a');
   label.textContent=p.name;details.textContent=p.option+' · '+money(p.price)+'부터'+(p.stock===0?' · 품절':'');buy.href='/products/'+p.id;buy.className='button secondary';buy.textContent='상세보기';label.id='selected-product-title';pop.setAttribute('aria-labelledby',label.id);info.append(label,details,buy);content.append(picture,info);body.append(close,heading,spoken,content,productCartControls(p,cart));pop.append(body);if(!pop.open)pop.show();positionPopup();$('#npc-bubble').hidden=true;$('#npc-leader').toggleAttribute('hidden',true);close.focus({preventScroll:true});lastExploreAt=performance.now();
   speech={id:p.id,step:0,intro:spoken.textContent,pitch:p.sample?(p.pitch||'진열을 살펴보는 예시 상품이에요.'):p.stock===0?'현재 품절입니다. 상세 정보를 확인해주세요.':p.pitch||'사진과 옵션을 확인하고 원하시는 상품을 골라주세요.'};
   speechTimers.push(setTimeout(()=>{if(version===selectionVersion&&speech){speech.step=1;spoken.textContent=speech.pitch;requestDraw();}},7000),setTimeout(()=>{if(version===selectionVersion){speech=null;requestDraw();}},14000));

  }
  document.querySelectorAll('#scene-pins button').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.productId)===selected)));
  updateOutlines();
  host.dataset.selected=selected||'';requestDraw();
 }
 function closeSelection(){const target=returnFocus;selectProduct(null);if(target?.isConnected&&target!==document.body)target.focus({preventScroll:true});else canvas.focus({preventScroll:true});}
 $('#product-popover').addEventListener('cancel',e=>{e.preventDefault();closeSelection();});
 $('#product-popover').addEventListener('click',e=>{e.stopPropagation();const r=e.currentTarget.getBoundingClientRect();if(e.target===e.currentTarget&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))closeSelection();});
 $('#product-popover').addEventListener('pointerdown',e=>e.stopPropagation());
 document.addEventListener('pointerdown',e=>{if(selected&&!$('#product-popover').contains(e.target))selectProduct(null);});
 window.addEventListener('popstate',()=>{cancelFloorTransition();if(selected)closeSelection();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&selected){e.preventDefault();closeSelection();}});
 function stopMotion(){clearTimeout(animationTimer);animationTimer=0;lastTick=0;}
 function draw(){
  frame=0;if(mode!=='3d'||document.hidden||!visible||!renderer)return;
  const width=canvas.clientWidth,height=canvas.clientHeight;if(width<1||height<1)return;
  if(canvas.width!==Math.floor(width*renderer.getPixelRatio())||canvas.height!==Math.floor(height*renderer.getPixelRatio()))renderer.setSize(width,height,false);
  const compact=compactStore(width,height),landscape=width>height;
  if(compactCamera!==compact||landscapeCamera!==landscape)reset();
  const nextFit=storeFitRadius(width,height);radius*=nextFit/fitRadius;fitRadius=nextFit;
  const toolbar=$('.farm-sidebar').getBoundingClientRect(),topbar=$('.farm-topbar').getBoundingClientRect(),dock=$('.farm-bottom-bar').getBoundingClientRect(),cr=canvas.getBoundingClientRect();
  const safeTop=Math.max(toolbar.bottom,topbar.bottom)+8-cr.top,safeBottom=dock.top-8-cr.top;
  const centerY=Math.max(height*.35,Math.min(height*.7,(safeTop+safeBottom)/2));
  const centerX=width*.5;
  camera.setViewOffset(width,height,width/2-centerX,height/2-centerY,width,height);
  if(arrivalMotion){const t=Math.min(1,(performance.now()-arrivalMotion.start)/arrivalMotion.duration),ease=1-Math.pow(1-t,3),end=storeView(initialStoreView(),width,height,products.some(isWall));radius=end.radius*(1.4-.4*ease);yaw=.98+(end.yaw-.98)*ease;pitch=.68+(end.pitch-.68)*ease;}
  camera.aspect=width/height;camera.updateProjectionMatrix();
  if(backgroundPhoto){const ratio=(backgroundPhoto.image.width/backgroundPhoto.image.height)/camera.aspect;backgroundPhoto.repeat.set(ratio>1?1/ratio:1,ratio>1?1:ratio);backgroundPhoto.offset.set((1-backgroundPhoto.repeat.x)/2,(1-backgroundPhoto.repeat.y)/2);backgroundPhoto.updateMatrix();}
  camera.position.set(focus.x+Math.sin(yaw)*Math.cos(pitch)*radius,focus.y+Math.sin(pitch)*radius,focus.z+Math.cos(yaw)*Math.cos(pitch)*radius);camera.lookAt(focus.x,focus.y,focus.z);camera.updateMatrixWorld();

  const now=performance.now(),calendarNow=Date.now()+clockOffset,floor=currentFloor();
  const activities=farmers.map((g,i)=>{if((canMove()&&characters[i].moving)||g.userData.activity===undefined)g.userData.activity=eventAt(timetable,calendarNow,i);return g.userData.activity;});
  const away=characters.map((c,i)=>i).filter(i=>activities[i]?.action==='lunch'&&activities[i]?.phase==='active');
  const team=floorTeam(characters,floor,groupPages(),away),guide=team.guide,owner=characters.findIndex(c=>c.id==='bee'&&c.enabled);
  const teamKey=team.residents.join(',')+':'+guide;
  if(host.dataset.floorTeam!==teamKey){activeGuide=guide;updateFloorGuide(guide,team.residents);host.dataset.floorTeam=teamKey;}
  const displayed=[...team.residents,...(floor===(groupPages()[0]||1)&&owner>=0?[owner]:[])];
  const moving=canMove()&&displayed.some(i=>characters[i].moving);
  const speakers=displayed.filter(i=>characters[i].announcements),hasSpeaker=speakers.length>0;
  const chosen=products.find(p=>p.id===selected),chosenSlot=chosen&&storeSlots[chosen.display_slot];
  const dt=moving&&lastTick?Math.min(100,now-lastTick)/1000:0;if(moving){elapsed+=dt*1000;lastTick=now;}else lastTick=0;
  const social=conversation.update({time:elapsed,blocked:!!chosen||greeting||cart.isOpen||!!document.querySelector('.farm-dialog[open]')||displayed.some(i=>activities[i]?.phase==='active'&&activities[i]?.speech),actors:displayed.map(i=>{const g=farmers[i],v=g.position.clone().add(new THREE.Vector3(0,1.2,0)).project(camera);return {...characters[i],x:g.position.x,z:g.position.z,onScreen:Math.abs(v.x)<.95&&Math.abs(v.y)<.95};})});
  const speaker=hasSpeaker?(social?characters.findIndex(c=>c.id===social.speaker):greeting&&speakers.includes(owner)?owner:speech&&speakers.includes(guide)?guide:speakers[Math.floor(elapsed/9000)%speakers.length]):0;
  const requests=displayed.map(i=>{
   const g=farmers[i],character=characters[i],actorMoving=canMove()&&character.moving;
   g.userData.workTime+=actorMoving?dt*1000*(motion.matches?.65:1):0;
   const t=g.userData.workTime,activity=activities[i];let target;
   if(character.id==='bee')target=aislePoint(beeWorkTarget(t,cart.isOpen||now-lastCartAt<12000));
   else if(chosen&&i===guide)target=aislePoint(productGuideTarget(chosen,focus));
   else if(activity?.phase==='active'&&activity.action==='windows')target={x:-1.8,z:-1.95};
   else if(activity?.phase==='active'&&activity.action==='sweep')target={x:Math.sin(t/6000)*1.7,z:4.05};
   else if(i===guide&&now-lastExploreAt<10000)target=aislePoint(productGuideTarget(null,focus));
   else{const patrol=[{x:-3.65,z:.6},{x:-1.8,z:-1.95},{x:3.65,z:1.4},{x:.6,z:4.05}];target=patrol[(Math.floor(t/18000)+i)%patrol.length];}
   const existing=traffic.actors.get(character.id);if(social?.pair.includes(character.id)&&existing)target={x:existing.x,z:existing.z};
   return {id:character.id,radius:(g.userData.collisionRadius||.88)*characterSize[character.size],start:character.id==='bee'?beeHome:[{x:-3.65,z:3.8},{x:-1.8,z:-1.95},{x:3.65,z:1.4}][i%3],goal:target,moving:actorMoving,speed:(character.id==='bee'?1.15:.95)*(motion.matches?.65:1),fly:character.id==='bee',priority:i===guide&&chosen?2:character.id==='bee'?1:0};
  });
  const bodies=traffic.update(requests,dt);
  farmers.forEach((g,i)=>{
   const character=characters[i],body=bodies.get(character.id);g.visible=displayed.includes(i)&&!!body;if(!g.visible)return;
   const actorMoving=canMove()&&character.moving,t=g.userData.workTime,talking=hasSpeaker&&speaker===i;
   const chatting=social?.pair.includes(character.id),flying=body.y>.04,walking=body.moved>.0001;
   let state=walking?'follow':body.yielding?'yield':chatting?'chat':character.id==='bee'?'welcome':chosen&&i===guide?'introduce':'tidy',facing=yaw;
   g.position.set(body.x,body.y,body.z);g.userData.radius=body.radius;g.userData.yielding=body.yielding;g.userData.flying=flying;
   g.userData.broom.visible=false;g.userData.cloth.visible=false;g.userData.substitute.forEach(o=>o.visible=false);
   if(walking)facing=Math.atan2(body.vx,body.vz);
   else if(chatting){const partner=bodies.get(social.pair.find(id=>id!==character.id));if(partner)facing=Math.atan2(partner.x-body.x,partner.z-body.z);}
   else if(chosenSlot&&i===guide)facing=Math.atan2(chosenSlot.x-body.x,chosenSlot.z-body.z);
   if(state==='tidy'){
    if(activities[i]?.phase==='active'&&activities[i].action==='windows'){state='windows';facing=Math.PI;g.userData.cloth.visible=true;}
    else{g.userData.broom.visible=true;g.userData.broom.rotation.z=Math.sin(t/300)*.18;}
   }
   g.userData.characterController?.update(actorMoving?dt*(motion.matches?.65:1):0,state==='introduce'||chatting&&talking,flying);
   const bend=state==='tidy'?.07+Math.sin(t/600)*.025:0;
   g.userData.upper.rotation.x=THREE.MathUtils.lerp(g.userData.upper.rotation.x,bend,actorMoving?.2:0);
   const angle=Math.atan2(Math.sin(facing-g.rotation.y),Math.cos(facing-g.rotation.y));g.rotation.y+=angle*(actorMoving?.18:0);
   g.userData.legs.forEach((leg,j)=>leg.rotation.x=walking&&!flying?Math.sin(t/170+j*Math.PI)*.24:0);
   g.userData.arms.forEach((arm,j)=>{arm.rotation.x=state==='tidy'?-.65+Math.sin(t/240+j)*.16:state==='introduce'||chatting&&talking?-.35:body.yielding?-.18:walking?Math.sin(t/170+j*Math.PI)*.2:0;arm.rotation.z=0;});
   if(state==='windows'){g.userData.arms[1].rotation.x=-2.2+Math.sin(t/400)*.2;g.userData.arms[1].rotation.z=Math.sin(t/500)*.25;}
   g.userData.workState=flying?'flying':state;
  });
  const turn=Math.floor(elapsed/9000),farmer=speaker,bubble=$('#npc-bubble');
  const roleLines=characterNews.messages(characters[farmer]),line=roleLines[Math.floor(turn/Math.max(1,speakers.length))%roleLines.length];
  bubble.dataset.kind=social?'chat':'news';
  bubble.querySelector('.npc-message').textContent=social?social.text:characters[farmer].name+' · '+(speech?(speech.step===0?speech.intro:speech.pitch):greeting?(characters[farmer].greeting||'어서 오세요! 편하게 둘러보세요.'):(activities[farmer]?.speech||line));
  host.dataset.speech=speech?String(speech.step):greeting?'greeting':social?'conversation':'general';
  host.dataset.conversation=social?JSON.stringify({speaker:social.speaker,listener:social.listener,step:social.step,text:social.text}):'';

  scene.updateMatrixWorld(true);
  const head=farmers[farmer].userData.headAnchor.getWorldPosition(new THREE.Vector3()),bp=head.clone().project(camera),leader=$('#npc-leader');
  const hx=(bp.x+1)*width/2,hy=(-bp.y+1)*height/2,ray=new THREE.Raycaster(camera.position,head.clone().sub(camera.position).normalize(),.1,camera.position.distanceTo(head)-.15);
  let show=!selected&&hasSpeaker&&farmers[farmer].visible&&bp.z>=-1&&bp.z<=1&&hx>=0&&hx<=width&&hy>=0&&hy<=height&&!ray.intersectObjects(npcOccluders,false).length;
  bubble.style.maxWidth=Math.min(compact?180:210,width-24)+'px';bubble.style.transform='none';bubble.hidden=false;
  const bw=bubble.offsetWidth,bh=bubble.offsetHeight,pop=$('#product-popover'),sr=stage.getBoundingClientRect(),pr=pop.hidden?null:pop.getBoundingClientRect();
  const blocked=pr?{x:pr.left-sr.left,y:pr.top-sr.top,w:pr.width,h:pr.height}:null;
  const candidates=[[hx-bw/2,hy-bh-14],[hx+18,hy-bh/2],[hx-bw-18,hy-bh/2],[hx-bw/2,hy+18]].map(([x,y])=>({x:Math.max(8,Math.min(width-bw-8,x)),y:Math.max(8,Math.min(height-bh-8,y))}));
  const wallAreas=pins.filter(p=>p.wall).map(p=>{const v=p.position.clone().project(camera);return {x:(v.x+1)*width/2-22,y:(1-v.y)*height/2-24,w:44,h:48};});
  const hudAreas=[...document.querySelectorAll('.farm-topbar,.farm-sidebar,.farm-bottom-bar,.scene-tools-panel,#customer-board-link,#checkout-counter-link')].filter(el=>el.getClientRects().length).map(el=>{const r=el.getBoundingClientRect();return {x:r.left-sr.left,y:r.top-sr.top,w:r.width,h:r.height};});
  const counterPoints=checkoutCounter?.speechBounds.map(point=>point.clone().project(camera)).filter(v=>v.z>=-1&&v.z<=1)||[];
  const counterArea=counterPoints.length?{x:Math.min(...counterPoints.map(v=>(v.x+1)*width/2)),y:Math.min(...counterPoints.map(v=>(1-v.y)*height/2)),w:(Math.max(...counterPoints.map(v=>v.x))-Math.min(...counterPoints.map(v=>v.x)))*width/2,h:(Math.max(...counterPoints.map(v=>v.y))-Math.min(...counterPoints.map(v=>v.y)))*height/2}:null;
  const avoid=[...(blocked?[blocked]:[]),...(counterArea?[counterArea]:[]),...wallAreas,...hudAreas];const spot=candidates.find(p=>avoid.every(b=>p.x+bw+8<=b.x||p.x>=b.x+b.w+8||p.y+bh+8<=b.y||p.y>=b.y+b.h+8));
  if(!spot)show=false;
  bubble.hidden=!show;leader.toggleAttribute('hidden',!show);
  if(show){bubble.style.left=spot.x+'px';bubble.style.top=spot.y+'px';leader.setAttribute('viewBox','0 0 '+width+' '+stage.clientHeight);const line=leader.querySelector('line');line.setAttribute('x1',String(hx));line.setAttribute('y1',String(hy));line.setAttribute('x2',String(Math.max(spot.x+8,Math.min(spot.x+bw-8,hx))));line.setAttribute('y2',String(hy<spot.y?spot.y:hy>spot.y+bh?spot.y+bh:hy));}
  host.dataset.headAnchor=JSON.stringify({x:hx,y:hy,visible:show,farmer});
  host.dataset.npcPositions=JSON.stringify(farmers.map(g=>({id:g.userData.character.id,name:g.userData.character.name,model:!!g.userData.modelLoaded,clip:g.userData.clip,clipTime:+(g.userData.clipTime||0).toFixed(3),visible:g.visible,x:+g.position.x.toFixed(3),z:+g.position.z.toFixed(3),y:+g.position.y.toFixed(3),radius:g.userData.radius,yielding:g.userData.yielding,flying:g.userData.flying,state:g.userData.workState,bend:+g.userData.upper.rotation.x.toFixed(3),arm:+g.userData.arms[0].rotation.x.toFixed(3)})));host.dataset.npcs=String(farmers.length);host.dataset.npcX=farmers[0].position.x.toFixed(3);host.dataset.speaker=hasSpeaker?String(farmer):'';
  renderer.render(scene,camera);
  if(checkoutCounter){
   // Align to the counter's visible tabletop, not an elevated world-space point.
   const surface=checkoutCounter.signSurface.map(point=>checkoutCounter.group.localToWorld(point.clone()).project(camera));
   const left=Math.min(...surface.map(v=>(v.x+1)*width/2)),right=Math.max(...surface.map(v=>(v.x+1)*width/2));
   const points=[...surface];
   for(const crate of checkoutCounter.crates.filter(crate=>crate.visible))for(const x of [-.45,.45])for(const z of [-.32,.32])points.push(crate.localToWorld(new THREE.Vector3(x,.38,z)).project(camera));
   const x=(left+right)/2,top=Math.min(...points.map(v=>(1-v.y)*height/2)),y=top-10,button=$('#checkout-counter-link');
   button.hidden=surface.some(v=>v.z< -1||v.z>1)||x<0||x>width||y<58||y>height;
   button.style.left=x+'px';button.style.top=y+'px';button.dataset.pickX=String(x);button.dataset.pickY=String(top);
  }
  if(customerBook){const v=customerBook.anchor.clone().project(camera),pick=customerBook.pick.clone().project(camera),button=$('#customer-board-link');button.hidden=v.z< -1||v.z>1||Math.abs(v.x)>.86||Math.abs(v.y)>.86;button.style.left=Math.max(button.offsetWidth/2+8,Math.min(width-button.offsetWidth/2-8,(v.x+1)*width/2))+'px';button.style.top=(1-v.y)*height/2+'px';button.dataset.pickX=String((pick.x+1)*width/2);button.dataset.pickY=String((1-pick.y)*height/2);}
  stopMotion();if(moving||arrivalMotion){lastTick=now;animationTimer=setTimeout(()=>{animationTimer=0;requestDraw();},50);}else{const boundaries=JSON.parse(list.querySelector('.scene-data')?.dataset.promotions||'[]').flatMap(p=>[Date.parse(p.starts),Date.parse(p.ends)]).filter(t=>t>Date.now());if(boundaries.length)animationTimer=setTimeout(()=>requestDraw(),Math.min(2147483647,Math.max(50,Math.min(...boundaries)-Date.now()+30)));}

  for(const pin of pins){const pick=pin.pick.clone().project(camera);pin.element.dataset.pickX=String((pick.x+1)*.5*width);pin.element.dataset.pickY=String((-pick.y+1)*.5*height);const v=pin.position.clone().project(camera);pin.element.style.left=((v.x+1)*.5*width+(pin.wall?0:pin.slot>=7?(pin.slot%2?-12:12):pin.slot>=3?(pin.slot%2?-20:20):0))+'px';pin.element.style.top=((-v.y+1)*.5*height+(pin.wall?0:pin.slot>=9?60:pin.slot>=7?30:pin.slot>=5?24:pin.slot>=3?2:0))+'px';pin.element.hidden=v.z>1||v.z< -1||v.x< -1||v.x>1||v.y< -1||v.y>1;}
  if(selected)positionPopup();host.dataset.guide=characters[guide]?.id||'';host.dataset.visibleNpcs=String(displayed.length);
  host.dataset.frames=String(Number(host.dataset.frames||0)+1);host.dataset.yaw=yaw.toFixed(3);host.dataset.pitch=pitch.toFixed(3);
  host.dataset.drawCalls=String(renderer.info.render.calls);host.dataset.triangles=String(renderer.info.render.triangles);
 }
 function markPreset(name){lastExploreAt=performance.now();document.querySelectorAll('[data-store-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.storeView===name)));}
 function chooseView(name='near'){
  const width=canvas.clientWidth||stage.clientWidth,height=canvas.clientHeight||stage.clientHeight;
  compactCamera=compactStore(width,height);landscapeCamera=width>height;
  fitRadius=storeFitRadius(width,height);({yaw,pitch,radius,focus}=storeView(name,width,height,products.some(isWall)));markPreset(name);
  $('#scene-help').textContent=compactCamera?'손가락으로 끌어 매장을 이동하고, 두 손가락을 벌려 확대하세요. 화면 조절에서 매대·벽면·전체 시점을 선택할 수 있어요. 상품을 누르면 상세 안내가 열립니다.':'화면을 드래그하거나 방향키로 둘러보세요. 상품을 누르면 상세 안내가 열립니다. 화면 조절에서 시점과 캐릭터 움직임을 조절할 수 있습니다.';
  status.textContent=products.length?browsingHint():'이 조건에 맞는 상품이 없어요. 검색어나 분류를 바꿔주세요.';
  requestDraw();
 }
 function initialStoreView(){const shown=products.filter(p=>p.display_page===currentFloor());return shown.length&&shown.every(isWall)?'wall':'near';}
 function reset(){chooseView(initialStoreView());}
 function browsingHint(){return compactCamera?'끌어서 이동 · 두 손가락으로 확대 · 상품 선택':'드래그로 둘러보고 상품을 선택하세요.';}
 function clampView(){yaw=Math.max(.42,Math.min(1.12,yaw));pitch=Math.max(.52,Math.min(.75,pitch));radius=storeZoom(radius,fitRadius,compactCamera);requestDraw();}
 document.querySelectorAll('[data-store-view]').forEach(b=>b.addEventListener('click',()=>{chooseView(b.dataset.storeView);status.textContent=b.textContent.trim()+' 시점이에요. 끌어서 이동하고 상품을 눌러보세요.';}));
 let start=null,pendingTap=null;
 canvas.addEventListener('pointerleave',()=>setHover(null));
 const pointerDistance=()=>{const [a,b]=[...activePointers.values()];return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0;};
 canvas.addEventListener('pointerdown',e=>{pendingTap=null;setHover(null);if(e.button!==0&&e.pointerType==='mouse')return;activePointers.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId);if(activePointers.size>1){if(start)start.cancelled=true;pinchDistance=pointerDistance();return;}start={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,moved:false,cancelled:false};});
 canvas.addEventListener('pointermove',e=>{
  if(activePointers.has(e.pointerId))activePointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(activePointers.size>1){const distance=pointerDistance();if(pinchDistance>8&&distance>8){radius*=pinchDistance/distance;markPreset('custom');clampView();}pinchDistance=distance;return;}
  if(!start){if(e.pointerType==='mouse'&&renderer&&mode==='3d'){const rect=canvas.getBoundingClientRect(),v=new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1),ray=new THREE.Raycaster();ray.setFromCamera(v,camera);setHover(ray.intersectObjects([...targets,...checkoutCounter.targets.filter(o=>o.parent.visible),...(customerBook?.targets||[])],false)[0]?.object.userData.productId||null);}return;}
  if(start.id!==e.pointerId||start.cancelled)return;
  if(Math.hypot(e.clientX-start.x,e.clientY-start.y)>8)start.moved=true;
  if(start.moved){const dx=e.clientX-start.lastX,dy=e.clientY-start.lastY;if(compactCamera)focus=panStore(focus,dx,dy,{yaw,pitch,radius,height:canvas.clientHeight});else{yaw-=dx*.003;pitch+=dy*.002;}markPreset('custom');clampView();}
  start.lastX=e.clientX;start.lastY=e.clientY;
 });
 canvas.addEventListener('pointerup',e=>{
  activePointers.delete(e.pointerId);pinchDistance=0;if(!start||start.id!==e.pointerId)return;
  const tap=!start.moved&&!start.cancelled;start=null;
  if(tap&&renderer&&mode==='3d'){
   const rect=canvas.getBoundingClientRect(),pointer=new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
   const ray=new THREE.Raycaster();ray.setFromCamera(pointer,camera);const hit=ray.intersectObjects([...targets,...checkoutCounter.targets.filter(o=>o.parent.visible),...(customerBook?.targets||[])],false)[0];if(hit)pendingTap=hit.object.userData.productId;
  }
 });
 canvas.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();const id=pendingTap;pendingTap=null;if(id==='cart'){selectProduct(null);cart.open(canvas);}else if(id==='board'){document.dispatchEvent(new CustomEvent('farm:open-board',{detail:{source:canvas}}));}else if(id!=null)selectProduct(id);});
 document.addEventListener('farm:board-open',()=>{endGreeting();selectProduct(null);});
 canvas.addEventListener('pointercancel',e=>{activePointers.delete(e.pointerId);pinchDistance=0;start=null;pendingTap=null;});
 canvas.addEventListener('lostpointercapture',e=>{activePointers.delete(e.pointerId);if(start?.id===e.pointerId)start=null;});
 canvas.addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','+','-'].includes(e.key))return;e.preventDefault();
  if(e.key==='Home')reset();else{if(compactCamera&&e.key.startsWith('Arrow'))focus=panStore(focus,e.key==='ArrowLeft'?40:e.key==='ArrowRight'?-40:0,e.key==='ArrowUp'?40:e.key==='ArrowDown'?-40:0,{yaw,pitch,radius,height:canvas.clientHeight});else{if(e.key==='ArrowLeft')yaw-=.08;if(e.key==='ArrowRight')yaw+=.08;if(e.key==='ArrowUp')pitch-=.05;if(e.key==='ArrowDown')pitch+=.05;}if(e.key==='+')radius-=fitRadius*.06;if(e.key==='-')radius+=fitRadius*.06;markPreset('custom');clampView();}
 });
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();failed=true;setList('3D 연결이 중단됐어요. 상품목록에서 계속 주문할 수 있습니다.');$('#mode-3d').disabled=true;host.dataset.webgl='lost';});
 function urlState(){const u=new URL(location.href),pages=groupPages(readProducts()),requested=Number(u.searchParams.get('page')||1);page=Math.max(0,pages.findIndex(n=>n>=requested));if(requested>(pages.at(-1)||1))page=Math.max(0,pages.length-1);return u.searchParams.get('view');}
 function saveLocation(push=true){const u=new URL(location.href);u.searchParams.set('view',mode);u.searchParams.set('page',String(groupPages()[page]||1));history[push?'pushState':'replaceState']({},'',u);}
 function setList(message){
  cancelFloorTransition();
  endGreeting();
  selectProduct(null);
  desiredMode='list';mode='list';stage.dataset.view='list';host.hidden=true;list.hidden=false;cancelAnimationFrame(frame);frame=0;stopMotion();
  $('#mode-list').setAttribute('aria-pressed','true');$('#mode-3d').setAttribute('aria-pressed','false');status.textContent=message||'일반 상품목록입니다. 원하는 상품을 선택해주세요.';
 }
 async function enter3D(userChoice=false){
  if(failed||loading)return;desiredMode='3d';loading=true;status.textContent='3D 농장 가게를 준비하고 있어요…';
  try{
   if(!renderer){
    THREE=await import('/vendor/three/three.module.js');if(desiredMode!=='3d')return;
    renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'low-power',preserveDrawingBuffer:false});
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.0;
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;renderer.shadowMap.autoUpdate=false;
    createRoom();host.dataset.webgl='ready';new ResizeObserver(()=>requestDraw()).observe(stage);
    new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible)requestDraw();else{cancelAnimationFrame(frame);frame=0;stopMotion();}},{threshold:0}).observe(stage);
   }
   mode='3d';stage.dataset.view='3d';host.hidden=false;list.hidden=true;products=readProducts();urlState();reset();buildProducts();if(arrivalDialog?.open)readyArrival();else startGreeting();
   $('#mode-3d').setAttribute('aria-pressed','true');$('#mode-list').setAttribute('aria-pressed','false');status.textContent=products.length?browsingHint():'이 조건에 맞는 상품이 없어요. 검색어나 분류를 바꿔주세요.';
   if(userChoice){persist('3d');saveLocation();}requestDraw();
  }catch(error){failed=true;host.dataset.webgl='unavailable';setList('이 기기에서는 상품목록으로 장터를 이용할 수 있어요.');$('#mode-3d').disabled=true;renderer?.dispose();renderer=null;if(arrivalDialog?.open)finishArrival();}
  finally{loading=false;}
 }

 $('#npc-pause').addEventListener('click',()=>{if(canMove())paused=true;else{paused=false;}updateMotionControl();stopMotion();requestDraw();});
 document.addEventListener('farm:layout',requestDraw);
 document.addEventListener('farm:background',applyRoomBackground);
 document.addEventListener('farm:season',loadSeasonBackground);
 motion.addEventListener('change',()=>{updateMotionControl();stopMotion();requestDraw();});

 $('#mode-list').addEventListener('click',()=>{setList();persist('list');saveLocation();});
 $('#mode-3d').disabled=false;$('#mode-3d').addEventListener('click',()=>enter3D(true));
 $('#turn-left').addEventListener('click',()=>{yaw-=.12;markPreset('custom');clampView();});$('#turn-right').addEventListener('click',()=>{yaw+=.12;markPreset('custom');clampView();});$('#reset-view').addEventListener('click',reset);
 $('#zoom-in').addEventListener('click',()=>{radius-=fitRadius*.06;markPreset('custom');clampView();});$('#zoom-out').addEventListener('click',()=>{radius+=fitRadius*.06;markPreset('custom');clampView();});
 $('#scene-prev').addEventListener('click',()=>goToFloor(page-1));
 $('#scene-next').addEventListener('click',()=>goToFloor(page+1));
 $('#store-floor').addEventListener('change',e=>goToFloor(groupPages().indexOf(Number(e.target.value))));
 $('#catalog-search').addEventListener('submit',cancelFloorTransition);
 document.addEventListener('click',event=>{if(event.target.closest('[data-category],[data-category-reset]'))cancelFloorTransition();});
 document.addEventListener('farm:category',()=>{cancelFloorTransition();characters=characterSettings(list.querySelector('.scene-data')?.dataset.characters);applyCharacterSettings();products=readProducts();const wanted=urlState();if(wanted==='list')setList();else if(mode==='list')enter3D();else if(renderer){buildProducts();reset();status.textContent=products.length?browsingHint():'이 조건에 맞는 상품이 없어요. 검색어나 분류를 바꿔주세요.';}});
 document.addEventListener('farm:catalog-refresh',()=>{cancelFloorTransition();products=readProducts();urlState();if(renderer&&mode==='3d'){buildProducts();saveLocation(false);}status.textContent='관리자가 저장한 최신 상품과 재고를 반영했어요.';});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){elevator.finish();cancelAnimationFrame(frame);frame=0;stopMotion();}else{refreshTimetable();requestDraw();}});
 window.addEventListener('pageshow',e=>{if(e.persisted){paused=false;updateMotionControl();selectProduct(null);clearInterval(timetableTimer);timetableTimer=setInterval(refreshTimetable,60000);refreshTimetable();}requestDraw();});
 window.addEventListener('pagehide',e=>{cancelFloorTransition();clearTimeout(arrivalTimer);arrivalMotion=null;if(arrivalDialog?.open)arrivalDialog.close();stage.classList.remove('is-arriving');clearInterval(timetableTimer);endGreeting();speechTimers.forEach(clearTimeout);speech=null;cancelAnimationFrame(frame);frame=0;stopMotion();if(!e.persisted){disposed=true;farmers.forEach(g=>g.userData.characterController?.dispose());renderer?.dispose();for(const g of geometries.values())g.dispose();for(const m of materials.values())m.dispose();for(const t of textures)t.dispose();}});
 characterNews.refresh();
 const initialView=urlState();
 if(stage.dataset.arrival==='true')showArrival();else if(initialView==='list')setList();else enter3D();
}
