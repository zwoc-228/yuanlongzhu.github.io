import {createDeskPin} from '../desk-pin.js';
globalThis.document={createElement:()=>({getContext:()=>({
 createRadialGradient:()=>({addColorStop(){}}),fillRect(){}
})})};
import assert from 'node:assert/strict';
import * as T from '../assets/three.module.js';
import {createInkModels} from '../ink.js';
import {createModels} from '../models.js';
import {HOME_TRANSFORMS,homePose,posePaper,deskSlots,restProfile,placeOnDesk} from '../scene-layout.js';
import {fitStudioCamera} from '../camera-rig.js';
for(const makeGroups of [createModels,()=>createInkModels(true).groups])
for(const [w,h] of [[320,568],[375,667],[390,844],[430,932],[500,1233],[760,1024],[820,1180],[568,320],[844,390],[768,768],[1024,768],[1363,936],[1440,900],[2048,985],[2048,988],[2560,1232],[3440,1040]]){
 const roots=makeGroups().map((m,i)=>{const f=HOME_TRANSFORMS[i],pose=homePose(i,w,h),root=new T.Group();if(i===2)posePaper(m);m.scale.set(f[2],f[3],f[5]);root.add(m);root.position.set(pose.x,0,pose.z);root.rotation.y=pose.r;root.scale.setScalar(pose.s);root.userData.profile=restProfile(root);return root;});
 const rough=roots.map(r=>new T.Box3().setFromObject(r));
 const portrait=w<h;
 if(portrait)for(const b of rough)assert(b.min.z>-3.8,'Model intersects cyclorama bend');
 const c=new T.OrthographicCamera();fitStudioCamera(c,w,h);
 const slots=deskSlots(w,h);
 const screen=roots.map((root,i)=>{
   const slot=slots[i];
   const fit=placeOnDesk(c,w,h,slot,root.userData.profile);
   root.position.set(fit.x,0,fit.z);
   root.scale.set(fit.s,fit.depth,fit.depth);
   root.updateMatrixWorld(true);
   return projected([root]);
 });
 function projected(items){
   const b=new T.Box2(),v=new T.Vector3(),pt=new T.Vector2();
   for(const item of items)item.traverse(o=>{
     if(!o.isMesh||!o.geometry)return;
     const p=o.geometry.attributes.position;
     for(let n=0;n<p.count;n++){
       v.fromBufferAttribute(p,n).applyMatrix4(o.matrixWorld).project(c);
       b.expandByPoint(pt.set((1+v.x)*w/2,(1-v.y)*h/2));
     }
   });
   return {left:b.min.x,right:b.max.x,top:b.min.y,bottom:b.max.y};
 }
 for(const b of screen){assert(b.left>0&&b.right<w);assert(b.top>h*.055&&b.bottom<h*.9);}
 const anchor={style:{}},scene=new T.Scene(),book=screen[0];
 const centre=b=>[(b.left+b.right)*.5,(b.top+b.bottom)*.5];
 const layout=slots[3];
 const slot={getBoundingClientRect:()=>({left:w/2+68,top:16,width:80,height:44})};
 const pin=createDeskPin(scene,anchor,slot),lifts=new Float32Array(5);
 pin.layout(c,layout,w,h);
 pin.pose(0,lifts);
 assert(Math.abs(scene.children[0].position.y)<1e-9);
 const assembly=scene.children[0],body=assembly.children[0],mark=body.getObjectByName('Pin cutout');
 assert(!body.getObjectByName('Contour'));
 assert(!mark.visible);
 const angle=()=>{
   assembly.updateMatrixWorld(true);
   const a=new T.Vector3().applyMatrix4(body.matrixWorld).project(c);
   const b=new T.Vector3(0,1,0).applyMatrix4(body.matrixWorld).project(c);
   return Math.atan2((b.x-a.x)*w,(b.y-a.y)*h);
 };
 assert(Math.abs(angle())<1e-6,'Projected pin angle changed '+w+' '+angle());
 const x=parseFloat(anchor.style.left),y=parseFloat(anchor.style.top);
 const rx=parseFloat(anchor.style.width)/2,ry=parseFloat(anchor.style.height)/2;
 assert(rx>=22&&ry>=22&&x-rx>0&&x+rx<w&&y-ry>0&&y+ry<h-60,'Pin fit '+w+'×'+h);
 const centres=[...screen.map(centre),[x,y]];
 const along=centres.map(p=>p[portrait?1:0]),across=centres.map(p=>p[portrait?0:1]);
 const pitch=(along[3]-along[0])/3;
 for(let i=1;i<4;i++){
   assert(Math.abs(along[i]-along[i-1]-pitch)<pitch*.15,'Uneven spacing at '+w+'×'+h);
   const next=i===3?(portrait?y-ry:x-rx):(portrait?screen[i].top:screen[i].left);
   assert(next-(portrait?screen[i-1].bottom:screen[i-1].right)>6,'Overlapping targets at '+w+'×'+h);
 }
 for(const [i,pt] of centres.entries()){
   const dx=pt[0]-slots[i].x,dy=pt[1]-slots[i].y;
   assert(Math.max(Math.abs(dx),Math.abs(dy))<Math.max(2,slots[i].size*.012),'Projected centre off '+[w,h,i,dx,dy]);
 }
 assert(Math.max(...across)-Math.min(...across)<3,'Not on a common axis');
 const mid=(along[0]+along[3])/2;
 if(!portrait)assert(Math.abs(mid-w/2)<1.5&&Math.abs(across[0]-h/2)<1.5);
 const scatter=assembly.getObjectByName('Loose pins');
 const fallen=scatter.children.filter(o=>o.isGroup);
 assert.equal(fallen.length,4);
 const pinBox=projected(fallen);
 const actual=centre(pinBox);
 for(const [i,b] of [...screen,pinBox].entries()){
   const {size,height}=slots[0];
   assert(Math.abs(b.right-b.left-size)<.05 && Math.abs(b.bottom-b.top-height)<.05,'Unequal size '+[i,w,h]);
   if(i<3)assert.equal(roots[i].rotation.y,0);
 }
 assert(roots[2].children[0].children.every(p=>p.rotation.y===0));
 if(w===2048&&h===988)console.log('Visible extents', [...screen,pinBox].map(b=>[b.right-b.left,b.bottom-b.top]));
 assert(Math.abs(actual[0]-x)<1.2&&Math.abs(actual[1]-y)<1.2,'Pin cluster centre '+[w,h,x,y,...actual]);
 assert.equal(scatter.children.filter(o=>o.isMesh).length,4);
 assert.equal(assembly.children.filter(o=>o.isLine).length,0,'Ground ring');
 const atRest=fallen.map(o=>o.matrixWorld.clone());
 for(const item of fallen){
   const head=item.getObjectByName('Pushpin');
   assert(!head.getObjectByName('Contour'));
   let low=Infinity;
   for(const mesh of item.children){
     const attr=mesh.geometry.attributes.position,v=new T.Vector3();
     for(let n=0;n<attr.count;n++){
       v.fromBufferAttribute(attr,n).applyMatrix4(mesh.matrixWorld);
       low=Math.min(low,v.y);
       v.project(c);
       if(Math.abs((v.x+1)*w/2-x)>rx||Math.abs((1-v.y)*h/2-y)>ry){
         assert.fail('Pin outside hit area at '+w+'×'+h);
       }
     }
   }
   assert(Math.abs(low)<.001*assembly.scale.x,'Floating or submerged pin');
 }
 const allPins=[body,...fallen];
 allPins.forEach((pinBody,j)=>{
   const centre=new T.Vector3(0,.62,0).applyMatrix4(pinBody.matrixWorld).project(c);
   assert.equal(pin.pick((centre.x+1)*w/2,(1-centre.y)*h/2),j,'Wrong pin picked');
   lifts[j]=1;
   pin.pose(0,lifts);
   assembly.updateMatrixWorld(true);
   fallen.forEach((o,i)=>assert.equal(!o.matrixWorld.equals(atRest[i]),i+1===j));
   lifts[j]=0;pin.pose(0,lifts);assembly.updateMatrixWorld(true);
 });
 lifts[0]=1;pin.pose(0,lifts);
 assert(angle()<-.07,'Pin tilt did not respond to hover');
 lifts[0]=0;
 for(const t of [0,.1,.25,.5,.9,1,.5,.18,0]){
  pin.pose(t,lifts);
  const root=scene.children[0];
  assert(root.scale.x>0&&Number.isFinite(root.position.length()));
  if(t===1){
   assert(!body.children[0].visible&&mark.visible&&mark.material.opacity===1);
   assert(mark.geometry.type==='ShapeGeometry');
   const visible=[];
   assembly.traverseVisible(o=>{if(o.isMesh||o.isLine)visible.push(o)});
   assert.deepEqual(visible,[mark],'Dock must contain just one flat pin');
  }
 }
 pin.layout(c,layout,w,h);
 pin.pose(0,lifts);
 assembly.updateMatrixWorld(true);
 assert(scatter.visible&&scatter.scale.x===1);
 assert(fallen.every((o,i)=>o.matrixWorld.equals(atRest[i])),'Pins jump on return or resize');
 console.log(w,h,centres.map(p=>p.map(Math.round).join(',')).join('   '));
}
console.log('PASS: straight alignment, grounded scatter, independent pin lifts, hit area, stable return and single flat mark.');
