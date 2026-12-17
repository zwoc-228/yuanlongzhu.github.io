import * as T from './assets/three.module.js';

// Flat printed faces. Screen derivatives measure distance to each edge in
// pixels, so the contour stays legible as the camera turns into plan view.
function inkMaterial(color,weight,detail=0){
 return new T.ShaderMaterial({
  toneMapped:false,
  uniforms:{paper:{value:new T.Color(color)},weight,detail:{value:detail}},
  vertexShader:`
   varying vec2 coords;
   varying vec3 face;
   void main(){
     coords=uv;
     face=normal;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   uniform vec3 paper;
   uniform float weight,detail;
   varying vec2 coords;
   varying vec3 face;
   void main(){
     vec2 px=max(sqrt(dFdx(coords)*dFdx(coords)+dFdy(coords)*dFdy(coords)),vec2(.00001));
     vec2 dist=min(coords,1.-coords)/px;
     float edge=min(dist.x,dist.y);
     float line=1.-smoothstep(weight-.55,weight+.55,edge);
     vec3 ink=vec3(.012,.017,.026);
     float band=face.y>.5?1.:(abs(face.x)>.5?.61:.81);
     vec3 fill=paper*band;
     if(detail==1. && face.y>.5){
       float crease=abs(coords.x-.055)/px.x;
       fill=mix(fill,ink,.45*(1.-smoothstep(.15,.95,crease))*smoothstep(55.,120.,1./px.x));
     }
     if(detail==2. && abs(face.z)>.5){
       float ruled=abs(fract(coords.y*4.)-.5)/(px.y*4.);
       fill=mix(fill,ink,.32*(1.-smoothstep(.18,.85,ruled))*smoothstep(10.,22.,1./px.y));
     }
     gl_FragColor=vec4(mix(fill,ink,line),1.);
     #include <colorspace_fragment>
   }`
 });
}

export function createInkModels(){
 const weight={value:1};
 const book=new T.Group(),blocks=new T.Group(),sheets=new T.Group();
 function box(group,name,color,w,h,d,x,y,z,detail=0){
   const part=new T.Mesh(new T.BoxGeometry(w,h,d),inkMaterial(color,weight,detail));
   part.name=name;
   part.position.set(x,y+h/2,z);
   group.add(part);
   return part;
 }
 box(book,'Board',0xff6312,2.42,.032,3.24,0,0,0);
 box(book,'Pages',0xfff9ed,2.29,.239,3.136,-.012,.043,0,2);
 box(book,'Spine',0xff6414,.062,.255,3.24,-1.179,.032,0);
 const cover=box(book,'Cover',0xff6713,2.42,.032,3.24,-1.21,.282,0,1);
 cover.geometry.translate(1.21,0,0);
 book.userData.hinge=cover;
 box(blocks,'Chalk',0xfff7e9,1.09,1.32,1.39,-.665,.002,-.895);
 box(blocks,'Steel',0x335683,1.09,.955,1.39,-.665,.002,.895);
 box(blocks,'Mist',0xa4dce4,1.09,.67,1.39,.665,.002,-.895);
 box(blocks,'Silver',0xced5db,1.09,.30,1.39,.665,.002,.895);
 box(sheets,'Sheet',0xe3ebf2,2.44,.009,3.16,-.09,.002,-.09).rotation.y=-.042;
 box(sheets,'Sheet',0xffffff,2.44,.009,3.16,.09,.026,.09).rotation.y=.042;
 const groups=[book,blocks,sheets];
 return {groups,update(amount,dpr){
   weight.value=dpr*(1.34-.78*amount);
 }};
}
