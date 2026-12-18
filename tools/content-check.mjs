import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ORDER,PORTFOLIO_ASSETS,names,indexPath,projectPath,resolveRoute} from '../content-data.js';
assert.deepEqual(ORDER.map(r=>r.id),['information-relays','resource-paradox','reimagine-everydayness','preface','static-travel','reproduce-tradition','the-fusion','spectacle']);
assert.deepEqual(ORDER.map(r=>r.pages.length),[9,10,9,1,6,7,7,5]);
const keys=[...Array.from({length:28},(_,i)=>'F'+(i+2)),...Array.from({length:26},(_,i)=>'2'+(i+2))];
assert.deepEqual(ORDER.flatMap(r=>r.pages.map(p=>p.key)),keys);
import {text} from '../page-text.js';
globalThis.matchMedia=()=>({matches:true});
class Node {
 children=[];
 append(...nodes){this.children.push(...nodes)}
 dataset={};
 style={setProperty(key,value){this[key]=value}};
}
globalThis.document={createElement:()=>new Node()};
globalThis.Image=class extends Node {};
const {renderSpread}=await import('../ui-view.js');
const compact=s=>s.replace(/\u00ad|\s/g,'');
const chars=s=>[...compact(s)].sort().join('');
assert.equal(PORTFOLIO_ASSETS.length,81);
assert.equal(new Set(PORTFOLIO_ASSETS).size,81);
for(const r of ORDER){
 for(const [index,p] of r.pages.entries()){
  for(const [,value] of [...p.copy,...p.labels])assert(compact(text[p.key]).includes(compact(value)),p.key);
  const ids=p.copy.flatMap(a=>a[2]).concat(p.labels.map(a=>a[0]));
  assert.deepEqual(ids.sort((a,b)=>a-b),Array.from({length:p.total},(_,i)=>i));
  const root=renderSpread(p,index,r.title);
  const sources=[],strings=[];
  function walk(node){
   if(typeof node==='string')strings.push(node);
   else if(node.src)sources.push(node.src);
   else node.children.forEach(walk);
  }
  walk(root);
  assert.equal(chars(strings.join('')),chars(text[p.key]),p.key);
  assert.deepEqual(sources,p.art.map(a=>a[0]));
  p.art.forEach(([file,w,h],i)=>{
   assert.equal(file,'assets/story/'+p.key+'-'+i+'.webp');
   const data=fs.readFileSync(file);
   assert(w>0&&h>0&&data.toString('ascii',8,12)==='WEBP',file);
  });
 }
}
console.log('PASS: 54 source pages, all text blocks and 81 ordered figure groups.');

// Simulate list -> project -> next project, back twice, forward once.
const {activateEntry,pushView,rememberView,restoreView}=await import('../ui-view.js');
const panel={scrollTop:0,scrollTo({top}){this.scrollTop=top}};
let detail=false;
document.body={classList:{contains:name=>name==='detail-open'&&detail}};
document.querySelector=()=>panel;
globalThis.history={state:null,replaceState(data){this.state=data},pushState(data){this.state=data}};
activateEntry();
const listing=history.state;
panel.scrollTop=342;
rememberView();
pushView({caseId:'a'},'#design/a');
const first=history.state;
detail=true;
restoreView();
assert.equal(panel.scrollTop,0);
panel.scrollTop=1250;
rememberView();
pushView({caseId:'b'},'#design/b');
restoreView();
assert.equal(panel.scrollTop,0);
for(const [target,y] of [[first,1250],[listing,342],[first,1250]]){
 history.state=target;
 rememberView();
 activateEntry();
 detail=!!target.caseId;
 restoreView();
 assert.equal(panel.scrollTop,y);
}
console.log('PASS: independent history positions for list, detail, next, back and forward.');

assert.deepEqual(names,['Writing','Design','Research']);
for(const record of ORDER){
  const path=projectPath(record);
  assert.equal(resolveRoute(path).record,record);
  assert.equal(resolveRoute(path.replace('#design/','#architecture/')).path,path);
  assert.equal(resolveRoute(path).selected,record.selected);
}
for(const group of [0,1,2,3])assert.equal(resolveRoute(indexPath(group)).selected,group);
assert.equal(resolveRoute('#architecture/preview').path,'#design/index');
assert.equal(resolveRoute('#writing/lagging-dam').path,'#design/information-relays');
assert.equal(resolveRoute('#architecture/index').path,'#design/index');
assert.equal(resolveRoute('#home').state,'home');
console.log('PASS: all project, category and previous Architecture links.');

const {imagePlane}=await import('../ui-motion.js');
for(const [width,height] of [[654,480],[325,267],[400,566],[315,250]]){
  for(const ratio of [.707,1.28])for(const zoom of [1,1.033]){
    const rect={left:25,top:176,width,height};
    const {x,y,width:w,clip:[top,right,bottom,left]}=imagePlane(rect,ratio,.5,.73,zoom);
    const h=w/ratio;
    for(const delta of [x+w*left-rect.left,y+h*top-rect.top,w*(1-left-right)-width,h*(1-top-bottom)-height]){
      assert(Math.abs(delta)<.0001,'Cover and figure bounds must coincide');
    }
  }
}
console.log('PASS: continuous gallery crops on mobile and desktop, including pointer zoom.');

// Exercise the browser transition controller with measured gallery and article
// boxes. The incoming copy must never be visible over the outgoing copy.
{
 const media={matches:false};
 globalThis.matchMedia=()=>media;
 globalThis.innerHeight=900;
 globalThis.window=new EventTarget();
 globalThis.getComputedStyle=()=>({objectPosition:'50% 50%',borderRadius:'0px'});
 const animations=[];
 class View extends Node {
   constructor(name){super();this.className=name;this.childNodes=this.children;this.scrollTop=0}
   animate(frames,options){
     const animation={frames,options,canceled:false,cancel(){this.canceled=true}};
     animations.push(animation);
     return animation;
   }
   remove(){this.removed=true}
   setAttribute(){}
   querySelector(sel){
     if(sel==='#detail-title')return null;
     if(sel.endsWith('img'))return activeImage;
     return this.className==='gallery'?gallery:plates;
   }
 }
 globalThis.Element=View;
 const main=new View('main'),gallery=new View('gallery'),plates=new View('plates');
 const makeImage=()=>Object.assign(new View('img'),{
   naturalWidth:1340,getAttribute:name=>name==='width'?1340:1895,
   closest:()=>null,cloneNode:()=>new View('img'),
   getBoundingClientRect:()=>({left:70,top:115,bottom:785,width:474,height:670})
 });
 let activeImage=makeImage();
 document.querySelector=sel=>sel==='main'?main:sel==='#category'?gallery:plates;
 document.createElement=()=>new View('');
 document.body.classList.contains=()=>false;
 const {changePage}=await import('../ui-motion.js?motion-test');
 const list=resolveRoute('#design/index'),a=resolveRoute(projectPath(ORDER[0])),b=resolveRoute(projectPath(ORDER[1]));
 let commits=0;
 for(const [from,to] of [[list,a],[a,b],[b,list],[list,resolveRoute('#writing/index')]]){
   animations.length=0;
   changePage(from,to,to===list,()=>{activeImage=makeImage();commits++});
   const [out,enter]=animations.filter(a=>a.frames[0].opacity!==undefined);
   assert(enter.options.delay>=out.options.duration,'Text overlap');
   assert.equal(enter.frames[0].opacity,0);
   assert.equal(out.frames.at(-1).opacity,0);
   if(to===a)animations.at(-1).onfinish();
   else window.dispatchEvent(new Event('wheel'));
   assert(animations.every(a=>a.canceled));
   assert(main.children.every(c=>c.removed));
   assert.notEqual(activeImage.style.visibility,'hidden');
 }
 media.matches=true;
 animations.length=0;
 changePage(list,a,false,()=>commits++);
 assert.equal(animations.length,0);
 assert.equal(commits,5);
}
console.log('PASS: no overlapping titles, interrupted page turns or motion in reduced mode.');
