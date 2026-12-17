import * as T from './assets/three.module.js';

// Large studio softboxes provide a continuous reflection gradient for ceramic and metal.
export function createStudioEnvironment(){
 const scene=new T.Scene();
 const room=new T.Mesh(
  new T.BoxGeometry(32,20,32),
  new T.MeshBasicMaterial({color:0xa0a0a0,side:T.BackSide})
 );
 scene.add(room);

 function card(w,h,pos,target,intensity,tint=0xffffff){
  const m=new T.Mesh(
   new T.PlaneGeometry(w,h),
   new T.MeshBasicMaterial({color:new T.Color(tint).multiplyScalar(intensity),side:T.DoubleSide})
  );
  m.position.set(...pos);m.lookAt(...target);scene.add(m);return m;
 }
 function flag(w,h,pos,target,color=0x161616){
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color,side:T.DoubleSide}));
  m.position.set(...pos);m.lookAt(...target);scene.add(m);return m;
 }

 // Broad panels create a satin gradient; restrained narrow strips articulate edges.
 card(13.8,11.8,[-11.4,7.0,4.0],[0,.30,0],2.40,0xfcfcfc);
 card(18.5,9.0,[-.8,11.4,-1.2],[0,.18,-.5],1.52,0xfbfbfb);
 card(16.2,2.2,[1.0,5.3,-10.8],[0,.1,0],2.75,0xf4f4f4);
 card(9.0,6.4,[-2.6,5.0,8.8],[0,.36,0],1.12,0xf5f5f5);
 card(3.8,8.8,[9.1,4.4,-3.6],[0,.38,0],.76,0xeeeeee);
 card(9.0,1.1,[3.8,3.2,11.6],[0,.0,0],.54,0xefefef);

 // Flags are as important as lights on metal: they restore dark intervals and depth.
 flag(8.0,12.0,[10.7,1.3,3.8],[0,.1,0],0x34383d);
 flag(5.4,10.2,[-8.4,1.0,-7.2],[0,.0,0],0x4d5158);
 flag(14.0,2.4,[.8,9.0,7.5],[0,.1,0],0x999999);
 card(1.3,9.5,[7.2,3.1,5.5],[0,.55,0],3.3,0xf1f8ff);
 card(10,.68,[-1,4.4,-7.3],[0,.45,0],3.9,0xfffbf5);
 return scene;
}
