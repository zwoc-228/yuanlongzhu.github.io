import {createDeskPin} from '../desk-pin.js';
globalThis.document={createElement:()=>({getContext:()=>({
 createRadialGradient:()=>({addColorStop(){}}),fillRect(){}
})})};
import assert from 'node:assert/strict';
import * as T from '../assets/three.module.js';
import {createModels} from '../models.js';
import {HOME_TRANSFORMS,homePose} from '../scene-layout.js';
import {fitStudioCamera} from '../camera-rig.js';
for(const [w,h] of [[320,568],[375,667],[390,844],[430,932],[760,1024],[844,390],[1440,900],[2048,985],[2560,1232]]){
 const boxes=createModels().map((m,i)=>{const f=HOME_TRANSFORMS[i],pose=homePose(i,w,h),root=new T.Group();m.scale.set(f[2],f[3],f[5]);root.add(m);root.position.set(pose.x,0,pose.z);root.rotation.y=pose.r;root.scale.setScalar(pose.s);return new T.Box3().setFromObject(root);});
 if(w<=760)for(const b of boxes)assert(b.min.z>-3.8,'Model intersects cyclorama bend');
 const c=new T.PerspectiveCamera();fitStudioCamera(c,w,h,boxes);
 const screen=boxes.map(b=>{const points=[];for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){const v=new T.Vector3(x,y,z).project(c);points.push({x:(v.x+1)*w/2,y:(1-v.y)*h/2});}return {left:Math.min(...points.map(p=>p.x)),right:Math.max(...points.map(p=>p.x)),top:Math.min(...points.map(p=>p.y)),bottom:Math.max(...points.map(p=>p.y))};});
 for(const b of screen){assert(b.left>0&&b.right<w);assert(b.top>h*.1&&b.bottom<h*.9);}
 if(w<=760){for(let i=0;i<2;i++){const gap=screen[i+1].top-screen[i].bottom;assert(gap>=58,`Labels overlap at ${w}x${h}: ${gap}`);}for(const b of screen)assert(Math.abs((b.left+b.right)/2-w/2)<3);}
 const anchor={style:{}},scene=new T.Scene(),paper=screen[2];
 const slot={getBoundingClientRect:()=>({left:w/2+68,top:16,width:80,height:44})};
 const pin=createDeskPin(scene,anchor,slot);
 pin.layout(c,{maxX:paper.right,minY:paper.top,height:paper.bottom-paper.top},w,h);
 pin.pose(0,0);
 assert(Math.abs(scene.children[0].position.y)<1e-9);
 const assembly=scene.children[0],body=assembly.children[0],mark=body.getObjectByName('Pin cutout');
 const edge=body.getObjectByName('Contour');
 assert(edge.geometry.drawRange.count>0,'No pin contour');
 assert(!mark.visible);
 const angle=()=>{
   assembly.updateMatrixWorld(true);
   const a=new T.Vector3().applyMatrix4(body.matrixWorld).project(c);
   const b=new T.Vector3(0,1,0).applyMatrix4(body.matrixWorld).project(c);
   return Math.atan2((b.x-a.x)*w,(b.y-a.y)*h);
 };
 assert(Math.abs(angle()-.23)<1e-6,'Projected pin angle changed '+w+' '+angle());
 pin.pose(0,1);
 assert(angle()<.23,'Pin tilt did not respond to hover');
 assert(edge.geometry.drawRange.count>0);
 const x=parseFloat(anchor.style.left),y=parseFloat(anchor.style.top);
 assert(x>paper.right&&x+parseFloat(anchor.style.width)/2<=w&&y>0&&y<h-65,'Pin fit '+w+' '+x+' paper '+paper.right);
 for(const t of [0,.1,.5,.9,1]){
  pin.pose(t,0);
  const root=scene.children[0];
  assert(root.scale.x>0&&Number.isFinite(root.position.length()));
  if(t===1){
   assert(!body.children[0].visible&&mark.visible&&mark.material.opacity===1);
   assert(mark.geometry.type==='ShapeGeometry');
   assert(!assembly.children[1].visible&&!assembly.children[2].visible,'Dock retains shadows or strokes');
  }
 }
 console.log(w,h,JSON.stringify(screen.map(b=>({top:Math.round(b.top),bottom:Math.round(b.bottom)}))));
}
console.log('PASS: desktop and mobile pin contours, inclination, tap area and flat navigation mark.');
