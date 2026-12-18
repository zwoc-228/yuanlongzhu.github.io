import * as T from './assets/three.module.js';

// The desk anchor is the needle tip. The button tracks the head, not the shadow.
export function createDeskPin(scene,homeButton,slot){
  const root=new T.Group(),pin=new T.Group();
  root.add(pin);
  scene.add(root);
  const resin=new T.MeshPhysicalMaterial({color:0xd62915,roughness:.26,clearcoat:.65,clearcoatRoughness:.14});
  const steel=new T.MeshStandardMaterial({color:0xc8cbd0,metalness:.85,roughness:.28});
  if(!scene.environment){resin.emissive.set(0xd62915);steel.emissive.set(0x92969a);}
  function turn(points,material){
    const curve=points.map(([r,y])=>new T.Vector2(r,y));
    pin.add(new T.Mesh(new T.LatheGeometry(curve,48),material));
  }
  turn([[0,0],[.016,.105],[.016,.39],[0,.39]],steel);
  turn([[0,.34],[.224,.34],[.235,.352],[.234,.377],[.22,.397],[.152,.444],
        [.125,.477],[.114,.52],[.105,.811],[.12,.85],[.171,.867],[.18,.883],
        [.18,.956],[.172,.977],[.151,.99],[0,1]],resin);
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0,'rgba(24,17,16,.38)');
  gradient.addColorStop(.35,'rgba(39,26,22,.17)');
  gradient.addColorStop(1,'rgba(39,26,22,0)');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
  const shadow=new T.Mesh(new T.PlaneGeometry(1.07,.56),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,toneMapped:false
  }));
  shadow.rotation.x=-Math.PI/2;
  shadow.position.set(.135,.001,.055);
  root.add(shadow);
  const start=new T.Vector3(),end=new T.Vector3(),head=new T.Vector3();
  const up=new T.Quaternion(),front=new T.Quaternion(),lean=new T.Quaternion();
  const axis=new T.Vector3(0,0,1);
  let size,small;
  function layout(camera,paper,w,h){
    const mobile=w<=760;
    const x=Math.min(w-48,Math.max(paper.maxX+30,(paper.maxX+w)*.5));
    const y=Math.min(h-105,paper.minY+paper.height*(mobile?.61:.8));
    const ray=new T.Raycaster();
    ray.setFromCamera(new T.Vector2(x*2/w-1,1-y*2/h),camera);
    ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),start);
    const half=Math.tan(T.MathUtils.degToRad(camera.fov/2));
    const unit=2*half/h;
    size=T.MathUtils.clamp(w*.034,42,78)*unit*(-start.clone().applyMatrix4(camera.matrixWorldInverse).z);
    const box=slot.getBoundingClientRect();
    small=box.height*.72*18*unit;
    front.copy(camera.quaternion);
    end.set((box.left+box.width/2-w/2)*18*unit,(h/2-box.top-box.height/2)*18*unit,-18)
       .applyMatrix4(camera.matrixWorld);
    end.y-=small*.48*camera.matrixWorld.elements[5];
    end.z-=small*.48*camera.matrixWorld.elements[6];
    end.x-=small*.48*.32;
    head.set(.17,.56,0).multiplyScalar(size).add(start).project(camera);
    Object.assign(homeButton.style,{left:(head.x+1)*w/2+'px',top:(1-head.y)*h/2+'px',
      width:Math.max(52,size/unit/18*.88)+'px',height:Math.max(56,size/unit/18*1.22)+'px'});
  }
  function pose(t,hover){
    root.position.lerpVectors(start,end,t);
    root.quaternion.slerpQuaternions(up,front,t);
    root.scale.setScalar(T.MathUtils.lerp(size,small,t));
    pin.quaternion.copy(lean.setFromAxisAngle(axis,-.29-.18*t+.12*hover));
    pin.position.y=hover*.118;
    shadow.material.opacity=(1-t)*(1-hover*.28);
    shadow.visible=t<1;
  }
  return {layout,pose};
}
