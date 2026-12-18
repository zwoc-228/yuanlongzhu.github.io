import {bindArchive,bindProfile} from '../controls.js';
import assert from 'node:assert/strict';
globalThis.window=new EventTarget();
const b=new EventTarget(),classes=new Set();
b.classList={contains:s=>classes.has(s),add:s=>classes.add(s),remove:(...names)=>names.forEach(s=>classes.delete(s))};
b.contains=t=>t===b;
let opened=0;
bindArchive(b,()=>opened++);
const send=(type,props={})=>b.dispatchEvent(Object.assign(new Event(type),props));
send('pointerenter',{pointerType:'mouse'});
assert(classes.has('over'));
send('pointerleave');
assert.equal(classes.size,0);
send('pointerdown',{pointerType:'touch'});
send('click',{detail:1});
assert(classes.has('expanded'));assert.equal(opened,0);
window.dispatchEvent(new Event('pointerdown'));
assert.equal(classes.size,0);
send('click',{detail:1});send('click',{detail:1});
assert.equal(opened,1);assert.equal(classes.size,0);
send('click',{detail:0});assert.equal(opened,2);
send('pointerdown',{pointerType:'mouse'});send('click',{detail:1});
assert.equal(opened,3);
console.log('PASS: mouse hover, touch reveal & second tap, outside dismiss, keyboard enter.');
const desk=new EventTarget(),dock=new EventTarget();
let visits=0;
bindProfile([desk,dock],()=>visits++);
for(const el of [desk,dock]){
 const click=props=>el.dispatchEvent(Object.assign(new Event('click',{cancelable:true}),props));
 const before=visits;
 for(const props of [{metaKey:true},{ctrlKey:true},{altKey:true},{shiftKey:true},{button:1}]){
   assert(click(props),'Leave native link actions intact');
 }
 assert.equal(visits,before);
 assert(!click({detail:0}));
 assert(!click({detail:1,button:0}));
 assert.equal(visits,before+2);
}
console.log('PASS: both pins open Info via keyboard and pointer and preserve modified clicks.');
