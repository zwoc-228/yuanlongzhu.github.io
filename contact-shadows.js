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
  const bounds=layers.reduce((a,b)=>a.union(b),new T.Box3()).expandByScalar(i===2?.94:.48);
  const {x,z}=bounds.getCenter(new T.Vector3()),width=bounds.max.x-bounds.min.x,depth=bounds.max.z-bounds.min.z;
  layouts.push({x,z,width,depth,parts,model,base:parts.map(m=>m.position.y)});
  // Inverse of each sheet's plan transform, keeping shadows inside rotated corners.
  const inv=parts.map(m=>new T.Matrix4().multiplyMatrices(model.matrix,m.matrix).invert());
  const rects=parts.map(m=>new T.Vector2(m.geometry.boundingBox.max.x,m.geometry.boundingBox.max.z));
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,toneMapped:false,
   uniforms:{invPlan:{value:inv},heights:{value:new Float32Array(parts.length)},rects:{value:rects},opacity:{value:i===1?.51:i===2?.35:.49}},
   vertexShader:`varying vec2 p;void main(){p=vec2(position.x,-position.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`uniform mat4 invPlan[${layers.length}];uniform vec2 rects[${layers.length}];uniform float heights[${layers.length}];uniform float opacity;varying vec2 p;
   void main(){float a=0.;
    for(int j=0;j<${layers.length};j++){
     vec2 point=(invPlan[j]*vec4(p+vec2(${x.toFixed(6)},${z.toFixed(6)}),0.,1.).xzyw).xz;
     vec2 q=abs(point)-rects[j]+.05;
     float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.05;
     float h=heights[j];
     float tight=1.-smoothstep(-.06-h,.075+h,d);
     float broad=1.-smoothstep(-.18-h,.34+h,d);
     a=max(a,mix(tight,broad,.48)/(1.+h*4.));
    }
    gl_FragColor=vec4(.065,.058,.054,a*opacity);}`});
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
     u.invPlan.value[j].multiplyMatrices(l.model.matrix,part.matrix).invert();
     u.heights.value[j]=(i===2&&j===1?.043:0)+Math.max(0,part.position.y-l.base[j]);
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
