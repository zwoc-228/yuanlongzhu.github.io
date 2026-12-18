import {publications} from './publications.js';
import {photos} from './photography.js';
import {stories} from './story-data.js';
import {translations} from './translations.js';
import {essays} from './essays.js';
function project(id,title,prefix,start,end){
 const pages=Array.from({length:end-start+1},(_,i)=>{
  const key=prefix+(start+i);
  return {key,...stories[key]};
 });
 return {id,title,pages,cover:pages[0].art[0]?.[0]};
}
const built=[
 project('information-relays','Information Relays','F',2,10),
 project('resource-paradox','Breaking the Resource Paradox','F',11,20),
 project('reimagine-everydayness','Reimagine Everydayness','F',21,29),
 project('static-travel','Static Travel','2',3,8),
 project('reproduce-tradition','Reproduce Tradition','2',9,15),
 project('the-fusion','The Fusion','2',16,22),
 project('spectacle','Famous for 15 minutes','2',23,27)];

const profile={
  "name": "Yuanlong Zhu",
  "role": "PhD Student, Built Environment, University of Washington",
  "bio": "My preliminary research focuses on the history of modern architecture in China, particularly the relationships among architecture, media, and ideologies in the early twentieth century. I am especially interested in how nationalism interacted with foreign architectural forms and practices.\n\nI am also interested in studying architectural communities and the career paths of architects, the historical transformation of architectural institutions from a sociological perspective, and the relationship between the development of social housing and public policy.",
  "degrees": "M.S. Advanced Architectural Design, Columbia University (2024)\nB.Arch., Huazhong University of Science and Technology, China (2023)",
  "linkedin": "https://linkedin.com/in/yuanlongzhu"
};
export const defaults={
  writing:essays.map(e=>({id:e.id,title:e.title,english:translations[e.id].title,zh:e.paragraphs.join('\n\n'),en:translations[e.id].paragraphs.join('\n\n')})),
  design:built.map(p=>({id:p.id,pages:p.pages.map(page=>({key:page.key,copy:page.copy.map(c=>c[1])}))})),
  research:publications,
  info:profile,
  photography:photos
};
export const draftKey='portfolio.2026.draft';
export const previewKey='portfolio.2026.preview';
export const paragraphs=value=>value.trim().split(/\n\s*\n/);
export function projectTitle(p){
  const {key,copy}=p.pages[0];
  return copy[stories[key].copy.findIndex(c=>c[0]==='t')].replace(/\s+/g,' ').trim();
}
const allowed=(value,host)=>{
  try{
    const u=new URL(value);
    return u.protocol==='https:'&&!u.username&&!u.password&&(!host||u.hostname===host||u.hostname==='www.'+host);
  }catch{return false}
};
function check(condition,message){
  if(!condition)throw new Error(message);
}
function required(obj,fields,title){
  for(const field of fields)check(typeof obj[field]==='string'&&obj[field].trim(),title+' · '+field+' is required.');
}
export function validate(data){
  for(const group of ['writing','design','photography','research'])
    check(Array.isArray(data[group])&&data[group].length,'Keep at least one item in '+group+'.');
  const ids=new Set(['index','preface','atmosphere','lagging-dam','echoes-of-history','edited-narrative','energy']);
  for(const r of [...data.design,...data.writing]){
    check(typeof r.id==='string'&&/^[a-z0-9]+(-[a-z0-9]+)*$/.test(r.id)&&!ids.has(r.id),'Use a unique URL slug with lowercase letters, numbers and hyphens.');
    ids.add(r.id);
  }
  for(const [i,r] of data.writing.entries()){
    required(r,['title','english','zh','en'],'Writing '+(i+1));
    check(paragraphs(r.zh).length===paragraphs(r.en).length,r.title+' needs the same number of Chinese and English paragraphs.');
  }
  check(data.design.length===defaults.design.length,'Keep all project layouts.');
  for(const r of data.design){
    const project=defaults.design.find(a=>a.id===r.id);
    check(project&&r.pages.length===project.pages.length,'Unknown project or incomplete spreads.');
    for(const [i,page] of r.pages.entries()){
      const original=project.pages[i];
      check(page.key===original.key&&page.copy.length===original.copy.length,'Missing content in '+r.id);
      for(const [n,value] of page.copy.entries()){
        const type=stories[page.key].copy[n][0];
        check(typeof value==='string'&&value.trim(),r.id+' · fill all fields on page '+(i+1)+'.');
        if(type==='c'||page.key==='227'&&n===0||page.key==='F29'&&n===1)
          check(value.split('\n').length===original.copy[n].split('\n').length,r.id+' · preserve caption breaks on page '+(i+1)+'.');
      }
    }
  }
  for(const [i,r] of data.research.entries()){
    required(r,['date','title','by','venue','details','access','url'],'Publication '+(i+1));
    check(allowed(r.url),'Use an HTTPS publication link.');
    check(!r.doi||/^10\.\d{4,9}\/\S+$/.test(r.doi),'Enter the DOI without its website address.');
  }
  required(data.info,['name','role','bio','degrees','linkedin'],'Info');
  check(allowed(data.info.linkedin,'linkedin.com'),'Check the LinkedIn URL.');
  for(const r of data.photography){
    required(r,['src','alt','link'],'Photography');
    check(allowed(r.src,'images.unsplash.com')&&(!r.large||allowed(r.large,'images.unsplash.com'))&&allowed(r.link,'unsplash.com'),'Check the Unsplash image and source links.');
    check([r.width,r.height].every(n=>Number.isInteger(n)&&n>0&&n<=50000),'Enter the original image dimensions.');
  }
  return data;
}
export function changes(data){
  validate(data);
  return Object.fromEntries(Object.keys(defaults).filter(k=>JSON.stringify(data[k])!==JSON.stringify(defaults[k])).map(k=>[k,data[k]]));
}
export function fromChanges(patch){
  check(patch&&typeof patch==='object'&&!Array.isArray(patch)&&Object.keys(patch).every(k=>Object.hasOwn(defaults,k)),'Invalid edition.');
  return validate({...defaults,...patch});
}
export const saved=JSON.parse(globalThis.document?.getElementById?.('edition-data')?.textContent||'{}');
function currentEdition(){
  // The editor can preview a local draft only inside its same-origin frame.
  if(typeof window!=='undefined'&&window.self!==window.top&&location.search==='?draft'){
    try{
      if(window.parent.location.origin===location.origin&&/\/admin\/(?:index\.html)?$/.test(window.parent.location.pathname))
        return fromChanges(JSON.parse(sessionStorage.getItem(previewKey)));
    }catch{}
  }
  return fromChanges(saved);
}
export const site=currentEdition();
export const builtProjects=site.design.map(p=>{
  const pages=p.pages.map(({key,copy})=>({
    key,...stories[key],copy:stories[key].copy.map(([type,,ids],i)=>[type,copy[i],ids])
  }));
  return {id:p.id,title:projectTitle(p),pages,cover:pages[0].art[0][0]};
});
export const manuscripts=site.writing.map((r,index)=>({
  id:r.id,title:r.title,paragraphs:paragraphs(r.zh),lang:'zh-Hans',selected:0,index,
  translation:{title:r.english,paragraphs:paragraphs(r.en)}
}));
