import * as T from './assets/three.module.js';

// Keep material coordinates in the undeformed object. The moving cover
// carries its weave with it. Normals and view rays follow the live mesh.
const space=`
 varying vec3 restP, localP, localN, localEye;
 uniform vec3 extent, swatch;
 uniform float lineDetail;
 float bell(float d){return exp(-d*d);}
 float edgeOfFace(vec3 p){
   vec3 e=max(extent-abs(p),vec3(0.));
   return min(max(e.x,e.y),max(min(e.x,e.y),e.z));
 }`;

const tooth=`
 float hash21(vec2 p){
   vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
   q+=dot(q,q.yzx+33.33);
   return fract((q.x+q.y)*q.z);
 }
 float softNoise(vec2 p){
   vec2 i=floor(p), f=fract(p);
   f=f*f*(3.-2.*f);
   return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),
              mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y)-.5;
 }
 // Fade microstructure before it becomes smaller than a fragment.
 float filtered(vec2 p){
   float footprint=max(length(dFdx(p)),length(dFdy(p)));
   return softNoise(p)*(1.-smoothstep(.72,2.1,footprint));
 }
`;

const aggregate=`
 // Irregular pieces of warm marble, pale quartz and dark slate.
 vec3 inlay(vec2 p){
   vec2 i=floor(p);
   float a=hash21(i), b=hash21(i+9.8), c=hash21(i+4.7);
   vec2 q=fract(p)-.5-.37*(vec2(a,b)-.5);
   float theta=6.283185*c;
   q=mat2(cos(theta),sin(theta),-sin(theta),cos(theta))*q;
   q.y*=1.05+.8*b;
   float d=max(max(abs(q.x),abs(q.y+.32*q.x)),max(.84*q.y-.67*q.x,.86*q.x-.65*q.y));
   float scale=.065+.215*hash21(i+39.);
   float aa=clamp(.58*length(fwidth(p)),.012,.28);
   float mask=(1.-smoothstep(scale-aa,scale+aa,d))*step(.18,a);
   vec3 stone=c<.23?vec3(.105,.148,.19):c<.47?vec3(.47,.36,.28):
              c<.68?vec3(.29,.37,.40):vec3(1.7,1.7,1.63);
   return mix(vec3(1.),stone,mask);
 }
`;

const finishes={
 Chalk:{
   declarations:tooth+aggregate,
   surface:`
     vec2 st=restP.xz+vec2(.36,-1.)*restP.y;
     vec2 uv2d=mat2(.86,.51,-.51,.86)*st;
     float powder=filtered(st*73.);
     vec3 matrixTone=inlay(uv2d*7.2+vec2(.74,.21))*mix(vec3(1.),inlay(st*16.1+1.8),.68)
                   *mix(vec3(1.),inlay(uv2d*39.1),.36);
     diffuseColor.rgb*=matrixTone*(.96+.086*softNoise(st*3.)+.081*powder);
     roughnessFactor=clamp(.34+.05*powder+.12*(matrixTone.r-1.),.2,.55);
   `,
   light:`
     float polish=bell((localP.x-.42*localP.z+.31)*3.4);
     outgoingLight*=mix(.75,1.,smoothstep(-.52,.54,-localP.x+localP.z*.34));
     outgoingLight+=vec3(.14,.15,.16)*polish*top;
     // Indigo light returned by the volume in front.
     outgoingLight*=mix(vec3(.61,.70,.84),vec3(1.),smoothstep(.25,.90,level));
   `
 },
 Silver:{
   declarations:tooth,
   surface:`
     vec2 st=restP.xz+vec2(.27,-1.)*restP.y;
     float cloud=softNoise(st*3.1)+.6*softNoise(st*7.4)+.32*filtered(st*20.);
     float grit=filtered(st*63.);
     vec2 pore=st*17.;
     vec2 cell=floor(pore);
     vec2 uvP=fract(pore)-.5-.54*(vec2(hash21(cell),hash21(cell+5.))-.5);
     float poreSize=.04+.126*hash21(cell-3.);
     float f=clamp(length(fwidth(pore))*.33,.025,.18);
     float pits=(1.-smoothstep(poreSize-f,poreSize+f,length(uvP)))*step(.76,hash21(cell+9.));
     diffuseColor.rgb*=vec3(1.01,1.,.985)*(.92+.22*cloud+.26*grit-.49*pits);
     roughnessFactor=.80+grit*.16+cloud*.072;
   `,
   normal:`
     float relief=(grit*.0018-pits*.006+cloud*.004);
     vec3 rise=normalize(dFdx(-vViewPosition))*dFdx(relief)+normalize(dFdy(-vViewPosition))*dFdy(relief);
     normal=normalize(normal-rise/max(.005,length(fwidth(vViewPosition))));
   `,
   light:`
     outgoingLight*=mix(.69,1.07,smoothstep(-.85,.59,-localP.x+.64*localP.z));
     outgoingLight+=top*vec3(.015,.068,.094)*bell((localP.z+.68)*3.);
     outgoingLight*=1.-.15*bell((localP.x+.54)*7.);
   `
 },
 Cover:{
   declarations:tooth,
   surface:`
     vec2 st=restP.xz+vec2(-restP.y,0.);
     float grain=filtered(st*89.);
     float warp=filtered(st*vec2(61.,11.));
     float weft=filtered(st*vec2(9.,72.)+17.);
     float nap=.54*grain+.31*warp+.34*weft;
     float hinge=restP.x+1.035;
     float press=bell(hinge*43.);
     float lip=bell((hinge-.026)*72.);
     diffuseColor.rgb*=1.+.22*nap-.28*press+.12*lip;
     roughnessFactor=.54+.25*nap-.10*press;
   `,
   normal:`
     float ridge=.0014*nap-.0038*press;
     vec3 rise=normalize(dFdx(-vViewPosition))*dFdx(ridge)+normalize(dFdy(-vViewPosition))*dFdy(ridge);
     normal=normalize(normal-rise/max(.005,length(fwidth(vViewPosition))));
   `,
   light:`
     float sheenBand=bell((restP.x-.53*restP.z+.84)*1.12);
     float turn=1.-smoothstep(-1.20,-1.10,restP.x);
     float rim=exp(-max(0.,min(1.216-abs(restP.x),1.628-abs(restP.z)))*51.);
     float slack=1.-smoothstep(.020,.20,abs(restP.x+1.16));
     outgoingLight*=mix(.70,1.12,smoothstep(-1.8,1.4,restP.z-.60*restP.x));
     outgoingLight*=1.-.14*slack-.19*turn;
     outgoingLight+=vec3(1.,.63,.34)*(.114*sheenBand*(1.+.45*nap)+.13*rim+.19*lip)*top;
     outgoingLight+=vec3(.24,.060,.008)*turn*(1.-top);
   `
 },
 Pages:{
   declarations:tooth+'uniform float opening;',
   surface:`
     float y=restP.y;
     float cut=filtered(vec2(restP.x+restP.z,y*108.));
     float section=filtered(vec2(restP.x+restP.z,y*39.));
     diffuseColor.rgb*=1.+.26*cut+.18*section;
   `,
   light:`
     float openEdge=opening*smoothstep(-1.14,1.14,localP.x);
     float occlusion=exp(-level*12.)+exp(-(1.-level)*9.)*(1.-openEdge);
     outgoingLight*=1.-.36*occlusion;
     outgoingLight*=mix(vec3(.30,.17,.08),vec3(1.),1.-top*(1.-.86*openEdge));
     outgoingLight+=vec3(.095,.036,.004)*occlusion;
   `
 },
 Sheet:{
   declarations:tooth+'uniform mat4 otherLeaf;',
   surface:`
     vec2 st=restP.xz;
     float pulp=filtered(st*78.);
     float fiber=filtered(mat2(.89,.45,-.45,.89)*st*vec2(14.,94.));
     float tooth=.18*pulp+.13*fiber+.045*softNoise(st*6.);
     diffuseColor.rgb*=1.+tooth;
     roughnessFactor=.81+tooth;
   `,
   light:`
     vec2 other=(otherLeaf*vec4(localP,1.)).xz;
     vec2 q=abs(other)-extent.xz;
     float gap=length(max(q,0.))+min(max(q.x,q.y),0.);
     float cut=min(extent.x-abs(localP.x),extent.z-abs(localP.z));
     float wash=smoothstep(-1.51,1.65,localP.x-.72*localP.z);
     #ifdef FACE_LEAF
       // Backscatter from the real lower leaf and a soft satin roll-off.
       float overlap=1.-smoothstep(-.06,.06,gap);
       outgoingLight*=mix(vec3(1.45,1.42,1.32),vec3(.89,.96,1.11),wash);
       outgoingLight*=mix(vec3(1.28),vec3(.85,.92,.98),overlap);
       outgoingLight+=vec3(.36,.34,.31)*bell((localP.x+.46*localP.z+.86)*2.)*top;
     #else
       // Only the occluded edge darkens as the upper leaf slides aside.
       outgoingLight*=vec3(.79,.92,1.)*mix(.90,1.06,wash)*(1.-.58*exp(-max(0.,gap)*15.));
     #endif
     outgoingLight*=1.-.084*bell((cut-.051)*17.);
     outgoingLight+=vec3(.35)*exp(-max(0.,cut)*54.)*top;
     outgoingLight*=1.+.13*fiber+.125*pulp;
   `
 }
};

// Trace one refracted segment through the slab. The exit face and the
// distance travelled in coloured resin determine the inner reflections.
const slab=`
 vec3 inward=refract(ray,N,1./1.49);
 vec3 travel=(sign(inward)*extent-localP)/(inward+vec3(.000001));
 float path=max(0.,min(travel.x,min(travel.y,travel.z)));
 vec3 exitP=localP+path*inward;
 float exitEdge=edgeOfFace(exitP);
 float rim=exp(-edgeOfFace(localP)*45.);
 float bevel=1.-max(abs(N.x),max(abs(N.y),abs(N.z)));
 float fresnel=pow(1.-clamp(dot(-ray,N),0.,1.),3.);
 float strip=bell((localP.x+.44*localP.z-.40*localP.y+.18)*3.6);
`;

finishes.Steel={
 declarations:'uniform vec2 glint;',
 light:slab+`
   vec3 transmittance=exp(-path*vec3(5.7,3.88,2.35));
   float floorLight=smoothstep(-.46,.19,-exitP.y);
   float lap=bell((exitP.y+.39)*9.);
   vec3 body=vec3(.014,.026,.063)+transmittance*vec3(.018,.048,.149);
   body+=vec3(.002,.003,.009)*floorLight+vec3(.002,.008,.018)*lap;
   // A single soft studio strip, reflected in the polished upper plane.
   vec2 delta=localP.xz-glint*vec2(.56,.65)-vec2(.035,-.09);
   delta.x+=delta.y*.56;
   float softbox=bell(delta.x*3.1)*bell(delta.y*1.63);
   float reflection=top*(.088*softbox+.017*strip);
   float pool=bell((exitP.x+.37)*4.7)*bell((localP.y+.23)*3.2);
   body+=vec3(.00,.031,.09)*pool;
   vec3 through=vec3(.002,.024,.075)*bell(exitEdge*7.)*(.22+.53*level)*smoothstep(-.6,.3,-localP.x);
   vec3 bevelTint=vec3(.014,.086,.22)*rim+vec3(.58,.84,1.)*(bevel*.58+fresnel*.18);
   outgoingLight=outgoingLight*.57+body*(.33+.60*level)+through+bevelTint
      +vec3(.85,.94,1.)*reflection+vec3(.05,.08,.14)*strip*(1.-top)*.24;
   outgoingLight*=mix(.69,1.,smoothstep(0.,.27,level));
   float baseLight=bell((localP.y+.39+.05*localP.x)*13.)*bell((localP.x+.34)*2.1);
   outgoingLight+=vec3(.004,.038,.073)*baseLight*(1.-top);
 `
};

finishes.Mist={
 light:slab+`
   // Frost scatters the reflected core. The sharp dashed projection below
   // uses the unbent eye ray, so it stays round across the top/front seam.
   vec3 closest=localP-ray*dot(ray,localP);
   float distToCore=length(closest);
   vec3 internal=localP+inward*clamp(-dot(localP,inward),0.,path);
   float halo=bell(length(internal)*3.55);
   float source=bell(distToCore*4.5);
   vec3 depthTint=mix(vec3(.68,.86,.86),vec3(.093,.31,.46),smoothstep(.03,1.16,path));
   float blue=bell((exitP.x+.35)*3.4)*(.33+.67*level);
   blue*=.4+.6*bell((closest.y-.12)*2.5);
   depthTint=mix(depthTint,vec3(.015,.076,.26),.92*blue);
   vec3 glow=vec3(.23,.46,.57)*halo+vec3(1.38,1.36,1.15)*source;
   vec3 ice=vec3(.38,.43,.50)*strip*top+vec3(.05,.13,.145)*bell(exitEdge*6.);
   outgoingLight=.11*outgoingLight+depthTint*(.45+.47*level)+glow+ice;
   outgoingLight*=vec3(.80,.97,1.)+vec3(.20,.03,.0)*top;
   outgoingLight+=vec3(.15,.22,.25)*bell((localP.x-.41)*6.)*(1.-top);
   outgoingLight+=vec3(.79,.91,1.)*(.37*fresnel+.43*bevel+.09*rim);
   diffuseColor.a=clamp(.76+.15*smoothstep(.0,.54,path)+.08*source+.06*rim,.63,.99);
 `,
 ink:`
   vec3 eye=normalize(localEye);
   vec3 axis=normalize(cross(eye,vec3(1.,0.,0.)));
   vec2 uv=vec2(dot(closest,cross(axis,eye)),dot(closest,axis));
   vec2 equator=uv*vec2(1.,2.32);
   float ring=penStroke(length(uv)-.245)*smoothstep(-.45,.45,cos(atan(uv.y,uv.x)*17.));
   float belt=penStroke(length(equator)-.245)*smoothstep(-.4,.4,cos(atan(equator.y,equator.x)*13.));
   gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.19,.40,.51),(.60*ring+.32*belt)*lineDetail);
 `
};

const palette={
 Cover:0xff7325,Pages:0xff7325,Chalk:0xe5dfd4,Steel:0x354e70,
 Mist:0xa5cdd5,Silver:0xb6bcc3,Sheet:0xbec6ce
};

export function shade(mesh,detail,upper=false){
 const {material:m,geometry:geo,name}=mesh;
 const finish=finishes[name],uniforms={
   lineDetail:detail,swatch:{value:new T.Color(upper?0xe4e7ea:palette[name]).convertLinearToSRGB()},
   extent:{value:geo.boundingBox.getSize(new T.Vector3()).multiplyScalar(.5)}
 };
 if(name==='Steel'){
   Object.assign(m,{metalness:0,roughness:.17,clearcoat:.78,clearcoatRoughness:.125,ior:1.49});
   mesh.userData.glint=new T.Vector2();
   uniforms.glint={value:mesh.userData.glint};
 }
 if(name==='Silver')Object.assign(m,{metalness:0,roughness:.84,clearcoat:0});
 if(name==='Chalk')Object.assign(m,{clearcoat:.25,clearcoatRoughness:.34});
 if(name==='Cover')Object.assign(m,{sheen:.32,clearcoat:.057,clearcoatRoughness:.48});
 if(name==='Sheet'){
   const other=mesh.parent.children[upper?0:1];
   uniforms.otherLeaf={value:new T.Matrix4()};
   mesh.onBeforeRender=()=>{
     uniforms.otherLeaf.value.copy(other.matrixWorld).invert().multiply(mesh.matrixWorld);
   };
 }
 if(name==='Pages'){
   uniforms.opening={value:0};
   mesh.onBeforeRender=()=>{uniforms.opening.value=mesh.parent.parent?.userData.open??0;};
 }
 if(upper)m.defines={...m.defines,FACE_LEAF:1};
 if(name==='Cover')geo.setAttribute('restPosition',geo.attributes.position.clone());
 m.customProgramCacheKey=()=>name+'-material-'+upper;
 m.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,uniforms);
   shader.vertexShader=`
     ${name==='Cover'?'attribute vec3 restPosition;':''}
     varying vec3 restP, localP, localN, localEye;
   `+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     restP=${name==='Cover'?'restPosition':'position'};
     localP=position;localN=normal;
     localEye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
   `);
   shader.fragmentShader=space+(finish.declarations??'')+`
     float penStroke(float d){
       return 1.-smoothstep(.04,1.,abs(d)/max(.00001,fwidth(d)));
     }
   `+shader.fragmentShader
   .replace('#include <color_fragment>',`
     vec3 N=normalize(localN);
     vec3 ray=normalize(localP-localEye);
     float top=smoothstep(.42,.96,N.y);
     float level=clamp(vColor.r,0.,1.);
   `)
   .replace('#include <roughnessmap_fragment>',`
     #include <roughnessmap_fragment>
     ${finish.surface??''}
   `)
   .replace('#include <normal_fragment_maps>',`
     #include <normal_fragment_maps>
     ${finish.normal??''}
   `)
   .replace('#include <opaque_fragment>',`
     outgoingLight*=mix(.71+.29*sqrt(level),1.,top);
     ${finish.light}
     #include <opaque_fragment>
   `)
   .replace('#include <colorspace_fragment>',`
     #include <colorspace_fragment>
     {
       ${finish.ink??''}
       gl_FragColor=mix(vec4(swatch,1.),gl_FragColor,lineDetail);
     }
   `);
 };
 return mesh;
}
