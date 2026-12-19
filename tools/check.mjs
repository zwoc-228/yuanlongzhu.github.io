import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from '../assets/three.module.js';
import {createModels} from '../models.js';
import {createStudioBackdrop} from '../studio-backdrop.js';
import {HOME_TRANSFORMS,homePose,posePaper} from '../scene-layout.js';
import {fitStudioCamera} from '../camera-rig.js';
import {headerMetrics} from '../liquid-header.js';
const models=createModels();
for(const [i,name,count] of [[0,'Cover',1],[0,'Pages',1],[2,'Sheet',2]]){
 assert.equal(models[i].children.filter(o=>o.name===name).length,count);
}
assert.deepEqual(models.map(m=>m.children.length),[2,4,2]);
const masses=models[1].children;
assert.equal(masses.length,4);
assert.equal(new Set(masses.map(m=>m.material.customProgramCacheKey())).size,4);
assert(masses.some(m=>m.material.transparent));
const blocks=masses.map(m=>new T.Box3().setFromObject(m));
const footprint=new T.Box3().setFromObject(models[1]).getSize(new T.Vector3());
assert(Math.abs(footprint.x-2.42)<.00001);
for(const [i,b] of blocks.entries()){
 const size=b.getSize(new T.Vector3());
 assert(Math.abs(size.z-1.39)<.00001);
 assert(Math.abs(size.x-1.09)<.00001);
 assert(Math.abs(b.min.y)<.005);
 assert(!blocks.slice(i+1).some(other=>other.intersectsBox(b)));
}
for(const model of models)model.traverse(o=>{
 if(!o.isMesh)return;
 for(const a of Object.values(o.geometry.attributes))assert(a.array.every(Number.isFinite),o.name);
});
const sweep=createStudioBackdrop(),p=sweep.geometry.attributes.position,n=sweep.geometry.attributes.normal;
assert(Math.abs(p.getY(0))<1e-6);assert(Math.abs(p.getZ(0)-26.2)<1e-6);
assert(Math.abs(p.getY(2))<1e-6);assert(Math.abs(p.getZ(2)+3.8)<1e-6);
assert.equal(n.getY(0),1);assert.equal(n.getY(2),1);assert.equal(n.getZ(n.count-1),1);
assert.equal(sweep.name,'Single-surface studio cyclorama');
for(const width of [360,390,768,1024,1440,1920,2560]){
 const gutter=Math.max(16,Math.min(32,width*.025));const side=Math.max(gutter,(width-1280)/2);
 for(const phase of [0,.25,.5,.75,1]){const m=headerMetrics(width,phase);assert.equal(m.center,width/2);assert(m.center+m.width/2<=width-side+.001);}
}
for(const [w,h] of [[390,844],[768,1024],[1024,768],[1440,900],[1920,1080]]){
 const boxes=models.map((m,i)=>{
   const f=HOME_TRANSFORMS[i],root=new T.Group(),pose=homePose(i,w,h);
   m.scale.set(f[2],f[3],f[5]);
   root.add(m);
   root.position.set(pose.x,0,pose.z);
   root.scale.setScalar(pose.s);
   root.rotation.y=pose.r;
   return new T.Box3().setFromObject(root);
 });
 const c=new T.PerspectiveCamera();
 fitStudioCamera(c,w,h,boxes);
 for(const box of boxes){
   for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
     const pt=new T.Vector3(x,y,z).project(c);
     assert(Math.abs(pt.x)<=.916&&Math.abs(pt.y)<.8,'Home object clipped');
   }
 }
 const blocksPose=homePose(1,w,h);
 const viewAngle=Math.atan2(-blocksPose.x,c.position.z-blocksPose.z);
 assert(Math.abs(viewAngle-blocksPose.r)<.08,'Blocks should face the camera');
 const transition=new T.Vector3(0,-.016,-3.8).project(c);
 console.log(`${w}x${h}: objects fit; cove starts at ${Math.round((1-transition.y)*h/2)}px`);
}
console.log('PASS: studio models, finite buffers, sweep continuity, shared header alignment.');
const source=fs.readFileSync('app.js','utf8');
const lift=source.slice(source.indexOf('function articulate('),source.indexOf('function pickModel('));
const advance=new Function('T','models','reduced','hoveredModel','partIndex=1',`
 const dockAmount=0;
 ${posePaper.toString()}
 const hoveredBlock=hoveredModel===1?models[1].children[0].children[partIndex]:null;
 const aimX=.8,aimY=-.6;
 const FRAME_RENDER=1,FRAME_REFLECTION=2,FRAME_ACTIVE=4;
 const syncContactShadows=()=>{}, markStaticShadowsDirty=()=>{};
 ${lift}
 for(let i=0;i<80;i++)if(!updateLift(1/60))return true;
 return false;
`);
const groups=createModels().map(m=>new T.Group().add(m));
const pieces=groups[1].children[0].children.map(m=>[m,m.position.y]);
for(const selected of [0,1,2,-1]){
 assert(advance(T,groups,false,selected));
 for(const [m,y] of pieces)assert.equal(m.position.y,y+(m.name==='Steel'&&selected===1?.19:0));
 const cover=groups[0].children[0].getObjectByName('Cover').geometry.attributes.position;
 let high=0;
 for(let j=0;j<cover.count;j++)high=Math.max(high,cover.getY(j));
 assert(selected===0?high>.7:high<.33);
 assert.equal(groups[2].children[0].children[1].rotation.y,.042+(selected===2?.16:0));
 assert(groups.every(g=>g.position.y===0));
}
assert(advance(T,groups,true,1));
assert(groups.every(g=>g.position.y===0));
console.log('PASS: hover lift, return to rest, reduced motion and idle.');

// Verify that the moving sheet maps back to its local origin and the
// stationary sheet keeps its own shadow during the entire gesture.
const {createContactShadows}=await import('../contact-shadows.js');
const roots=createModels().map((model,i)=>{
 const f=HOME_TRANSFORMS[i];
 model.scale.set(f[2],f[3],f[5]);
 return new T.Group().add(model);
});
const contacts=createContactShadows(roots);
const paper=roots[2].children[0],sheet=paper.children[1];
const steel=roots[1].children[0].getObjectByName('Steel'),baseY=steel.position.y;
for(const t of [0,.5,1,.25,0]){
 posePaper(paper,t);
 steel.position.y=baseY+t*.165;
 contacts.update();
 paper.children.forEach((part,j)=>{
   const inv=contacts.meshes[2].material.uniforms.invPlan.value[j];
   const center=part.position.clone().applyMatrix4(paper.matrix).applyMatrix4(inv);
   assert(center.length()<1e-6);
 });
 assert(Math.abs(contacts.meshes[1].material.uniforms.heights.value[1]-.165*t)<1e-6);
}
for(const t of [0,.1,.5,.9,1,.9,.5,.1,0]){
 roots.forEach(root=>{root.position.y=t*2;root.scale.setScalar(1-t*.9)});
 contacts.update(t);
 for(const mesh of contacts.meshes){
   assert.equal(mesh.visible,t<1);
   if(t<1)assert(Math.abs(mesh.material.uniforms.opacity.value-[.53,.56,.39][contacts.meshes.indexOf(mesh)]*(1-t)**2*(1+2*t))<1e-6);
   assert(Math.abs(mesh.position.y+.012)<1e-6);
 }
}
contacts.dispose();
const {createInkModels}=await import('../ink.js');
const ink=createInkModels();
const flat=ink.groups.map(m=>new T.Group().add(m));
posePaper(ink.groups[2]);
for(const selected of [0,1,2,-1]){
 assert(advance(T,flat,false,selected));
 assert.equal(ink.groups[0].userData.hinge.rotation.z,selected===0?.205:0);
 assert(Math.abs(ink.groups[2].children[1].position.x-.31-(selected===2?.17:0))<1e-6);
 assert.equal(ink.groups[1].getObjectByName('Steel').position.y,.002+.955/2+(selected===1?.19:0));
}
console.log('PASS: shadow continuity in both directions and all three ink interactions.');
for(const [i,m] of createModels().entries()){
 const f=HOME_TRANSFORMS[i];
 m.scale.set(f[2],f[3],f[5]);
 const size=new T.Box3().setFromObject(m).getSize(new T.Vector3());
 assert(Math.abs(size.x-2.432)<.003&&Math.abs(size.z-3.256)<.003);
}
assert(Math.abs(blocks[2].min.x-blocks[0].max.x-.24)<1e-5);
assert(Math.abs(blocks[1].min.z-blocks[0].max.z-.40)<1e-5);
for(const root of flat){
 root.traverse(m=>{
  if(!m.isMesh)return;
  const normals=m.geometry.attributes.normal;
  assert(normals.count>100);
  assert([...normals.array].every(Number.isFinite));
  assert(!m.castShadow);
 });
}
for(const [w,h] of [[390,844],[1363,936],[2048,990]]){
 const current=homePose(1,w,h);
 // In the four-object arc the blocks turn only enough to face the camera.
 assert(current.z<(w<h?7.18:.56));
 assert(Math.abs(current.r)<.14);
 for(const t of [0,.5,1]){
   ink.update(t,1,w,h);
   const uniforms=ink.groups[1].children[0].children[0].material.uniforms;
   assert(Math.abs(uniforms.pixel.value.x*w-uniforms.pixel.value.y*h)<1e-6);
 }
}
console.log('PASS: rounded ink surfaces, uniform contour width and front-facing blocks.');
const studioDesk=createInkModels(true);
for(const g of studioDesk.groups)g.traverse(node=>{
 assert(!['Contour','Ridge','Occluded'].includes(node.name));
});
console.log('PASS: studio desk renders material edges without drawing overlays.');
// Keep checking the optional drafting study, independent of the live finish.
const mixed=createInkModels(true,true);
const combined=mixed.groups.map(g=>new T.Group().add(g));
const grounding=createContactShadows(combined);
const eye=new T.PerspectiveCamera(27,1440/900,.1,200);
eye.position.set(0,9.4,14.2);eye.lookAt(0,.45,0);eye.updateMatrixWorld();
for(const t of [0,.5,.68,.85,1,.35,0]){
 mixed.update(t,2,1440,900,eye);
 grounding.update(t);
 for(const [i,g] of mixed.groups.entries()){
  assert.equal(grounding.meshes[i].visible,t<1);
  for(const mesh of g.children){
   const shader={...T.ShaderLib.physical,uniforms:{}};
   mesh.material.onBeforeCompile(shader);
   assert(shader.uniforms.swatch.value.isColor);
   if(t===1||t===0)assert.equal(shader.uniforms.lineDetail.value,1-t);
   assert(!/;#define/.test(shader.fragmentShader));
   if(mesh.name==='Aluminium'){
     assert(mesh.material.metalness===1&&mesh.material.roughness<.09);
     assert(shader.fragmentShader.includes('reflect(ray,N)'));
     g.updateMatrixWorld(true);
     mesh.onBeforeRender();
     assert(shader.uniforms.resinHalf.value.x>.5);
     const resin=g.getObjectByName('Steel');
     const start=shader.uniforms.toResin.value.clone(),y=resin.position.y;
     resin.position.y+=.19;
     g.updateMatrixWorld(true);
     mesh.onBeforeRender();
     assert(!start.equals(shader.uniforms.toResin.value));
     resin.position.y=y;
     g.updateMatrixWorld(true);
     mesh.onBeforeRender();
     assert(start.equals(shader.uniforms.toResin.value));
   }
   if(mesh.name==='Mist'){
     assert.equal(mesh.children.length,0);
     assert(shader.fragmentShader.includes('distToCore'));
     assert(!/penStroke|equator/.test(shader.fragmentShader));
     continue;
   }
   const contour=mesh.getObjectByName('Contour');
   assert(contour.material.transparent&&!contour.material.depthWrite);
   assert.equal(contour.visible,t<.82);
   assert(contour.geometry.drawRange.count>0);
   if(t===1||t===0)assert.equal(contour.material.uniforms.strength.value,1-t);
   if(i===1||mesh.name==='Cover'||mesh===mixed.groups[2].children[0]){
     const hidden=mesh.getObjectByName('Occluded');
     assert.equal(hidden.visible,t<.64);
     assert.equal(hidden.material.depthFunc,T.GreaterDepth);
     if(i===2)assert.equal(hidden.geometry,contour.geometry);
     if(i===1)assert.equal(hidden.geometry,mesh.getObjectByName('Ridge').geometry);
   }
  }
 }
}

// Check projected silhouette segments independently: cancel shared edges of
// the front-facing triangles and compare the boundary with the actual stroke.
function checkBoundary(mesh,camera){
 const p=mesh.geometry.attributes.position;
 const coords=attr=>Array.from({length:attr.count},(_,i)=>new T.Vector3().fromBufferAttribute(attr,i));
 const key=v=>v.toArray().map(n=>Math.round(n*1e5)).join(',');
 const edge=(a,b)=>[a,b].sort().join('/');
 const vertices=coords(p),keys=vertices.map(key),surface=new Set(keys),boundary=new Set();
 const screen=vertices.map(v=>v.applyMatrix4(mesh.matrixWorld).project(camera));
 for(let k=0;k<p.count;k+=3){
   const [a,b,c]=[screen[k],screen[k+1],screen[k+2]];
   if(new T.Triangle(a,b,c).getNormal(new T.Vector3()).z<=0)continue;
   for(let j=0;j<3;j++){
     const pair=edge(keys[k+j],keys[k+(j+1)%3]);
     if(!boundary.delete(pair))boundary.add(pair);
   }
 }
 for(const line of mesh.children){
   const g=line.geometry,points=coords(g.attributes.position).map(key);
   for(const point of points)assert(surface.has(point),mesh.name+' off-surface stroke');
   if(line.name!=='Contour')continue;
   const indices=g.index.array;
   for(let k=0;k<g.drawRange.count;k+=6){
     assert(boundary.delete(edge(points[indices[k]],points[indices[k+2]])),mesh.name+' misplaced contour');
   }
   assert.equal(boundary.size,0,mesh.name+' incomplete contour');
 }
}
// Run the same canvas hit test and physics used by the browser, including
// the contact shadow of each inclined base and the gap between columns.
const makePointer=new Function('T','models','camera','innerWidth','innerHeight',`
 const dockAmount=0;
 ${posePaper.toString()}
 let hoveredModel=-1,state='home',renderer=null,runtime=null,reduced=false;
 const raycaster=new T.Raycaster(),pointer=new T.Vector2(),hitPoint=new T.Vector3();
 const FRAME_ACTIVE=4,FRAME_RENDER=1,FRAME_REFLECTION=2;
 ${source.slice(source.indexOf('function getProjectedScreenBox'),source.indexOf('function syncHomeLabels'))}
 ${source.slice(source.indexOf('function restingBlocks'),source.indexOf('function updateHomeComposition'))}
 ${source.slice(source.indexOf('let aimX='),source.indexOf('let dockAmount='))}
 const homeHitBoxes=models.map((root,i)=>i===1?restingBlocks(root.children[0]).expandByScalar(.08):new T.Box3().setFromObject(root.children[0]));
 return function move(p,ticks=90){
   const e={clientX:(p.x+1)*innerWidth/2,clientY:(1-p.y)*innerHeight/2};
   hoverModel(pickModel(e),e);
   for(let i=0;i<ticks;i++)if(!updateLift(1/60))break;
   models[1].updateMatrixWorld(true);
   return hoveredBlock;
 };
`);
for(const [width,height] of [[1440,900],[390,844]]){
 combined.forEach((root,i)=>{
   const f=HOME_TRANSFORMS[i],pose=homePose(i,width,height);
   root.children[0].scale.set(f[2],f[3],f[5]);
   root.position.set(pose.x,0,pose.z);root.rotation.y=pose.r;root.scale.setScalar(pose.s);
   root.updateMatrixWorld(true);
 });
 fitStudioCamera(eye,width,height,combined.map(r=>new T.Box3().setFromObject(r.children[0])));
 const move=makePointer(T,combined,eye,width,height);
 const parts=combined[1].children[0].children;
 const localHit=(part,x,z)=>new T.Vector3(x,part.geometry.boundingBox.max.y,z).applyMatrix4(part.matrixWorld).project(eye);
 const targets=parts.map(part=>localHit(part,0,0));
 for(const j of [0,2,3,1]){
   const part=parts[j];
   assert.equal(move(targets[j]),part,part.name+' selection');
   const right=localHit(part,.36,-.25),left=localHit(part,-.36,.25);
   assert.equal(move(right),part);
   const pitch=part.rotation.x;
   assert(part.rotation.z>0);
   assert.equal(move(left),part);
   assert(part.rotation.z<0&&part.rotation.x<pitch);
   assert(Math.max(Math.abs(part.rotation.x),Math.abs(part.rotation.z))<.05);
   grounding.update(0);
   mixed.update(0,1,width,height,eye);
   const u=grounding.meshes[1].material.uniforms;
   parts.forEach((item,k)=>{
     assert.equal(item.position.y,item.userData.baseY+(k===j?.19:0));
     if(k!==j)assert(item.rotation.x===0&&item.rotation.z===0);
     if(item.name!=='Mist')checkBoundary(item,eye);
     const pt=new T.Vector3(.49,item.geometry.boundingBox.min.y,-.64).applyMatrix4(item.matrix).applyMatrix4(mixed.groups[1].matrix);
     const height=pt.y-.002;
     pt.y=0;pt.applyMatrix4(u.invPlan.value[k]);
     assert(Math.abs(pt.x-.49)<1e-6&&Math.abs(pt.z+.64)<1e-6);
     const slope=u.slope.value[k];
     assert(Math.abs(height-u.heights.value[k]-pt.x*slope.x-pt.z*slope.y)<1e-6);
   });
 }
 for(const j of [2,1,3,0])assert.equal(move(targets[j],3),parts[j]);
 assert.equal(move(new T.Vector3(0,0,0)),null);
 for(const part of parts)assert(part.position.y===part.userData.baseY&&!part.rotation.x&&!part.rotation.z);
 for(const index of [0,1,2,-1]){
   assert(advance(T,combined,false,index));
   mixed.update(0,1,width,height,eye);
   for(const group of mixed.groups)for(const mesh of group.children){
     if(mesh.name!=='Mist')checkBoundary(mesh,eye);
   }
 }
}
console.log('PASS: all four blocks pick independently, track tilt and shadow, and settle after quick crossings.');
console.log('PASS: desktop and mobile contours exactly follow projected triangle boundaries at rest and on hover.');
const acrylic=mixed.groups[1].getObjectByName('Steel');
assert(advance(T,combined,false,1));
assert.deepEqual(acrylic.userData.glint.toArray(),[.8,-.6]);
assert(advance(T,combined,false,-1));
assert.deepEqual(acrylic.userData.glint.toArray(),[0,0]);
console.log('PASS: shaded contours share model geometry and contact shadows.');
const original=createModels();
posePaper(original[2]);
for(const i of [0,2]){
 const current=mixed.groups[i];
 assert.equal(current.children.length,original[i].children.length);
 current.children.forEach((mesh,j)=>{
  const ref=original[i].children[j];
  assert.equal(mesh.name,ref.name);
  assert(mesh.position.distanceTo(ref.position)<1e-6);
  assert(mesh.geometry.attributes.position.array.every((v,k)=>Math.abs(v-ref.geometry.attributes.position.array[k])<1e-6));
  assert.equal(mesh.material.color.getHex(),ref.material.color.getHex());
 });
}
console.log('PASS: studio and hybrid book and paper geometry match after interaction.');
