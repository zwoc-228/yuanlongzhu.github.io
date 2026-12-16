import * as T from './assets/three.module.js';
import {finish,surface,block} from './craft.js';

// A single continuous cover wraps the page block.
function notebook(){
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
 surface(g,'Cover',cover,finish(0x879fa9,'board'),0,0,0).userData.grounded=true;
 block(g,'Pages',finish(0xfffdf8),2.31,.239,3.176,.004,.043,0,.016);
 return g;
}

// Four independent volumes. F293 skyline, F44 acrylic and F307 pale massing.
function massing(){
 const g=new T.Group();
 const volumes=[
  ['Chalk',0xf6f3ee,'mineral',1.07,1.29,1.18,-.785,-.654],
  ['Steel',0x344b66,'steel',.965,.935,.96,-.847,.69],
  ['Mist',0x6da1a6,'opal',1.27,.64,1.15,.62,-.65],
  ['Silver',0xd4d2ce,'silver',1.07,.285,1.13,.66,.805]
 ];
 for(const [name,color,kind,w,h,d,x,z] of volumes){
  const m=finish(color,kind,kind==='opal'?.84:1);
  const piece=block(g,name,m,w,h,d,x,.002,z,.026);
  piece.userData.grounded=true;
  if(kind==='opal')piece.renderOrder=2;
 }
 return g;
}

function studies(){
 const g=new T.Group();
 const lower=block(g,'Sheet',finish(0xe3e7e5),2.44,.032,3.16,-.09,.002,-.09,.011);
 const upper=block(g,'Sheet',finish(0xfffcf5),2.44,.026,3.16,.09,.035,.09,.01);
 lower.rotation.y=-.042;
 upper.rotation.y=.042;
 lower.userData.grounded=upper.userData.grounded=true;
 return g;
}
export function createModels(){return [notebook(),massing(),studies()];}
