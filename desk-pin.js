import * as T from './assets/three.module.js';
import {placeOnDesk} from './scene-layout.js';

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

export function createDeskPin(scene,homeButton,slot){
  const root=new T.Group(),pin=new T.Group(),solid=new T.Group();
  const icon=cutout();
  root.add(pin);
  pin.add(solid,icon);
  scene.add(root);
  const resin=new T.MeshPhysicalMaterial({color:0xd62915,roughness:.26,ior:1.47,clearcoat:.82,clearcoatRoughness:.11});
  const steel=new T.MeshStandardMaterial({color:0xadb4c1,metalness:.98,roughness:.135});
  if(!scene.environment){resin.emissive.set(0xd62915);steel.emissive.set(0x92969a);}
  const cap=lathe(profile,resin);
  cap.name='Pushpin';
  const needle=lathe([[0,0],[.021,.105],[.021,.38],[0,.38]],steel);
  solid.add(needle,cap);
  const vertical=new T.Vector3(0,1,0);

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

  // Two different radii touch the desk. Tilt the shaft so the lower lip
  // and top button both rest on it, with the needle clear of the surface.
  const sideSlope=(.18-.234)/(.956-.377);
  const cosine=1/Math.hypot(1,sideSlope);
  const tipHeight=(.234-.377*sideSlope)*cosine;
  const scatter=new T.Group();
  scatter.name='Loose pins';
  root.add(scatter);
  const vary=range=>(Math.random()-.5)*2*range;
  // Sample four separated patches only once. A resize or a back gesture
  // must reproduce the same arrangement, including the contact shadows.
  const fallen=[[-1.10,-1.47,-.51],[1.23,-.72,.47],[-1.25,.98,2.64],[.80,1.68,1.04]]
    .map(([x,z,a])=>{
      x+=vary(.12);z+=vary(.14);a+=vary(.22);
      const axis=new T.Vector3(Math.cos(a),sideSlope,Math.sin(a)).normalize();
      const lying=new T.Group();
      const head=new T.Mesh(cap.geometry,resin);
      head.name=cap.name;
      lying.add(needle.clone(),head);
      lying.quaternion.setFromUnitVectors(vertical,axis);
      lying.position.set(x-.62*axis.x,tipHeight,z-.62*axis.z);
      const shade=new T.Mesh(shadow.geometry,shadow.material.clone());
      shade.scale.set(1.48,1.24,1);
      shade.rotation.set(-Math.PI/2,-a,0,'YXZ');
      shade.position.set(x+.035,.001,z+.028);
      scatter.add(lying,shade);
      return {lying,shade,rest:lying.quaternion.clone()};
    });

  const start=new T.Vector3(),end=new T.Vector3();
  const up=new T.Quaternion(),front=new T.Quaternion(),lean=new T.Quaternion();
  const direction=new T.Vector3();
  const tilt=.36,docked=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),-tilt);
  let size,small,pixels;
  // Project each handle once at rest. Keep its hover region still as it rises.
  const centres=Array.from({length:5},()=>new T.Vector3());
  function pick(x,y){
    let best=-1,min=Math.max(16,pixels*.78);
    for(const [i,c] of centres.entries()){
      const distance=Math.hypot(x-c.x,y-c.y);
      if(distance<min){min=distance;best=i}
    }
    return best;
  }
  // Sample each lathed part at its actual angle. The solid pins, including
  // their needles, determine the centre independently of the random scatter.
  scatter.updateMatrixWorld(true);
  const outline=[];
  for(const group of scatter.children.filter(o=>o.isGroup)){
    for(const mesh of group.children){
      const pos=mesh.geometry.attributes.position;
      for(let n=0;n<pos.count;n+=6)outline.push(new T.Vector3().fromBufferAttribute(pos,n).applyMatrix4(mesh.matrixWorld));
    }
  }
  function layout(camera,target,w,h){
    const mobile=w<h;
    const {x,y}=target;
    const unit=2*Math.tan(T.MathUtils.degToRad(camera.fov/2))/h;
    const aligned=placeOnDesk(camera,w,h,target,outline,0,target.size,target.size*.24*unit*camera.position.length());
    start.set(aligned.x,0,aligned.z);
    size=aligned.s;
    // Compensate for the perspective at the right edge. The projected
    // incline is 13 degrees even when the phone camera looks down steeply.
    const eye=start.clone().applyMatrix4(camera.matrixWorldInverse),depth=-eye.z;
    const c=camera.matrixWorld.elements[5],s=-camera.matrixWorld.elements[6];
    const rake=mobile?.54:.045,d=s-c*rake;
    direction.set(Math.tan(.23)*(c+s*rake+eye.y*d/depth)-eye.x*d/depth,1,-rake).normalize();
    lean.setFromUnitVectors(vertical,direction);
    pixels=size/(unit*depth);
    centres[0].copy(direction).multiplyScalar(.62);
    fallen.forEach(({rest,lying},i)=>{
      centres[i+1].set(0,.62,0).applyQuaternion(rest).add(lying.position);
    });
    for(const centre of centres){
      centre.multiplyScalar(size).add(start).project(camera);
      centre.set((centre.x+1)*w/2,(1-centre.y)*h/2,0);
    }

    const box=slot.getBoundingClientRect();
    small=box.height*.63*18*unit;
    front.copy(camera.quaternion);
    end.set((box.left+box.width/2-w/2)*18*unit-small*.5*Math.sin(tilt),
        (h/2-box.top-box.height/2)*18*unit-small*.5*Math.cos(tilt),-18)
       .applyMatrix4(camera.matrixWorld);
    // One focus stop and one pointer target for the whole arrangement.
    Object.assign(homeButton.style,{left:x+'px',top:y+'px',
      width:Math.max(48,aligned.box.max.x-aligned.box.min.x+10)+'px',
      height:Math.max(48,aligned.box.max.y-aligned.box.min.y+10)+'px'});
  }
  function pose(t,lifts){
    const hover=lifts[0];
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
    const spread=1-T.MathUtils.smoothstep(t,0,.36);
    scatter.visible=spread>0;
    if(scatter.visible){
      scatter.scale.setScalar(spread);
      for(const [i,{lying,rest,shade}] of fallen.entries()){
        const amount=lifts[i+1]*spread;
        lying.position.y=tipHeight+.16*amount;
        lying.quaternion.copy(rest);
        if(amount)lying.rotateX((i%2?1:-1)*.11*amount);
        shade.material.opacity=spread*(1-.36*amount);
        shade.scale.set(1.48+.18*amount,1.24+.16*amount,1);
      }
    }
    shadow.material.opacity=(1-t)*(1-hover*.28);
    shadow.visible=t<1;
  }
  return {layout,pose,pick};
}
