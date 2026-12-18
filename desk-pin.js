import * as T from './assets/three.module.js';
import {attachDrawing} from './contours.js';

const profile=[[0,.34],[.224,.34],[.235,.352],[.234,.377],[.22,.397],[.152,.444],
  [.125,.477],[.114,.52],[.105,.811],[.12,.85],[.171,.867],[.18,.883],
  [.18,.956],[.172,.977],[.151,.99],[0,1]];

function lathe(points,material){
  const curve=points.map(([r,y])=>new T.Vector2(r,y));
  const geometry=new T.LatheGeometry(curve,48).toNonIndexed();
  geometry.computeBoundingBox();
  return new T.Mesh(geometry,material);
}

// The navigation mark is a single flat cut through the same turned profile.
// Its needle is a little heavier so it survives the reduction to 26px.
function cutout(){
  const side=[[0,0],[.029,.11],[.029,.34],...profile.slice(1)];
  const path=new T.Shape();
  for(const [r,y] of side)path.lineTo(r,y);
  for(const [r,y] of side.slice(0,-1).reverse())path.lineTo(-r,y);
  const mat=new T.MeshBasicMaterial({color:0xd1432a,transparent:true,depthTest:false,depthWrite:false,toneMapped:false});
  const icon=new T.Mesh(new T.ShapeGeometry(path),mat);
  icon.name='Pin cutout';
  icon.renderOrder=6;
  return icon;
}

function dashedRing(radius,y,count,hidden){
  const pts=[];
  for(let i=0;i<=96;i++){
    const angle=2*Math.PI*i/96;
    pts.push(new T.Vector3(Math.sin(angle)*radius,y,Math.cos(angle)*radius));
  }
  const period=2*Math.PI*radius/count;
  const ink=new T.LineDashedMaterial({color:hidden?0x593225:0x676f7c,
    dashSize:period*.56,gapSize:period*.44,transparent:true,depthWrite:false,
    depthFunc:hidden?T.GreaterDepth:T.LessEqualDepth,toneMapped:false});
  const ring=new T.Line(new T.BufferGeometry().setFromPoints(pts),ink);
  ring.computeLineDistances();
  ring.renderOrder=4;
  return ring;
}

export function createDeskPin(scene,homeButton,slot){
  const root=new T.Group(),pin=new T.Group(),solid=new T.Group();
  const icon=cutout();
  root.add(pin);
  pin.add(solid,icon);
  scene.add(root);
  const resin=new T.MeshPhysicalMaterial({color:0xd62915,roughness:.31,clearcoat:.54,clearcoatRoughness:.2});
  const steel=new T.MeshStandardMaterial({color:0xadb4c1,metalness:.75,roughness:.32});
  if(!scene.environment){resin.emissive.set(0xd62915);steel.emissive.set(0x92969a);}
  const cap=lathe(profile,resin);
  cap.name='Pushpin';
  const viewport={value:new T.Vector2()},lines={value:1};
  const trace=attachDrawing(cap,viewport,lines,lines);
  const rim=dashedRing(.234,.377,11,true);
  const locator=dashedRing(.42,.002,16,false);
  solid.add(lathe([[0,0],[.021,.105],[.021,.38],[0,.38]],steel),cap,rim);
  root.add(locator);

  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0,'rgba(24,17,16,.42)');
  gradient.addColorStop(.35,'rgba(39,26,22,.19)');
  gradient.addColorStop(1,'rgba(39,26,22,0)');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
  const shadow=new T.Mesh(new T.PlaneGeometry(.92,.6),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,toneMapped:false
  }));
  shadow.rotation.x=-Math.PI/2;
  shadow.position.set(.065,.001,.025);
  root.add(shadow);

  const start=new T.Vector3(),end=new T.Vector3(),head=new T.Vector3();
  const up=new T.Quaternion(),front=new T.Quaternion(),lean=new T.Quaternion();
  const vertical=new T.Vector3(0,1,0),direction=new T.Vector3();
  const tilt=.36,docked=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),-tilt);
  let size,small,homeCamera;
  function layout(camera,paper,w,h){
    homeCamera=camera;
    viewport.value.set(w,h);
    const mobile=w<=760;
    const x=Math.min(w-44,Math.max(paper.maxX+32,paper.maxX+(w-paper.maxX)*.39));
    const y=Math.min(h-105,paper.minY+paper.height*(mobile?.61:.81));
    const ray=new T.Raycaster();
    ray.setFromCamera(new T.Vector2(x*2/w-1,1-y*2/h),camera);
    ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),start);
    const unit=2*Math.tan(T.MathUtils.degToRad(camera.fov/2))/h;
    // Compensate for the perspective at the right edge. The projected
    // incline is 13 degrees even when the phone camera looks down steeply.
    const eye=start.clone().applyMatrix4(camera.matrixWorldInverse),depth=-eye.z;
    const c=camera.matrixWorld.elements[5],s=-camera.matrixWorld.elements[6];
    const rake=mobile?.54:.045,d=s-c*rake;
    direction.set(Math.tan(.23)*(c+s*rake+eye.y*d/depth)-eye.x*d/depth,1,-rake).normalize();
    lean.setFromUnitVectors(vertical,direction);
    size=T.MathUtils.clamp(w*.025,34,54)*unit*depth;
    const box=slot.getBoundingClientRect();
    small=box.height*.63*18*unit;
    front.copy(camera.quaternion);
    end.set((box.left+box.width/2-w/2)*18*unit-small*.5*Math.sin(tilt),
        (h/2-box.top-box.height/2)*18*unit-small*.5*Math.cos(tilt),-18)
       .applyMatrix4(camera.matrixWorld);
    head.copy(direction).multiplyScalar(.52*size).add(start).project(camera);
    Object.assign(homeButton.style,{left:(head.x+1)*w/2+'px',top:(1-head.y)*h/2+'px',
      width:'54px',height:Math.max(56,size/unit/depth*1.24)+'px'});
  }
  function pose(t,hover,camera=homeCamera){
    root.position.lerpVectors(start,end,t);
    root.quaternion.slerpQuaternions(up,front,t);
    root.scale.setScalar(T.MathUtils.lerp(size,small,t));
    pin.quaternion.slerpQuaternions(lean,docked,t);
    pin.rotateZ(.08*hover*(1-t));
    pin.position.y=hover*.125*(1-t);
    const flat=T.MathUtils.smoothstep(t,.88,.995);
    // Magnify around the centre of the flat mark, not the pin tip.
    const extra=.075*hover*flat;
    icon.scale.setScalar(1+extra);
    icon.position.y=-.5*extra;
    icon.material.opacity=flat;
    icon.visible=flat>0;
    solid.visible=flat<1;
    lines.value=1-T.MathUtils.smoothstep(t,.12,.76);
    if(solid.visible)trace(camera);
    rim.material.opacity=.55*lines.value;
    locator.material.opacity=(.48+.22*hover)*lines.value;
    locator.visible=lines.value>0;
    shadow.material.opacity=(1-t)*(1-hover*.28);
    shadow.visible=t<1;
  }
  return {layout,pose};
}
