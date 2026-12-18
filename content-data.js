import {builtProjects,manuscripts} from './editorial.js';
// Info has its own address and no entries in the Work catalogue.
export const INFO=4;
export const names=['Writing','Design','Research'];
export const ORDER=builtProjects.map((record,index)=>({...record,selected:1,index}));
export const PORTFOLIO_ASSETS=ORDER.flatMap(r=>r.pages.flatMap(p=>p.art.map(a=>a[0])));

const sections=[manuscripts,ORDER,[]];
const archive=[...sections[1],...sections[0],...sections[2]];
export function recordsFor(selected){
  return selected===INFO?[]:sections[selected]??archive;
}
export function nextRecord(record){
  const group=sections[record.selected];
  return group[(record.index+1)%group.length];
}

const oldProjects = new Map([
  ['lagging-dam','information-relays'], ['atmosphere','information-relays'],
  ['echoes-of-history','reimagine-everydayness'], ['edited-narrative','reimagine-everydayness'],
  ['energy','resource-paradox']
]);
export function indexPath(i){
  if(i===INFO)return '#info';
  return i===3 ? '#work' : '#'+names[i].toLowerCase()+'/index';
}
export function projectPath(record,english=false){
  return '#'+names[record.selected].toLowerCase()+'/'+record.id+(record.translation&&english===true?'/en':'');
}

// Legacy URLs are canonicalized in place, keeping the history entry and scroll offset.
export function resolveRoute(hash){
  const [part,id,lang]=hash.slice(1).toLowerCase().split('/');
  if(part==='info')return {state:'index',selected:INFO,path:indexPath(INFO)};
  const group=part==='architecture'?'design':part;
  const selected=names.findIndex(name=>name.toLowerCase()===group);
  const record=archive.find(r=>r.id===(oldProjects.get(id)??id));
  if(record&&(selected>=0||part==='work')){
    const english=Boolean(record.translation&&lang==='en');
    return {state:'index',selected:record.selected,record,english,path:projectPath(record,english)};
  }
  if(part==='work')return {state:'index',selected:3,path:'#work'};
  if(selected>=0)return {state:'index',selected,path:indexPath(selected)};
  return {state:'home',selected:1,path:hash?'#home':''};
}
