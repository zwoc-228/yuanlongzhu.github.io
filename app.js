import './viewer.js';

import {DESK_NORMAL} from './runtime-assets.js';
import { fitStudioCamera } from './camera-rig.js';
import * as T from './assets/three.module.js';
import {PALETTE} from './palette.js';
import { createStudioBackdrop } from './studio-backdrop.js';
import { createStudioEnvironment } from './studio-environment.js';
import { createContactShadows } from './contact-shadows.js';
import { createModels } from './models.js';
import { HOME_TRANSFORMS, homePose } from './scene-layout.js';
import { createFloorReflection } from './floor-reflection.js';
import { createUIReflectionProxies } from './ui-reflection-proxies.js';
import { PROJECT_RECORDS, names, cats, titles, subs, statements } from './content-data.js';
import { openCase, applyViewState, syncFilterButtons, renderIndex, showProjectDetail, hideProjectDetail, showInfo } from './ui-view.js';
import { createLiquidHeader } from './liquid-header.js';
import { createLiquidPanels } from './liquid-panels.js';
import { initUIMotion } from './ui-motion.js';
import { createFrameRuntime, FRAME_ACTIVE, FRAME_RENDER, FRAME_REFLECTION } from './frame-runtime.js';

const $ = (s) => document.querySelector(s);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lowPower = navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4;
const smooth = x => x*x*(3-2*x);

let state = 'home';
let selected = 1;
let filter = 'All';
let renderer, scene, camera, floorReflection, runtime, uiReflectionProxies;
let liquidHeader, liquidPanels, ground, hemisphereLight, fillLight;
let studioHour = 12;
let models = [], home = [], homeHitBoxes = [], homeHeaderBoxes = [], contactShadows = null;
let keyLight, keyCompanionLight;
let transition = null;
let resizePending = false, resizeDeadline = 0;

const raycaster = new T.Raycaster();
const pointer = new T.Vector2();
const hitPoint = new T.Vector3();
let hoveredModel=-1;
const pointerHover=matchMedia('(any-hover:hover) and (any-pointer:fine)');
function drawFrame({ reflection = false } = {}) {
  if (!renderer || !scene || !camera) return;
  if(state==='index'||transition){
    const background=scene.background;
    scene.background=null;
    const hidden=scene.children.filter(obj=>obj.visible&&!obj.isLight&&!models.includes(obj));
    hidden.push(...contactShadows.meshes.filter(m=>m.visible));
    hidden.forEach(obj=>obj.visible=false);
    const shadows=renderer.shadowMap.enabled;
    renderer.shadowMap.enabled=false;
    renderer.setRenderTarget(null);
    renderer.setClearColor(0,0);
    renderer.render(scene,planCamera);
    renderer.shadowMap.enabled=shadows;
    hidden.forEach(obj=>obj.visible=true);
    scene.background=background;
    return;
  }
  scene.updateMatrixWorld(true);
  if (reflection) floorReflection?.update(camera);
  renderer.setRenderTarget(null);
  renderer.render(scene, camera);
  if (state === 'home') syncHomeLabelsToObjects();

}

function markKeyShadowDirty() { if (keyLight) keyLight.shadow.needsUpdate = true; }
function markStaticShadowsDirty() { markKeyShadowDirty(); }


function applyStudioTime(nextHour,{refreshShadow=true}={}){
  studioHour=((Number(nextHour)||0)%24+24)%24;
  const daylight=studioHour>=6&&studioHour<19;
  const phase=daylight?T.MathUtils.clamp((studioHour-6)/13,0,1):0;
  const solarHeight=daylight?Math.sin(Math.PI*phase):0;
  const edge=Math.min(Math.abs(studioHour-6),Math.abs(studioHour-19));
  const warm=daylight?1-T.MathUtils.smoothstep(edge,0,3):0;

  const keyColor=new T.Color(daylight?0xfffbf4:0xe6ecfa);
  if(daylight) keyColor.lerp(new T.Color(0xffe2bd),warm*.22);
  const fillColor=new T.Color(daylight?0xf8f7f4:0xe5eaf4);
  const companionColor=new T.Color(daylight?0xfffcf5:0xdde5f4);

  ground?.userData?.setStudioTime?.(studioHour);
  if(keyLight){
    keyLight.color.copy(keyColor);
    keyLight.intensity=daylight?1.4+.46*solarHeight:1.05;
    keyLight.position.set(
      daylight?T.MathUtils.lerp(-10,-3,phase):4.8,
      daylight?6.0+3.2*solarHeight:7.2,
      daylight?5.8:3.4
    );
  }
  if(keyCompanionLight){
    keyCompanionLight.color.copy(companionColor);
    keyCompanionLight.intensity=daylight?.20+.08*solarHeight:.13;
  }
  if(fillLight){
    fillLight.color.copy(fillColor);
    fillLight.intensity=daylight?.15:.12;
  }
  if(hemisphereLight){
    hemisphereLight.color.set(daylight?0xfffdf8:0xecf0f8);
    hemisphereLight.groundColor.set(daylight?0x969590:0x878d98);
    hemisphereLight.intensity=daylight?.28:.24;
  }
  document.documentElement.style.setProperty('--studio-edge',daylight?'rgba(255,255,255,.82)':'rgba(225,232,246,.68)');
  if(refreshShadow&&keyLight){
    markStaticShadowsDirty();
    floorReflection?.clear?.();
    runtime?.request(FRAME_RENDER|FRAME_REFLECTION);
  }
}

function localHour(){
  const now=new Date();
  return now.getHours()+now.getMinutes()/60;
}
function syncAutomaticStudioTime(){
  if(!document.hidden)applyStudioTime(localHour());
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
    const r = getProjectedScreenBox(box);
    if (!label || !r) return;
    const gap = innerWidth<=760?4:Math.max(14, Math.min(24, innerHeight * .022));
    label.style.left = `${T.MathUtils.clamp(r.centerX, 95, innerWidth - 95)}px`;
    label.style.top = `${T.MathUtils.clamp(r.maxY + gap, 90, innerHeight - 96)}px`;
  });
}

function visibleUIRect(el,clip=null){
  if(!el||el.hidden||!el.getClientRects().length)return null;
  const style=getComputedStyle(el),opacity=Number(style.opacity);
  if(style.visibility==='hidden'||style.display==='none'||opacity<.01)return null;
  const r=el.getBoundingClientRect();
  const left=Math.max(r.left,clip?.left??0),right=Math.min(r.right,clip?.right??innerWidth);
  const top=Math.max(r.top,clip?.top??0),bottom=Math.min(r.bottom,clip?.bottom??innerHeight);
  if(right-left<2||bottom-top<2)return null;
  return {left,right,top,bottom,width:right-left,height:bottom-top,opacity};
}

function syncPanelFloorReflection() {
  if (!camera || !floorReflection) return;
  // DOM cards now receive reflection through real 3D proxy geometry in the mirror pass.
  // This removes the previous screen-space smear whose direction/length could not obey
  // the floor plane, camera perspective or card height.
  uiReflectionProxies?.sync({category:null,cards:[],detail:null,info:visibleUIRect($('#info')),hover:0});
  if (state === 'home') floorReflection.clearPanelReflections?.();
}

function syncContactShadows(){contactShadows?.update();}

let aimX=0,aimY=0;
function hoverModel(index,event){
 let x=0,y=0;
 if(index>=0&&event&&!reduced){
   const box=getProjectedScreenBox(homeHeaderBoxes[index]);
   if(box){
     x=T.MathUtils.clamp(2*(event.clientX-box.centerX)/box.width,-1,1);
     y=T.MathUtils.clamp(2*(event.clientY-box.minY)/box.height-1,-1,1);
   }
 }
 if(index===hoveredModel&&x===aimX&&y===aimY)return;
 hoveredModel=index;aimX=x;aimY=y;
 if(renderer)renderer.domElement.style.cursor=index<0?'':'pointer';
 if(!reduced)runtime?.request(FRAME_ACTIVE);
}

// Rotate the upper board around its spine. Keep the page block and base flat.
function articulate(root,index,amount){
 const model=root.children[0];
 root.userData.open=amount;
 if(index===0){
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
   const sheet=model.children[1];
   sheet.rotation.y=.042+amount*.16;
   sheet.position.x=.09+amount*.17;
   sheet.position.z=.09-amount*.10;
 }
}
function updateLift(dt){
 let moved=false,active=false;
 for(const [index,m] of models.entries()){
   const over=!reduced&&index===hoveredModel;
   const tilt=m.children[0].rotation;
   const velocity=m.userData.velocity??=[0,0,0];
   // Exact critically damped response preserves velocity on pointer reversal.
   function follow(obj,key,j,target,rate){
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
   if(index===1){
     const block=m.children[0].getObjectByName('Steel');
     block.userData.baseY??=block.position.y;
     follow(block.position,'y',0,block.userData.baseY+(over?.165:0),14);
     continue;
   }
   m.userData.open??=0;
   const last=m.userData.open;
   follow(m.userData,'open',0,over?1:0,over?14:16);
   if(last!==m.userData.open)articulate(m,index,m.userData.open);
 }
 if(!moved)return 0;
 syncContactShadows();
 markStaticShadowsDirty();
 return FRAME_RENDER|FRAME_REFLECTION|(active?FRAME_ACTIVE:0);
}

function pickModel(e){
 pointer.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);
 raycaster.setFromCamera(pointer,camera);
 if(state==='preview'){
   const bounds=new T.Box3().setFromObject(models[selected].children[0]);
   return raycaster.ray.intersectBox(bounds,hitPoint)?selected:-1;
 }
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
   const scale=unit*Math.min(slot.width,slot.height)*[.72,.68,.72][i]/[3.12,2.95,3.68][i];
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
   const move=amount,turn=1-(1-amount)**1.5;
   const shrink=1-(1-amount)**1.65;
   root.position.lerpVectors(t.origin,t.destination,move);
   root.quaternion.slerpQuaternions(t.orientation,t.top,turn);
   root.userData.planScale=t.scale;
   root.scale.setScalar(T.MathUtils.lerp(t.size,t.scale*(root.userData.zoom??1),shrink));
   root.children[0].rotation.set(0,0,0);
   const steel=root.children[0].getObjectByName('Steel');
   if(steel&&steel.userData.baseY!=null)steel.position.y=steel.userData.baseY;
 });
}
function startTransition(){
 if(!models.length)return;
 floorReflection?.clear?.();
 document.documentElement.dataset.sceneReady='false';
 document.body.classList.add('is-transitioning');
 const end=state==='home'?0:1;
 const initial=models.map(m=>{
   m.userData.velocity=[0,0,0];
   return {open:m.userData.open||0,y:m.position.y,pitch:m.children[0].rotation.x,roll:m.children[0].rotation.z,
    lift:m.children[0].getObjectByName('Steel')?.position.y};
 });
 transition={started:null,from:dockAmount,end,initial,targets:getTargets(),
   duration:reduced?0:Math.round(780*Math.abs(end-dockAmount))};
 runtime?.request(FRAME_RENDER|FRAME_ACTIVE);
}
function updateTransition(){
 if(!transition)return 0;
 const now=performance.now(),tr=transition;
 tr.started??=now;
 const t=tr.duration?Math.min(1,(now-tr.started)/tr.duration):1;
 const amount=T.MathUtils.lerp(tr.from,tr.end,smooth(t));
 poseDock(amount,tr.targets);
 if(!tr.from){
   const rest=1-smooth(Math.min(1,t*3));
   models.forEach((root,i)=>{
     const before=tr.initial[i];
     if(before.open)articulate(root,i,before.open*rest);
     root.position.y+=before.y*rest;
     root.children[0].rotation.set(before.pitch*rest,0,before.roll*rest);
     const steel=root.children[0].getObjectByName('Steel');
     if(steel?.userData.baseY!=null)steel.position.y+=(before.lift-steel.userData.baseY)*rest;
   });
 }
 if(state==='home')document.body.style.setProperty('--labels',smooth(Math.max(0,1-amount*4)));
 if(t===1){
   transition=null;
   document.documentElement.dataset.sceneReady='true';
   document.body.classList.remove('is-transitioning');
   syncContactShadows();markStaticShadowsDirty();
 }
 return FRAME_RENDER|(t<1?FRAME_ACTIVE:FRAME_REFLECTION);
}

let dockHover=-1;
function animateSlots(dt){
 let moving=false,dirty=false;
 for(const [i,root] of models.entries()){
   const button=document.querySelector('[data-dock="'+i+'"]');
   const target=!reduced&&dockHover===i?1.28:button.hasAttribute('aria-current')?1.09:1;
   const old=root.userData.zoom??1;
   let z=target+(old-target)*Math.exp(-dt*16);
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

  if(transition)return flags|updateTransition(dt);
  if(state==='index')return flags|animateSlots(dt);
  return flags|updateLift(dt);
}

function updateHomeComposition(){
 home=models.map((root,i)=>homePose(i,innerWidth,innerHeight));
 homeHeaderBoxes=models.map((root,i)=>{
  const saved={p:root.position.clone(),s:root.scale.clone(),q:root.quaternion.clone()};
  const h=home[i];root.position.set(h.x,0,h.z);root.scale.setScalar(h.s);root.rotation.set(0,h.r,0);root.updateMatrixWorld(true);
  const box=new T.Box3().setFromObject(root.children[0]);
  if(state!=='home'||transition){root.position.copy(saved.p);root.scale.copy(saved.s);root.quaternion.copy(saved.q);root.updateMatrixWorld(true);}
  return box;
 });
 homeHitBoxes=homeHeaderBoxes.map(b=>b.clone().expandByScalar(.08));
}

function layout(request = true) {
  if (!camera || !renderer) return;
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  updateHomeComposition();

  if(keyLight){const extent=w<=760?20:8;Object.assign(keyLight.shadow.camera,{left:-extent,right:extent,top:w<=760?20:6,bottom:w<=760?-20:-4,far:w<=760?55:28});keyLight.shadow.camera.updateProjectionMatrix();markStaticShadowsDirty();}
  fitStudioCamera(camera, w, h, homeHeaderBoxes);
  if(transition) startTransition();
  else if(state!=='home')settleModels();
  syncHomeLabelsToObjects();
  liquidHeader?.syncLayout?.();
  liquidPanels?.syncLayout?.();
  setTimeout(syncPanelFloorReflection, 16);
  if (request) runtime?.renderWithReflection();
}

function drawIndex() {
  renderIndex({ state, selected, filter, cats, titles, subs, onOpen: (item) => { openCase(item); setTimeout(syncPanelFloorReflection, 20); runtime?.request(FRAME_RENDER); } });
}
function handleFilter(nextFilter) {
  hideProjectDetail();
  if (state === 'preview') { navigate('index', selected); filter = nextFilter; }
  else filter = nextFilter;
  drawIndex();
  syncFilterButtons(filter);
}
function settleModels(){
 poseDock(state==='home'?0:1,getTargets());
 syncContactShadows();
}
function openPreview(record){
  openCase(record);
}

function navigate(s, i = selected, push = true) {
  const previous=state;
  if(s==='home')dockHover=-1;
  if(!reduced&&previous==='index'&&s!=='index'){
    const layer=$('#category'),copy=layer.cloneNode(true);
    copy.removeAttribute('id');copy.className='departing';copy.inert=true;
    document.body.append(copy);copy.scrollTop=layer.scrollTop;
    copy.animate([{clipPath:'inset(0 0 0 0 round 0px)'},{clipPath:'inset(100% 4% 0 4% round 36px)'}],{duration:490,easing:'cubic-bezier(.65,0,.26,1)'}).finished.finally(()=>copy.remove());
  }
  if(s==='home'&&i===3)i=1;
  if(s===state && i===selected && !document.body.classList.contains('detail-open'))return;
  hideProjectDetail();

  document.body.style.setProperty('--reveal',s==='preview'&&!reduced&&models.length?0:1);
  document.body.style.setProperty('--labels',s==='home'&&!reduced&&models.length?0:1);
  hoverModel(-1);
  state = s; selected = i; filter = 'All';
  if(renderer)renderer.domElement.style.cursor='';
  applyViewState({ state, selected, names, cats, statements, filter, onFilter: handleFilter, onPreviewOpen: openPreview });
  drawIndex();
  setTimeout(syncPanelFloorReflection, 16);
  if (push) history.pushState({ state, selected, origin:previous }, '', state === 'home' ? '#home' : i===3?'#work':'#' + names[i].toLowerCase() + '/' + state);
  if(models.length&&runtime&&contactShadows&&!(previous==='index'&&state==='index')){
    startTransition();
  }
  if(state==='preview'){
    $('#preview-works a')?.focus({preventScroll:true});
  }
  else if(state==='index')$('.model-dock [aria-current]')?.focus({preventScroll:true});
  else if(previous==='index')document.querySelectorAll('[data-category]')[i]?.focus({preventScroll:true});
}
function readHash(push = false, immediate = false) {
  const h = location.hash.slice(1).split('/');
  const legacy={'lagging-dam':'information-relays',atmosphere:'information-relays','echoes-of-history':'reimagine-everydayness','edited-narrative':'reimagine-everydayness',energy:'resource-paradox'};
  if(Object.hasOwn(legacy,h[1])){
    h[1]=legacy[h[1]];h[0]='architecture';
    history.replaceState(null,'','#'+h.join('/'));
  }
  const i = names.findIndex(x => x.toLowerCase() === h[0]);
  const all=h[0]==='work'||(history.state?.returnMode==='work'&&history.state?.caseId===h[1]);
  const nextState=all||i>=0?'index':'home';
  if(h[1]==='preview'&&i>=0)history.replaceState({state:'index',selected:i},'','#'+h[0]+'/index');
  const index=PROJECT_RECORDS[i]?.findIndex(r=>r.id===h[1])??-1;
  const open=()=>{if(index>=0)showProjectDetail({...PROJECT_RECORDS[i][index],selected:i,index})};
  const nextSelected = all?3:i<0?(selected===3?1:selected):i;
  if (!immediate) {
    if(state===nextState&&selected===nextSelected){
      if(index<0)hideProjectDetail();else open();
      return;
    }
    navigate(nextState,nextSelected,push);open();
    return;
  }

  // Initial page load must not manufacture a transition from HOME to HOME.  The old
  // route path started the frame runtime while textures/models were still settling,
  // which exposed a stretched default WebGL frame before the real scene appeared.
  hideProjectDetail();
  state = nextState;
  selected = nextSelected;
  filter = 'All';
  applyViewState({ state, selected, names, cats, statements, filter, onFilter: handleFilter, onPreviewOpen: openPreview });
  drawIndex();
  open();
  settleModels();
  document.body.classList.remove('is-transitioning');
  transition = null;
  syncContactShadows();
  if (push) history.pushState({ state, selected }, '', state === 'home' ? '#home' : '#' + names[selected].toLowerCase() + '/' + state);
}

function bindUI() {
  setInterval(syncAutomaticStudioTime,60000);
  document.addEventListener('visibilitychange',syncAutomaticStudioTime);
  history.scrollRestoration='manual';
  const print=document.querySelector('.home-print');
  document.querySelectorAll('.object-label').forEach((b,i)=>{
    const pick=()=>print.dataset.focus=i;
    b.addEventListener('pointerenter',e=>{
      pick();
      if(!transition&&state==='home'&&pointerHover.matches&&e.pointerType!=='touch')hoverModel(i);
    });
    b.addEventListener('pointerleave',()=>hoverModel(-1));
    b.addEventListener('focus',pick);
  });
  const buttons=document.querySelectorAll('[data-dock]');
  function point(i){dockHover=i;runtime?.request(FRAME_ACTIVE)}
  buttons.forEach((b,i)=>{
    b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')point(i)});
    b.addEventListener('pointerleave',()=>point(-1));
    b.addEventListener('focus',()=>{if(b.matches(':focus-visible'))point(i)});
    b.addEventListener('blur',()=>point(-1));
  });
  new MutationObserver(()=>runtime?.request(FRAME_ACTIVE)).observe($('.model-dock'),{subtree:true,attributes:true,attributeFilter:['aria-current']});
  $('#dock-home').onclick=()=>navigate('home');
  document.querySelectorAll('[data-dock]').forEach(b=>b.onclick=()=>{
    const i=Number(b.dataset.dock);
    if(state==='index'&&selected===i&&!document.body.classList.contains('detail-open')){
      $('#category').scrollTo({top:0,behavior:reduced?'instant':'smooth'});return;
    }
    navigate('index',i);
  });
  $('#brand').onclick=()=>navigate('home');
  $('#archive').onclick=()=>{
    if(state==='index'&&selected===3&&document.body.classList.contains('detail-open'))return exitCase();
    navigate('index',3);
    $('#category').scrollTop=0;
  };
  $('#section-back').onclick=()=>{
    if(history.state?.origin)return goBack();
    navigate('home');
  };

  $('#enter').onclick = () => navigate('index');

  document.querySelectorAll('[data-category]').forEach(b => b.onclick = () => navigate('index', +b.dataset.category));
  $('.close').onclick = () => $('#info').close();
  let pending=false;
  function goBack(){
    if(pending)return;
    pending=true;
    history.back();
  }
  function exitCase(){
    if(history.state?.caseId&&history.state?.returnMode){goBack();return}
    history.replaceState({state,selected},'', '#'+names[selected].toLowerCase()+'/index');
    hideProjectDetail();
  }
  $('#detail-close').onclick = () => { exitCase(); setTimeout(syncPanelFloorReflection, 190); runtime?.request(FRAME_RENDER); };
  $('#info').addEventListener('click', e => { if (e.target === $('#info')) $('#info').close(); });
  document.querySelectorAll('[data-dialog]').forEach(b => b.onclick = () => showInfo(b.dataset.dialog === 'about' ? 'Yuanlong Zhu' : 'Contact', b.dataset.dialog === 'about' ? 'Architecture, writing and research, 2021–2023.' : 'linkedin.com/in/yuanlongzhu'));
  window.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.key !== 'Escape' || $('#info').open || document.querySelector('.viewer').open) return;
    if (document.body.classList.contains('detail-open')) { exitCase(); setTimeout(syncPanelFloorReflection, 190); runtime?.request(FRAME_RENDER); return; }
    if(state!=='home')$('#section-back').click();
  });
  window.addEventListener('popstate', () => {
    pending=false;
    if($('.viewer')?.open)$('.viewer').close();
    if($('#info').open)$('#info').close();
    readHash(false);
  });

}

function bindSceneInput() {
  const canvas=renderer.domElement;
  const panel=$('#category');
  panel.addEventListener('click',e=>{
    if(e.target===panel&&state==='preview'&&!transition&&pickModel(e)>=0)navigate('index',selected);
  });
  panel.addEventListener('pointermove',e=>{
    panel.style.cursor=state==='preview'&&!transition&&e.target===panel&&pickModel(e)>=0?'pointer':'';
  });
  canvas.addEventListener('pointermove',e=>{
    if(transition||state==='index'||e.pointerType==='touch'||!pointerHover.matches)return;
    const index=pickModel(e);
    if(state==='home')hoverModel(index,e);
    else canvas.style.cursor=index<0?'':'pointer';
  },{passive:true});
  const leave=()=>{hoverModel(-1);canvas.style.cursor='';};
  for(const event of ['pointerleave','pointercancel'])canvas.addEventListener(event,leave);
  window.addEventListener('blur',leave);
  canvas.addEventListener('click',e=>{
    if(state==='index'||transition||document.body.classList.contains('detail-open'))return;
    const bestIndex=pickModel(e);
    if(bestIndex<0)return;
    if(state==='preview')navigate('index',selected);
    else navigate('index', bestIndex);
  });
  renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); runtime.setPaused(true); $('#failure').hidden = false; });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    floorReflection.clear();markStaticShadowsDirty();
    $('#failure').hidden=true;runtime.setPaused(document.hidden);runtime.request(FRAME_RENDER|FRAME_REFLECTION);
  });
  document.addEventListener('visibilitychange', () => {
    runtime.setPaused(document.hidden);
    if (!document.hidden) runtime.renderWithReflection();
  });
  window.addEventListener('pageshow', () => {
    hoverModel(-1);
    floorReflection?.clear?.();
    syncPanelFloorReflection();
    runtime?.request(FRAME_RENDER | FRAME_REFLECTION);
  });
  window.addEventListener('resize', () => {
    resizePending = true;
    resizeDeadline = performance.now() + 70;
    runtime.request(FRAME_ACTIVE);
  }, { passive: true });
}

async function loadTexture(loader, name, repeat = 1) {
  const t = await loader.loadAsync(name);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  return t;
}

async function init() {
  try {
    bindUI();
    initUIMotion();
    if(location.hash==='#work'||!location.hash.endsWith('/preview')&&names.some(name=>location.hash.startsWith('#'+name.toLowerCase()+'/'))){
      readHash(false);
      document.documentElement.dataset.boot='ready';
    }
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, lowPower ? 1.25 : 1.7));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.VSMShadowMap;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    $('#scene').append(renderer.domElement);

    scene = new T.Scene();
    scene.background = new T.Color(PALETTE.desk);
    camera = new T.PerspectiveCamera(27, innerWidth / Math.max(1, innerHeight), .1, 200);
    // Size and aim the renderer before any runtime client can request a frame.  This
    // removes the old 300×150 default-canvas stretch that appeared as horizontal bands.
    renderer.setSize(innerWidth, innerHeight, false);
    camera.position.set(0, 6.6, 14.2);
    camera.lookAt(0, .45, 0);
    camera.updateProjectionMatrix();

    const pmrem = new T.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(createStudioEnvironment(), .04).texture;
    scene.environmentIntensity = .58;
    pmrem.dispose();

    const loader = new T.TextureLoader();
    const deskMetalNormal=await loadTexture(loader, DESK_NORMAL,18);

    studioHour=localHour();
    ground=createStudioBackdrop({
      normalMap:deskMetalNormal,
      environment:scene.environment,
      hour:studioHour
    });
    scene.add(ground);

    hemisphereLight=new T.HemisphereLight(0xfffbf2,0x96938d,.28);scene.add(hemisphereLight);
    keyLight=new T.DirectionalLight(0xfff0d7,.82);keyLight.position.set(-6.7,10.2,5.6);keyLight.castShadow=true;keyLight.shadow.mapSize.set(lowPower?768:1024,lowPower?768:1024);Object.assign(keyLight.shadow.camera,{left:-8,right:8,top:6,bottom:-4,near:.1,far:28});keyLight.shadow.bias=-.00008;keyLight.shadow.normalBias=.0048;keyLight.shadow.radius=6.8;keyLight.shadow.blurSamples=lowPower?5:9;keyLight.shadow.autoUpdate=false;keyLight.shadow.needsUpdate=true;scene.add(keyLight);
    keyCompanionLight=new T.DirectionalLight(0xfff8e9,.24);keyCompanionLight.position.set(3.8,7.6,1.6);keyCompanionLight.castShadow=false;scene.add(keyCompanionLight);
    fillLight=new T.DirectionalLight(0xf4f0e8,.15);fillLight.position.set(6.4,6.4,-4.4);scene.add(fillLight);

    applyStudioTime(studioHour,{refreshShadow:false});

    floorReflection = createFloorReflection(renderer, scene, ground);
    floorReflection.clear();
    runtime = createFrameRuntime(drawFrame);
    runtime.setPaused(true);
    uiReflectionProxies = createUIReflectionProxies({ scene, camera, floorReflection });
    runtime.add(updateScene);
    liquidHeader = createLiquidHeader({ scene, camera, floorReflection, runtime });
    liquidPanels = createLiquidPanels({ runtime, onLayout: syncPanelFloorReflection });

    // Build the three model groups once.
    models = createModels();
    models.forEach((m, i) => {
      const f = HOME_TRANSFORMS[i]; m.scale.set(f[2], f[3], f[5]);
      const root = new T.Group(); root.add(m); root.position.set(f[0], 0, f[1]); root.rotation.y = f[4];
      models[i] = root; home.push({ x: f[0], z: f[1], r: f[4] }); scene.add(root);
    });
    updateHomeComposition();

    contactShadows=createContactShadows(models,floorReflection);
    floorReflection.setTransientObjects([...contactShadows.meshes,...uiReflectionProxies.contacts,...liquidHeader.transientObjects]);

    bindSceneInput();
    layout(false);
    if(state==='home')readHash(false,true);

    // Wait for the local display fonts before exposing the first frame so header/label
    // measurements cannot shift after the scene is visible.
    try { await document.fonts.ready; } catch {}
    liquidHeader?.syncLayout();
    liquidPanels?.syncLayout();
    syncHomeLabelsToObjects();
    syncPanelFloorReflection();

    floorReflection.clear();
    if(state==='home')renderer.compile(scene, camera);
    syncContactShadows();
    markStaticShadowsDirty();
    drawFrame({ reflection: true });

    // Expose only the complete warmed scene, then start the event-driven runtime.
    document.documentElement.dataset.sceneReady = 'true';
    runtime.setPaused(document.hidden);
    runtime.request(FRAME_RENDER | FRAME_REFLECTION | FRAME_ACTIVE);
    setTimeout(() => {
      document.documentElement.dataset.boot = 'ready';
    }, reduced ? 0 : 36);

  } catch (e) {
    console.error(e);
    document.documentElement.dataset.boot = 'ready';
    document.documentElement.dataset.renderer='fallback';
    $('#failure').textContent='Original portfolio images · 3D unavailable on this device';
    $('#failure').hidden = true;
    if(!runtime)runtime=createFrameRuntime(()=>{});
    if(!liquidHeader)liquidHeader=createLiquidHeader({runtime});
    try { readHash(false); } catch {}
  }
}

init();
