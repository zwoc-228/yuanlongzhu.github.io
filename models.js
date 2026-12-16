import * as T from './assets/three.module.js';
import {finish,surface,block} from './craft.js';

// Folded gray stock and pale blue interleaves from the portfolio's foldout.
function notebook(){
 const g=new T.Group(),board=finish(0x788e99,'board');
 block(g,'Lower board',board,2.42,.049,3.28,0,.003,0,.021);
 block(g,'Text block',finish(0xfffaf0),2.34,.205,3.18,.002,.053,0,.012);
 block(g,'Endpaper',finish(0xc4e1e6,'satin'),2.38,.014,3.21,0,.258,0,.006);
 block(g,'Bound spine',board,.124,.309,3.28,-1.165,.004,0,.044);
 const cover=block(g,'Folded cover',board,2.31,.052,3.28,.055,.272,0,.023,
  x=>.98-.17*Math.exp(-Math.pow((x+1.155)/.04,2)));
 cover.rotation.z=-.002;
 // Translucent slipcase on the fore-edge. The return wraps below the book.
 const wrap=finish(0xd3e4e7,'vellum',.56);
 block(g,'Vellum return',wrap,.685,.011,3.292,.876,.326,0,.005).renderOrder=3;
 block(g,'Vellum fold',wrap,.011,.329,3.292,1.215,.003,0,.005).renderOrder=4;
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

// A single shallow center crease lifts off the sheet below, as on F14.
// Only the underlying drawing is printed, using the author's own F36 plate.
function studies(plate){
 const g=new T.Group();
 const print=finish(0xfdfdfb);if(plate)print.map=plate;
 const stock=[finish(0x859ba3,'board'),finish(0xe0e4df),finish(0xf8f6ef),print,finish(0xfffefa,'vellum',.29)];
 for(let i=0;i<5;i++){
  const w=2.45,d=3.08,geo=new T.BoxGeometry(w,i===0?.034:.012,d,60,1,24);
  const p=geo.attributes.position;
  for(let j=0;j<p.count;j++){
   const x=p.getX(j),z=p.getZ(j);
   const crease=.067*Math.exp(-Math.abs(x+.212)*7.);
   const curl=.099*Math.pow(Math.max(0,x/w+.5),5)*Math.pow(.5+z/d,2);
   p.setY(j,p.getY(j)+(crease+curl)*i/4);
  }
  geo.computeVertexNormals();
  const sheet=surface(g,i===4?'Tracing paper':'Study sheet',geo,stock[i],(i-2)*.075,.021+i*.034,(i-2)*.06,
   x=>1-.12*Math.exp(-Math.abs(x+.23)*12.));
  sheet.rotation.y=(i-2)*.056;sheet.renderOrder=4;
 }
 return g;
}
export function createModels(plate){return [notebook(),massing(),studies(plate)];}
