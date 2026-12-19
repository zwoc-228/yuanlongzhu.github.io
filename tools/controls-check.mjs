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
send('pointerleave',{pointerType:'mouse'});
assert(classes.has('over'),'Allow time to cross the edge without flicker');
window.dispatchEvent(new Event('pointerdown'));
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

// Advance an isolated clock instead of racing real animation timers.
const {bindNavigation}=await import('../controls.js');
const realTimeout=globalThis.setTimeout,realClear=globalThis.clearTimeout;
const jobs=new Map();
let now=0,next=0;
globalThis.setTimeout=(f,ms)=>{jobs.set(++next,{f,at:now+ms});return next};
globalThis.clearTimeout=id=>jobs.delete(id);
function advance(ms){
 now+=ms;
 for(const [id,task] of jobs)if(task.at<=now){jobs.delete(id);task.f()}
}
try{
 globalThis.window=new EventTarget();
 const mock=()=>{
   const n=new EventTarget(),flags=new Set();
   n.classList={add:k=>flags.add(k),remove:(...ks)=>ks.forEach(k=>flags.delete(k)),
    toggle:(k,yes)=>yes?flags.add(k):flags.delete(k),contains:k=>flags.has(k)};
   n.matches=()=>false;
   n.contains=t=>t===n;
   n.setAttribute=(k,v)=>{n[k]=v};
   n.send=(type,props={})=>n.dispatchEvent(Object.assign(new Event(type),props));
   return n;
 };
 const nav=mock(),home=mock(),button=mock();
 nav.querySelector=selector=>selector==='#unfold'?button:null;
 const visit=bindNavigation(nav,home,()=>{});
 const active=()=>!nav.classList.contains('compact');
 visit({state:'home'});
 assert(home.classList.contains('expanded'));assert(!active());
 advance(3200);
 assert(!home.classList.contains('expanded'));
 visit({state:'index',path:'#work'});assert(active());
 advance(2800);visit({state:'index',path:'#work'});advance(500);assert(active());
 advance(2600);assert(!active());
 nav.send('pointerenter',{pointerType:'mouse'});advance(6000);assert(active());
 nav.send('pointerleave',{pointerType:'mouse'});advance(300);assert(active());
 nav.send('pointerenter',{pointerType:'mouse'});advance(600);assert(active());
 nav.send('pointerleave',{pointerType:'mouse'});advance(800);assert(!active());
 nav.send('pointerenter',{pointerType:'touch'});assert(!active());
 button.send('click',{detail:1});assert(active());
 nav.send('pointerdown',{pointerType:'touch'});advance(4500);assert(active());
 window.dispatchEvent(new Event('pointerup'));advance(3100);assert(!active());
 button.send('click',{detail:1});window.dispatchEvent(new Event('touchmove'));assert(!active());
 visit({state:'index',path:'#work'});window.dispatchEvent(new Event('pointerdown'));assert(!active());
 visit({state:'home'});advance(1600);visit({state:'index',path:'#work'});advance(1600);assert(active());
 advance(1500);assert(!active());assert.equal(jobs.size,0);
 for(const path of ['#writing/index','#design/index','#research/index','#info','#writing/leng-kong-qi','#design/static-travel']){
   visit({state:'index',path:'#work'});
   advance(2700);
   visit({state:'index',path});
   advance(8000);
   assert(active()&&button['aria-expanded']==='true',path);
   nav.send('pointerenter',{pointerType:'mouse'});
   nav.send('pointerleave',{pointerType:'mouse'});
   for(const event of ['touchmove','wheel','pointerdown','blur','pagehide']){
     window.dispatchEvent(new Event(event));advance(4000);assert(active(),path+' '+event);
   }
   window.dispatchEvent(Object.assign(new Event('keydown'),{key:'Escape'}));
   assert(active()&&jobs.size===0);
 }
 visit({state:'index',path:'#work'});advance(3100);assert(!active());
 visit({state:'index',path:'#info'});visit({state:'home'});advance(3100);
 assert(!active()&&!home.classList.contains('expanded'));
 console.log('PASS: section and reading controls remain expanded on idle, scroll, blur and keyboard input.');
 console.log('PASS: capsule entry, rapid page changes, idle, mouse return, touch, drag and scroll.');
}finally{
 globalThis.setTimeout=realTimeout;globalThis.clearTimeout=realClear;
}
