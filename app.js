import './viewer.js';

import {createStudioRelays} from './studio-relays.js';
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
import { initSurfaceLightInteraction } from './ui-surface.js';
import { createFrameRuntime, FRAME_ACTIVE, FRAME_RENDER, FRAME_REFLECTION } from './frame-runtime.js';

const $ = (s) => document.querySelector(s);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lowPower = navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4;
const smooth = x => x*x*(3-2*x);

let state = 'home';
let selected = 1;
let filter = 'All';
let renderer, scene, camera, floorReflection, runtime, uiReflectionProxies;
let liquidHeader, liquidPanels, ground, hemisphereLight, fillLight, studioRelays;
let studioHour = 12, studioTimeAuto = true, studioTimezone = 'local', studioClockTimer = 0, studioTimeCommitTimer = 0;
let models = [], home = [], hoverProfiles = [], homeHitBoxes = [], homeHeaderBoxes = [], contactShadows = null;
let keyLight, keyCompanionLight;
let flashlight, flashlightTarget, beamHalo, beamParticles;
let transition = null;
let resizePending = false, resizeDeadline = 0;

const raycaster = new T.Raycaster();
const pointer = new T.Vector2();
const floorPlane = new T.Plane(new T.Vector3(0, 1, 0), .016);
const glowHit = new T.Vector3();
const hitPoint = new T.Vector3();
const glowCurrent = new T.Vector3();
const glowTarget = new T.Vector3();
const beamDir = new T.Vector3();
const beamMid = new T.Vector3();
const beamUp = new T.Vector3(0, -1, 0);
const beamAcross = new T.Vector3();
const beamFacing = new T.Vector3();
const beamAxis = new T.Vector3();
const beamBasis = new T.Matrix4();
const spotOrigin = new T.Vector3();
let pointerDirty = false, pointerClientX = 0, pointerClientY = 0;
let glowCurrentStrength = 0, glowTargetStrength = 0, hoveredModel = -1;
let spotAngleCurrent = T.MathUtils.degToRad(4.2), spotAngleTarget = T.MathUtils.degToRad(4.2), spotIntensityTarget = 0;
let particleTime = 0;
let panelReflectionHover = 0, wasLiftMoving = false;

function drawFrame({ reflection = false } = {}) {
  if (!renderer || !scene || !camera || (state==='index'&&!transition)) return;
  if(studioRelays)studioRelays.group.visible=false;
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
  const beamColor=daylight?0xfff3dc:0xd8e5ff;
  flashlight?.color.set(beamColor);
  beamHalo?.material?.uniforms?.uColor?.value.set(beamColor);
  beamParticles?.material?.uniforms?.uColor?.value.set(beamColor);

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
  const categoryRect=null;
  const index=document.querySelector('#index-content'),indexRect=state==='index'?visibleUIRect(index):null;
  const cardRects=false?[...index.querySelectorAll('.project-card')].map(el=>visibleUIRect(el,indexRect)).filter(Boolean).slice(0,4):[];
  const detailRect=null;

  uiReflectionProxies?.sync({
    category: categoryRect,
    cards: cardRects,
    detail: detailRect,
    info: visibleUIRect(document.querySelector('#info')),
    hover: panelReflectionHover
  });
  if (state === 'home') floorReflection.clearPanelReflections?.();
}

function resetTransientLighting() {
  glowCurrent.set(0,0,0); glowTarget.set(0,0,0);
  glowCurrentStrength = 0; glowTargetStrength = 0; hoveredModel = -1;
  spotIntensityTarget = 0; spotAngleTarget = spotAngleCurrent = T.MathUtils.degToRad(4.2);
  if (flashlight) { flashlight.intensity = 0; flashlight.visible = false; }
  if (beamHalo) { beamHalo.visible = false; if (beamHalo.material?.uniforms?.uOpacity) beamHalo.material.uniforms.uOpacity.value = 0; }
  if (beamParticles) { beamParticles.visible = false; if (beamParticles.material?.uniforms?.uOpacity) beamParticles.material.uniforms.uOpacity.value = 0; }
  floorReflection?.setGlow(0,0,0);
}

function syncContactShadows() { contactShadows?.update(); }


function updateBeam() {
  if (!flashlight || !flashlightTarget) return;
  const hover = hoveredModel >= 0 && state === 'home';
  spotAngleCurrent = T.MathUtils.lerp(spotAngleCurrent, spotAngleTarget, reduced ? 1 : .12);
  // Keep the source in the center of the virtual studio. Only its aim follows
  // the pointer, so the light reads as one real lamp rather than a moving decal.
  spotOrigin.set(0, 9.4, 2.8);
  flashlight.position.lerp(spotOrigin, reduced ? 1 : .18);
  flashlightTarget.position.copy(glowCurrent);
  flashlight.angle = spotAngleCurrent;
  flashlight.intensity = T.MathUtils.lerp(flashlight.intensity, spotIntensityTarget * glowCurrentStrength, reduced ? 1 : .12);
  flashlight.visible = flashlight.intensity > .02;

  beamDir.subVectors(glowCurrent, flashlight.position);
  const dist = Math.max(.01, beamDir.length());
  beamDir.normalize();
  beamMid.copy(flashlight.position).addScaledVector(beamDir, dist * .5);
  const radius = Math.tan(spotAngleCurrent) * dist;

  if (beamHalo) {
    beamHalo.position.copy(beamMid);
    // Keep the fog sheet facing the camera around the actual lamp-to-target axis.
    beamAxis.copy(beamDir).multiplyScalar(-1);
    beamFacing.subVectors(camera.position,beamMid).normalize();
    beamAcross.crossVectors(beamAxis,beamFacing);
    if(beamAcross.lengthSq()<1e-5)beamAcross.set(1,0,0);else beamAcross.normalize();
    beamFacing.crossVectors(beamAcross,beamAxis).normalize();
    beamBasis.makeBasis(beamAcross,beamAxis,beamFacing);
    beamHalo.quaternion.setFromRotationMatrix(beamBasis);
    beamHalo.scale.set(radius * 1.18,dist,1);
    const haloTarget=hover?glowCurrentStrength*(lowPower?.045:.065):0;
    beamHalo.material.uniforms.uOpacity.value = T.MathUtils.lerp(beamHalo.material.uniforms.uOpacity.value, haloTarget, .16);
    beamHalo.material.uniforms.uTime.value = particleTime;
    beamHalo.visible = hover && beamHalo.material.uniforms.uOpacity.value > .002;
  }
  if (beamParticles) {
    beamParticles.position.copy(beamMid);
    beamParticles.quaternion.copy(beamHalo.quaternion);
    beamParticles.scale.set(radius * .82, dist, radius * .82);
    const dustTarget = hover ? glowCurrentStrength * (lowPower ? .045 : .065) : 0;
    beamParticles.material.uniforms.uOpacity.value = T.MathUtils.lerp(beamParticles.material.uniforms.uOpacity.value, dustTarget, .16);
    beamParticles.material.uniforms.uTime.value = particleTime;
    beamParticles.visible = hover && beamParticles.material.uniforms.uOpacity.value > .003;
  }
}

function resolvePointer() {
  if (!pointerDirty || state !== 'home' || !camera) return;
  pointerDirty = false;
  pointer.set(pointerClientX / innerWidth * 2 - 1, -pointerClientY / innerHeight * 2 + 1);
  raycaster.setFromCamera(pointer, camera);

  // Use three coarse interaction volumes instead of triangle raycasts through every visible mesh.
  // The visual scene stays identical; only hit testing is simplified.
  let bestIndex = -1, bestDistance = Infinity;
  for (let i = 0; i < homeHitBoxes.length; i++) {
    const box = homeHitBoxes[i];
    if (!box) continue;
    const hit = raycaster.ray.intersectBox(box, hitPoint);
    if (!hit) continue;
    const d = raycaster.ray.origin.distanceToSquared(hitPoint);
    if (d < bestDistance) { bestDistance = d; bestIndex = i; }
  }
  renderer.domElement.style.cursor = bestIndex >= 0 ? 'pointer' : 'default';
  if (bestIndex >= 0) {
    const profile = hoverProfiles[bestIndex];
    if (profile) {
      setGlowTarget(profile.x, profile.y + .05, profile.z, 1, bestIndex, profile.angle, 8.5);
      return;
    }
  }
  if (raycaster.ray.intersectPlane(floorPlane, glowHit)) {
    setGlowTarget(glowHit.x, glowHit.y, glowHit.z, 1, -1, T.MathUtils.degToRad(4.2), 4.2);
  }
}
function setGlowTarget(x, y, z, strength, hoverIndex = -1, angle = T.MathUtils.degToRad(4.2), intensity = 2.5) {
  glowTarget.set(x, y, z);
  glowTargetStrength = strength;
  hoveredModel = hoverIndex;
  spotAngleTarget = angle;
  spotIntensityTarget = intensity;
  runtime?.request(FRAME_RENDER | FRAME_ACTIVE);
}

function getTargets() {
  const mobile = innerWidth<=760;
  return models.map((m, i) => {
    if (state === 'home') return { x: home[i].x, z: home[i].z, y: 0, s: home[i].s, r: home[i].r };
    if (state === 'preview' && i === selected) return { x: mobile ? 0 : 2.77, z: mobile ? 5.85 : .36, y: 0, s: mobile ? Math.min(1.8,innerWidth/innerHeight*3.58) : (i===1?1.52:1.68), r: home[i].r };
    return { ...home[i], x: (i < selected ? -1 : 1)*(mobile?18:15), y:0 };
  });
}

function startTransition() {
  if (!models.length) return;
  // Remove stale planar content before the first moved frame. Together with per-frame reflection
  // updates below, this prevents the old HOME architecture silhouette from hanging on the desk.
  floorReflection?.clear?.();
  document.documentElement.dataset.sceneReady = 'false';
  document.body.classList.add('is-transitioning');
  transition = {
    elapsed: 0,
    started:null, duration: reduced ? 1 : state === 'index' ? 460 : 780,
    from: models.map(m => ({ x: m.position.x, y: m.position.y, z: m.position.z, s: m.scale.x, r: m.rotation.y })),
    to: getTargets(),
  };
  runtime?.request(FRAME_RENDER | FRAME_ACTIVE);
}

function updateTransition(dt) {
  if (!transition) return 0;
  const now=performance.now();
  transition.started??=now;
  transition.elapsed = reduced?1:now-transition.started;
  const t = Math.min(1, transition.elapsed / transition.duration);
  const entering=state==='preview';
  if(entering)document.body.style.setProperty('--reveal',smooth(T.MathUtils.clamp((t-.28)/.72,0,1)));

  models.forEach((m, i) => {
    const lead=entering ? i!==selected : i===selected;
    const k=state==='index'?smooth(t):smooth(T.MathUtils.clamp((t-(lead?0:.27))/(lead?.65:.73),0,1));
    const a = transition.from[i], b = transition.to[i];
    m.position.set(T.MathUtils.lerp(a.x, b.x, k), T.MathUtils.lerp(a.y, b.y, k), T.MathUtils.lerp(a.z, b.z, k));
    m.scale.setScalar(T.MathUtils.lerp(a.s, b.s, k));
    m.rotation.y = T.MathUtils.lerp(a.r, b.r, k);
  });

  syncContactShadows();
  const finalFrame = t >= 1;
  // All spatial passes use this frame’s transforms; never stagger moving shadows.
  markStaticShadowsDirty();
  if (finalFrame) {
    transition = null;
      document.documentElement.dataset.sceneReady = 'true';
    document.body.classList.remove('is-transitioning');
  }
  return FRAME_RENDER | FRAME_REFLECTION | (!finalFrame ? FRAME_ACTIVE : 0);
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
  resolvePointer();
  particleTime += dt;
  const positionEase = reduced ? 1 : 1 - Math.pow(.76, dt * 60);
  const strengthEase = reduced ? 1 : 1 - Math.pow(.80, dt * 60);
  glowCurrent.lerp(glowTarget, positionEase);
  glowCurrentStrength = T.MathUtils.lerp(glowCurrentStrength, glowTargetStrength, strengthEase);
  floorReflection?.setGlow(glowCurrent.x, glowCurrent.z, glowCurrentStrength * (hoveredModel >= 0 ? .07 : .12));

  // Pointer movement changes only lightweight light uniforms and transforms.
  // Contact shadows remain cached until a model/layout transition changes geometry.
  updateBeam();
  flags |= updateTransition(dt);

  const glowUnsettled =
    pointerDirty ||
    glowCurrent.distanceToSquared(glowTarget) > .000035 ||
    Math.abs(glowCurrentStrength - glowTargetStrength) > .006 ||
    Math.abs(spotAngleCurrent - spotAngleTarget) > .00035 ||
    Math.abs(flashlight.intensity - spotIntensityTarget * glowCurrentStrength) > .018;

  // Pointer lighting updates the inexpensive main pass only. The costly mirror and
  // shadow passes stay cached until layout/model geometry actually changes.
  if (glowUnsettled) flags |= FRAME_RENDER | FRAME_ACTIVE;
  return flags;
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
 hoverProfiles=homeHeaderBoxes.map(box=>{const c=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3());return {x:c.x,y:c.y,z:c.z,angle:T.MathUtils.clamp(Math.atan((Math.max(size.x,size.z)*.54+.18)/Math.max(4.7,9.8-c.y)),T.MathUtils.degToRad(4.9),T.MathUtils.degToRad(9.4))};});
}

function layout(request = true) {
  if (!camera || !renderer) return;
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  updateHomeComposition();
  studioRelays?.layout(w);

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
    const m=models[i];m.position.set(t.x,t.y,t.z);m.rotation.y=t.r;m.scale.setScalar(t.s);
  });
  syncContactShadows();
}
function navigate(s, i = selected, push = true) {
  const previous=state;
  if(s===state && i===selected && !document.body.classList.contains('detail-open'))return;
  hideProjectDetail();
  if(s==='preview' && document.documentElement.dataset.renderer==='fallback')s='index';
  document.body.style.setProperty('--reveal',s==='preview'&&!reduced&&models.length?0:1);
  resetTransientLighting();
  state = s; selected = i; filter = 'All';
  if(renderer)renderer.domElement.style.cursor='';
  applyViewState({ state, selected, names, cats, statements, filter, onFilter: handleFilter });
  drawIndex();
  setTimeout(syncPanelFloorReflection, 16);
  if (push) history.pushState({ state, selected }, '', state === 'home' ? '#home' : '#' + names[i].toLowerCase() + '/' + state);
  if(models.length&&runtime&&contactShadows&&!(previous==='index'&&state==='index')){
    if(previous==='index' && state!=='index'){
      document.querySelector('#scene').animate?.([{opacity:0},{opacity:1}],{duration:reduced?0:340});
    }
    startTransition();
  }
  if(state==='preview')$('#enter').focus({preventScroll:true});
  else if(state==='index')$('#sections button[aria-pressed=true]')?.focus({preventScroll:true});
  else if(previous==='preview')document.querySelectorAll('[data-category]')[i]?.focus({preventScroll:true});
}
function readHash(push = false, immediate = false) {
  const h = location.hash.slice(1).split('/');
  const i = names.findIndex(x => x.toLowerCase() === h[0]);
  const nextState=i<0?'home':h[1]==='preview'&&document.documentElement.dataset.renderer!=='fallback'?'preview':'index';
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
  applyViewState({ state, selected, names, cats, statements, filter, onFilter: handleFilter });
  drawIndex();
  open();
  const targets = getTargets();
  models.forEach((m, index) => {
    const t = targets[index];
    m.position.set(t.x, t.y, t.z);
    m.scale.setScalar(t.s);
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
    b.addEventListener('pointerenter',pick);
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
  $('#back').onclick = () => navigate('home');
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
  window.addEventListener('ui-panel-light', (e) => { panelReflectionHover = e.detail?.active ? 1 : 0; syncPanelFloorReflection(); runtime?.request(FRAME_RENDER | FRAME_REFLECTION); });

}

function bindSceneInput() {
  renderer.domElement.addEventListener('pointermove', e => {
    if (state !== 'home') return;
    pointerClientX = e.clientX; pointerClientY = e.clientY; pointerDirty = true;
    runtime.request(FRAME_RENDER | FRAME_ACTIVE);
  }, { passive: true });
  renderer.domElement.addEventListener('pointerleave', () => {
    pointerDirty = false;
    if (state === 'home') setGlowTarget(glowTarget.x, glowTarget.y, glowTarget.z, 0, -1, T.MathUtils.degToRad(4.2), 0);
  });
  renderer.domElement.addEventListener('click', e => {
    if (state==='index'||transition) return;
    pointer.set(e.clientX / innerWidth * 2 - 1, -e.clientY / innerHeight * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    if(state==='preview'){
      const bounds=new T.Box3().setFromObject(models[selected].children[0]);
      if(raycaster.ray.intersectBox(bounds,hitPoint))navigate('index',selected);
      return;
    }
    let bestIndex = -1, bestDistance = Infinity;
    for (let i = 0; i < homeHitBoxes.length; i++) {
      const hit = raycaster.ray.intersectBox(homeHitBoxes[i], hitPoint);
      if (!hit) continue;
      const d = raycaster.ray.origin.distanceToSquared(hitPoint);
      if (d < bestDistance) { bestDistance = d; bestIndex = i; }
    }
    if (bestIndex >= 0) navigate('preview', bestIndex);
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
    resetTransientLighting();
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
    initSurfaceLightInteraction();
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
    const nightStudio=studioHour<6||studioHour>=19;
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

    flashlightTarget = new T.Object3D(); scene.add(flashlightTarget);
    flashlight = new T.SpotLight(0xffffff, 0, 0, T.MathUtils.degToRad(4.2), .92, 0); flashlight.position.set(0, 9.4, 2.8); flashlight.target = flashlightTarget; flashlight.castShadow = false; scene.add(flashlight);
    const beamVert=`varying vec2 vUv;varying vec3 vViewPos;void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.0);vViewPos=mv.xyz;gl_Position=projectionMatrix*mv;}`;
    const beamFrag=`uniform vec3 uColor;uniform float uOpacity;uniform float uTime;varying vec2 vUv;varying vec3 vViewPos;
      float hash21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float noise21(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1)),f.x),f.y);}
      void main(){
       float travel=1.-vUv.y;
       float halfWidth=mix(.055,.50,pow(travel,.82));
       float across=abs(vUv.x-.5);
       float edge=1.-smoothstep(halfWidth*.48,halfWidth,across);
       float ends=smoothstep(.015,.14,travel)*(1.-smoothstep(.86,1.,travel));
       vec2 p=vec2((vUv.x-.5)*9.,travel*8.5);
       float broad=noise21(p+vec2(uTime*.025,-uTime*.018));
       float fine=noise21(p*2.7+vec2(-uTime*.045,uTime*.032));
       float shafts=.72+.28*sin((vUv.x-.5)*32.+travel*7.+broad*2.2);
       float density=mix(.54,1.,broad)*mix(.78,1.,fine)*shafts;
       float core=exp(-pow(across/max(halfWidth,.001),2.)*2.1);
       float depthFade=clamp(1.-length(vViewPos)*.010,0.76,1.);
       float alpha=uOpacity*edge*ends*density*(.55+.45*core)*depthFade;
       gl_FragColor=vec4(uColor,alpha);
      }`;
    const beamMaterial=new T.ShaderMaterial({
      uniforms:{uColor:{value:new T.Color(nightStudio?0xdce7ff:0xfff6df)},uOpacity:{value:0},uTime:{value:0}},
      vertexShader:beamVert,fragmentShader:beamFrag,transparent:true,depthWrite:false,depthTest:true,
      blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false
    });
    // A camera-readable volume plane avoids the hollow cone edge while retaining
    // layered fog detail. It is only visible over a model, so the idle cost is zero.
    beamHalo=new T.Mesh(new T.PlaneGeometry(2,1),beamMaterial);beamHalo.renderOrder=1;scene.add(beamHalo);
    const dustCount = lowPower ? 28 : 56, dustPos = new Float32Array(dustCount * 3), dustSeed = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i++) { const h = Math.random(), a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * h * .92; dustPos[i*3] = Math.cos(a) * r; dustPos[i*3+1] = .5 - h; dustPos[i*3+2] = Math.sin(a) * r; dustSeed[i] = Math.random(); }
    const dustGeom = new T.BufferGeometry(); dustGeom.setAttribute('position', new T.BufferAttribute(dustPos, 3)); dustGeom.setAttribute('aSeed', new T.BufferAttribute(dustSeed, 1));
    const dustMat = new T.ShaderMaterial({ uniforms: { uOpacity: { value: 0 }, uTime: { value: 0 }, uColor: { value: new T.Color(nightStudio ? 0xdce7ff : 0xfff6df) } }, vertexShader: `attribute float aSeed;uniform float uTime;varying float vSeed;void main(){vSeed=aSeed;vec3 p=position;p.y+=sin(uTime*.55+aSeed*18.)*.009;vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=(1.25+aSeed*2.35)*(26./max(1.,-mv.z));gl_Position=projectionMatrix*mv;}`, fragmentShader: `uniform float uOpacity;uniform vec3 uColor;varying float vSeed;void main(){float d=length(gl_PointCoord-.5);float soft=1.-smoothstep(.12,.5,d);float twinkle=.55+.45*sin(vSeed*31.);gl_FragColor=vec4(uColor,uOpacity*soft*twinkle);}`, transparent: true, depthWrite: false, depthTest: true, blending: T.AdditiveBlending });
    beamParticles = new T.Points(dustGeom, dustMat); beamParticles.renderOrder = 3; scene.add(beamParticles);
    flashlight.visible = false; beamHalo.visible = false; beamParticles.visible = false;
    applyStudioTime(studioHour,{refreshShadow:false});

    floorReflection = createFloorReflection(renderer, scene, ground);
    floorReflection.setTransientObjects([flashlight, beamHalo, beamParticles]);
    floorReflection.clear();
    runtime = createFrameRuntime(drawFrame);
    runtime.setPaused(true);
    uiReflectionProxies = createUIReflectionProxies({ scene, camera, floorReflection });
    runtime.add(updateScene);
    liquidHeader = createLiquidHeader({ scene, camera, floorReflection, runtime });
    liquidPanels = createLiquidPanels({ runtime, onLayout: syncPanelFloorReflection });

    studioRelays=createStudioRelays(scene);
    studioRelays.layout(innerWidth);
    // Build the three model groups once.
    const plate=await loader.loadAsync('assets/plates/F36.webp');
    plate.colorSpace=T.SRGBColorSpace;plate.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    models = createModels(plate);
    models.forEach((m, i) => {
      const f = HOME_TRANSFORMS[i]; m.scale.set(f[2], f[3], f[5]);
      const root = new T.Group(); root.add(m); root.position.set(f[0], 0, f[1]); root.rotation.y = f[4];
      models[i] = root; home.push({ x: f[0], z: f[1], r: f[4] }); scene.add(root);
    });
    updateHomeComposition();

    contactShadows=createContactShadows(models,floorReflection);
    floorReflection.setTransientObjects([flashlight,beamHalo,beamParticles,...contactShadows.meshes,...uiReflectionProxies.contacts,...liquidHeader.transientObjects]);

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

    // First settled frame: explicitly reset all transient beam state and clear reflection history
    // before any planar/glass capture. This prevents stale first-load or bfcache beam ghosts.
    resetTransientLighting();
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
