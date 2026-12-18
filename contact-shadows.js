import * as T from './assets/three.module.js';
// Layer height controls the penumbra of each offset volume.
export function createContactShadows(roots,reflection){
 const layouts=[];
 const meshes=roots.map((root,i)=>{
  const model=root.children[0];
  model.updateMatrix();
  const parts=model.children.filter(m=>m.userData.grounded);
  const layers=parts.map(m=>{
    m.updateMatrix();m.geometry.computeBoundingBox();
    return m.geometry.boundingBox.clone().applyMatrix4(m.matrix).applyMatrix4(model.matrix);
  });
  const bounds=layers.reduce((a,b)=>a.union(b),new T.Box3()).expandByScalar(i===2?.94:i===1?.70:.48);
  const {x,z}=bounds.getCenter(new T.Vector3()),width=bounds.max.x-bounds.min.x,depth=bounds.max.z-bounds.min.z;
  layouts.push({x,z,width,depth,parts,model,base:parts.map(m=>m.position.y)});
  // Inverse of each sheet's plan transform, keeping shadows inside rotated corners.
  const inv=parts.map(m=>new T.Matrix4().multiplyMatrices(model.matrix,m.matrix).invert());
  const rects=parts.map(m=>new T.Vector2(m.geometry.boundingBox.max.x,m.geometry.boundingBox.max.z));
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,toneMapped:false,
   uniforms:{invPlan:{value:inv},heights:{value:new Float32Array(parts.length)},slope:{value:parts.map(()=>new T.Vector2())},rects:{value:rects},opacity:{value:i===1?.51:i===2?.35:.49}},
   vertexShader:`varying vec2 p;void main(){p=vec2(position.x,-position.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`uniform mat4 invPlan[${layers.length}];uniform vec2 rects[${layers.length}];uniform float heights[${layers.length}];uniform vec2 slope[${layers.length}];uniform float opacity;varying vec2 p;
   void main(){float a=0.,weight=0.;vec3 tint=vec3(0.);
    for(int j=0;j<${layers.length};j++){
     vec2 point=(invPlan[j]*vec4(p+vec2(${x.toFixed(6)},${z.toFixed(6)}),0.,1.).xzyw).xz;
     vec2 q=abs(point)-rects[j]+.05;
     float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.05;
     float h=max(0.,heights[j]+dot(slope[j],clamp(point,-rects[j],rects[j])));
     // A tight contact and a separate penumbra from the large left softbox.
     float tight=exp(-max(0.,d)/(.035+.57*h));
     vec2 offset=point-vec2(.071,.035)*(1.+h);
     vec2 spread=abs(offset)-rects[j]+.085;
     float falloff=length(max(spread,0.))+min(max(spread.x,spread.y),0.)-.085;
     float broad=1.-smoothstep(-.19-h,.35+h,falloff);
     float layer=(.59*tight+.41*broad)/(1.+h*4.);
     vec3 pigment=vec3(.083,.073,.068);
     ${i===1?`
       if(j==1)pigment=vec3(.042,.134,.266);
       if(j==2){pigment=vec3(.32,.67,.76);layer*=.83;}
     `:''}
     tint+=layer*layer*pigment;
     weight+=layer*layer;
     a=max(a,layer);
    }
    gl_FragColor=vec4(tint/max(weight,.000001),a*opacity);}`});
  const mesh=new T.Mesh(new T.PlaneGeometry(width,depth),material);
  mesh.name='Studio contact';mesh.rotation.x=-Math.PI/2;mesh.position.set(x,-.013,z);mesh.renderOrder=-1;
  root.add(mesh);return mesh;
 });
 const center=new T.Vector3();
 return {meshes,update(amount=0){
  // The shadow lives on the local base plane even while the root travels.
  // Let the miniature lose its soft edge gradually as it approaches the dock.
  const t=Math.max(0,Math.min(1,amount));
  const strength=(1-t)*(1-t)*(1+2*t);
  roots.forEach((root,i)=>{
   const mesh=meshes[i],l=layouts[i];
   mesh.visible=strength>0;
   if(!mesh.visible)return;
   const u=mesh.material.uniforms;
   l.model.updateMatrix();
   l.parts.forEach((part,j)=>{
     part.updateMatrix();
     const footprint=u.invPlan.value[j].multiplyMatrices(l.model.matrix,part.matrix);
     u.heights.value[j]=(i===2&&j===1?.043:0)+Math.max(0,part.position.y-l.base[j]);
     if(i===1){
       // Project the tilted base polygon onto the desk, not the centre
       // plane of the block. The higher edge casts a softer shadow.
       const a=footprint.elements,bottom=part.geometry.boundingBox.min.y;
       a[12]+=bottom*a[4];a[14]+=bottom*a[6];
       u.heights.value[j]+=bottom*(a[5]-1);
       u.slope.value[j].set(a[1],a[9]);
       a[1]=a[4]=a[6]=a[9]=a[13]=0;a[5]=1;
     }
     footprint.invert();
   });
   mesh.material.uniformsNeedUpdate=true;
   const presence=root.userData.presence??1;
   mesh.material.uniforms.opacity.value=strength*presence*(i===1?.56:i===2?.39:.53);
   mesh.position.y=-.012;
   
   root.updateMatrixWorld(true);center.set(l.x,0,l.z).applyMatrix4(root.matrixWorld);
   reflection?.setObjectFootprint(i,center.x,center.z,l.width*root.scale.x*.50,l.depth*root.scale.z*.50,presence*strength);
  });
 },dispose(){meshes.forEach(m=>{m.removeFromParent();m.geometry.dispose();m.material.dispose();});}};
}
