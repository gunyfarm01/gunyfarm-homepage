// Stylised dried produce, modelled from the owner's reference photos.
// Geometry is shared by type and batched by surface, so roots/leaves do not add draw calls.
export function mountHangingProduce(THREE,group,type,{geometry,materials}){
 const supported=['dried_chili','garlic_braid','dried_persimmon','dried_greens'];
 if(!supported.includes(type))return;
 const keys=['body','stalk','detail'];
 const cacheKey=part=>'hanging-v2-'+type+'-'+part;
 if(!keys.every(part=>geometry.has(cacheKey(part)))){
  const batches=Object.fromEntries(keys.map(key=>[key,{positions:[],colors:[],indices:[]}]));
  const sphere=new THREE.SphereGeometry(1,12,8),fruit=sphere.clone();
  const fp=fruit.attributes.position;
  for(let i=0;i<fp.count;i++){const x=fp.getX(i),y=fp.getY(i),z=fp.getZ(i),angle=Math.atan2(z,x);const wrinkle=1+.045*Math.sin(angle*7+y*11)+.025*Math.cos(y*23+angle*3);fp.setXYZ(i,x*wrinkle,y,z*wrinkle);}
  function surface(part,color,points,indices){
   const batch=batches[part],offset=batch.positions.length/3,c=new THREE.Color(color);
   points.forEach(([x,y,z],i)=>{batch.positions.push(x,y,z);const shade=.96+.045*Math.sin(x*61+y*39+z*53);batch.colors.push(c.r*shade,c.g*shade,c.b*shade);});
   batch.indices.push(...indices.map(i=>i+offset));
  }
  function piece(part,color,shape,position,scale,rotation=[0,0,0]){
   const matrix=new THREE.Matrix4().compose(new THREE.Vector3(...position),new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),new THREE.Vector3(...scale));
   const attribute=shape.attributes.position,points=[],v=new THREE.Vector3();
   for(let i=0;i<attribute.count;i++){v.fromBufferAttribute(attribute,i).applyMatrix4(matrix);points.push(v.toArray());}
   surface(part,color,points,shape.index?Array.from(shape.index.array):Array.from({length:attribute.count},(_,i)=>i));
  }
  function tube(part,color,coordinates,radius,steps=10,sides=6){
   const curve=new THREE.CatmullRomCurve3(coordinates.map(p=>new THREE.Vector3(...p))),points=[],indices=[],up=new THREE.Vector3(0,1,0);
   const q=new THREE.Quaternion(),v=new THREE.Vector3();
   for(let row=0;row<=steps;row++){
    const t=row/steps,center=curve.getPoint(t);q.setFromUnitVectors(up,curve.getTangent(t).normalize());
    const r=typeof radius==='function'?radius(t):radius;
    for(let col=0;col<=sides;col++){const a=col/sides*Math.PI*2,ripple=1+.055*Math.cos(a*3+t*27);v.set(Math.cos(a)*r*ripple,0,Math.sin(a)*r*ripple).applyQuaternion(q).add(center);points.push(v.toArray());}
   }
   for(let row=0;row<steps;row++)for(let col=0;col<sides;col++){const a=row*(sides+1)+col,b=a+sides+1;indices.push(a,b,a+1,b,b+1,a+1);}
   surface(part,color,points,indices);
  }
  function tie(y,color='#bc9c69',width=.09){
   for(let k=0;k<3;k++)tube('detail',color,Array.from({length:13},(_,i)=>{const a=i/12*Math.PI*2;return [Math.cos(a)*width,y-k*.018,.13+Math.sin(a)*.045];}),.012,12,5);
  }
  function ribbon(part,color,from,to,width,phase=0){
   const points=[],indices=[],rows=12,cols=4;
   for(let row=0;row<=rows;row++){
    const t=row/rows,shape=Math.pow(Math.sin(Math.PI*t),.55),x=from[0]+(to[0]-from[0])*t,y=from[1]+(to[1]-from[1])*t,z=from[2]+(to[2]-from[2])*t;
    for(let col=0;col<=cols;col++){const u=col/cols*2-1;points.push([x+u*width*shape*(1+.15*Math.sin(t*33+phase)),y+.012*Math.cos(t*31+u*3+phase)*Math.abs(u),z+.018*Math.sin(t*32+u*5+phase)+Math.abs(u)*.026]);}
   }
   for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){const a=row*(cols+1)+col,b=a+cols+1;indices.push(a,b,a+1,b,b+1,a+1);}
   surface(part,color,points,indices);
  }
  // Hanging loop reaches up to the existing wooden wall trim.
  tube('stalk','#ba9c6b',[[0,.12,.04],[-.055,.025,.10],[0,-.095,.14],[.055,.025,.10],[0,.12,.04]],.012,14,6);
  if(type==='dried_chili'){
   tube('stalk','#c2a577',[[0,-.07,.09],[.02,-.55,.09],[-.015,-1.13,.10]],.012,12);
   const reds=['#a63a25','#b54a2b','#8f3024','#bc4a2d'];
   for(let row=0;row<7;row++)for(const side of [-1,1]){
    const y=-.13-row*.13+(side>0?.018:0),reach=.31+(row%3)*.025,z=.17+(row%2)*.025;
    tube('stalk','#7b7643',[[0,y+.045,.10],[side*.055,y+.025,z],[side*.095,y,z]],.012,4);
    piece('detail','#787041',sphere,[side*.09,y,z],[.041,.025,.034],[0,0,side*.4]);
    tube('body',reds[(row+(side>0?1:0))%4],[[side*.09,y,z],[side*.22,y-.025,z+.035],[side*reach,y-.09,z+.015],[side*(reach-.02),y-.19,z+.045]],t=>.004+.047*Math.pow(1-t,.7)*Math.sin(.6+t*2.2),12,8);
   }
  }else if(type==='garlic_braid'){
   const bulbs=[[-.21,-.63,.14],[.01,-.60,.14],[.22,-.68,.14],[-.29,-.85,.19],[-.075,-.82,.28],[.15,-.88,.27],[.33,-.89,.15]];
   bulbs.forEach(([x,y,z],i)=>{
    tube('stalk',i%2?'#bc9d70':'#d1b78c',[[x*.45,.025-i*.012,.09],[x*.12,-.23,.12],[x*.65,y+.24,z-.035],[x,y+.09,z]],t=>.012+(1-t)*.012,10);
    ribbon('stalk',i%2?'#d4bd97':'#c3a57a',[x*.45,.025,.08],[x*.12,-.29,.15],.025,i);
    piece('body','#e6dbc1',sphere,[x,y,z],[.13,.115,.105]);
    for(let lobe=0;lobe<6;lobe++){const a=lobe/6*Math.PI*2;piece('body',['#f1e6ce','#e8dbbf','#ddd0b2'][lobe%3],sphere,[x+Math.cos(a)*.075,y-.005,z+Math.sin(a)*.063],[.067,.112,.057],[Math.cos(a)*.12,0,Math.sin(a)*.12]);}
    piece('detail','#aa906a',sphere,[x,y-.108,z],[.060,.020,.048]);
    for(let root=0;root<8;root++){const spread=(root-3.5)*.018,drop=.13+(root%3)*.018;tube('stalk',root%2?'#bda27a':'#d4bc93',[[x+spread*.45,y-.11,z],[x+spread*.9,y-.165,z+.025],[x+spread+Math.sin(root*2+i)*.014,y-.11-drop,z+.015+(root%3)*.014]],.0045,5,4);}
   });
   tie(-.23,'#5babb3',.072);
   for(let i=0;i<5;i++)ribbon('stalk',i%2?'#e0cda5':'#b49a70',[(i-2)*.025,-.02,.07],[(i-2)*.055,-.46,.17],.02,i*2);
  }else if(type==='dried_persimmon'){
   tube('stalk','#b39563',[[-.42,.035,.07],[0,.04,.07],[.42,.035,.07]],.032,6,8);
   for(let string=0;string<3;string++){
    const x=(string-1)*.27;const end=-1.10+(string===1?0:.04);
    tube('stalk','#dbc79f',[[x,.04,.09],[x+.012,-.52,.10],[x-.01,end,.12]],.007,8,5);
    for(let row=0;row<4;row++){
     const y=-.20-row*.25+(string%2?.045:0),fx=x+Math.sin(row*3+string)*.014,z=.15;
     piece('body',['#d98e40','#c57c32','#df9b4d'][(row+string)%3],fruit,[fx,y,z],[.115,.108,.104],[0,row*.73,.12*Math.sin(row)]);
     for(let leaf=0;leaf<4;leaf++){const a=leaf/2*Math.PI;piece('detail','#8e7946',sphere,[fx+Math.cos(a)*.033,y+.10,z+Math.sin(a)*.03],[.042,.012,.021],[0,-a,.12]);}
     tube('detail','#8c7044',[[fx-.045,y+.13,z],[fx,y+.126,z],[fx+.045,y+.135,z]],.012,3,5);
    }
   }
  }else{
   for(let stem=0;stem<9;stem++){
    const x=(stem-4)*.058,top=[x*.28,-.11,.11],end=[x,-.44,.14+(stem%3)*.035];
    tube('stalk',stem%2?'#b49d6c':'#cfb884',[top,[x*.12,-.23,.13],end],.011,6,5);
    const bottom=[x*1.22+Math.sin(stem*2)*.035,-1.04+(stem%3)*.065,.19+(stem%3)*.035];
    ribbon('body',['#4c5d32','#657146','#3f512f'][stem%3],end,bottom,.075+(stem%2)*.012,stem*1.7);
    tube('detail','#80905a',[end,[x*1.1,-.70,bottom[2]-.014],bottom],.004,8,4);
   }
   tie(-.22,'#c3a778',.07);
   tube('stalk','#c9b17d',[[-.035,-.24,.16],[-.12,-.33,.16],[-.14,-.46,.12]],.008,5,5);
  }
  for(const part of keys){const batch=batches[part],buffer=new THREE.BufferGeometry();buffer.setAttribute('position',new THREE.Float32BufferAttribute(batch.positions,3));buffer.setAttribute('color',new THREE.Float32BufferAttribute(batch.colors,3));buffer.setIndex(batch.indices);buffer.computeVertexNormals();buffer.computeBoundingBox();buffer.computeBoundingSphere();geometry.set(cacheKey(part),buffer);}
  sphere.dispose();fruit.dispose();
 }
 for(const part of keys){
  const key='hanging-surface-'+part;
  if(!materials.has(key))materials.set(key,new THREE.MeshStandardMaterial({vertexColors:true,roughness:part==='body'?.88:1,side:THREE.DoubleSide}));
  const mesh=new THREE.Mesh(geometry.get(cacheKey(part)),materials.get(key));mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.skipOutline=part!=='body';group.add(mesh);
 }
}
