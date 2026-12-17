import * as T from './assets/three.module.js';


// A single physical surface runs from the foreground through a long cyclorama sweep.
// The large radius prevents the floor-to-wall normal change from reading as a horizon.
export function createStudioBackdrop(){
 const positions=[],normals=[],uvs=[],indices=[];
 const width=48,frontZ=26.2,tangentZ=-3.8,radius=7.5,topY=28,segments=160;
 const rows=[];

 rows.push({y:0,z:frontZ,ny:1,nz:0,d:0});
 rows.push({y:0,z:tangentZ,ny:1,nz:0,d:frontZ-tangentZ});
 for(let i=1;i<=segments;i++){
  const t=i/segments*Math.PI/2;
  rows.push({
   y:radius*(1-Math.cos(t)),
   z:tangentZ-radius*Math.sin(t),
   ny:Math.cos(t),
   nz:Math.sin(t),
   d:frontZ-tangentZ+radius*t
  });
 }
 const curveDistance=frontZ-tangentZ+radius*Math.PI/2;
 rows.push({y:topY,z:tangentZ-radius,ny:0,nz:1,d:curveDistance+topY-radius});
 const total=rows.at(-1).d;

 for(const row of rows){
  for(const x of [-width,width]){
   positions.push(x,row.y,row.z);
   normals.push(0,row.ny,row.nz);
   uvs.push(x<0?0:1,row.d/total);
  }
 }
 for(let i=0;i<rows.length-1;i++){
  const a=i*2;
  indices.push(a,a+1,a+2,a+1,a+3,a+2);
 }

 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
 geometry.setIndex(indices);
 geometry.computeBoundingSphere();

 // A white background shows through this surface except where it catches a shadow.
 const material=new T.ShadowMaterial({color:0x485464,opacity:.19,depthWrite:false});
 const sweep=new T.Mesh(geometry,material);
 sweep.name='Single-surface studio cyclorama';
 sweep.position.y=-.016;
 sweep.castShadow=false;
 sweep.receiveShadow=true;
 return sweep;
}
