import assert from 'node:assert/strict';
import fs from 'node:fs';
import {INFO,ORDER,PORTFOLIO_ASSETS,names,indexPath,projectPath,resolveRoute,recordsFor,nextRecord} from '../content-data.js';
assert.deepEqual(ORDER.map(r=>r.id),['information-relays','resource-paradox','reimagine-everydayness','static-travel','reproduce-tradition','the-fusion','spectacle']);
assert.deepEqual(ORDER.map(r=>r.pages.length),[9,10,9,6,7,7,5]);
const keys=[...Array.from({length:28},(_,i)=>'F'+(i+2)),...Array.from({length:25},(_,i)=>'2'+(i+3))];
assert.deepEqual(ORDER.flatMap(r=>r.pages.map(p=>p.key)),keys);
import {text} from '../page-text.js';
globalThis.matchMedia=()=>({matches:true});
class Node {
 children=[];
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 get childElementCount(){return this.children.length}
 setAttribute(key,value){this[key]=value}
 dataset={};
 style={setProperty(key,value){this[key]=value}};
}
globalThis.document={createElement:()=>new Node()};
globalThis.Image=class extends Node {};
const {renderSpread,renderManuscript,renderIndex}=await import('../ui-view.js');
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
   // Term/value pairs replace the printed colon. Type is the only new label.
   else if(node.className==='project-facts'){
     assert.equal(node.children.length,6);
     for(const [i,part] of node.children.entries()){
       if(i%2)walk(part);
       else if(part.className==='type-label')assert.equal(part.children[0],'Type');
       else {walk(part);strings.push(':')}
     }
   }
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
console.log('PASS: 53 Design pages, all text blocks and 81 ordered figure groups.');

{
 const archive=recordsFor(3);
 assert.equal(archive.length,new Set(archive.map(r=>r.id)).size);
 const listing=new Node();
 document.querySelector=()=>listing;
 const texts=recordsFor(0);
 assert.deepEqual(texts.map(r=>r.title),['冷空气','终端','严禁戏水钓鱼','乌央乌央','山']);
 const counts=[[8,1277],[9,1196],[14,1188],[9,1231],[5,1181]];
 for(const [i,record] of texts.entries()){
   const content=renderManuscript(record);
   assert.equal(content.lang,'zh-Hans');
   const [header,body]=content.children;
   const [heading,language]=header.children;
   assert.equal(language.children.length,2);
   const translated=renderManuscript(record,true);
   assert.equal(translated.lang,'en');
   assert.equal(translated.children[1].children.length,record.paragraphs.length);
   assert(record.translation.paragraphs.every(p=>p.length>8&&!/[一-龥]/.test(p)));
   assert.equal(resolveRoute(projectPath(record,true)).english,true);
   assert.equal(resolveRoute(projectPath(record)).english,false);
   assert.equal(resolveRoute(projectPath(nextRecord(record),true)).english,true);
   assert.equal(resolveRoute(projectPath(record,true)).record,record);
   assert.equal(heading.dataset.folio,String(i+1).padStart(2,'0'));
   assert.deepEqual(heading.children,[record.title]);
   assert.deepEqual(body.children.map(n=>n.children[0]),record.paragraphs);
   assert.deepEqual([record.paragraphs.length,record.paragraphs.join('').length],counts[i]);
   assert.equal(nextRecord(record),texts[(i+1)%texts.length]);
 }
 assert.equal(texts[2].paragraphs[8],'一串标语。');
 assert.equal(recordsFor(2).length,0);
 assert.equal(resolveRoute('#research/spectacle').path,'#design/spectacle');
 assert.equal(resolveRoute('#writing/preface').path,'#writing/index');
 for(const r of archive){
   assert.equal(resolveRoute(projectPath(r)).record,r);
   const group=recordsFor(r.selected);
   assert.equal(nextRecord(r),group[(group.indexOf(r)+1)%group.length]);
 }
 for(const group of [0,1,2,3]){
   let opened;
   renderIndex(group,record=>{opened=record});
   const root=listing.children[0];
   const nodes=group===3?root.children.flatMap(node=>node.children):root.children;
   const links=nodes.filter(node=>node.dataset.id);
   const expected=group===3?[0,1,2].flatMap(i=>recordsFor(i)):recordsFor(group);
   if(group===2||group===3){
     const bib=nodes.find(n=>n.className==='bibliography');
     const papers=bib.children.filter(n=>n.className==='paper');
     assert.equal(papers.length,4);
     assert(papers.every(row=>row.children.length===2));
     assert.deepEqual(papers.map(n=>n.children[0].children[0]),['2026','2025','2024','2022']);
     assert.equal(bib.children.length,group===2?5:4);
     assert.equal(new Set(papers.map(n=>n.children[1].children[0].href)).size,4);
   }
   assert.deepEqual(links.map(link=>link.href),expected.map(r=>projectPath(r)));
   links.forEach((link,i)=>{
     link.onclick({preventDefault(){}});
     assert.equal(opened,expected[i]);
     assert.equal(link.className.includes('reading-row'),opened.selected!==1);
     if(opened.selected===0){
       assert.equal(link.children.length,group===3?1:2);
       assert.deepEqual(link.children[0].children,[opened.title]);
     }
     if(opened.selected===1)assert.deepEqual(link.children.map(n=>n.className),['frame','caption']);
   });
 }
 console.log('PASS: 5 bilingual manuscripts, 45 paragraph pairs, 4 publications, archive and category layouts.');
}

{
 const html=fs.readFileSync('index.html','utf8');
 const style=fs.readFileSync('styles/tokens.css','utf8');
 assert.doesNotMatch(html,/UW profile|student-profiles/);
 assert.doesNotMatch(html,/<dialog[^>]*(profile|info)|aria-haspopup="dialog"/);
 assert.match(html,/<dialog id="loupe"/);
 const {photos,cv,resume}=await import('../photography.js');
 assert.equal(photos.length,19);
 assert.equal(new Set(photos.map(r=>r.src)).size,19);
 for(const item of photos)assert(/^https:\/\/images\.unsplash\.com\/photo-/.test(item.src)&&item.link.startsWith('https://unsplash.com/photos/'));
 assert.deepEqual([cv.length,resume.length],[4,2]);
 for(const item of [...cv,...resume])assert.equal(fs.readFileSync(item.src).toString('ascii',1,4),'PNG');
 const {pageProgress,editionRows}=await import('../reader.js');
 const {DYNAMIC_ASSETS}=await import('../runtime-assets.js');
 for(const items of [photos,cv,resume]){
   const rows=editionRows(items,items===photos);
   assert.deepEqual(rows.flat(),items.map((_,i)=>i));
   if(items===photos)assert.deepEqual(rows.filter(row=>row.length>1),[[1,2],[3,4],[14,15]]);
   else assert(rows.every(row=>row.length===1));
 }
 assert.match(html,/class="media-flow"/);
 assert.doesNotMatch(html,/edition-bar|· PDF/);
 for(const [pos,h,expected] of [[0,400,1],[0,1200,0],[-10,1200,0],[400,1200,.5],[900,1200,1]]){
   assert.equal(pageProgress(pos,h,400),expected);
 }
 assert.match(html,/<template id="profile-page">[\s\S]*<p>PhD Student,[^<]+Washington<\/p>/);
 assert.match(html,/class="degrees">\s*<p>PhD Student,[^<]+Washington<\/p>\s*<p>M\.S\.[^<]+<\/p>\s*<p>B\.Arch\./);
 assert.equal((html.match(/data-profile href="#info"/g)||[]).length,2);
 assert.deepEqual(resolveRoute('#info'),{state:'index',selected:INFO,path:'#info'});
 assert.equal(indexPath(INFO),'#info');
 assert.deepEqual(recordsFor(INFO),[]);
 assert(!recordsFor(3).some(item=>item.selected===INFO));
 for(const name of ['CV','Resume']){
   const file='documents/Yuanlong-Zhu-'+name+'.pdf';
   assert(!html.includes('href="'+file+'"'));
   assert(DYNAMIC_ASSETS.includes(file));
   assert.equal(fs.readFileSync(file).toString('ascii',0,5),'%PDF-');
 }
 assert.match(style,/caveat.woff/);
 assert.doesNotMatch(html,/read-percent/);
 assert.match(html,/id="read-range" hidden/);
 assert.match(html,/linkedin\.com\/in\/yuanlongzhu/);
 for(const id of ['back','home','top','work','next'])
   assert.match(html,new RegExp('id="dock-'+id+'" aria-label="[^"]+"[^>]*><svg '));
 assert.match(html,/University of Washington/);
 assert.doesNotMatch(style,/sans-serif/);
 for(const name of ['newsreader','newsreader-italic','song-sc']){
   assert(style.includes(name+'.woff2'));
   assert.equal(fs.readFileSync('assets/type/'+name+'.woff2').toString('ascii',0,4),'wOF2');
 }
 console.log('PASS: local serif fonts, profile, credentials and accessible icon buttons.');
}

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
panel.scrollTop=678;
const second=history.state;
rememberView();
pushView({origin:'index'},indexPath(INFO));
const profile=history.state;
detail=false;
restoreView();
assert.equal(panel.scrollTop,0);
panel.scrollTop=93;
for(const [target,y] of [[second,678],[profile,93],[first,1250],[listing,342],[first,1250]]){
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
for(const [width,height] of [[654,480],[325,267],[400,566],[315,250],[242,132],[86,158]]){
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
