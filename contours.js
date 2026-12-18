import * as T from './assets/three.module.js';

// The crease on a fillet is its angular bisector. Use the existing mesh
// vertices along that curve, including the rounded ends. No proxy boxes.
function fillets(geometry){
 const {position,normal}=geometry.attributes;
 const paths=new Map(),p=new T.Vector3(),n=new T.Vector3();
 for(let i=0;i<position.count;i++){
   p.fromBufferAttribute(position,i);n.fromBufferAttribute(normal,i);
   for(let axis=0;axis<3;axis++){
     const u=(axis+1)%3,v=(axis+2)%3;
     const a=n.getComponent(u),b=n.getComponent(v);
     if(Math.abs(Math.abs(a)-Math.abs(b))>1e-5||Math.abs(a)<.5773)continue;
     const faces=new T.Vector3().setComponent(u,Math.sign(a)).setComponent(v,Math.sign(b));
     const key=faces.toArray().join(',');
     if(!paths.has(key))paths.set(key,{axis,faces,points:new Map()});
     paths.get(key).points.set(p.getComponent(axis),p.clone());
   }
 }
 return Array.from(paths.values(),({axis,faces,points})=>({
   faces,
   points:[...points.values()].sort((a,b)=>a.getComponent(axis)-b.getComponent(axis))
 }));
}

// The bottom board is fixed when the other board lifts. Only the two
// cut ends and fore edge have a corner. The binding is one continuous arc.
function binding(geometry){
 const {position,normal}=geometry.attributes;
 const p=new T.Vector3(),ends=[new Map(),new Map()];
 const {max,min}=geometry.boundingBox;
 for(let i=0;i<position.count;i++){
   p.fromBufferAttribute(position,i);
   if(p.y>(max.y+min.y)/2||normal.getZ(i)!==0)continue;
   if(normal.getY(i)>=0&&Math.abs(p.y-min.y)>1e-6)continue;
   // Follow the outside of the binding, not the inner page recess.
   if(normal.getX(i)>0&&p.x<0)continue;
   ends[Number(p.z>0)].set(p.x,p.clone());
 }
 const [back,front]=ends.map(end=>[...end.values()].sort((a,b)=>a.x-b.x));
 const faces=new T.Vector3();
 return [{faces,points:back},{faces,points:front},{faces,points:[back.at(-1),front.at(-1)]}];
}

// Build a shared index for the soup of triangles produced by ExtrudeGeometry
// and RoundedBoxGeometry. A silhouette is an edge between opposite-facing
// triangles, even at the curved spine. Its centre stays on the mesh.
function silhouette(mesh,material,occluded){
 const source=mesh.geometry.attributes.position;
 const unique=new Map(),vertices=[],ids=[];
 for(let k=0;k<source.count;k++){
   const key=[source.getX(k),source.getY(k),source.getZ(k)].map(v=>Math.round(v*1e5)).join('/');
   if(!unique.has(key)){unique.set(key,vertices.length);vertices.push(k);}
   ids.push(unique.get(key));
 }
 const count=vertices.length;
 const edgeIndex=new Map(),edges=[];
 for(let k=0;k<ids.length;k++){
   const base=k-k%3;
   if(ids[base]===ids[base+1]||ids[base+1]===ids[base+2]||ids[base]===ids[base+2])continue;
   const a=ids[k],b=ids[k%3===2?k-2:k+1];
   const key=Math.min(a,b)*count+Math.max(a,b);
   const neighbor=edgeIndex.get(key);
   if(neighbor===undefined)edgeIndex.set(key,Math.floor(k/3));
   else edges.push(a,b,Math.floor(k/3),neighbor);
 }
 const geometry=new T.BufferGeometry();
 const attribute=(name,length,size)=>{
   const attr=new T.BufferAttribute(new Float32Array(length*size),size);
   geometry.setAttribute(name,attr);
   return attr;
 };
 const pos=attribute('position',2*count,3);
 const previous=attribute('previous',2*count,3),next=attribute('next',2*count,3);
 const sides=attribute('across',2*count,1);
 for(let i=0;i<count;i++)sides.setX(2*i,-1).setX(2*i+1,1);
 const index=new T.BufferAttribute(new Uint16Array(edges.length/4*6),1).setUsage(T.DynamicDrawUsage);
 geometry.setIndex(index);
 geometry.boundingBox=mesh.geometry.boundingBox.clone();
 geometry.setDrawRange(0,0);
 const outline=new T.Mesh(geometry,material);
 outline.name='Contour';outline.renderOrder=3;outline.frustumCulled=false;
 outline.raycast=()=>{};mesh.add(outline);
 if(occluded){
   // For two overlapping sheets the visible edge and its covered extension
   // must be the very same curve. Split them only by the live depth test.
   const hidden=new T.Mesh(geometry,occluded);
   hidden.name='Occluded';hidden.renderOrder=4;hidden.frustumCulled=false;
   hidden.raycast=()=>{};mesh.add(hidden);
 }
 const matrix=new T.Matrix4(),last=new T.Matrix4(),v=new T.Vector3();
 const x=new Float64Array(count),y=new Float64Array(count),front=new Uint8Array(ids.length/3);
 let revision=-1;
 return camera=>{
   outline.visible=material.uniforms.strength.value>0;
   if(!outline.visible||!camera)return;
   mesh.updateWorldMatrix(true,false);
   matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld);
   if(source.version===revision&&matrix.equals(last))return;
   last.copy(matrix);
   for(let i=0;i<count;i++){
     v.fromBufferAttribute(source,vertices[i]);
     if(revision!==source.version){
       pos.setXYZ(2*i,v.x,v.y,v.z);
       pos.setXYZ(2*i+1,v.x,v.y,v.z);
     }
     v.applyMatrix4(matrix);
     x[i]=v.x;y[i]=v.y;
   }
   if(source.version!==revision)pos.needsUpdate=true;
   revision=source.version;
   for(let k=0;k<ids.length;k+=3){
     const a=ids[k],b=ids[k+1],c=ids[k+2];
     front[k/3]=(x[b]-x[a])*(y[c]-y[a])>(x[c]-x[a])*(y[b]-y[a]);
   }
   let n=0;
   for(let j=0;j<edges.length;j+=4){
     const f=front[edges[j+2]];
     if(f===front[edges[j+3]])continue;
     const a=2*edges[j+1-f],b=2*edges[j+f];
     previous.copyAt(b,pos,a).copyAt(b+1,pos,a);
     next.copyAt(a,pos,b).copyAt(a+1,pos,b);
     index.array[n++]=a;index.array[n++]=a+1;index.array[n++]=b;
     index.array[n++]=b;index.array[n++]=a+1;index.array[n++]=b+1;
   }
   previous.needsUpdate=next.needsUpdate=index.needsUpdate=true;
   geometry.setDrawRange(0,n);
 };
}

export function attachDrawing(mesh,view,draw,outline,lower=false){
 const book=mesh.name==='Cover',sheet=mesh.name==='Sheet';
 const mass=!sheet&&!book&&mesh.name!=='Pages'&&mesh.name!=='Pushpin';
 const paths=book?binding(mesh.geometry):mass?fillets(mesh.geometry):[];
 const position=[],previous=[],next=[],signs=[],across=[],distance=[],index=[];
 for(const {faces,points} of paths){
   let length=0;
   for(let i=0;i<points.length;i++){
     const offset=across.length;
     if(i){
       length+=points[i].distanceTo(points[i-1]);
       index.push(offset-2,offset-1,offset,offset,offset-1,offset+1);
     }
     for(const side of [-1,1]){
       position.push(...points[i]);
       previous.push(...points[Math.max(i-1,0)]);
       next.push(...points[Math.min(i+1,points.length-1)]);
       signs.push(...faces);
       across.push(side);
       distance.push(length);
     }
   }
 }
 const geometry=new T.BufferGeometry();
 for(const [name,array] of Object.entries({position,previous,next,signs,across,distanceAlong:distance})){
   geometry.setAttribute(name,new T.Float32BufferAttribute(array,array===across||array===distance?1:3));
 }
 geometry.setIndex(index);
 const vertexShader=`
   attribute vec3 previous,next;
   attribute float across;
   #ifndef OUTER
     attribute vec3 signs;
     attribute float distanceAlong;
   #endif
   uniform vec2 viewport;
   varying vec3 pen;
   void main(){
     mat4 mvp=projectionMatrix*modelViewMatrix;
     vec4 a=mvp*vec4(previous,1.),b=mvp*vec4(position,1.),c=mvp*vec4(next,1.);
     vec2 direction=(c.xy/c.w-a.xy/a.w)*viewport;
     vec2 tangent=direction/max(length(direction),.000001);

     float facing=1.;
     #ifdef VOLUME
       vec3 alignment=signs*normalize((inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz-position);
       // Edges joining a front and a back face already have a silhouette.
       vec3 weights=alignment+(1.-abs(signs));
       #ifdef HIDDEN
         weights=-alignment+(1.-abs(signs));
       #endif
       facing=smoothstep(.005,.082,min(weights.x,min(weights.y,weights.z)));
     #endif
     #ifdef OUTER
       pen=vec3(across*b.w,position.x+position.z,1.);
     #else
       pen=vec3(across*b.w,distanceAlong,facing);
     #endif
     b.xy+=vec2(-tangent.y,tangent.x)*across*2./viewport*b.w;
     // The same eye-space bias for both passes. A constant depth-buffer
     // offset pulls the page block through its cover on distant cameras.
     vec4 bias=projectionMatrix*vec4(0.,0.,.006,0.);
     b.z+=bias.z-bias.w*b.z/b.w;
     gl_Position=b;
   }`;
 const fragmentShader=`
   varying vec3 pen;
   uniform float strength,alpha;
   uniform vec3 pigment;
   void main(){
     float offset=abs(pen.x*gl_FragCoord.w);
     float coverage=1.-smoothstep(.04,.96,offset);
     #ifdef OUTER
       coverage=1.-smoothstep(.14,1.,offset);
     #endif
     #ifdef HIDDEN
       float d=pen.y/.093;
       float soft=clamp(fwidth(d)*.55,.025,.24);
       float run=1.-smoothstep(.26-soft,.26+soft,abs(fract(d)-.5));
       coverage=(1.-smoothstep(.0,.72,offset))*run;
     #endif
     gl_FragColor=vec4(pigment,coverage*pen.z*strength*alpha);
     #include <colorspace_fragment>
   }`;
 function strokeMaterial(hidden,outer=false){
   const material=new T.ShaderMaterial({
     transparent:true,depthWrite:false,depthFunc:hidden?T.GreaterDepth:T.LessEqualDepth,
     side:T.DoubleSide,toneMapped:false,
     defines:{...(outer?{OUTER:1}:{}),...(mass&&!outer?{VOLUME:1}:{}),...(hidden?{HIDDEN:1}:{})},
     uniforms:{viewport:view,strength:outer&&!hidden?outline:draw,alpha:{value:hidden?.64:outer?(mass?.51:.41):.42},
       pigment:{value:new T.Color(hidden?(mesh.name==='Steel'?0xadbac7:0x737981):0x19263a)}},
     vertexShader,fragmentShader
   });
   material.forceSinglePass=true;
   return material;
 }
 function stroke(hidden){
   const ribbon=new T.Mesh(geometry,strokeMaterial(hidden));
   ribbon.name=hidden?'Occluded':'Ridge';
   ribbon.renderOrder=hidden?4:3;
   ribbon.raycast=()=>{};
   mesh.add(ribbon);
 }
 if(mass)stroke(false);
 if(mass||book)stroke(true);
 const refresh=silhouette(mesh,strokeMaterial(false,true),lower?strokeMaterial(true,true):null);
 return camera=>{
   for(const child of mesh.children){
     if(child.name==='Ridge'||child.name==='Occluded')child.visible=draw.value>0;
   }
   refresh(camera);
 };
}
