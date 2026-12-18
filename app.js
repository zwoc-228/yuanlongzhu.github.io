
import { fitStudioCamera } from './camera-rig.js';
import * as T from './assets/three.module.js';
import { createInkModels } from './ink.js';
import { createStudioEnvironment } from './studio-environment.js';
import { createContactShadows } from './contact-shadows.js';
import { createModels } from './models.js';
import { HOME_TRANSFORMS, homePose } from './scene-layout.js';
import { PROJECT_RECORDS, names, cats, titles, subs, statements } from './content-data.js';
import { rememberView, activateEntry, restoreView, pushView, openCase, applyViewState, syncFilterButtons, renderIndex, showProjectDetail, hideProjectDetail, showInfo } from './ui-view.js';
import { createLiquidHeader } from './liquid-header.js';
import { initUIMotion } from './ui-motion.js';
import { createFrameRuntime, FRAME_ACTIVE, FRAME_RENDER, FRAME_REFLECTION } from './frame-runtime.js';

const $ = (s) => document.querySelector(s);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lowPower = navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4;
const smooth = x => x*x*(3-2*x);

let state = 'home';
let selected = 1;
let filter = 'All';
let renderer, scene, camera, runtime;
const style=new URLSearchParams(location.search).get('style');
const inkMode=style==='ink',hybrid=!inkMode&&style!=='studio';
let ink=null,liquidHeader,hemisphereLight,fillLight;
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
function drawFrame() {
  if (!renderer || !scene || !camera) return;
  // Every surface uses the same world matrices and camera for this frame.
  const moving=state==='index'||transition;
  const activeCamera=moving?planCamera:camera;
  if(ink)ink.update(dockAmount,renderer.getPixelRatio(),innerWidth,innerHeight,activeCamera);
  if(contactShadows)syncContactShadows();
  renderer.setRenderTarget(null);
  renderer.render(scene,activeCamera);
  if (!moving) syncHomeLabelsToObjects();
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
   const sheet=model.children[1];
   sheet.rotation.y=.042+amount*.16;
   sheet.position.x=.09+amount*.17;
   sheet.position.z=.09-amount*.10;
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
   const move=amount,turn=1-(1-amount)**1.5;
   const shrink=1-(1-amount)**1.28;
   root.position.lerpVectors(t.origin,t.destination,move);
   root.quaternion.slerpQuaternions(t.orientation,t.top,turn);
   root.userData.planScale=t.scale;
   root.scale.setScalar(T.MathUtils.lerp(t.size,t.scale*(root.userData.zoom??1),shrink));
   root.children[0].rotation.set(0,0,0);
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
   if(before.open)articulate(root,i,before.open*rest);
 });
 if(state==='home')document.body.style.setProperty('--labels',smooth(Math.max(0,1-amount*4)));
 document.body.style.setProperty('--arrival',smooth(Math.max(0,(amount-.49)/.51)));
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
   const button=document.querySelector('[data-dock="'+i+'"]');
   const target=!reduced&&dockHover===i?1.055:1;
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
function updateHomeComposition(){
 home=models.map((root,i)=>homePose(i,innerWidth,innerHeight));
 homeHeaderBoxes=models.map((root,i)=>{
  const saved={p:root.position.clone(),s:root.scale.clone(),q:root.quaternion.clone()};
  const h=home[i];root.position.set(h.x,0,h.z);root.scale.setScalar(h.s);root.rotation.set(0,h.r,0);root.updateMatrixWorld(true);
  const box=i===1?restingBlocks(root.children[0]):new T.Box3().setFromObject(root.children[0]);
  if(state!=='home'||transition){root.position.copy(saved.p);root.scale.copy(saved.s);root.quaternion.copy(saved.q);root.updateMatrixWorld(true);}
  return box;
 });
 homeHitBoxes=homeHeaderBoxes.map(b=>b.clone().expandByScalar(.08));
 homeHitBoxes[1].max.y+=.21*home[1].s;
}

function layout(request = true) {
  if (!camera || !renderer) return;
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  updateHomeComposition();

  fitStudioCamera(camera, w, h, homeHeaderBoxes);
  if(transition) startTransition();
  else if(state!=='home')settleModels();
  syncHomeLabelsToObjects();
  liquidHeader?.syncLayout?.();
  
  if (request) runtime?.renderWithReflection();
}

function drawIndex() {
  renderIndex({ state, selected, filter, cats, titles, subs, onOpen: (item) => { openCase(item);  runtime?.request(FRAME_RENDER); } });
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
 settleBlocks();
}
function openPreview(record){
  openCase(record);
}

function navigate(s, i = selected, push = true) {
  const previous=state;
  if(s==="home")dockHover=-1;
  if(s==='home'&&i===3)i=1;
  if(s===state && i===selected && !document.body.classList.contains('detail-open'))return;
  if(push)rememberView();
  hideProjectDetail();

  document.body.style.setProperty('--reveal',s==='preview'&&!reduced&&models.length?0:1);
  document.body.style.setProperty('--labels',s==='home'&&!reduced&&models.length?0:1);
  hoverModel(-1);
  state = s; selected = i; filter = 'All';
  if(renderer)renderer.domElement.style.cursor='';
  applyViewState({ state, selected, names, cats, statements, filter, onFilter: handleFilter, onPreviewOpen: openPreview });
  drawIndex();
  
  if (push) pushView({ state, selected, origin:previous }, state === 'home' ? '#home' : i===3?'#work':'#' + names[i].toLowerCase() + '/' + state);
  if(!graphicsLost&&models.length&&runtime&&(ink||contactShadows)&&!(previous==='index'&&state==='index')){
    startTransition();
    updateTransition();
    drawFrame();
  }
  if(!keyboardNav)return;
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
    history.replaceState({viewId:history.state?.viewId},'','#'+h.join('/'));
  }
  const i = names.findIndex(x => x.toLowerCase() === h[0]);
  const all=h[0]==='work'||(history.state?.returnMode==='work'&&history.state?.caseId===h[1]);
  const nextState=all||i>=0?'index':'home';
  if(h[1]==='preview'&&i>=0)history.replaceState({state:'index',selected:i,viewId:history.state?.viewId},'','#'+h[0]+'/index');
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
  if (push) history.pushState({ state, selected }, '', state === 'home' ? '#home' : '#' + names[selected].toLowerCase() + '/' + state);
}

function bindUI() {
  history.scrollRestoration='manual';
  activateEntry();
  const print=document.querySelector('.home-print');
  document.querySelectorAll('.object-label').forEach((b,i)=>{
    const pick=()=>print.dataset.focus=i;
    b.addEventListener('pointerenter',e=>{
      pick();
      if(!transition&&state==='home'&&pointerHover.matches&&e.pointerType!=='touch')hoverModel(i,e);
    });
    b.addEventListener('pointermove',e=>{
      if(i===1&&!transition&&state==='home'&&pointerHover.matches&&e.pointerType!=='touch')hoverModel(i,e);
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
  $('#dock-back').onclick=exitCase;
  $('#dock-top').onclick=()=>$('#detail-card').scrollTo({top:0,behavior:reduced?'instant':'smooth'});
  $('#dock-home').onclick=()=>navigate('home');
  document.querySelectorAll('[data-dock]').forEach(b=>b.onclick=()=>{
    const i=Number(b.dataset.dock);
    if(document.body.classList.contains('detail-open')){
      if(selected===i&&history.state?.returnMode==='index')return exitCase();
      return navigate('index',i);
    }
    if(state==='index'&&selected===i){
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
    const i=names.findIndex(n=>location.hash.startsWith('#'+n.toLowerCase()+'/'));
    if(i<0)return navigate('home');
    history.replaceState({state,selected:i,viewId:history.state?.viewId},'', '#'+names[i].toLowerCase()+'/index');
    readHash(false);
  }
  $('#info').addEventListener('click', e => { if (e.target === $('#info')) $('#info').close(); });
  document.querySelectorAll('[data-dialog]').forEach(b => b.onclick = () => showInfo(b.dataset.dialog === 'about' ? 'Yuanlong Zhu' : 'Contact', b.dataset.dialog === 'about' ? 'Architecture, writing and research, 2021–2023.' : 'linkedin.com/in/yuanlongzhu'));
  window.addEventListener('keydown', e => {
    if(e.defaultPrevented||$('#info').open||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
    if(state==='index'&&['PageDown','PageUp','Home','End'].includes(e.key)){
      const panel=$(document.body.classList.contains('detail-open')?'#detail-card':'#category');
      const step=Math.max(64,panel.clientHeight-180);
      const top={PageDown:panel.scrollTop+step,PageUp:panel.scrollTop-step,Home:0,End:panel.scrollHeight}[e.key];
      e.preventDefault();
      panel.scrollTo({top,behavior:reduced||e.repeat?'instant':'smooth'});
      return;
    }
    if(e.key!=='Escape')return;
    if (document.body.classList.contains('detail-open')) { exitCase();  runtime?.request(FRAME_RENDER); return; }
    if(state!=='home')history.state?.origin?goBack():navigate('home');
  });
  window.addEventListener('popstate', () => {
    pending=false;
    rememberView();
    activateEntry();
    if($('#info').open)$('#info').close();
    readHash(false);
    restoreView();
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
    initUIMotion();
    if(location.hash==='#work'||!location.hash.endsWith('/preview')&&names.some(name=>location.hash.startsWith('#'+name.toLowerCase()+'/'))){
      readHash(false);
      document.documentElement.dataset.boot='ready';
    }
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
    liquidHeader = createLiquidHeader({ scene, camera, runtime });

    // Build the three model groups once.
    if(inkMode||hybrid)ink=createInkModels(hybrid);
    models=ink?ink.groups:createModels();
    models.forEach((m, i) => {
      const f = HOME_TRANSFORMS[i]; m.scale.set(f[2], f[3], f[5]);
      const root = new T.Group(); root.add(m); root.position.set(f[0], 0, f[1]); root.rotation.y = f[4];
      models[i] = root; home.push({ x: f[0], z: f[1], r: f[4] }); scene.add(root);
    });
    updateHomeComposition();

    if(!inkMode)contactShadows=createContactShadows(models);

    bindSceneInput();
    layout(false);
    if(state==='home')readHash(false,true);

    // Wait for the local display fonts before exposing the first frame so header/label
    // measurements cannot shift after the scene is visible.
    try { await document.fonts.ready; } catch {}
    liquidHeader?.syncLayout();
    syncHomeLabelsToObjects();

    if(state==='home')renderer.compile(scene, camera);
    drawFrame({ reflection: true });

    // Expose only the complete warmed scene, then start the event-driven runtime.
    document.documentElement.dataset.sceneReady = 'true';
    runtime.setPaused(document.hidden||graphicsLost);
    runtime.request(FRAME_RENDER | FRAME_REFLECTION | FRAME_ACTIVE);
    setTimeout(() => {
      document.documentElement.dataset.boot = 'ready';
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
    if(!liquidHeader)liquidHeader=createLiquidHeader({runtime});
    try { readHash(false); } catch {}
  }
}

init();
