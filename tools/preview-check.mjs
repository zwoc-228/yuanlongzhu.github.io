import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as T from '../assets/three.module.js';
import {HOME_TRANSFORMS,posePaper,restProfile,deskSlots,placeOnDesk} from '../scene-layout.js';
import {fitStudioCamera} from '../camera-rig.js';
import {createModels} from '../models.js';
const src=fs.readFileSync('app.js','utf8');
assert.match(src,/navigate\('index', bestIndex\)/);
assert.match(src,/navigate\('index', \+b.dataset.category\)/);
const snippet=src.slice(src.indexOf('let dockAmount='),src.indexOf('function updateScene('));
const run=new Function('T','models','home','camera','innerWidth','innerHeight','reduced','assert',`
 let state='home',transition,now=0;
 const slot=i=>({top:18,left:innerWidth/2-90+i*60,width:60,height:60});
 const performance={now:()=>now}, document={querySelector:s=>({getBoundingClientRect:()=>slot(Number(s.match(/[012]/)[0]))}),documentElement:{dataset:{}},body:{classList:{add(){},remove(){}},style:{setProperty(){}}}};
 const floorReflection=null,runtime=null,FRAME_ACTIVE=4,FRAME_RENDER=1,FRAME_REFLECTION=2;
 const syncContactShadows=()=>{},markStaticShadowsDirty=()=>{}, smooth=t=>t*t*(3-2*t);
 ${posePaper.toString()}
 ${snippet}
 const blocks=models[1].children[0].children;
 const pose=block=>[block.position.y,block.rotation.x,block.rotation.z,...(block.userData.glint?.toArray()??[])];
 blocks[1].userData.glint=new T.Vector2();
 const flat=blocks.map(pose);
 for (const route of ['index','home','index','home']){
   state=route;
   if(!reduced&&route==='index'){
     // Clicking mid-sweep can leave several pieces at different heights.
     blocks.forEach((block,j)=>{
       block.userData.baseY=flat[j][0];
       block.position.y+=.04*(j+1);
       block.rotation.set(.014*j,0,-.01*j);
       block.userData.glint?.set(.62,-.36);
       block.userData.velocity=[.3,.05,-.01,.6,-.2];
     });
   }
   const before=blocks.map(pose);
   const dockPositions=models.map(root=>root.position.clone());
   startTransition();updateTransition();
   if(!reduced)assert.deepEqual(blocks.map(pose),before,'No jump on first dock frame');
   if(route==="home"&&!reduced)models.forEach((root,i)=>assert(root.position.distanceTo(dockPositions[i])<1e-6,"No jump on first return frame"));
   now+=340;updateTransition();
   if(!reduced)assert(Math.abs(dockAmount-.5)<.001);
   blocks.forEach((block,i)=>{
     pose(block).forEach((value,j)=>assert(Math.abs(value-flat[i][j])<1e-9));
     assert(!block.userData.velocity?.some(Boolean));
   });
   now+=340;updateTransition();
   assert.equal(transition,null);
   const [back,front]=models[2].children[0].children;
   assert(Math.abs(front.position.x-(state==='home'?.31:.09))<1e-6);
   assert(Math.abs(front.position.z-(state==='home'?.29:.09))<1e-6);
   assert.equal(back.position.x,-front.position.x);
   assert.equal(back.position.z,-front.position.z);
   models.forEach((root,i)=>{
    if(state==='home'){
      assert(root.position.distanceTo(new T.Vector3(home[i].x,0,home[i].z))<.00001);
      assert(Math.abs(root.scale.x-home[i].s)<.00001);
      assert(Math.abs(root.scale.y-home[i].depth)<.00001&&Math.abs(root.scale.z-home[i].depth)<.00001);
    }else{
      const point=root.position.clone().project(camera);
      assert(Math.abs((point.x+1)*innerWidth/2-slot(i).left-30)<.001);
      assert(Math.abs((1-point.y)*innerHeight/2-slot(i).top-30)<.001);
      const normal=new T.Vector3(0,1,0).applyQuaternion(root.quaternion).transformDirection(camera.matrixWorldInverse);
      assert(normal.z>.99999);
    }
   });
 }
`);
for(const [w,h] of [[320,568],[390,844],[1440,900],[2048,987]])for(const reduced of [false,true]){
 const models=createModels().map((m,i)=>{
   const f=HOME_TRANSFORMS[i];
   m.scale.set(f[2],f[3],f[5]);
   if(i===2)posePaper(m);
   return new T.Group().add(m);
 });
 const c=new T.OrthographicCamera(-1,1,1,-1,.1,200);fitStudioCamera(c,w,h);
 const slots=deskSlots(w,h);
 const home=models.map((m,j)=>placeOnDesk(c,w,h,slots[j],restProfile(m)));
 run(T,models,home,c,w,h,reduced,assert);
}
console.log('PASS: model centering, top projection, reverse navigation and reduced motion.');
