import * as T from './assets/three.module.js';
// The model dimensions also set the scale of the four navigation marks.
// x, z, scaleX, scaleY, yaw, scaleZ.
export const HOME_TRANSFORMS=[
 [-5.24,.71,1,.87,.39,1],
 [-1.76,-.18,1.005,1,.11,1.024],
 [1.76,-.74,.885,1.085,-.235,.947]
];

// Place the two inner objects on a shallow arc. Account for the extra
// height of the blocks and for the eye-level change in portrait.
export function homePose(index,width,height=844){
 const f=HOME_TRANSFORMS[index];
 if(width<height)return {
   x:0,z:[-1.2,5.27,10.10][index],
   r:[.14,0,-.11][index],s:[.96,.83,.80][index]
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
 front.rotation.y=.042+open*.16;
}

// Space centres in the rendered image, including the unfolded paper and the
// entire cluster of pins. The dock has a separate set of targets.
export function deskSlots(w,h){
 if(w<h){
   const span=h-68;
   return [0,1,2,3].map(i=>({x:w/2,y:span*(.1625+.225*i),size:Math.min(w*.35,span*.15)}));
 }
 const pitch=Math.min(.224*w,.535*h);
 return [0,1,2,3].map(i=>({
   x:w/2+(i-1.5)*pitch,y:h*.512+(i===0||i===3?1:-1)*pitch*.123,
   size:pitch*.69
 }));
}

// Capture only the solid meshes at rest. The linework and the contact
// shadows do not change the anchor when a sheet opens or a block lifts.
export function restCorners(group){
 const points=[];
 group.updateMatrixWorld(true);
 const inv=new T.Matrix4().copy(group.matrixWorld).invert();
 group.traverse(mesh=>{
   if(!mesh.isMesh||mesh.parent.isMesh)return;
   const g=mesh.geometry;
   if(!g.boundingBox)g.computeBoundingBox();
   const {min:a,max:b}=g.boundingBox;
   const m=new T.Matrix4().multiplyMatrices(inv,mesh.matrixWorld);
   for(const x of [a.x,b.x])for(const y of [a.y,b.y])for(const z of [a.z,b.z])
     points.push(new T.Vector3(x,y,z).applyMatrix4(m));
 });
 return points;
}

// Correct the perspective of each individual silhouette without lifting any
// object off the desk. This is evaluated on layout, never on animation frames.
export function placeOnDesk(camera,w,h,slot,points,yaw,size,scale=1){
 const ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0),0);
 const origin=new T.Vector3(),v=new T.Vector3(),pixel=new T.Vector2();
 const transform=new T.Matrix4(),project=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
 const turn=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),yaw);
 let x=slot.x,y=slot.y,box;
 for(let step=0;step<6;step++){
   ray.setFromCamera(pixel.set(x*2/w-1,1-y*2/h),camera);
   ray.ray.intersectPlane(plane,origin);
   transform.compose(origin,turn,v.setScalar(scale)).premultiply(project);
   box=new T.Box2();
   for(const point of points){
     v.copy(point).applyMatrix4(transform);
     box.expandByPoint(pixel.set((1+v.x)*w/2,(1-v.y)*h/2));
   }
   box.getCenter(pixel);
   x+=slot.x-pixel.x;
   y+=slot.y-pixel.y;
   if(size&&step<5){
     box.getSize(pixel);
     scale*=size/Math.max(pixel.x,pixel.y);
   }
 }
 return {x:origin.x,z:origin.z,r:yaw,s:scale,box};
}
