import * as T from './assets/three.module.js';
import {RoundedBoxGeometry} from './assets/RoundedBoxGeometry.js';

// The same light falloff runs through the collection. Finish changes the grain,
// specular lobe, and whether thickness contributes a diffuse edge highlight.
export function finish(color,kind='paper',opacity=1){
 const [roughness,coat,grain]={
  paper:[.86,.01,.094],board:[.65,.045,.105],mineral:[.59,.06,.082],
  vellum:[.54,.12,.048],cast:[.27,.52,.022],satin:[.38,.26,.038]
 }[kind];
 const translucent=opacity<1;
 const m=new T.MeshPhysicalMaterial({color,roughness,clearcoat:coat,clearcoatRoughness:roughness*.76,
   opacity,transparent:translucent,depthWrite:!translucent,side:translucent?T.DoubleSide:T.FrontSide});
 m.customProgramCacheKey=()=>kind;
 m.onBeforeCompile=s=>{
  s.uniforms.uGrain={value:grain};
  s.vertexShader='varying vec3 localP;\n'+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    localP=position;`);
  s.fragmentShader='varying vec3 localP; uniform float uGrain;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    vec2 uvGrain=floor((localP.xz+localP.y*vec2(.42,1.))*210.);
    float grain=fract(52.982*fract(dot(uvGrain,vec2(.06711056,.00583715))))-.5;
    float angle=abs(dot(normalize(vViewPosition),normal));
    float edge=pow(1.-angle,3.);
    float heightRatio=clamp(vColor.r,0.,1.);
    float side=1.-smoothstep(.52,.96,abs(vColor.g));
    float shade=mix(1.,.69+.35*sqrt(heightRatio),side);
    float sweep=smoothstep(-1.7,1.5,localP.z*.84-localP.x*.63);
    outgoingLight*=mix(.88,1.13,sweep)*shade*(1.+grain*uGrain)*vColor.b;
    ${kind==='cast'?`
      float depth=1.-heightRatio;
      float bloom=pow(1.-abs(2.*heightRatio-1.),2.);
      diffuseColor.a=mix(diffuseColor.a,.94,edge)+side*.11*depth;
      outgoingLight+=diffuse*(.26*bloom+.19*depth)*side;
      outgoingLight=mix(outgoingLight,diffuse*.69,.28*side);
      outgoingLight+=vec3(.25,.32,.36)*(edge+.45*heightRatio*heightRatio);
      outgoingLight+=vec3(.23,.24,.24)*smoothstep(.09,.40,side)*(1.-smoothstep(.57,.97,side));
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
