import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ORDER,PORTFOLIO_ASSETS} from '../content-data.js';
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
