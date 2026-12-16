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
let studioHour = 12, studioTimeAuto = true, studioTimezone = 'local', studioClockTimer = 0, studioTimeCommitTimer = 0;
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
  if (!renderer || !scene || !camera || (state==='index'&&!transition)) return;
  scene.updateMatrixWorld(true);
  if (reflection) floorReflection?.update(camera);
  renderer.setRenderTarget(null);
  renderer.render(scene, camera);
  if (state === 'home') syncHomeLabelsToObjects();

}

function markKeyShadowDirty() { if (keyLight) keyLight.shadow.needsUpdate = true; }
function markStaticShadowsDirty() { markKeyShadowDirty(); }


function hourInTimezone(zone='local'){
  if(zone==='local') return new Date().getHours()+new Date().getMinutes()/60;
  try{
    const parts=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());
    const values=Object.fromEntries(parts.map(p=>[p.type,p.value]));
    return Number(values.hour)+(Number(values.minute)||0)/60;
  }catch{return new Date().getHours()+new Date().getMinutes()/60;}
}

function formatStudioHour(hour){
  const total=Math.round((((hour%24)+24)%24)*60);
  const h=Math.floor(total/60)%24,m=total%60;
  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
}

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
  const range=$('#studio-time-range'),readout=$('#studio-time-readout'),short=$('#studio-time-short'),icon=document.querySelector('.time-icon');
  if(range&&!range.matches(':active')) range.value=String(studioHour);
  if(readout) readout.value=formatStudioHour(studioHour);
  if(short) short.textContent=daylight?'Sun':'Moon';
  if(icon) icon.textContent=daylight?'☼':'☾';

  if(refreshShadow&&keyLight){
    markStaticShadowsDirty();
    floorReflection?.clear?.();
    runtime?.request(FRAME_RENDER|FRAME_REFLECTION);
  }
}

function syncAutomaticStudioTime(){
  if(!studioTimeAuto)return;
  applyStudioTime(hourInTimezone(studioTimezone));
}

function bindStudioTimeUI(){
  const toggle=$('#studio-time-toggle'),panel=$('#studio-time-panel'),range=$('#studio-time-range');
  const zone=$('#studio-timezone'),auto=$('#studio-time-auto');
  if(!toggle||!panel||!range||!zone||!auto)return;

  toggle.onclick=e=>{
    e.stopPropagation();
    const open=panel.hidden;
    panel.hidden=!open;
    toggle.setAttribute('aria-expanded',String(open));
    toggle.closest('.studio-controls')?.classList.toggle('time-open',open);
  };
  panel.onclick=e=>e.stopPropagation();
  document.addEventListener('click',()=>{
    panel.hidden=true;
    toggle.setAttribute('aria-expanded','false');
    toggle.closest('.studio-controls')?.classList.remove('time-open');
  });
  zone.onchange=()=>{
    studioTimezone=zone.value;
    studioTimeAuto=true;
    auto.setAttribute('aria-pressed','true');
    auto.textContent=zone.value==='local'?'Live local time':'Live location time';
    syncAutomaticStudioTime();
  };
  range.oninput=()=>{
    studioTimeAuto=false;
    auto.setAttribute('aria-pressed','false');
    auto.textContent='Use live time';
    clearTimeout(studioTimeCommitTimer);
    applyStudioTime(Number(range.value),{refreshShadow:false});
    runtime?.request(FRAME_RENDER);
    studioTimeCommitTimer=window.setTimeout(()=>applyStudioTime(Number(range.value)),90);
  };
  auto.onclick=()=>{
    studioTimeAuto=true;
    auto.setAttribute('aria-pressed','true');
    auto.textContent=zone.value==='local'?'Live local time':'Live location time';
    syncAutomaticStudioTime();
  };
  studioClockTimer=window.setInterval(syncAutomaticStudioTime,60000);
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
   follow(m.position,'y',0,over?.115:0,over?19:15);
   follow(tilt,'x',1,over?-.032*aimY:0,over?17:21);
   follow(tilt,'z',2,over?.036*aimX:0,over?17:21);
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

function getTargets(){
 const mobile=innerWidth<=760;
 return models.map((m,i)=>{
   if(state==='preview'&&i===selected){
     return {x:mobile?0:2.82,z:mobile?3.1:.28,y:0,
       s:mobile?Math.min(1.52,Math.max(1.16,innerWidth/innerHeight*3.05)):(i===1?1.55:1.54),
       r:home[i].r+[-.19,.20,.17][i],alpha:1};
   }
   return {...home[i],y:0,alpha:state==='home'?1:0};
 });
}

function setPresence(root,alpha){
 root.visible=alpha>0;
 if((root.userData.presence??1)===alpha)return;
 root.userData.presence=alpha;
 root.children[0].traverse(node=>{
   if(!node.isMesh)return;
   const mat=node.material;
   const base=node.userData.rest??={opacity:mat.opacity,transparent:mat.transparent,shadow:node.castShadow};
   mat.opacity=base.opacity*alpha;
   mat.transparent=base.transparent||alpha<1;
   node.castShadow=base.shadow&&alpha>.5;
 });
}

function startTransition(){
 if(!models.length)return;
 floorReflection?.clear?.();
 document.documentElement.dataset.sceneReady='false';
 document.body.classList.add('is-transitioning');
 transition={started:null,duration:reduced?1:state==='index'?300:720,
   from:models.map(m=>{
     const tilt=m.children[0].rotation;
     m.userData.velocity=[0,0,0];
     return {x:m.position.x,y:m.position.y,z:m.position.z,s:m.scale.x,r:m.rotation.y,
       pitch:tilt.x,roll:tilt.z,alpha:m.userData.presence??1};
   }),to:getTargets()};
 runtime?.request(FRAME_RENDER|FRAME_ACTIVE);
}

function updateTransition(dt){
 if(!transition)return 0;
 const now=performance.now();
 transition.started??=now;
 const t=reduced?1:Math.min(1,(now-transition.started)/transition.duration);
 const phase=(start,end)=>smooth(T.MathUtils.clamp((t-start)/(end-start),0,1));
 const entering=state==='preview';
 if(entering)document.body.style.setProperty('--reveal',phase(.32,.90));
 if(state==='home')document.body.style.setProperty('--labels',phase(.62,1));
 models.forEach((m,i)=>{
   const a=transition.from[i],b=transition.to[i];
   const focus=i===selected&&state!=='index';
   const fade=a.alpha===0&&transition.from.every(p=>p.alpha===0)?phase(0,.55):state==='index'?phase(0,1):entering?phase(0,.32):phase(.61,1);
   const k=a.alpha===0?1:focus?phase(0,1):fade;
   const mix=T.MathUtils.lerp;
   const arc=focus&&a.alpha===1?4*k*(1-k):0;
   m.position.set(mix(a.x,b.x,k),mix(a.y,b.y,k)+arc*.22,mix(a.z,b.z,k)-arc*.42);
   m.scale.setScalar(mix(a.s,b.s,k));
   m.rotation.y=mix(a.r,b.r,k);
   const tilt=m.children[0].rotation;
   tilt.x=a.pitch*(1-phase(0,.65))-.046*arc;
   tilt.z=a.roll*(1-phase(0,.65));
   setPresence(m,mix(a.alpha,b.alpha,focus?phase(0,.55):fade));
 });
 syncContactShadows();
 markStaticShadowsDirty();
 if(t>=1){
   transition=null;
   document.documentElement.dataset.sceneReady='true';
   document.body.classList.remove('is-transitioning');
 }
 return FRAME_RENDER|FRAME_REFLECTION|(t<1?FRAME_ACTIVE:0);
}

function updateScene(dt, now) {
  let flags = 0;
  if (resizePending) {
    if (now >= resizeDeadline) {
      resizePending = false;
      layout(false);
      if (state === 'index'&&!transition) return 0;
      flags |= FRAME_RENDER | FRAME_REFLECTION;
    } else {
      flags |= FRAME_ACTIVE;
    }
  }

  if(state!=='home'||transition)return flags|updateTransition(dt);
  return flags|updateLift(dt);
}

function updateHomeComposition(){
 home=models.map((root,i)=>homePose(i,innerWidth,innerHeight));
 homeHeaderBoxes=models.map((root,i)=>{
  const saved={p:root.position.clone(),s:root.scale.clone(),r:root.rotation.y};
  const h=home[i];root.position.set(h.x,0,h.z);root.scale.setScalar(h.s);root.rotation.y=h.r;root.updateMatrixWorld(true);
  const box=new T.Box3().setFromObject(root.children[0]);
  if(state!=='home'||transition){root.position.copy(saved.p);root.scale.copy(saved.s);root.rotation.y=saved.r;root.updateMatrixWorld(true);}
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
  getTargets().forEach((t,i)=>{
    const m=models[i];m.position.set(t.x,t.y,t.z);m.rotation.y=t.r;m.scale.setScalar(t.s);setPresence(m,t.alpha);
  });
  syncContactShadows();
}
let lastProject=null;
function openPreview(record){
  lastProject=record.id;
  openCase(record);
}

function navigate(s, i = selected, push = true) {
  const previous=state;
  if(s===state && i===selected && !document.body.classList.contains('detail-open'))return;
  hideProjectDetail();
  if(s==='preview' && document.documentElement.dataset.renderer==='fallback')s='index';
  document.body.style.setProperty('--reveal',s==='preview'&&!reduced&&models.length?0:1);
  document.body.style.setProperty('--labels',s==='home'&&!reduced&&models.length?0:1);
  hoverModel(-1);
  state = s; selected = i; filter = 'All';
  if(renderer)renderer.domElement.style.cursor='';
  applyViewState({ state, selected, names, cats, statements, filter, onFilter: handleFilter, onPreviewOpen: openPreview });
  drawIndex();
  setTimeout(syncPanelFloorReflection, 16);
  if (push) history.pushState({ state, selected }, '', state === 'home' ? '#home' : '#' + names[i].toLowerCase() + '/' + state);
  if(models.length&&runtime&&contactShadows&&!(previous==='index'&&state==='index')){
    if(previous==='index' && state!=='index'){
      document.querySelector('#scene').animate?.([{opacity:0},{opacity:1}],{duration:reduced?0:340});
    }
    startTransition();
  }
  if(state==='home')lastProject=null;
  if(state==='preview'){
    const links=[...document.querySelectorAll('#preview-works a')];
    const target=links.find(a=>a.hash.endsWith('/'+lastProject))||links[0];
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'nearest'});
    lastProject=null;
  }
  else if(state==='index')$('#sections button[aria-pressed=true]')?.focus({preventScroll:true});
  else if(previous==='preview')document.querySelectorAll('[data-category]')[i]?.focus({preventScroll:true});
}
function readHash(push = false, immediate = false) {
  const h = location.hash.slice(1).split('/');
  const i = names.findIndex(x => x.toLowerCase() === h[0]);
  const nextState=i<0?'home':(h[1]==='preview'||(history.state?.caseId&&history.state?.returnMode==='preview'))&&document.documentElement.dataset.renderer!=='fallback'?'preview':'index';
  const index=PROJECT_RECORDS[i]?.findIndex(r=>r.id===h[1])??-1;
  const open=()=>{if(index>=0)showProjectDetail({...PROJECT_RECORDS[i][index],selected:i,index})};
  const nextSelected = i<0?selected:i;
  if (!immediate) {
    if(state==='index'&&nextState==='index'&&selected===i){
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
  const targets = getTargets();
  models.forEach((m, index) => {
    const t = targets[index];
    m.position.set(t.x, t.y, t.z);
    m.scale.setScalar(t.s);setPresence(m,t.alpha);
    m.rotation.y = t.r;
  });
  document.body.classList.remove('is-transitioning');
  transition = null;
  syncContactShadows();
  if (push) history.pushState({ state, selected }, '', state === 'home' ? '#home' : '#' + names[selected].toLowerCase() + '/' + state);
}

function bindUI() {
  bindStudioTimeUI();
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
  $('#brand').onclick = () => navigate('home');
  $('#archive').onclick=()=>{
    if(document.body.classList.contains('detail-open'))exitCase();
    else if(state==='index')document.querySelector('#category').scrollTop=0;
    else navigate('index',state==='preview'?selected:1);
  };
  document.querySelectorAll('[data-section]').forEach(b=>b.onclick=()=>navigate('index',+b.dataset.section));
  $('#enter').onclick = () => navigate('index');

  document.querySelectorAll('[data-category]').forEach(b => b.onclick = () => navigate('preview', +b.dataset.category));
  $('.close').onclick = () => $('#info').close();
  function exitCase(){
    if(history.state?.caseId){history.back();return}
    history.replaceState({state,selected},'', '#'+names[selected].toLowerCase()+'/index');
    hideProjectDetail();
  }
  $('#detail-close').onclick = () => { exitCase(); setTimeout(syncPanelFloorReflection, 190); runtime?.request(FRAME_RENDER); };
  $('#info').addEventListener('click', e => { if (e.target === $('#info')) $('#info').close(); });
  document.querySelectorAll('[data-dialog]').forEach(b => b.onclick = () => showInfo(b.dataset.dialog === 'about' ? 'Yuanlong Zhu' : 'Contact', b.dataset.dialog === 'about' ? 'Architecture, writing and research, 2021–2023.' : 'linkedin.com/in/yuanlongzhu'));
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || $('#info').open || document.querySelector('.viewer').open) return;
    if (document.body.classList.contains('detail-open')) { exitCase(); setTimeout(syncPanelFloorReflection, 190); runtime?.request(FRAME_RENDER); return; }
    navigate('home');
  });
  window.addEventListener('popstate', () => readHash(false));

}

function bindSceneInput() {
  const canvas=renderer.domElement;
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
    if(state==='index'||transition)return;
    const bestIndex=pickModel(e);
    if(bestIndex<0)return;
    if(state==='preview')navigate('index',selected);
    else navigate('preview', bestIndex);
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
    if(!location.hash.endsWith('/preview')&&names.some(name=>location.hash.startsWith('#'+name.toLowerCase()+'/'))){
      readHash(false);
      document.documentElement.dataset.boot='ready';
    }
    renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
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

    studioHour=hourInTimezone(studioTimezone);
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
