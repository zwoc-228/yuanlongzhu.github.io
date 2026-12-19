import * as T from './assets/three.module.js';
import {depthSlope,verticalSlope} from './camera-rig.js';
export const deskRatio=.87;
// The model dimensions also set the scale of the four navigation marks.
// x, z, scaleX, scaleY, yaw, scaleZ.
export const HOME_TRANSFORMS=[
 [-5.24,.71,1,.87,0,1],
 [-1.76,-.18,1.005,1,0,1.024],
 [1.76,-.74,.885,1.085,0,.947]
];

// Initial world-space poses for the camera fit. Final spacing is in screen pixels.
export function homePose(index,width,height=844){
 const f=HOME_TRANSFORMS[index];
 if(width<height)return {
   x:0,z:[-1.2,5.27,10.10][index],
   r:0,s:[.96,.83,.80][index]
 };
 return {x:f[0],z:f[1],r:f[4],s:[.81,.845,.79][index]};
}

// Fan the sheets around their common centre. As they approach the dock
// bring them back into the same footprint as the other plan symbols.
export function posePaper(model,open=0,fold=0){
 const [back,front]=model.children;
 const dx=.09+.22*(1-fold),dz=.09+.20*(1-fold);
 back.position.x=-dx;
 back.position.z=-dz;
 front.position.x=dx+open*.17;
 front.position.z=dz-open*.10;
 back.rotation.y=-.042*fold;
 front.rotation.y=.042*fold+open*.16;
}

// Space centres in the rendered image, including the unfolded paper and the
// entire cluster of pins. The dock has a separate set of targets.
export function deskSlots(w,h){
 const portrait=w<h;
 const pitch=portrait?(h-68)*.225:Math.min(.224*w,.535*h);
 const size=portrait?Math.min(w*.35,pitch*.66):pitch*.625;
 return [0,1,2,3].map(i=>({
   x:w/2+(portrait?0:(i-1.5)*pitch),
   y:portrait?(h-68)/2+(i-1.5)*pitch:h/2,
   size,height:size*deskRatio
 }));
}

// Cache the real silhouette once, including rounded edges. The orthographic
// viewing direction is invariant across phone, tablet and desktop widths.
export function restProfile(group){
 const profile=new T.Box2(),p=new T.Vector3(),point=new T.Vector2();
 group.updateWorldMatrix(true,true);
 const inv=group.matrixWorld.clone().invert();
 group.traverse(mesh=>{
   if(!mesh.isMesh||mesh.parent.isMesh||mesh.geometry.type==='PlaneGeometry')return;
   const m=new T.Matrix4().multiplyMatrices(inv,mesh.matrixWorld);
   const positions=mesh.geometry.attributes.position;
   for(let i=0;i<positions.count;i++){
     p.fromBufferAttribute(positions,i).applyMatrix4(m);
     profile.expandByPoint(point.set(p.x,depthSlope*p.z-verticalSlope*p.y));
   }
 });
 return profile;
}

// Projected height depends on both depth and elevation. Scale those together
// so the base stays on the desk and the shadow tracks the same footprint.
export function placeOnDesk(camera,w,h,slot,profile){
 const unit=(camera.top-camera.bottom)/h;
 const extent=profile.getSize(new T.Vector2()),mid=profile.getCenter(new T.Vector2());
 const s=unit*slot.size/extent.x,depth=unit*slot.height/extent.y;
 const box=new T.Box2().setFromCenterAndSize(new T.Vector2(slot.x,slot.y),new T.Vector2(slot.size,slot.height));
 return {x:(slot.x-w/2)*unit-mid.x*s,z:((slot.y-h/2)*unit-mid.y*depth)/depthSlope,r:0,s,depth,box};
}
