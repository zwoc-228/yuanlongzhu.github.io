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

// Abstract the solid wall and projecting slab from F317 on the cast base of F44.
function massing(){
 const g=new T.Group(),chalk=finish(0xfffefb,'mineral'),pale=finish(0xe5e3da,'mineral'),
 cast=finish(0x91bfc4,'cast',.54),glass=finish(0x659eac,'cast',.56);
 block(g,'Cast acrylic base',cast,3.21,.193,2.74,0,.003,0,.04).renderOrder=1;
 const y=.196;
 block(g,'Long wall',pale,.48,1.21,1.87,-.862,y,-.13,.016);
 block(g,'Rear volume',chalk,1.51,.63,.68,.175,y,-.682);
 block(g,'Light well',glass,.77,1.03,.68,-.15,y+.63,-.682,.027).renderOrder=2;
 block(g,'Frosted pier',cast,.43,1.21,1.045,.83,y,.209,.022).renderOrder=3;
 block(g,'Cantilever',chalk,2.68,.195,.768,.019,y+1.21,.244,.018);
 block(g,'Court step',chalk,1.11,.16,.86,.026,y,.29,.012);
 block(g,'Low sill',pale,1.11,.085,.284,.026,y,.866,.011);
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
