import {text} from './page-text.js';
function project(id,title,prefix,start,end){
 const pages=Array.from({length:end-start+1},(_,i)=>{
  const key=prefix+(start+i);
  return {key,image:'assets/spreads/'+key+'.webp',text:text[key]??''};
 });
 return {id,title,pages,cover:pages[0].image};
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
export const PROJECT_RECORDS=[writing,built,research],names=['Writing','Architecture','Research'],cats=[[],[],[]],titles=PROJECT_RECORDS.map(g=>g.map(r=>r.title)),subs=[],statements=[];
export const ORDER=[1,0,2].flatMap(selected=>PROJECT_RECORDS[selected].map((r,index)=>({...r,selected,index})));
ORDER.splice(3,0,...ORDER.splice(6,1));
export const PORTFOLIO_ASSETS=ORDER.flatMap(r=>r.pages.map(p=>p.image));
