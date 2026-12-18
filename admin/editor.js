import {saved,fromChanges,changes,projectTitle,paragraphs,draftKey,previewKey} from '../editorial.js';
import {stories} from '../story-data.js';
import {publish} from './github.js';

const $=id=>document.getElementById(id);
const groups=['writing','design','research','info','photography'];
const title=s=>s[0].toUpperCase()+s.slice(1);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const number=n=>String(n+1).padStart(2,'0');
const blank={
  writing:{title:'',english:'',id:'',zh:'',en:''},
  research:{title:'',by:'',date:'',venue:'',details:'',access:'',url:'',doi:''},
  photography:{alt:'',link:'',src:'',large:'',width:'',height:''}
};
const types={n:'Number',t:'Project title',s:'Subtitle',h:'Section heading',m:'Project information',p:'Text',c:'Caption'};
const baselineCopy=()=>structuredClone(fromChanges(baseline));
let baseline=saved,baseDraft=saved,data=baselineCopy();
let group='writing',index=0,page=0,dirty=false,stale=false,hasDraft=false,pending=null,busy=false;
const records=()=>group==='info'?[data.info]:data[group];
const record=()=>records()[index];
const labelOf=item=>group==='info'?item.name:group==='design'?projectTitle(item):group==='photography'?item.alt:item.title;
const node=(tag,text='')=>{
  const n=document.createElement(tag);
  n.textContent=text;
  return n;
};
const message=text=>{$('note').textContent=text};
function state(text){
  $('state').textContent=text;
  $('reset').hidden=$('export').hidden=!(dirty||hasDraft);
  $('publish').disabled=stale;
}
function changed(){
  dirty=true;
  message('');
  state(stale?'Older draft · export before discarding':'Unsaved');
}
function download(){
  const a=node('a');
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  a.href=url;
  a.download='portfolio-draft.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function restore(){
  try{
    const stored=JSON.parse(localStorage.getItem(draftKey));
    if(!stored)return;
    if(!stored.data||!stored.base||groups.some(k=>k==='info'?!stored.data.info:!stored.data[k]?.length))
      throw Error();
    baseDraft=stored.base;
    data=stored.data;
    hasDraft=true;
    stale=!equal(baseline,baseDraft);
    if(groups.includes(stored.group))group=stored.group;
    index=Math.min(records().length-1,Math.max(0,stored.index||0));
  }catch{message('Could not load browser storage. You can still edit and export a copy.')}
}
function save(){
  try{
    localStorage.setItem(draftKey,JSON.stringify({base:baseDraft,data,group,index}));
    hasDraft=true;dirty=false;
    state(stale?'Older draft · saved locally':'Draft saved on this device');
    message('');
  }catch{message('Browser storage is unavailable or full. Export the draft to keep a copy.')}
}
function reset(){
  if(!confirm('Discard all local changes and restore the published copy?'))return;
  try{localStorage.removeItem(draftKey)}catch{message('The stored draft could not be removed.');return}
  dirty=hasDraft=stale=false;
  baseDraft=baseline;
  data=baselineCopy();
  state('Published');
  select(group);
}
function select(key,i=0){
  group=key;index=i;page=0;
  message('');
  render();
  if(matchMedia('(max-width:850px)').matches){
    $('entries').querySelector('[aria-current=true]')?.scrollIntoView({inline:'nearest',block:'nearest'});
  }
}
function renderList(){
  const list=$('entries');
  const offset=list.scrollLeft;
  list.replaceChildren(...records().map((item,i)=>{
    const b=node('button');
    if(group==='photography'||group==='research')b.dataset.short='';
    if(i===index)b.setAttribute('aria-current','true');
    b.append(node('span',number(i)),node('bdi',labelOf(item)||'Untitled'));
    if(group==='writing')b.lastElementChild.lang='zh-Hans';
    b.onclick=()=>select(group,i);
    return b;
  }));
  list.scrollLeft=offset;
}
function field(obj,key,label,opts={}){
  const wrap=node('label',label);
  const input=node(opts.rows?'textarea':'input');
  if(opts.wide)wrap.className='wide';
  if(opts.rows)input.rows=opts.rows;
  if(opts.long)input.className='long';
  if(opts.zh)input.lang='zh-Hans';
  if(opts.type){
    input.type=opts.type;
    input.autocapitalize='none';
    input.spellcheck=false;
  }
  if(opts.type==='number'){input.min=1;input.max=50000}
  input.value=obj[key]??'';
  input.oninput=()=>{
    obj[key]=opts.type==='number'?Number(input.value):input.value;
    changed();
    if(opts.title){
      const text=labelOf(record())||'Untitled';
      $('name').textContent=text;
      $('entries').children[index].lastElementChild.textContent=text;
    }
    opts.update?.();
  };
  wrap.append(input);
  $('fields').append(wrap);
  return input;
}
function writing(r){
  field(r,'title','Title',{title:true,zh:true});
  field(r,'english','English title');
  field(r,'id','URL slug',{wide:true,type:'text'});
  const count=node('p');
  const update=()=>{
    const length=s=>s.trim()?paragraphs(s).length:0;
    count.textContent='Paragraphs  ·  '+length(r.zh)+' Chinese / '+length(r.en)+' English. Separate paragraphs with a blank line.';
  };
  update();
  $('fields').append(count);
  field(r,'zh','Chinese',{rows:12,long:true,zh:true,update});
  field(r,'en','English',{rows:12,long:true,update});
}
function design(r){
  const wrap=node('label','Spread'),select=node('select');
  wrap.className='wide';
  r.pages.forEach((p,i)=>{
    const tag=stories[p.key].copy.findIndex(c=>['h','t'].includes(c[0]));
    const sub=tag>=0?' · '+p.copy[tag].replace(/\s+/g,' ').slice(0,65):'';
    select.add(new Option(number(i)+' / '+r.pages.length+sub,i));
  });
  select.value=page;
  select.onchange=()=>{page=+select.value;renderFields();$('fields').querySelector('select').focus({preventScroll:true})};
  wrap.append(select);
  $('fields').append(wrap);
  const {key,copy}=r.pages[page];
  if(!copy.length)$('fields').append(node('p','Image spread'));
  copy.forEach((value,i)=>{
    const type=stories[key].copy[i][0];
    const rows=['p','s','c','h','t'].includes(type)||value.includes('\n')?
      Math.min(16,Math.max(2,Math.ceil(value.length/76)+value.split('\n').length)):0;
    field(copy,i,number(i)+' · '+types[type],{wide:true,title:type==='t',rows});
  });
}
function research(r){
  field(r,'title','Title',{wide:true,title:true,rows:2});
  field(r,'by','Authors',{wide:true});
  field(r,'venue','Journal or publisher',{wide:true});
  field(r,'date','Year');
  field(r,'details','Issue and pages');
  field(r,'access','Link label');
  field(r,'doi','DOI (optional)',{type:'text'});
  field(r,'url','Publication URL',{type:'url',wide:true});
}
function info(r){
  field(r,'name','Name',{title:true,wide:true});
  field(r,'role','Role and affiliation',{wide:true});
  field(r,'bio','Biography',{wide:true,rows:8});
  field(r,'degrees','Education (one entry per line)',{rows:3,wide:true});
  field(r,'linkedin','LinkedIn URL',{wide:true,type:'url'});
}
function photography(r){
  const img=node('img');
  img.referrerPolicy='no-referrer';
  img.alt=r.alt;
  img.onerror=()=>{img.hidden=true};
  function show(){
    img.hidden=true;
    try{
      const url=new URL(r.src);
      if(url.origin!=='https://images.unsplash.com')return;
      img.src=url.href;
      img.hidden=false;
    }catch{}
  }
  $('fields').append(img);
  show();
  field(r,'alt','Description',{wide:true,title:true});
  field(r,'link','Unsplash page',{wide:true,type:'url'});
  const src=field(r,'src','Image URL',{wide:true,type:'url',update:()=>{r.large='';large.value=''}});
  src.onchange=show;
  const large=field(r,'large','Large image URL (optional)',{wide:true,type:'url'});
  field(r,'width','Original width',{type:'number'});
  field(r,'height','Original height',{type:'number'});
}
function renderFields(){
  $('fields').replaceChildren();
  ({writing,design,research,info,photography})[group](record());
}
function render(){
  for(const b of $('groups').children)b.setAttribute('aria-current',String(group===b.dataset.group));
  $('collection').textContent=title(group);
  $('name').textContent=labelOf(record())||'Untitled';
  $('name').lang=group==='writing'?'zh-Hans':'en';
  $('new').hidden=$('remove').hidden=!blank[group];
  $('remove').disabled=records().length<=1;
  $('actions').hidden=group==='info';
  $('up').disabled=!index;
  $('down').disabled=index===records().length-1;
  renderList();
  renderFields();
}
function move(step){
  const items=records();
  const next=index+step;
  if(next<0||next>=items.length)return;
  items.splice(next,0,...items.splice(index,1));
  index=next;
  changed();render();
  $('entries').children[index]?.scrollIntoView({block:'nearest',inline:'nearest'});
}
function preview(){
  const r=record();
  try{
    sessionStorage.setItem(previewKey,JSON.stringify(changes(data)));
  }catch(e){message(e.message);return}
  const route={writing:'writing/'+r.id,design:'design/'+r.id,research:'research/index',info:'info',photography:'info'}[group];
  message('');
  const frame=$('proof').querySelector('iframe');
  frame.dataset.photo=group==='photography'?index:0;
  frame.onload=()=>{
    const doc=frame.contentDocument;
    if(!doc||!$('proof').open)return;
    const part=group==='design'?doc.querySelectorAll('.folio')[page]:
      group==='research'?doc.querySelectorAll('.paper')[index]:null;
    if(part)part.scrollIntoView({block:'start',behavior:'instant'});
  };
  frame.src='../?draft#'+route;
  $('proof').showModal();
}
$('proof').onclose=()=>{
  const frame=$('proof').querySelector('iframe');
  frame.onload=null;
  frame.removeAttribute('src');
  try{sessionStorage.removeItem(previewKey)}catch{}
};
$('close').onclick=()=>$('proof').close();
const box=$('publish-box');
function prepare(){
  if(window.top!==window.self){message('Open the editor directly to publish.');return}
  if(stale){message('This draft is based on an older edition. Export it before restoring the published copy.');return}
  try{pending=changes(data)}catch(e){message(e.message);return}
  const keys=groups.filter(key=>!equal(baseline[key],pending[key]));
  if(!keys.length){message('No changes to publish.');return}
  message('');
  $('summary').textContent=keys.map(title).join(' · ');
  $('token').value=$('error').textContent='';
  box.showModal();
}
box.oncancel=e=>{if(busy)e.preventDefault()};
box.onclose=()=>{$('token').value='';pending=null};
$('cancel').onclick=()=>box.close();
$('confirm').onclick=async()=>{
  if(busy||!pending||stale||window.top!==window.self)return;
  const token=$('token').value.trim();
  $('token').value='';
  $('error').textContent='';
  busy=$('confirm').disabled=$('cancel').disabled=$('token').disabled=true;
  $('confirm').textContent='Publishing…';
  try{
    await publish(token,baseline,pending);
    baseline=baseDraft=structuredClone(pending);
    hasDraft=dirty=false;
    try{localStorage.removeItem(draftKey)}catch{}
    state('Committed · deployment queued');
    box.close();
  }catch(e){
    $('error').textContent=e.message;
  }finally{
    busy=$('confirm').disabled=$('cancel').disabled=$('token').disabled=false;
    $('confirm').textContent='Publish to main';
  }
};
for(const key of groups){
  const b=node('button',title(key));
  b.dataset.group=key;
  b.onclick=()=>select(key);
  $('groups').append(b);
}
$('new').onclick=()=>{
  if(!blank[group])return;
  const list=records();
  list.push({...blank[group]});
  changed();select(group,list.length-1);
  $('fields').querySelector('input,textarea')?.focus();
};
$('up').onclick=()=>move(-1);
$('down').onclick=()=>move(1);
$('remove').onclick=()=>{
  if(!blank[group]||records().length<2||!confirm('Remove this item from the draft?'))return;
  records().splice(index,1);
  changed();select(group,Math.min(index,records().length-1));
};
$('save').onclick=save;
$('export').onclick=download;
$('reset').onclick=reset;
$('preview').onclick=preview;
$('publish').onclick=prepare;
window.addEventListener('beforeunload',e=>{
  if(!dirty&&!busy)return;
  e.preventDefault();
  e.returnValue=true;
});
window.addEventListener('keydown',e=>{
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'&&!box.open){
    e.preventDefault();save();
  }
});
restore();
state(stale?'Older draft · export before discarding':hasDraft?'Local draft':'Published');
render();
