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

// Preserve physical lighting and add construction lines in display space.
// The line opacity is independent of exposure and the underlying material.
function renderedPart(group,name,geo,x,y,z,detail,fold,radius){
 const [color,kind]={
   Board:[0xff5800,'board'],Cover:[0xff5800,'board'],Spine:[0xf95400,'board'],
   Pages:[0xf5f0e6,'pages'],Chalk:[0xeee8dd,'mineral'],Steel:[0x324d70,'steel'],
   Mist:[0x7ab8c3,'opal'],Silver:[0xb8bdc2,'silver'],Sheet:[fold?0xffffff:0xe1e6eb,'paper']
 }[name];
 const m=finish(color,kind,kind==='opal'?.84:1);
 m.depthWrite=true;
 const mesh=surface(group,name,geo,m,x,y,z);
 mesh.userData.grounded=group.name==='mass'||name==='Board'||name==='Sheet';
 if(kind==='opal')mesh.renderOrder=2;
 const base=m.onBeforeCompile;
 const half=geo.boundingBox.max.clone();
 // Navigation uses opaque swatches so the two pale sheets remain distinct.
 const swatch={
   Cover:0xff7325,Board:0xff7325,Spine:0xff7325,Pages:0xff7325,
   Chalk:0xe5dfd4,Steel:0x354e70,Mist:0xa5cdd5,Silver:0xb6bcc3,
   Sheet:fold?0xe4e7ea:0xbec6ce
 }[name];
 m.customProgramCacheKey=()=>name+'-rendered-'+fold;
 m.onBeforeCompile=shader=>{
   base(shader);
   shader.uniforms.lineDetail=detail;
   shader.uniforms.swatch={value:new T.Color(swatch).convertLinearToSRGB()};
   shader.uniforms.extent={value:half};
   shader.fragmentShader=`
     uniform float lineDetail;
     uniform vec3 extent,swatch;
     float penStroke(float d){
       return 1.-smoothstep(.02,.93,abs(d)/max(.00001,fwidth(d)));
     }
   `+shader.fragmentShader.replace('#include <colorspace_fragment>',`
     #include <colorspace_fragment>
     {
       vec2 q=abs(localP.xz)-extent.xz+${radius};
       float contour=length(max(q,0.))+min(max(q.x,q.y),0.)-${radius};
       float rule=0.;
       float plane=smoothstep(.42,.91,vColor.g);
       ${['Chalk','Steel','Mist','Silver'].includes(name)?`
         rule=.29*penStroke(contour+.040)*plane;
         rule+=.16*penStroke(localP.y-extent.y+.097)*(1.-plane);
       `:''}
       ${name==='Cover'?`
         rule=.22*penStroke(localP.x+1.035)*plane;
         rule+=.13*penStroke(contour+.037)*plane;
       `:''}
       ${fold?`
         float crease=extent.x+extent.z-localP.x-localP.z-.235;
         rule=.34*penStroke(crease);
         gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.79,.84,.88),.69*lineDetail*(1.-smoothstep(-.01,.01,crease)));
       `:''}
       gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.085,.135,.19),rule*lineDetail);
       gl_FragColor=mix(vec4(swatch,1.),gl_FragColor,lineDetail);
     }
   `);
 };
 return mesh;
}

export function createInkModels(hybrid=false){
 const pixel={value:new T.Vector2()},detail={value:1};
 const outline=silhouette(pixel,hybrid);
 const book=new T.Group(),blocks=new T.Group(),sheets=new T.Group();
 blocks.name="mass";
 function part(group,name,color,w,h,d,x,y,z,r,kind=0){
   if(hybrid)r*=.55;
   const geometry=rounded(w,h,d,r);
   const mesh=hybrid?renderedPart(group,name,geometry,x,y+h/2,z,detail,kind===7,r):new T.Mesh(geometry,faceMaterial(color,w,h,d,r,kind,detail));
   mesh.name=name;
   mesh.position.set(x,y+h/2,z);
   const shell=new T.Mesh(geometry,outline);
   if(hybrid)shell.renderOrder=3;
   shell.raycast=()=>{};
   mesh.add(shell);
   if(!hybrid)group.add(mesh);
   return mesh;
 }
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
 part(blocks,'Chalk',0xfff7e9,1.09,1.32,1.39,-.665,.002,-.895,.084,3);
 part(blocks,'Steel',0x335683,1.09,.955,1.39,-.665,.002,.895,.084,4);
 part(blocks,'Mist',0xa4dce4,1.09,.67,1.39,.665,.002,-.895,.084,5);
 part(blocks,'Silver',0xced5db,1.09,.30,1.39,.665,.002,.895,.084,6);
 part(sheets,'Sheet',0xe3ebf2,2.44,.012,3.16,-.09,.002,-.09,.055).rotation.y=-.042;
 part(sheets,'Sheet',0xffffff,2.44,.012,3.16,.09,.034,.09,.055,7).rotation.y=.042;
 const groups=[book,blocks,sheets];
 return {groups,update(amount,dpr,width=innerWidth,height=innerHeight){
   const span=2*(hybrid?1.16-.52*amount:1.38-.64*amount);
   if(hybrid){
     const line=1-T.MathUtils.smoothstep(amount,.32,.91);
     outline.uniforms.alpha.value=.43*line;
     outline.visible=line>0;
   }
   pixel.value.set(span/width,span/height);
   detail.value=1-T.MathUtils.smoothstep(amount,.5,.96);
 }};
}
