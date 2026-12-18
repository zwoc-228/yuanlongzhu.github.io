import * as T from './assets/three.module.js';
import {finish,surface,block} from './craft.js';

// A single continuous cover wraps the page block.
export function notebook(){
 const g=new T.Group();
 const outline=new T.Shape();
 outline.moveTo(1.21,.003);
 outline.lineTo(-1.11,.003);
 outline.quadraticCurveTo(-1.21,.003,-1.21,.103);
 outline.lineTo(-1.21,.209);
 outline.quadraticCurveTo(-1.21,.309,-1.11,.309);
 outline.lineTo(1.21,.309);
 outline.lineTo(1.21,.281);
 outline.lineTo(-1.11,.281);
 outline.quadraticCurveTo(-1.18,.281,-1.18,.209);
 outline.lineTo(-1.18,.103);
 outline.quadraticCurveTo(-1.18,.031,-1.11,.031);
 outline.lineTo(1.21,.031);
 outline.closePath();
 const cover=new T.ExtrudeGeometry(outline,{depth:3.24,bevelSegments:3,bevelThickness:.008,bevelSize:.006,curveSegments:12});
 cover.translate(0,.006,-1.62);
 surface(g,'Cover',cover,finish(0xff5800,'board'),0,0,0).userData.grounded=true;
 block(g,'Pages',finish(0xf5f0e6,'pages'),2.29,.239,3.136,-.012,.043,0,.016);
 return g;
}

// Four independent volumes. F293 skyline, F44 acrylic and F307 pale massing.
function massing(){
 const g=new T.Group();
 const volumes=[
  ['Aluminium',0xd8dbde,'silver',1.09,1.32,1.39,-.665,-.895],
  ['Steel',0x324d70,'steel',1.09,.955,1.39,-.665,.895],
  ['Mist',0x7ab8c3,'opal',1.09,.67,1.39,.665,-.895],
  ['Silver',0xb8bdc2,'silver',1.09,.30,1.39,.665,.895]
 ];
 for(const [name,color,kind,w,h,d,x,z] of volumes){
  const m=finish(color,kind,kind==='opal'?.84:1);
  const piece=block(g,name,m,w,h,d,x,.002,z,.042);
  piece.userData.grounded=true;
  if(name==='Aluminium'){
    Object.assign(m,{metalness:.97,roughness:.31,clearcoat:0});
    m.customProgramCacheKey=()=>'aluminium';
  }
  if(kind==='opal')piece.renderOrder=2;
 }
 return g;
}

export function studies(){
 const g=new T.Group();
 const lower=block(g,'Sheet',finish(0xe1e6eb),2.44,.041,3.16,-.09,.002,-.09,.011);
 const upper=block(g,'Sheet',finish(0xffffff),2.44,.026,3.16,.09,.045,.09,.01);
 lower.rotation.y=-.042;
 upper.rotation.y=.042;
 lower.userData.grounded=upper.userData.grounded=true;
 return g;
}
export function createModels(){return [notebook(),massing(),studies()];}
