import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as T from '../assets/three.module.js';
import {homePose} from '../scene-layout.js';
import {createModels} from '../models.js';
const src=fs.readFileSync('app.js','utf8');
assert.match(src,/navigate\('preview', bestIndex\)/);
assert.match(src,/navigate\('preview', \+b.dataset.category\)/);
assert.match(src,/\$\('#enter'\).onclick = \(\) => navigate\('index'\)/);
assert.match(src,/h\[1\]==='preview'/);
const snippet=src.slice(src.indexOf('function getTargets()'),src.indexOf('function updateScene('));
const run=new Function('T','models','home','selected','innerWidth','innerHeight','reduced','assert',`
 let state='preview',transition,now=0;
 const performance={now:()=>now}, document={documentElement:{dataset:{}},body:{classList:{add(){},remove(){}},style:{setProperty(){}}}};
 const floorReflection=null,runtime=null,FRAME_ACTIVE=4,FRAME_RENDER=1,FRAME_REFLECTION=2;
 const syncContactShadows=()=>{},markStaticShadowsDirty=()=>{}, smooth=t=>t*t*(3-2*t);
 ${snippet}
 for(const stage of ['preview','index','preview','home']){
   state=stage;
   const target=getTargets();
   if(stage==='preview'){
     assert(target[selected].s>home[selected].s);
     assert(innerWidth<=760?target[selected].x===0:target[selected].x>0);
     target.forEach((p,i)=>{if(i!==selected)assert(p.x===home[i].x && p.alpha===0)});
   }
   startTransition();updateTransition(.016);
   if(!reduced){
     assert(transition);
     now+=230;updateTransition(.016);
     assert(transition);
     now+=550;updateTransition(.016);
   }
   assert.equal(transition,null);
   models.forEach((m,i)=>assert.equal(m.visible,!!target[i].alpha));
   models.forEach((m,i)=>assert(Math.abs(m.position.x-target[i].x)<1e-6 && Math.abs(m.scale.x-target[i].s)<1e-6));
 }
`);
for(const [w,h] of [[390,844],[1440,900]])for(let i=0;i<3;i++)for(const reduced of [true,false]){
 const models=createModels(),home=models.map((m,j)=>homePose(j,w,h));
 models.forEach((m,j)=>{m.position.set(home[j].x,0,home[j].z);m.scale.setScalar(home[j].s)});
 run(T,models,home,i,w,h,reduced,assert);
}
console.log('PASS: preview, index, reverse navigation, reduced motion.');
