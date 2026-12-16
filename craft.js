import * as T from './assets/three.module.js';
import {RoundedBoxGeometry} from './assets/RoundedBoxGeometry.js';

// The same light falloff runs through the collection. Finish changes the grain,
// specular lobe, and whether thickness contributes a diffuse edge highlight.
export function finish(color,kind='paper',opacity=1){
 const [roughness,coat,grain]={
  paper:[.86,.01,.094],board:[.65,.045,.105],mineral:[.59,.06,.082],
  vellum:[.54,.12,.048],steel:[.315,.24,.031],silver:[.41,.09,.043],opal:[.22,.61,.016],satin:[.38,.26,.038]
 }[kind];
 const translucent=opacity<1;
 const m=new T.MeshPhysicalMaterial({color,roughness,clearcoat:coat,clearcoatRoughness:roughness*.76,
   opacity,transparent:translucent,depthWrite:!translucent,side:translucent?T.DoubleSide:T.FrontSide});
 if(kind==='steel')m.metalness=.57;
 if(kind==='silver')m.metalness=.36;
 m.customProgramCacheKey=()=>kind;
 m.onBeforeCompile=s=>{
  s.uniforms.uGrain={value:grain};
  s.vertexShader='varying vec3 localP,localEye;\n'+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    localP=position;localEye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;`);
  s.fragmentShader='varying vec3 localP,localEye; uniform float uGrain;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    vec2 uvGrain=floor((localP.xz+localP.y*vec2(.42,1.))*210.);
    float grain=fract(52.982*fract(dot(uvGrain,vec2(.06711056,.00583715))))-.5;
    float angle=abs(dot(normalize(vViewPosition),normal));
    float edge=pow(1.-angle,3.);
    float heightRatio=clamp(vColor.r,0.,1.);
    float side=1.-smoothstep(.52,.96,abs(vColor.g));
    float shade=mix(1.,.69+.35*sqrt(heightRatio),side);
    float sweep=smoothstep(-1.7,1.5,localP.z*.84-localP.x*.63);
    outgoingLight*=mix(.88,1.13,sweep)*shade*(1.+grain*uGrain)*vColor.b;
    ${kind==='opal'?`
      // Distance to the next face approximates the light path through the resin.
      vec3 halfBox=vec3(.635,.32,.575);
      vec3 ray=normalize(localP-localEye);
      vec3 exitT=(sign(ray)*halfBox-localP)/(ray+vec3(.00001));
      float path=max(0.,min(exitT.x,min(exitT.y,exitT.z)));
      float density=1.-exp(-3.4*path);
      float milk=smoothstep(.16,1.,heightRatio);
      vec3 tint=mix(diffuse*vec3(.36,.82,.88),vec3(1.,1.03,1.04),milk*.53);
      outgoingLight=mix(outgoingLight,tint,.76*density);
      outgoingLight+=vec3(.28,.32,.34)*(1.-density)+vec3(.44)*edge;
      diffuseColor.a=.51+.36*density+.11*edge;
    `:''}
    ${['steel','silver','mineral'].includes(kind)?`
      float bounce=smoothstep(.0,.24,heightRatio);
      float band=exp(-pow(abs(localP.x+.43*localP.z+.18*heightRatio+.13)*2.65,2.));
      outgoingLight*=mix(1.,.64+.36*bounce,side);
      outgoingLight+=vec3(.94,.97,1.)*(.022*edge+.032*band*side);
    `:''}
    #include <opaque_fragment>`);
  // Attribute values encode optical depth, surface orientation and occlusion.
  s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','');
 };
 m.vertexColors=true;
 return m;
}
export function surface(parent,name,g,m,x,y,z,occlusion=()=>1){
 g.computeBoundingBox();
 const {position:p,normal:n}=g.attributes,b=g.boundingBox;
 const colors=[];
 for(let i=0;i<p.count;i++)colors.push((p.getY(i)-b.min.y)/Math.max(.0001,b.max.y-b.min.y),Math.abs(n.getY(i)),occlusion(p.getX(i),p.getZ(i)));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 const mesh=new T.Mesh(g,m);mesh.position.set(x,y,z);mesh.name=name;
 mesh.castShadow=!m.transparent;mesh.receiveShadow=true;parent.add(mesh);
 return mesh;
}
export function block(parent,name,m,w,h,d,x,bottom,z,r=.018,ao){
 return surface(parent,name,new RoundedBoxGeometry(w,h,d,4,r),m,x,bottom+h/2,z,ao);
}
