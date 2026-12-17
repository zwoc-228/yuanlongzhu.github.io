import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as T from '../assets/three.module.js';
import {homePose} from '../scene-layout.js';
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
 ${snippet}
 for (const route of ['index','home','index','home']){
   state=route;
   const dockPositions=models.map(root=>root.position.clone());
   startTransition();updateTransition();
   if(route==="home"&&!reduced)models.forEach((root,i)=>assert(root.position.distanceTo(dockPositions[i])<1e-6,"No jump on first return frame"));
   now+=340;updateTransition();
   if(!reduced)assert(Math.abs(dockAmount-.5)<.001);
   now+=340;updateTransition();
   assert.equal(transition,null);
   models.forEach((root,i)=>{
    if(state==='home'){
      assert(root.position.distanceTo(new T.Vector3(home[i].x,0,home[i].z))<.00001);
      assert(Math.abs(root.scale.x-home[i].s)<.00001);
    }else{
      const point=root.position.clone().project(planCamera);
      assert(Math.abs((point.x+1)*innerWidth/2-slot(i).left-30)<.001);
      assert(Math.abs((1-point.y)*innerHeight/2-slot(i).top-30)<.001);
      const normal=new T.Vector3(0,1,0).applyQuaternion(root.quaternion).transformDirection(planCamera.matrixWorldInverse);
      assert(normal.z>.99999);
    }
   });
 }
`);
for(const [w,h] of [[320,568],[390,844],[1440,900],[2048,987]])for(const reduced of [false,true]){
 const models=createModels().map(m=>new T.Group().add(m)),home=models.map((m,j)=>homePose(j,w,h));
 const c=new T.PerspectiveCamera(27,w/h,.1,200);fitStudioCamera(c,w,h);
 run(T,models,home,c,w,h,reduced,assert);
}
console.log('PASS: model centering, top projection, reverse navigation and reduced motion.');
