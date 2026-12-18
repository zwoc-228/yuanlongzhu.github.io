import fs from 'node:fs';
import path from 'node:path';
const root='dist';
const files=fs.readdirSync(root).filter(f=>f.endsWith('.js')).map(f=>path.join(root,f));
const rows=[];
for(const file of files){
  const s=fs.readFileSync(file,'utf8');
  rows.push({file,raf:(s.match(/requestAnimationFrame/g)||[]).length,caf:(s.match(/cancelAnimationFrame/g)||[]).length,listeners:(s.match(/addEventListener/g)||[]).length,renderTargets:(s.match(/WebGLRenderTarget/g)||[]).length,framebufferCopies:(s.match(/copyFramebufferToTexture/g)||[]).length,physicalMaterials:(s.match(/MeshPhysicalMaterial/g)||[]).length});
}
const customRaf=rows.reduce((n,r)=>n+r.raf,0);
const nonRuntimeRaf=rows.filter(r=>!r.file.endsWith('frame-runtime.js')).reduce((n,r)=>n+r.raf,0);
const app=fs.readFileSync('dist/app.js','utf8');
const result={
  customModules:rows,customRaf,nonRuntimeRaf,
  checks:{
    singleFrameDriver:nonRuntimeRaf===0,
    gsapHook:fs.readFileSync('dist/index.html','utf8').includes('assets/gsap.min.js'),
    singleUISurface:fs.readFileSync('dist/style.css','utf8').includes('ui-system.css'),
    staticLighting:!app.includes('getHours(')&&!app.includes('setInterval('),
    matteFloor:!files.includes('dist/floor-reflection.js')&&!files.includes('dist/studio-backdrop.js')&&app.includes('renderer.shadowMap.enabled=false'),
    inlineReader:files.includes('dist/reader.js')&&fs.readFileSync('dist/index.html','utf8').includes('<dialog id="loupe"'),
    noLegacyViewer:!files.includes('dist/viewer.js')&&!fs.readFileSync('dist/index.html','utf8').includes('<a id="detail-link"'),
    noStaleCapture:!app.includes('copyFramebufferToTexture')&&!app.includes('glassCaptureReady'),
    stableArchitectureGeometry:app.split("createModels()").length===2&&!app.includes('setArchitectureGlassDetail'),
    hoverLift:app.includes('updateLift(dt)')&&!/SpotLight|beamHalo|setGlow/.test(app),
    coarseHitTesting:app.includes('intersectBox')&&!app.includes('intersectObjects(models, true)'),
    synchronousShadowRefresh:app.includes('contactShadows?.update(dockAmount)')&&app.includes('if(contactShadows)syncContactShadows();')&&!app.includes('transitionFrame')&&!app.includes('hoverShadowTick')
  }
};
console.log(JSON.stringify(result,null,2));
if(Object.values(result.checks).some(v=>!v))process.exitCode=1;
