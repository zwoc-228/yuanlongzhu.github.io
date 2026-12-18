import {notebook,studies} from './models.js';
import {finish,surface} from './craft.js';
import * as T from './assets/three.module.js';
import {RoundedBoxGeometry} from './assets/RoundedBoxGeometry.js';

// Thin boards and sheets need a larger plan radius than their thickness.
function rounded(w,h,d,r){
 const sourceHeight=Math.max(h,2.15*r);
 const geo=new RoundedBoxGeometry(w,sourceHeight,d,6,r);
 geo.scale(1,h/sourceHeight,1);
 return geo;
}

// A back-facing shell traces only the silhouette. Expand in screen pixels
// so lines stay consistent during the perspective-to-plan transition.
function silhouette(pixel,hybrid){
 return new T.ShaderMaterial({
  side:T.BackSide,toneMapped:false,transparent:hybrid,depthWrite:!hybrid,uniforms:{pixel,alpha:{value:hybrid?.43:1}},
  vertexShader:`
   uniform vec2 pixel;
   void main(){
     vec4 clip=projectionMatrix*modelViewMatrix*vec4(position,1.);
     vec3 n=normalize(normalMatrix*normal);
     clip.xy+=n.xy*pixel*clip.w;
     gl_Position=clip;
   }`,
  fragmentShader:`
   uniform float alpha;
   void main(){
     gl_FragColor=vec4(.012,.021,.035,alpha);
     #include <colorspace_fragment>
   }`
 });
}

function faceMaterial(color,w,h,d,r,kind,detail){
 return new T.ShaderMaterial({
  toneMapped:false,
  uniforms:{paper:{value:new T.Color(color)},size:{value:new T.Vector3(w,h,d)},radius:{value:r},kind:{value:kind},detail},
  vertexShader:`
   varying vec3 p,n;
   void main(){
     p=position;n=normal;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec3 p,n;
   uniform vec3 paper,size;
   uniform float radius,kind,detail;
   float stroke(float x,float width){
     float px=max(fwidth(x),.00001);
     return 1.-smoothstep(max(0.,width-.48),width+.48,abs(x)/px);
   }
   float border(vec2 q,vec2 halfSize,float r){
     vec2 a=abs(q)-halfSize+r;
     return length(max(a,0.))+min(max(a.x,a.y),0.)-r;
   }
   void main(){
     vec3 N=normalize(n);
     vec3 ink=vec3(.012,.021,.035);
     float top=smoothstep(.53,.87,N.y);
     float side=smoothstep(.56,.85,abs(N.x));
     vec3 fill=paper*mix(.78-.15*side,1.,top);
     float rim=border(p.xz,size.xz*.5,radius);
     float edge=stroke(rim+radius*.55,.54)*top;
     float line=0.;
     float x=p.x+size.x*.5;
     float z=p.z+size.z*.5;
     if(kind==1.){
       float joint=stroke(x-.158,.53)+.35*stroke(x-.19,.35);
       line=joint*top;
       fill=mix(fill,vec3(1.),.24*top*stroke(x-.172,.6));
       fill*=1.-.12*(1.-smoothstep(.10,.155,x))*top;
     }
     if(kind==2.){
       float leaf=p.y*28.;
       float ruled=1.-smoothstep(.02,.15,abs(fract(leaf)-.5));
       line=ruled*(1.-top)*.56;
     }
     if(kind>=3. && kind<=6.){
       float seam=stroke(p.y-size.y*.5+.097,.43);
       line=seam*(1.-top)*.57;
       float bevel=stroke(rim+.078,.47)*top;
       fill=mix(fill,vec3(1.),.34*bevel);
       if(kind==4.){
         float hatch=(p.x-p.y)*22.;
         float cut=1.-smoothstep(.03,.21,abs(fract(hatch)-.5));
         fill=mix(fill,vec3(.46,.64,.87),.17*cut*(1.-top)*detail);
       }
       if(kind==5.){
         float stripe=smoothstep(.51,.52,x+.42*z)-smoothstep(.62,.63,x+.42*z);
         fill=mix(fill,vec3(1.),(.12+.26*stripe)*top);
       }
     }
     if(kind==7.){
       float fold=size.x-x+size.z-z-.235;
       fill=mix(fill,vec3(.76,.83,.90),1.-smoothstep(-.008,.008,fold));
       line=stroke(fold,.64);
     }
     gl_FragColor=vec4(mix(fill,ink,clamp((edge*.82+line)*detail,0.,1.)),1.);
     #include <colorspace_fragment>
   }`
 });
}

// Use the actual depth buffer, including other objects and the lifted cover.
// Only the lower board and lower leaf need hidden plan edges.
function hiddenEdges(mesh,detail){
 const box=mesh.geometry.boundingBox, {min,max}=box;
 const edges=[], points=[];
 const solid=['Chalk','Silver','Steel'].includes(mesh.name);
 for(const y of solid?[min.y,max.y]:[mesh.name==='Cover'?min.y:max.y]){
   const corners=[[min.x,y,min.z],[max.x,y,min.z],[max.x,y,max.z],[min.x,y,max.z]];
   for(let i=0;i<4;i++){
     edges.push([corners[i],corners[(i+1)%4]]);
     if(solid&&y===min.y)edges.push([corners[i],[corners[i][0],max.y,corners[i][2]]]);
   }
 }
 for(const [a,b] of edges){
   const start=new T.Vector3(...a),end=new T.Vector3(...b);
   const inset=(solid?.047:.018)/start.distanceTo(end);
   points.push(start.clone().lerp(end,inset),end.clone().lerp(start,inset));
 }
 const geometry=new T.BufferGeometry().setFromPoints(points);
 const mat=new T.LineDashedMaterial({color:mesh.name==='Steel'?0xb3b7bb:0x777a7f,transparent:true,depthWrite:false,
   depthFunc:T.GreaterDepth,toneMapped:false,dashSize:.046,gapSize:.032});
 const line=new T.LineSegments(geometry,mat);
 line.computeLineDistances();
 line.renderOrder=4;
 line.raycast=()=>{};
 line.onBeforeRender=()=>{mat.opacity=.72*detail.value;};
 mesh.add(line);
}

// Local coordinates keep chips and pores fixed to the material as it moves.
const aggregateGLSL=`
 float seed2(vec2 v){
   vec3 t=fract(v.xyx*vec3(.1031,.1030,.0973));
   t+=dot(t,t.yzx+33.33);
   return fract((t.x+t.y)*t.z);
 }
 float mottling(vec2 p){
   vec2 i=floor(p), f=fract(p);
   f=f*f*(3.-2.*f);
   return mix(mix(seed2(i),seed2(i+vec2(1,0)),f.x),
              mix(seed2(i+vec2(0,1)),seed2(i+1.),f.x),f.y)-.5;
 }
 float chips(vec2 p,float density){
   vec2 i=floor(p);
   float r=seed2(i),s=seed2(i+18.);
   vec2 q=fract(p)-.5-.36*(vec2(r,s)-.5);
   q=mat2(cos(6.*r),sin(6.*r),-sin(6.*r),cos(6.*r))*q;
   float d=max(abs(q.x)*(.8+s),max(abs(q.y),abs(q.x+.73*q.y)*.83));
   float a=.065+.17*seed2(i+39.);
   return step(r,density)*(1.-smoothstep(a-.04,a+.05,d))*(s-.65);
 }`;

function finishLight(name){
 if(name==='Steel')return `
   vec2 delta=(localP.xz-vec2(-.055,-.045)-glint*vec2(.42,.54));
   delta.x+=.33*delta.y;
   float spot=exp(-dot(delta*vec2(4.,6.),delta*vec2(4.,6.)));
   outgoingLight+=vec3(.84,.92,1.)*(.22*spot*planeTop+.046*edge);
 `;
 if(name==='Mist')return `
   float distToCore=length(cross(localP,normalize(localP-localEye)));
   outgoingLight+=vec3(.69,.93,1.)*(.78*exp(-10.*distToCore*distToCore)
      +.76*exp(-35.*distToCore*distToCore));
 `;
 return '';
}

// Preserve physical lighting and add construction lines in display space.
// The line opacity is independent of exposure and the underlying material.
function renderedBlock(group,name,geo,x,y,z,detail,radius){
 const [color,kind]={
   Chalk:[0xeee8dd,'mineral'],Steel:[0x324d70,'steel'],
   Mist:[0x7ab8c3,'opal'],Silver:[0xb8bdc2,'silver']
 }[name];
 const m=finish(color,kind,kind==='opal'?.84:1);
 if(name==='Steel')Object.assign(m,{metalness:0,roughness:.21,clearcoat:.78,clearcoatRoughness:.16,ior:1.49});
 if(name==='Silver')Object.assign(m,{metalness:0,roughness:.91,clearcoat:0});
 m.depthWrite=true;
 const mesh=surface(group,name,geo,m,x,y,z);
 mesh.userData.grounded=true;
 if(kind==='opal')mesh.renderOrder=2;
 return shade(mesh,detail,radius);
}

function shade(mesh,detail,radius,upper=false){
 const {material:m,geometry:geo,name}=mesh;
 const base=m.onBeforeCompile;
 const stone=name==='Chalk'||name==='Silver';
 if(name==='Steel')mesh.userData.glint=new T.Vector2();
 const half=geo.boundingBox.max.clone();
 // Navigation uses opaque swatches so the two pale sheets remain distinct.
 const swatch={
   Cover:0xff7325,Pages:0xff7325,
   Chalk:0xe5dfd4,Steel:0x354e70,Mist:0xa5cdd5,Silver:0xb6bcc3,
   Sheet:upper?0xe4e7ea:0xbec6ce
 }[name];
 m.customProgramCacheKey=()=>name+'-rendered-'+upper;
 m.onBeforeCompile=shader=>{
   base(shader);
   shader.uniforms.lineDetail=detail;
   shader.uniforms.swatch={value:new T.Color(swatch).convertLinearToSRGB()};
   shader.uniforms.extent={value:half};
   if(name==='Steel')shader.uniforms.glint={value:mesh.userData.glint};
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
     float planeTop=smoothstep(.42,.91,vColor.g);
     ${finishLight(name)}
     ${stone?`
       vec2 uvStone=localP.xz+localP.y*vec2(.81,1.);
       float grainFade=1.-smoothstep(.031,.070,length(fwidth(uvStone)));
       float fleck=${name==='Chalk'?
         'chips(uvStone*10.,.83)*1.1+chips(uvStone*24.,.77)*.79+grain*.07':
         'chips(uvStone*24.,.34)*.68+grain*.25+.20*mottling(uvStone*42.)'};
       outgoingLight*=1.+grainFade*fleck+${name==='Chalk'?'.05':'.21'}*mottling(uvStone*6.);
     `:''}
     #include <opaque_fragment>`);

   shader.fragmentShader=`
     ${stone?aggregateGLSL:''}
     uniform vec2 glint;
     uniform float lineDetail;
     uniform vec3 extent,swatch;
     float penStroke(float d){
       return 1.-smoothstep(.02,.93,abs(d)/max(.00001,fwidth(d)));
     }
   `+shader.fragmentShader.replace('#include <colorspace_fragment>',`
     #include <colorspace_fragment>
     {
       float rule=0.;
       ${stone||name==='Steel'?`
         rule=.48*penStroke(localP.y-extent.y+.025)*(1.-smoothstep(.55,.98,vColor.g));
       `:''}
       gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.085,.135,.19),rule*lineDetail);
       ${name==='Mist'?`
         // Project the sphere through both glass faces with the same view ray.
         vec3 eye=normalize(localEye);
         vec3 axis=normalize(cross(eye,vec3(1.,0.,0.)));
         vec3 closest=localP-ray*dot(ray,localP);
         vec2 uv=vec2(dot(closest,cross(axis,eye)),dot(closest,axis));
         float phase=atan(uv.y,uv.x)*3.183099;
         float ring=penStroke(length(uv)-.247)*smoothstep(-.24,.24,cos(phase*6.283185));
         float equator=penStroke(length(uv*vec2(1.,2.35))-.247)
           *smoothstep(-.24,.24,cos(atan(uv.y*2.35,uv.x)*16.));
         gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.29,.39,.42),(.76*ring+.48*equator)*lineDetail);
       `:''}
       gl_FragColor=mix(vec4(swatch,1.),gl_FragColor,lineDetail);
     }
   `);
 };
 return mesh;
}

export function createInkModels(hybrid=false){
 const pixel={value:new T.Vector2()},detail={value:1};
 const outline=silhouette(pixel,hybrid);
 const book=hybrid?notebook():new T.Group(),blocks=new T.Group(),sheets=hybrid?studies():new T.Group();
 const fine=hybrid?silhouette(pixel,true):null;
 function trace(mesh,material){
   const shell=new T.Mesh(mesh.geometry,material);
   if(hybrid)shell.renderOrder=3;
   shell.raycast=()=>{};
   mesh.add(shell);
 }
 blocks.name="mass";
 function part(group,name,color,w,h,d,x,y,z,r,kind=0){
   if(hybrid)r*=.55;
   const geometry=rounded(w,h,d,r);
   const mesh=hybrid?renderedBlock(group,name,geometry,x,y+h/2,z,detail,r):new T.Mesh(geometry,faceMaterial(color,w,h,d,r,kind,detail));
   mesh.name=name;
   mesh.position.set(x,y+h/2,z);
   if(!hybrid||name!=='Mist')trace(mesh,outline);
   if(hybrid&&name!=='Mist')hiddenEdges(mesh,detail);
   if(!hybrid)group.add(mesh);
   return mesh;
 }
 if(hybrid){
   // Share the studio book and loose leaves, including their moving surfaces.
   book.children.forEach(m=>trace(shade(m,detail,.006),fine));
   sheets.children.forEach((m,i)=>trace(shade(m,detail,.01,i===1),fine));
   hiddenEdges(book.getObjectByName('Cover'),detail);
   hiddenEdges(sheets.children[0],detail);
 }else{
   part(book,'Board',0xff6410,2.42,.035,3.24,0,0,0,.114);
   part(book,'Pages',0xfffbf2,2.29,.239,3.136,-.012,.043,0,.082,2);
   part(book,'Spine',0xff6414,.126,.30,3.224,-1.152,.008,0,.061);
   const cover=part(book,'Cover',0xff6713,2.42,.035,3.24,0,.282,0,.114,1);
   const hinge=new T.Group();
   hinge.position.set(-1.15,.3,0);
   book.add(hinge);
   hinge.add(cover);
   cover.position.sub(hinge.position);
   book.userData.hinge=hinge;
   part(sheets,'Sheet',0xe3ebf2,2.44,.012,3.16,-.09,.002,-.09,.055).rotation.y=-.042;
   part(sheets,'Sheet',0xffffff,2.44,.012,3.16,.09,.034,.09,.055,7).rotation.y=.042;
 }
 part(blocks,'Chalk',0xfff7e9,1.09,1.32,1.39,-.665,.002,-.895,.084,3);
 part(blocks,'Steel',0x335683,1.09,.955,1.39,-.665,.002,.895,.084,4);
 part(blocks,'Mist',0xa4dce4,1.09,.67,1.39,.665,.002,-.895,.084,5);
 part(blocks,'Silver',0xced5db,1.09,.30,1.39,.665,.002,.895,.084,6);
 const groups=[book,blocks,sheets];
 return {groups,update(amount,dpr,width=innerWidth,height=innerHeight){
   const span=2*(hybrid?1.36-.72*amount:1.38-.64*amount);
   if(hybrid){
     const line=1-T.MathUtils.smoothstep(amount,.32,.91);
     outline.uniforms.alpha.value=.61*line;
     fine.uniforms.alpha.value=.45*line;
     fine.visible=outline.visible=line>0;
   }
   pixel.value.set(span/width,span/height);
   detail.value=1-T.MathUtils.smoothstep(amount,.5,.96);
 }};
}
