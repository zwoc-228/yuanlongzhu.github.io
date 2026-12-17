import * as T from './assets/three.module.js';
import {RoundedBoxGeometry} from './assets/RoundedBoxGeometry.js';

// The same light falloff runs through the collection. Finish changes the grain,
// specular lobe, and whether thickness contributes a diffuse edge highlight.
export function finish(color,kind='paper',opacity=1){
 const [roughness,coat,grain]={
  paper:[.74,.025,.055],pages:[.81,.01,.05],board:[.78,.012,.022],mineral:[.48,.10,.045],
  steel:[.255,.34,.012],silver:[.32,.18,.022],opal:[.18,.76,.012]
 }[kind];
 const translucent=opacity<1;
 const m=new T.MeshPhysicalMaterial({color,roughness,clearcoat:coat,clearcoatRoughness:roughness*.76,
   opacity,transparent:translucent,depthWrite:!translucent,side:translucent?T.DoubleSide:T.FrontSide});
 if(kind==='steel')m.metalness=.57;
 if(kind==='silver')m.metalness=.72;
 if(kind==='board'){m.sheen=.16;m.sheenColor.set(0xff8833);m.sheenRoughness=.88;}
 if(kind==='paper'){m.sheen=.18;m.sheenColor.set(0xfff7eb);m.sheenRoughness=.83;}
 if(kind==='opal'){m.ior=1.49;m.specularIntensity=1.0;m.clearcoatRoughness=.12;m.forceSinglePass=true;m.side=T.FrontSide;}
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
    float edge=pow(max(0.,1.-angle),3.);
    float heightRatio=clamp(vColor.r,0.,1.);
    float side=1.-smoothstep(.52,.96,abs(vColor.g));
    float shade=mix(1.,.69+.35*sqrt(heightRatio),side);
    float sweep=smoothstep(-1.7,1.5,localP.z*.84-localP.x*.63);
    outgoingLight*=mix(.88,1.13,sweep)*shade*(1.+grain*uGrain)*vColor.b;
    ${kind==='board'?`
      float groove=exp(-pow(abs(localP.x+1.035)*43.,2.));
      float lip=exp(-pow(abs(localP.x+1.008)*55.,2.));
      vec2 threads=localP.xz*175.;
      float weave=sin(threads.x)*sin(threads.y)*(1.-smoothstep(1.,3.,length(fwidth(threads))));
      outgoingLight*=1.-.105*groove+.046*lip+.018*weave;
    `:''}
    ${kind==='pages'?`
      float line=localP.y*216.;
      outgoingLight*=1.-side*(.055+.07*sin(line)*(1.-smoothstep(1.,4.,fwidth(line)))+.12*pow(abs(heightRatio*2.-1.),5.));
    `:''}
    ${kind==='paper'?`
      outgoingLight*=mix(1.12,1.25,smoothstep(-1.25,1.15,localP.x+localP.z*.4));
    `:''}
    ${kind==='opal'?`
      // Distance to the next face approximates the light path through the resin.
      vec3 halfBox=vec3(.545,.335,.695);
      vec3 ray=normalize(localP-localEye);
      vec3 exitT=(sign(ray)*halfBox-localP)/(ray+vec3(.00001));
      float path=max(0.,min(exitT.x,min(exitT.y,exitT.z)));
      float density=1.-exp(-3.4*path);
      float milk=smoothstep(.16,1.,heightRatio);
      vec3 tint=mix(diffuse*vec3(.36,.82,.88),vec3(1.,1.03,1.04),milk*.36);
      outgoingLight=mix(outgoingLight,tint,.76*density);
      outgoingLight+=vec3(.28,.32,.34)*(1.-density)+vec3(.44)*edge;
      diffuseColor.a=(.62+.31*density+.06*edge)*opacity/.84;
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
export function surface(parent,name,g,m,x,y,z){
 g.computeBoundingBox();
 const {position:p,normal:n}=g.attributes,b=g.boundingBox;
 const colors=[];
 for(let i=0;i<p.count;i++)colors.push((p.getY(i)-b.min.y)/Math.max(.0001,b.max.y-b.min.y),Math.abs(n.getY(i)),1);
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 const mesh=new T.Mesh(g,m);mesh.position.set(x,y,z);mesh.name=name;
 mesh.castShadow=!m.transparent;mesh.receiveShadow=true;parent.add(mesh);
 return mesh;
}
export function block(parent,name,m,w,h,d,x,bottom,z,r=.018){
 return surface(parent,name,new RoundedBoxGeometry(w,h,d,4,r),m,x,bottom+h/2,z);
}
