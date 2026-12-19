
import { fitStudioCamera } from './camera-rig.js';
import * as T from './assets/three.module.js';
import { createInkModels } from './ink.js';
import { createStudioEnvironment } from './studio-environment.js';
import { createContactShadows } from './contact-shadows.js';
import { createModels } from './models.js';
import { HOME_TRANSFORMS, homePose, posePaper, deskSlots, restCorners, placeOnDesk } from './scene-layout.js';
import {INFO, resolveRoute, indexPath, projectPath} from './content-data.js';
import {rememberView, activateEntry, pushView, renderView} from './ui-view.js';
import {bindFooter} from './footer.js';
import {bindProgress,setupViewer} from './reader.js';
import {bindNavigation,bindProfile} from './controls.js';
import {changePage} from './ui-motion.js';
import { createDeskPin } from './desk-pin.js';
import { createFrameRuntime, FRAME_ACTIVE, FRAME_RENDER, FRAME_REFLECTION } from './frame-runtime.js';

const $ = (s) => document.querySelector(s);
const motion = matchMedia('(prefers-reduced-motion: reduce)');
let reduced=motion.matches;
motion.addEventListener('change',()=>{
  reduced=motion.matches;
  if(reduced&&transition)transition.duration=0;
  runtime?.request(FRAME_ACTIVE);
});
const lowPower = navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4;
const smooth = x => x*x*(3-2*x);

let state = 'home';
let selected = 1;
let renderer, scene, camera, runtime;
const style=new URLSearchParams(location.search).get('style');
const inkMode=style==='ink',hybrid=!inkMode&&style!=='studio';
let ink=null,deskPin,hemisphereLight,fillLight;
let models = [], home = [], homeHitBoxes = [], homeHeaderBoxes = [], contactShadows = null;
let keyLight, keyCompanionLight;
let transition = null;
let graphicsLost=false;
let resizePending = false, resizeDeadline = 0;

const raycaster = new T.Raycaster();
const pointer = new T.Vector2();
const hitPoint = new T.Vector3();
let hoveredModel=-1,keyboardNav=false;
window.addEventListener('keydown',()=>{keyboardNav=true},true);
window.addEventListener('pointerdown',()=>{keyboardNav=false},true);
const pointerHover=matchMedia('(any-hover:hover) and (any-pointer:fine)');
let pinOver=-1;
const pinLifts=new Float32Array(5);
function drawFrame() {
  if (!renderer || !scene || !camera) return;
  // Every surface uses the same world matrices and camera for this frame.
  const moving=state==='index'||transition;
  const activeCamera=moving?planCamera:camera;
  if(ink)ink.update(dockAmount,renderer.getPixelRatio(),innerWidth,innerHeight,activeCamera);
  if(contactShadows)syncContactShadows();
  deskPin?.pose(dockAmount,pinLifts);
  renderer.setRenderTarget(null);
  renderer.render(scene,activeCamera);
}

function getProjectedScreenBox(box) {
  if (!camera || !box) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const v = new T.Vector3();
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
    v.set(x,y,z).project(camera);
    const sx = (v.x * .5 + .5) * innerWidth;
    const sy = (1 - (v.y * .5 + .5)) * innerHeight;
    minX = Math.min(minX,sx); maxX = Math.max(maxX,sx);
    minY = Math.min(minY,sy); maxY = Math.max(maxY,sy);
  }
  if (![minX,minY,maxX,maxY].every(Number.isFinite)) return null;
  return { minX,minY,maxX,maxY,width:maxX-minX,height:maxY-minY,centerX:(minX+maxX)*.5 };
}

function syncHomeLabelsToObjects() {
  if (!camera || homeHeaderBoxes.length < 3) return;
  const labels = document.querySelectorAll('.object-label');
  homeHeaderBoxes.forEach((box,i) => {
    const label = labels[i];
    const bounds=home[i].box;
    const r = bounds ? {centerX:(bounds.min.x+bounds.max.x)/2,minY:bounds.min.y,width:bounds.max.x-bounds.min.x,height:bounds.max.y-bounds.min.y} : getProjectedScreenBox(box);
    if (!label || !r) return;
    Object.assign(label.style,{left:r.centerX+'px',top:r.minY+'px',width:r.width+'px',height:r.height+'px'});
  });
}

function syncContactShadows(){contactShadows?.update(dockAmount);}

let aimX=0,aimY=0,hoveredBlock=null;
const blockHits=[];
function blockAtPointer(event){
 const parts=models[1].children[0].children;
 pointer.set(event.clientX/innerWidth*2-1,1-event.clientY/innerHeight*2);
 raycaster.setFromCamera(pointer,camera);
 // Only the four solid meshes participate. Pick the frontmost face even
 // where one piece partially hides another. Keep the old footprint active
 // if the hovered piece has moved up from under a stationary pointer.
 blockHits.length=0;
 raycaster.intersectObjects(parts,false,blockHits);
 if(blockHits.length)return blockHits[0].object;
 if(hoveredBlock&&raycaster.ray.intersectsBox(hoveredBlock.userData.homeBox))return hoveredBlock;
 return null;
}
function hoverModel(index,event){
 let x=0,y=0;
 const block=index===1&&event&&models.length&&!reduced?blockAtPointer(event):null;
 if(block){
   const box=getProjectedScreenBox(block.userData.homeBox);
   x=T.MathUtils.clamp(2*(event.clientX-box.centerX)/box.width,-1,1);
   y=T.MathUtils.clamp(2*(event.clientY-box.minY)/box.height-1,-1,1);
 }
 if(index===hoveredModel&&block===hoveredBlock&&x===aimX&&y===aimY)return;
 hoveredModel=index;hoveredBlock=block;aimX=x;aimY=y;
 if(renderer)renderer.domElement.style.cursor=index<0?'':'pointer';
 if(!reduced)runtime?.request(FRAME_ACTIVE);
}

// Rotate the upper board around its spine. Keep the page block and base flat.
function articulate(root,index,amount){
 const model=root.children[0];
 root.userData.open=amount;
 if(index===0){
   if(model.userData.hinge){model.userData.hinge.rotation.z=amount*.205;return}
   const geo=model.getObjectByName('Cover').geometry;
   const {position:p,normal:n}=geo.attributes;
   const rest=geo.userData.closed??={p:p.array.slice(),n:n.array.slice()};
   const angle=amount*.205,c=Math.cos(angle),s=Math.sin(angle);
   for(let k=0;k<p.count;k++){
     const j=k*3,x=rest.p[j],y=rest.p[j+1];
     if(y<.26||x< -1.115)continue;
     p.setXY(k,-1.11+(x+1.11)*c-(y-.287)*s,.287+(x+1.11)*s+(y-.287)*c);
     n.setXY(k,rest.n[j]*c-rest.n[j+1]*s,rest.n[j]*s+rest.n[j+1]*c);
   }
   p.needsUpdate=n.needsUpdate=true;
 }else if(index===2){
   posePaper(model,amount,dockAmount);
 }
}
function updateLift(dt){
 let moved=false,active=false;
 // Each part has its own damped motion, including on rapid pointer reversals.
 function follow(obj,key,velocity,j,target,rate){
   const d=obj[key]-target,v=velocity[j];
   if(!d&&!v)return;
   const c=v+rate*d,decay=Math.exp(-rate*dt);
   const next=(d+c*dt)*decay;
   velocity[j]=(v-rate*c*dt)*decay;
   if(Math.abs(next)<.00012&&Math.abs(velocity[j])<.002){
     obj[key]=target;velocity[j]=0;
   }else{obj[key]=target+next;active=true}
   moved=true;
 }
 for(const [index,m] of models.entries()){
   const over=!reduced&&index===hoveredModel;
   if(index===1){
     for(const block of m.children[0].children){
       const on=over&&block===hoveredBlock;
       const data=block.userData,velocity=data.velocity??=[0,0,0,0,0];
       data.baseY??=block.position.y;
       follow(block.position,'y',velocity,0,data.baseY+(on?.19:0),16);
       follow(block.rotation,'x',velocity,1,on?-.012-.034*aimY:0,18);
       follow(block.rotation,'z',velocity,2,on?.045*aimX:0,18);
       if(data.glint){
         follow(data.glint,'x',velocity,3,on?aimX:0,18);
         follow(data.glint,'y',velocity,4,on?aimY:0,18);
       }
     }
     continue;
   }
   m.userData.open??=0;
   const last=m.userData.open;
   follow(m.userData,'open',m.userData.velocity??=[0],0,over?1:0,over?14:16);
   if(last!==m.userData.open)articulate(m,index,m.userData.open);
 }
 if(!moved)return 0;
 return FRAME_RENDER|FRAME_REFLECTION|(active?FRAME_ACTIVE:0);
}

function pickModel(e){
 pointer.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);
 raycaster.setFromCamera(pointer,camera);
 let best=-1,distance=Infinity;
 homeHitBoxes.forEach((box,i)=>{
   const hit=raycaster.ray.intersectBox(box,hitPoint);
   if(!hit)return;
   const d=raycaster.ray.origin.distanceToSquared(hit);
   if(d<distance){distance=d;best=i;}
 });
 return best;
}

// The home and dock share geometry, materials and the same WebGL context.
// Match the two projections at the plane through the middle of the desk.
let dockAmount=0,planCamera;
function getTargets(){
 const depth=18,half=depth*Math.tan(T.MathUtils.degToRad(camera.fov/2));
 const unit=2*half/innerHeight;
 const top=camera.quaternion.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI/2));
 planCamera=camera.clone();
 const ortho=new T.Matrix4().makeOrthographic(-half*camera.aspect,half*camera.aspect,half,-half,.1,200);
 planCamera.userData.ortho=ortho.elements.slice();
 return models.map((root,i)=>{
   const slot=document.querySelector('[data-dock="'+i+'"]').getBoundingClientRect();
   const destination=new T.Vector3((slot.left+slot.width/2-innerWidth/2)*unit,
    (innerHeight/2-slot.top-slot.height/2)*unit,-depth).applyMatrix4(camera.matrixWorld);
   const scale=unit*Math.min(slot.width,slot.height)*.73/3.256;
   const h=home[i];
   return {destination,scale,top,origin:new T.Vector3(h.x,0,h.z),
    orientation:new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),h.r),size:h.s};
 });
}
function poseDock(amount,targets){
 dockAmount=amount;
 const p=planCamera.projectionMatrix,ortho=planCamera.userData.ortho;
 for(let j=0;j<16;j++)p.elements[j]=T.MathUtils.lerp(camera.projectionMatrix.elements[j]/18,ortho[j],amount);
 planCamera.projectionMatrixInverse.copy(p).invert();
 models.forEach((root,i)=>{
   const t=targets[i];
   const move=amount,turn=1-(1-amount)**1.32;
   const shrink=1-(1-amount)**1.16;
   root.position.lerpVectors(t.origin,t.destination,move);
   root.quaternion.slerpQuaternions(t.orientation,t.top,turn);
   root.userData.planScale=t.scale;
   root.scale.setScalar(T.MathUtils.lerp(t.size,t.scale*(root.userData.zoom??1),shrink));
   root.children[0].rotation.set(0,0,0);
   if(i===2)posePaper(root.children[0],root.userData.open,amount);
 });
}
function settleBlocks(initial,weight=0){
 models[1].children[0].children.forEach((block,j)=>{
   const data=block.userData,before=initial?.[j];
   data.baseY??=block.position.y;
   block.position.y=data.baseY+(before?.lift??0)*weight;
   block.rotation.set((before?.pitch??0)*weight,0,(before?.roll??0)*weight);
   data.glint?.set((before?.x??0)*weight,(before?.y??0)*weight);
 });
}
function startTransition(){
 if(!models.length)return;
 document.documentElement.dataset.sceneReady='false';
 document.body.classList.add('is-transitioning');
 const end=state==='home'?0:1;
 const initial=models.map(m=>{
   m.userData.velocity=[0];
   return {zoom:m.userData.zoom??1,open:m.userData.open||0};
 });
 const blocks=models[1].children[0].children.map(block=>{
   const data=block.userData;
   data.velocity?.fill(0);
   return {lift:block.position.y-(data.baseY??block.position.y),pitch:block.rotation.x,roll:block.rotation.z,
     x:data.glint?.x,y:data.glint?.y};
 });
 transition={started:null,from:dockAmount,end,initial,blocks,targets:getTargets(),
   duration:reduced?0:Math.round(680*Math.abs(end-dockAmount))};
 runtime?.request(FRAME_RENDER|FRAME_ACTIVE);
}
function updateTransition(){
 if(!transition)return 0;
 const now=performance.now(),tr=transition;
 tr.started??=now;
 const t=tr.duration?Math.min(1,(now-tr.started)/tr.duration):1;
 const amount=T.MathUtils.lerp(tr.from,tr.end,smooth(t));
 if(!tr.end)models.forEach((root,i)=>root.userData.zoom=T.MathUtils.lerp(tr.initial[i].zoom,1,smooth(Math.min(1,t*3))));
 poseDock(amount,tr.targets);
 const rest=1-smooth(Math.min(1,t*3));
 settleBlocks(tr.blocks,rest);
 models.forEach((root,i)=>{
   const before=tr.initial[i];
   if(before.open&&root.userData.open!==before.open*rest)articulate(root,i,before.open*rest);
 });
 document.body.style.setProperty('--arrival',smooth(Math.min(1,Math.max(0,(amount-.34)/.62))));
 if(t===1){
   transition=null;
   document.documentElement.dataset.sceneReady='true';
   document.body.classList.remove('is-transitioning');
 }
 return FRAME_RENDER|(t<1?FRAME_ACTIVE:FRAME_REFLECTION);
}

let dockHover=-1;
function animateSlots(dt){
 let moving=false,dirty=false;
 for(const [i,root] of models.entries()){
   const target=!reduced&&dockHover===i?1.075:1;
   const old=root.userData.zoom??1;
   let z=target+(old-target)*Math.exp(-dt*13);
   if(Math.abs(z-target)<.001)z=target;
   if(z!==old){
     root.userData.zoom=z;
     root.scale.setScalar(root.userData.planScale*z);
     dirty=true;
   }
   if(z!==target)moving=true;
 }
 return (dirty?FRAME_RENDER:0)|(moving?FRAME_ACTIVE:0);
}
function updateScene(dt, now) {
  let flags = 0;
  if (resizePending) {
    if (now >= resizeDeadline) {
      resizePending = false;
      layout(false);
      if (state === 'index'&&!transition) return FRAME_RENDER;
      flags |= FRAME_RENDER | FRAME_REFLECTION;
    } else {
      flags |= FRAME_ACTIVE;
    }
  }

  for(let i=0;i<pinLifts.length;i++){
    const aim=i===pinOver&&!transition&&!reduced?1:0;
    if(pinLifts[i]===aim)continue;
    const next=aim+(pinLifts[i]-aim)*Math.exp(-dt*15);
    pinLifts[i]=reduced||Math.abs(next-aim)<.002?aim:next;
    flags|=FRAME_RENDER|FRAME_ACTIVE;
  }
  if(transition)return flags|updateTransition(dt);
  if(state==='index')return flags|animateSlots(dt);
  return flags|updateLift(dt);
}

function restingBlocks(group){
 // The hit area and camera fit must not depend on a transient hover pose.
 const box=new T.Box3(),matrix=new T.Matrix4();
 for(const block of group.children){
   const data=block.userData;
   data.baseY??=block.position.y;
   if(!block.geometry.boundingBox)block.geometry.computeBoundingBox();
   matrix.makeTranslation(block.position.x,data.baseY,block.position.z).premultiply(group.matrixWorld);
   data.homeBox=block.geometry.boundingBox.clone().applyMatrix4(matrix);
   box.union(data.homeBox);
 }
 return box;
}
function updateHomeComposition(poses){
 home=poses||models.map((root,i)=>homePose(i,innerWidth,innerHeight));
 homeHeaderBoxes=models.map((root,i)=>{
  const saved={p:root.position.clone(),s:root.scale.clone(),q:root.quaternion.clone()};
  if(i===2)posePaper(root.children[0]);
  const h=home[i];root.position.set(h.x,0,h.z);root.scale.setScalar(h.s);root.rotation.set(0,h.r,0);root.updateMatrixWorld(true);
  const box=i===1?restingBlocks(root.children[0]):new T.Box3().setFromObject(root.children[0]);
  if(i===2)posePaper(root.children[0],root.userData.open,dockAmount);
  if(state!=='home'||transition){root.position.copy(saved.p);root.scale.copy(saved.s);root.quaternion.copy(saved.q);root.updateMatrixWorld(true);}
  return box;
 });
 homeHitBoxes=homeHeaderBoxes.map(b=>b.clone().expandByScalar(.08));
 homeHitBoxes[1].max.y+=.21*home[1].s;
}

function layout(request = true) {
  if (!camera || !renderer) return;
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  updateHomeComposition();

  fitStudioCamera(camera, w, h, homeHeaderBoxes);
  const slots=deskSlots(w,h);
  updateHomeComposition(models.map((root,i)=>{
    const slot=slots[i],pose=home[i];
    return placeOnDesk(camera,w,h,slot,root.userData.corners,pose.r,
      slot.size,pose.s);
  }));
  deskPin.layout(camera,slots[3],w,h);
  if(transition){
    // Keep the same clock while reprojecting during a resize.
    transition.targets=getTargets();
  }
  else if(state!=='home')settleModels();
  syncHomeLabelsToObjects();

  
  if (request) runtime?.renderWithReflection();
}

function settleModels(){
  poseDock(state==='home'?0:1,getTargets());
  settleBlocks();
}
let current=null,measureProgress,setAppearance,showNavigation;
function readingPlace(panel){
  const paragraphs=[...panel.querySelectorAll('.manuscript-body p')];
  const line=panel.getBoundingClientRect().top+panel.clientHeight*.36;
  const index=paragraphs.findIndex(p=>p.getBoundingClientRect().bottom>line);
  if(!panel.scrollTop||index<0)return null;
  const box=paragraphs[index].getBoundingClientRect();
  return {index,line,fraction:Math.max(0,(line-box.top)/box.height)};
}
function setLanguage(english){
  if(!current?.record?.translation||english===current.english)return;
  const panel=$('#detail-card'),place=readingPlace(panel);
  const last=panel.scrollHeight-panel.scrollTop-panel.clientHeight<2;
  history.replaceState(history.state,'',projectPath(current.record,english));
  readHash({languageChange:true});
  if(last)panel.scrollTop=panel.scrollHeight;
  else if(place){
    const {index,line,fraction}=place;
    const box=panel.querySelectorAll('.manuscript-body p')[index].getBoundingClientRect();
    panel.scrollTop+=box.top+fraction*box.height-line;
  }else panel.scrollTop=0;
  if(keyboardNav)panel.querySelector('.languages [aria-current]').focus({preventScroll:true});
  measureProgress?.(current);
}
function readHash({initial=false,back=false,languageChange=false}={}){
  if($('#loupe').open)$('#loupe').close();
  const route=resolveRoute(location.hash);
  if(route.path!==location.hash)history.replaceState(history.state,'',route.path);
  const previous=current;
  const crossing=previous&&previous.state!==route.state;
  const travel=crossing&&!graphicsLost&&models.length&&runtime;
  if(crossing)pinOver=-1;
  if(!initial&&crossing)hoverModel(-1);
  if(travel)document.body.classList.add('is-transitioning');
  current=route;
  state=route.state;
  selected=route.selected;
  if(state==='home')dockHover=-1;
  $('.model-dock').inert=$('.page-actions').inert=state==='home';
  $('.site-header').inert=state!=='home';

  changePage(languageChange?null:previous,route,back,()=>{
    setAppearance?.(route);
    renderView(route,openCase,{initial,keyboardNav,previous});
  });
  measureProgress?.(route);
  showNavigation?.(route);
  if(travel){
    startTransition();
    updateTransition();
    drawFrame();
  }
}
function navigate(s,i=selected){
  const path=s==='home'?'#home':indexPath(i);
  if(current?.path===path)return;
  rememberView();
  pushView({origin:state},path);
  readHash();
}
function openCase(record){
  rememberView();
  const returnMode=current.record?'detail':selected===3?'work':'index';
  pushView({caseId:record.id,returnMode},projectPath(record,current?.english));
  readHash();
}
function bindUI(){
  history.scrollRestoration='manual';
  setAppearance=bindFooter();
  setupViewer();
  measureProgress=bindProgress();
  $('#project-plates').addEventListener('click',e=>{
    const link=e.target.closest('.languages a');
    if(!link||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button)return;
    e.preventDefault();
    setLanguage(link.hreflang==='en');
  });
  activateEntry();
  let pending=false;
  function goBack(){
    if(pending)return;
    pending=true;
    history.back();
  }
  function exitCase(){
    if(!current.record)return;
    if(history.state?.caseId===current.record.id&&history.state.returnMode)return goBack();
    // A direct link has no preceding list in this tab.
    history.replaceState(null,'',indexPath(selected));
    activateEntry();
    readHash({back:true});
  }
  const scroll=(panel,top,instant=false)=>panel.scrollTo({top,behavior:reduced||instant?'instant':'smooth'});
  function returnToOrigin(){
    if(current.record)return exitCase();
    if(state!=='home')history.state?.origin?goBack():navigate('home');
  }
  $('#dock-back').onclick=returnToOrigin;
  $('#dock-top').onclick=()=>scroll($('#detail-card'),0);
  $('#dock-home').onclick=()=>navigate('home');
  $('#dock-work').onclick=()=>navigate('index',3);
  showNavigation=bindNavigation($('.page-actions'),$('#archive'),$('#dock-work').onclick);
  document.querySelectorAll('[data-category]').forEach(b=>b.onclick=()=>navigate('index', +b.dataset.category));
  function point(i){
    if(dockHover===i)return;
    dockHover=i;
    runtime?.request(FRAME_ACTIVE);
  }
  document.querySelectorAll('[data-dock]').forEach((b,i)=>{
    b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')point(i)});
    b.addEventListener('pointerleave',()=>point(-1));
    b.addEventListener('focus',()=>{if(b.matches(':focus-visible'))point(i)});
    b.addEventListener('blur',()=>point(-1));
    b.onclick=()=>{
      if(selected===i){
        if(!current.record)return scroll($('#category'),0);
        if(history.state?.returnMode==='index')return exitCase();
      }
      navigate('index',i);
    };
  });
  const pins=document.querySelectorAll('[data-profile]');
  bindProfile(pins,()=>{
    if(selected===INFO)return scroll($('#category'),0);
    navigate('index',INFO);
  });
  function liftPin(value){
    if(pinOver===value)return;
    pinOver=value;
    runtime?.request(FRAME_ACTIVE);
  }
  for(const pin of pins){
    function pointPin(e){
      if(e.pointerType!=='mouse'||transition)return;
      liftPin(pin.id==='desk-info'?deskPin?.pick(e.clientX,e.clientY)??-1:0);
    }
    pin.addEventListener('pointerenter',pointPin);
    pin.addEventListener('pointermove',pointPin);
    pin.addEventListener('focus',()=>{if(pin.matches(':focus-visible'))liftPin(0)});
    for(const name of ['pointerleave','pointercancel','blur'])pin.addEventListener(name,()=>liftPin(-1));
  }
  window.addEventListener('blur',()=>{liftPin(-1);point(-1)});
  window.addEventListener('keydown',e=>{
    if($('#loupe').open||e.target.matches('input[type=range]')&&e.key!=='Escape')return;
    if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
    if(state==='index'&&['PageDown','PageUp','Home','End','ArrowUp','ArrowDown'].includes(e.key)){
      const panel=$(current.record?'#detail-card':'#category');
      const step=Math.max(64,panel.clientHeight-180),y=panel.scrollTop;
      const top={PageDown:y+step,PageUp:y-step,Home:0,End:panel.scrollHeight,ArrowUp:y-60,ArrowDown:y+60}[e.key];
      e.preventDefault();
      scroll(panel,top,e.repeat);
      return;
    }
    if(e.key==='Escape')returnToOrigin();
  });
  window.addEventListener('popstate',()=>{
    pending=false;
    rememberView();
    const back=activateEntry();
    readHash({back});
  });
}

function bindSceneInput() {
  const canvas=renderer.domElement;
  canvas.addEventListener('pointermove',e=>{
    if(transition||state==='index'||e.pointerType==='touch'||!pointerHover.matches)return;
    const index=pickModel(e);
    hoverModel(index,e);
  },{passive:true});
  const leave=()=>{hoverModel(-1);canvas.style.cursor='';};
  for(const event of ['pointerleave','pointercancel'])canvas.addEventListener(event,leave);
  window.addEventListener('blur',leave);
  canvas.addEventListener('click',e=>{
    if(state==='index'||transition||document.body.classList.contains('detail-open'))return;
    const bestIndex=pickModel(e);
    if(bestIndex<0)return;
    navigate('index', bestIndex);
  });
  renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault();
    graphicsLost=true;
    runtime.setPaused(true);
    transition=null;
    document.body.classList.remove('is-transitioning');
    document.documentElement.dataset.renderer='fallback';
    document.documentElement.dataset.boot='ready'; });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    graphicsLost=false;
    delete document.documentElement.dataset.renderer;
    layout(false);
    settleModels();
    $('#failure').hidden=true;runtime.setPaused(document.hidden||graphicsLost);runtime.request(FRAME_RENDER|FRAME_REFLECTION);
  });
  document.addEventListener('visibilitychange', () => {
    runtime.setPaused(document.hidden||graphicsLost);
    if (!document.hidden) runtime.renderWithReflection();
  });
  window.addEventListener('pageshow', () => {
    hoverModel(-1);
    runtime?.request(FRAME_RENDER | FRAME_REFLECTION);
  });
  window.addEventListener('resize', () => {
    resizePending = true;
    resizeDeadline = performance.now() + 70;
    runtime.request(FRAME_ACTIVE);
  }, { passive: true });
}

async function init() {
  try {
    bindUI();
    readHash({initial:true});
    if(state==='index')document.documentElement.dataset.boot='ready';
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, lowPower ? 1.25 : 1.7));
    renderer.shadowMap.enabled=false;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    $('#scene').append(renderer.domElement);

    scene = new T.Scene();
    renderer.setClearColor(0,0);
    camera = new T.PerspectiveCamera(27, innerWidth / Math.max(1, innerHeight), .1, 200);
    // Size and aim the renderer before any runtime client can request a frame.  This
    // removes the old 300×150 default-canvas stretch that appeared as horizontal bands.
    renderer.setSize(innerWidth, innerHeight, false);
    camera.position.set(0, 6.6, 14.2);
    camera.lookAt(0, .45, 0);
    camera.updateProjectionMatrix();

    if(!inkMode){
      const pmrem = new T.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(createStudioEnvironment(), .04).texture;
      scene.environmentIntensity = .72;
      pmrem.dispose();
      hemisphereLight=new T.HemisphereLight(0xffffff,0xcfd7e1,.42);scene.add(hemisphereLight);
      keyLight=new T.DirectionalLight(0xfffaf4,1.68);keyLight.position.set(-5.1,10.2,3.6);scene.add(keyLight);
      keyCompanionLight=new T.DirectionalLight(0xeaf4ff,.33);keyCompanionLight.position.set(3.8,7.6,1.6);keyCompanionLight.castShadow=false;scene.add(keyCompanionLight);
      fillLight=new T.DirectionalLight(0xffffff,.26);fillLight.position.set(6.4,6.4,-4.4);scene.add(fillLight);
    }

    runtime = createFrameRuntime(drawFrame);
    runtime.setPaused(true);
    runtime.add(updateScene);
    deskPin=createDeskPin(scene,$('#desk-info'),$('#dock-info'));

    // Build the three model groups once.
    if(inkMode||hybrid)ink=createInkModels(hybrid);
    models=ink?ink.groups:createModels();
    models.forEach((m, i) => {
      const f = HOME_TRANSFORMS[i]; m.scale.set(f[2], f[3], f[5]);
      const root = new T.Group(); root.add(m); root.position.set(f[0], 0, f[1]); root.rotation.y = f[4];
      if(i===2)posePaper(m);
      root.userData.corners=restCorners(root);
      models[i] = root; home.push({ x: f[0], z: f[1], r: f[4] }); scene.add(root);
    });
    updateHomeComposition();

    if(!inkMode)contactShadows=createContactShadows(models);

    bindSceneInput();
    layout(false);

    // Wait for the local display fonts before exposing the first frame so header/label
    // measurements cannot shift after the scene is visible.
    try { await document.fonts.ready; } catch {}

    syncHomeLabelsToObjects();

    if(state==='home')renderer.compile(scene, camera);
    drawFrame({ reflection: true });

    // Expose only the complete warmed scene, then start the event-driven runtime.
    document.documentElement.dataset.sceneReady = 'true';
    runtime.setPaused(document.hidden||graphicsLost);
    runtime.request(FRAME_RENDER | FRAME_REFLECTION | FRAME_ACTIVE);
    setTimeout(() => {
      document.documentElement.dataset.boot = 'ready';
      // A slow shader compile must not consume the Work handle's idle interval.
      if(state==='home')showNavigation?.(current);
    }, reduced ? 0 : 36);

  } catch (e) {
    console.error(e);
    graphicsLost=true;
    transition=null;
    document.body.classList.remove('is-transitioning');
    runtime?.setPaused(true);
    document.documentElement.dataset.boot = 'ready';
    document.documentElement.dataset.renderer='fallback';
    $('#failure').textContent='Original portfolio images · 3D unavailable on this device';
    $('#failure').hidden = true;
    if(!runtime)runtime=createFrameRuntime(()=>{});

    if(!current)readHash({initial:true});
  }
}

init();
