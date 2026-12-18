import {stories} from './story-data.js';
import {essays} from './essays.js';
function project(id,title,prefix,start,end){
 const pages=Array.from({length:end-start+1},(_,i)=>{
  const key=prefix+(start+i);
  return {key,...stories[key]};
 });
 return {id,title,pages,cover:pages[0].art[0]?.[0]};
}
const writing=[project('preface','Portfolio preface','2',2,2)];
const built=[
 project('information-relays','Information Relays','F',2,10),
 project('resource-paradox','Breaking the Resource Paradox','F',11,20),
 project('reimagine-everydayness','Reimagine Everydayness','F',21,29),
 project('static-travel','Static Travel','2',3,8),
 project('reproduce-tradition','Reproduce Tradition','2',9,15),
 project('the-fusion','The Fusion','2',16,22)
];
const research=[project('spectacle','Famous for 15 minutes','2',23,27)];
const PROJECT_RECORDS=[writing,built,research];
export const names=['Writing','Design','Research'];
export const ORDER=[1,0,2].flatMap(selected=>PROJECT_RECORDS[selected].map((r,index)=>({...r,selected,index})));
ORDER.splice(3,0,...ORDER.splice(6,1));
export const PORTFOLIO_ASSETS=ORDER.flatMap(r=>r.pages.flatMap(p=>p.art.map(a=>a[0])));

// Keep the original portfolio page sequence independent of the manuscripts.
const manuscripts=essays.map((essay,index)=>({...essay,lang:'zh-Hans',selected:0,index:index+1}));
const sections=[
  [...manuscripts,...ORDER.filter(item=>item.selected===0)],
  ORDER.filter(item=>item.selected===1),
  ORDER.filter(item=>item.selected===2)
];
const archive=[...sections[1],...sections[0],...sections[2]];
export function recordsFor(selected){
  return sections[selected]??archive;
}
export function nextRecord(record){
  return archive[(archive.indexOf(record)+1)%archive.length];
}

const oldProjects = new Map([
  ['lagging-dam','information-relays'], ['atmosphere','information-relays'],
  ['echoes-of-history','reimagine-everydayness'], ['edited-narrative','reimagine-everydayness'],
  ['energy','resource-paradox']
]);
export function indexPath(i){
  return i===3 ? '#work' : '#'+names[i].toLowerCase()+'/index';
}
export function projectPath(record){
  return '#'+names[record.selected].toLowerCase()+'/'+record.id;
}

// Legacy URLs are canonicalized in place, keeping the history entry and scroll offset.
export function resolveRoute(hash){
  const [part,id]=hash.slice(1).toLowerCase().split('/');
  const group=part==='architecture'?'design':part;
  const selected=names.findIndex(name=>name.toLowerCase()===group);
  const record=archive.find(r=>r.id===(oldProjects.get(id)??id));
  if(record&&(selected>=0||part==='work')){
    return {state:'index',selected:record.selected,record,path:projectPath(record)};
  }
  if(part==='work')return {state:'index',selected:3,path:'#work'};
  if(selected>=0)return {state:'index',selected,path:indexPath(selected)};
  return {state:'home',selected:1,path:hash?'#home':''};
}
