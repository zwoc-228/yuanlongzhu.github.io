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

const finishes={
 Aluminium:{
   declarations:tooth+`
     uniform mat4 toRig, toResin;
     uniform vec3 resinHalf;

     // Intersect the front sample in its own coordinate frame. Its
     // reflection follows both blocks as they rise and tilt separately.
     vec3 reflectResin(vec3 environmentLight,vec3 reflected){
       vec3 origin=(toResin*vec4(localP,1.)).xyz;
       vec3 dir=mat3(toResin)*reflected;
       vec3 invRay=1./(dir+vec3(1.e-6));
       vec3 a=(-resinHalf-origin)*invRay,b=(resinHalf-origin)*invRay;
       vec3 nearFace=min(a,b), farFace=max(a,b);
       float nearT=max(max(nearFace.x,nearFace.y),nearFace.z);
       float farT=min(min(farFace.x,farFace.y),farFace.z);
       float hit=step(0.,nearT)*smoothstep(-.028,.028,farT-nearT);
       vec3 p=origin+dir*max(nearT,0.);
       float up=smoothstep(-.043,.043,nearFace.y-max(nearFace.x,nearFace.z));
       vec3 blue=mix(vec3(.013,.035,.091),vec3(.14,.219,.396),up);
       blue+=vec3(.18,.22,.28)*up*bell((p.x+.55*p.z+.05)*3.);
       blue+=vec3(.026,.043,.081)*(1.-up)*bell((p.x+.31-.38*p.y)*3.8);
       blue+=vec3(.18,.25,.34)*exp(-abs(abs(p.x)-resinHalf.x)*38.);
       blue+=vec3(.19,.28,.37)*bell((p.y-resinHalf.y)*56.)*bell((p.z+resinHalf.z)*58.);
       return mix(environmentLight,blue,hit);
     }
   `,
   surface:`
     float polish=filtered(restP.xz*47.+restP.y);
     roughnessFactor=.046+.015*polish;
   `,
   light:`
     // Finite studio cards behind the samples provide parallax over
     // broad, nearly planar faces where an infinite map appears flat.
     vec3 reflected=reflect(ray,N);
     vec3 P=(toRig*vec4(localP,1.)).xyz;
     vec3 R=mat3(toRig)*reflected;
     vec2 card=P.xy+R.xy*((-4.9-P.z)/min(-.04,R.z));
     float u=card.x+.665+.32*(card.y-3.62);
     float flag=smoothstep(-.54,-.46,u)*(1.-smoothstep(-.22,.065,u));
     float softbox=smoothstep(.13,.18,u)*(1.-smoothstep(.52,.94,u));
     float spill=bell((u+.69)*3.6);
     vec3 wall=mix(vec3(.11,.14,.19),vec3(.78,.81,.83),smoothstep(-.37,.07,u));
     wall+=vec3(1.05,1.03,.96)*softbox+vec3(.92,.94,.98)*spill;
     wall=mix(wall,vec3(.015,.019,.026),.96*flag);
     wall*=1.-.85*smoothstep(.76,.87,u)+.68*smoothstep(.97,1.52,u);
     vec3 studio=mix(vec3(.046,.057,.071),vec3(.82,.87,.93),smoothstep(.01,.25,R.y));
     studio=mix(studio,wall,smoothstep(.23,.50,-R.z)*smoothstep(.14,.36,R.y));
     vec3 floorBounce=mix(vec3(.15,.17,.21),vec3(.87,.88,.89),smoothstep(.0,.83,P.y));
     studio=mix(studio,floorBounce,smoothstep(.04,.28,-R.y));
     studio=reflectResin(studio,reflected);
     float bevel=1.-max(abs(N.x),max(abs(N.y),abs(N.z)));
     outgoingLight=mix(studio,outgoingLight,.085+.9*bevel)+vec3(.65,.73,.81)*bevel;
   `
 },
 Silver:{
   declarations:tooth,
   surface:`
     vec2 st=restP.xz+vec2(.27,-1.)*restP.y;
     float cloud=softNoise(st*3.1)+.6*softNoise(st*7.4)+.32*filtered(st*20.);
     float grit=filtered(st*63.)+.52*filtered(st*28.);
     vec2 pore=st*17.;
     vec2 cell=floor(pore);
     vec2 uvP=fract(pore)-.5-.54*(vec2(hash21(cell),hash21(cell+5.))-.5);
     float poreSize=.04+.126*hash21(cell-3.);
     float f=clamp(length(fwidth(pore))*.33,.025,.18);
     float pits=(1.-smoothstep(poreSize-f,poreSize+f,length(uvP)))*step(.76,hash21(cell+9.))
       *(1.-smoothstep(.52,1.26,length(fwidth(pore))));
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
     // Fine broken fibres in a matte paper wrap, anchored through the fold.
     float flakes=filtered(mat2(.83,.55,-.55,.83)*st*vec2(42.,83.));
     float nap=.54*grain+.20*warp+.22*weft+.28*filtered(st*33.)+.37*flakes;
     float hinge=restP.x+1.035;
     float press=bell(hinge*43.);
     float lip=bell((hinge-.026)*72.);
     diffuseColor.rgb*=1.+.33*nap-.23*press+.09*lip;
     roughnessFactor=.79+.14*nap-.08*press;
   `,
   normal:`
     float ridge=.0034*nap-.0044*press;
     vec3 rise=normalize(dFdx(-vViewPosition))*dFdx(ridge)+normalize(dFdy(-vViewPosition))*dFdy(ridge);
     normal=normalize(normal-rise/max(.005,length(fwidth(vViewPosition))));
   `,
   light:`
     float sheenBand=bell((restP.x-.53*restP.z+.84)*1.12);
     float turn=1.-smoothstep(-1.20,-1.10,restP.x);
     float rim=exp(-max(0.,min(1.216-abs(restP.x),1.628-abs(restP.z)))*51.);
     float slack=1.-smoothstep(.020,.20,abs(restP.x+1.16));
     outgoingLight*=mix(.82,1.07,smoothstep(-1.8,1.4,restP.z-.60*restP.x));
     outgoingLight*=1.-.14*slack-.19*turn;
     outgoingLight+=vec3(1.,.63,.34)*(.058*sheenBand*(1.+.64*nap)+.073*rim+.13*lip)*top;
     outgoingLight+=vec3(.24,.060,.008)*turn*(1.-top);
   `
 },
 Pages:{
   declarations:tooth+'uniform float opening;',
   surface:`
     float y=restP.y;
     float cut=filtered(vec2(restP.x+restP.z,y*108.));
     float section=filtered(vec2(restP.x+restP.z,y*39.));
     diffuseColor.rgb*=vec3(1.,.985,.95)*(1.+.34*cut+.24*section+.105*filtered(vec2(restP.z,y*19.)));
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
     float pulp=filtered(st*78.)+.48*filtered(st*34.);
     float fiber=filtered(mat2(.89,.45,-.45,.89)*st*vec2(14.,94.));
     float tooth=.21*pulp+.17*fiber+.045*softNoise(st*6.);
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
 // An axis parallel to the ray cannot be its exit face.
 vec3 travel=(extent-sign(inward)*localP)/max(abs(inward),vec3(.000001));
 float path=max(0.,min(travel.x,min(travel.y,travel.z)));
 vec3 exitP=localP+path*inward;
 float exitEdge=edgeOfFace(exitP);
 float rim=exp(-edgeOfFace(localP)*45.);
 float bevel=1.-max(abs(N.x),max(abs(N.y),abs(N.z)));
 float fresnel=pow(1.-clamp(dot(-ray,N),0.,1.),3.);
 float strip=bell((localP.x+.44*localP.z-.40*localP.y+.18)*3.6);
`;

finishes.Steel={
 declarations:tooth+`uniform vec2 glint;
   // Density along the refracted ray, in local units. A change of angle
   // reveals a different layer without a repeating texture or an idle loop.
   float wisp(vec3 p){
     vec2 q=vec2(p.x+.24*p.z,p.y-.53*p.z);
     q+=.15*vec2(softNoise(q*4.1+p.z),softNoise(q.yx*4.6-p.z));
     float curl=softNoise(3.5*q-1.8*p.z)+.28*softNoise(q*11.+p.z);
     float strand=q.y-.37*q.x+.035+.31*curl;
     return (.37*bell(strand*4.7)+.64*bell(strand*18.)+.26*bell((strand-.095)*27.))
                *bell((q.x+.13)*1.7);
   }
 `,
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
   vec3 R=reflect(ray,N);
   float gloss=bell((localP.x+R.x*2.2+.46*localP.z-.36)*11.);
   float reflection=top*(.105*softbox+.017*strip+.056*gloss)+.064*fresnel;
   float pool=bell((exitP.x+.37)*4.7)*bell((localP.y+.23)*3.2);
   body+=vec3(.00,.031,.09)*pool;
   vec3 through=vec3(.002,.024,.075)*bell(exitEdge*7.)*(.22+.53*level)*smoothstep(-.6,.3,-localP.x);
   vec3 bevelTint=vec3(.014,.086,.22)*rim+vec3(.58,.84,1.)*(bevel*.58+fresnel*.18);
   outgoingLight=outgoingLight*.57+body*(.33+.60*level)+through+bevelTint
      +vec3(.85,.94,1.)*reflection+vec3(.05,.08,.14)*strip*(1.-top)*.24;
   outgoingLight*=mix(.69,1.,smoothstep(0.,.27,level));
   vec3 sampleP=localP-.025*vec3(glint.x,glint.y,0.);
   float mist=0.;
   for(int i=0;i<5;i++){
     float depth=(float(i)+.5)*.2;
     mist+=wisp(sampleP+depth*path*inward)*(.26-.13*depth);
   }
   vec2 dustUV=(sampleP.xy+sampleP.z*vec2(.15,-.72))*32.;
   vec2 cell=floor(dustUV);
   float speck=step(.932,hash21(cell))*bell(length(fract(dustUV)-.5)*4.8);
   speck*=1.-smoothstep(.42,1.,length(fwidth(dustUV)));
   outgoingLight+=vec3(.079,.189,.265)*(.65*mist+speck*(mist+.11))*min(1.,path*2.);
   float baseLight=bell((localP.y+.39+.05*localP.x)*13.)*bell((localP.x+.34)*2.1);
   outgoingLight+=vec3(.004,.038,.073)*baseLight*(1.-top);
 `
};

finishes.Mist={
 light:slab+`
   // Frost scatters light from the core across both visible faces.
   vec3 closest=localP-ray*dot(ray,localP);
   float distToCore=length(closest);
   vec3 internal=localP+inward*clamp(-dot(localP,inward),0.,path);
   float halo=bell(length(internal)*3.55);
   float source=bell(distToCore*4.5);
   vec3 depthTint=mix(vec3(.68,.86,.86),vec3(.093,.31,.46),smoothstep(.03,1.16,path));
   float blue=bell((exitP.x+.35)*3.4)*(.33+.67*level);
   blue*=.4+.6*bell((closest.y-.12)*2.5);
   depthTint=mix(depthTint,vec3(.015,.076,.26),.92*blue);
   vec3 glow=vec3(.23,.46,.57)*halo+vec3(.74,.76,.72)*source;
   vec3 ice=vec3(.38,.43,.50)*strip*top+vec3(.05,.13,.145)*bell(exitEdge*6.);
   outgoingLight=.11*outgoingLight+depthTint*(.45+.47*level)+glow+ice;
   outgoingLight*=vec3(.80,.97,1.)+vec3(.20,.03,.0)*top;
   outgoingLight+=vec3(.15,.22,.25)*bell((localP.x-.41)*6.)*(1.-top);
   outgoingLight+=vec3(.79,.91,1.)*(.54*fresnel+.59*bevel+.17*rim);
   diffuseColor.a=clamp(.76+.15*smoothstep(.0,.54,path)+.08*source+.06*rim,.63,.99);
 `,
};

const palette={
 Cover:0xff7325,Pages:0xff7325,Aluminium:0xd0d3d7,Steel:0x354e70,
 Mist:0xa5cdd5,Silver:0xb6bcc3,Sheet:0xbec6ce
};

export function shade(mesh,detail,upper=false){
 const {material:m,geometry:geo,name}=mesh;
 const finish=finishes[name],uniforms={
   lineDetail:detail,swatch:{value:new T.Color(upper?0xe4e7ea:palette[name]).convertLinearToSRGB()},
   extent:{value:geo.boundingBox.getSize(new T.Vector3()).multiplyScalar(.5)}
 };
 if(name==='Steel'){
   Object.assign(m,{metalness:0,roughness:.14,clearcoat:.84,clearcoatRoughness:.085,ior:1.49});
   mesh.userData.glint=new T.Vector2();
   uniforms.glint={value:mesh.userData.glint};
 }
 if(name==='Silver')Object.assign(m,{metalness:0,roughness:.84,clearcoat:0});
 if(name==='Aluminium'){
   Object.assign(m,{metalness:1,roughness:.046,clearcoat:0});
   uniforms.toRig={value:new T.Matrix4()};
   uniforms.toResin={value:new T.Matrix4()};
   uniforms.resinHalf={value:new T.Vector3()};
   let resin;
   mesh.onBeforeRender=()=>{
     if(!resin){
       resin=mesh.parent.getObjectByName('Steel');
       resin.geometry.boundingBox.getSize(uniforms.resinHalf.value).multiplyScalar(.5);
     }
     uniforms.toRig.value.copy(mesh.matrix);
     uniforms.toResin.value.copy(resin.matrixWorld).invert().multiply(mesh.matrixWorld);
   };
 }
 if(name==='Cover')Object.assign(m,{roughness:.79,sheen:.17,sheenRoughness:.91,clearcoat:0});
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
     vec3 eyeDir=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
     localEye=localP+(inverse(modelMatrix)*vec4(eyeDir,0.)).xyz;
   `);
   shader.fragmentShader=space+(finish.declarations??'')+'\n'+shader.fragmentShader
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
     gl_FragColor=mix(vec4(swatch,1.),gl_FragColor,lineDetail);
   `);
 };
 return mesh;
}
