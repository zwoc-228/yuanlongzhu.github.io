import {publications,talk} from './publications.js';
import {ORDER,names,indexPath,projectPath,recordsFor,nextRecord} from './content-data.js';

const $=selector=>document.querySelector(selector);

function year(page){
  return page.copy.find(c=>c[0]==='m')?.[1].match(/\b\d{4}\b/g)?.join('–');
}

function readingRow(link,record,eager){
  const title=element('span','row-title',record.title);
  if(!record.cover){
    if(record.lang)link.lang=record.lang;
    link.append(title);
    return;
  }
  const page=record.pages[0];
  const label=element('div','row-heading',title);
  const date=year(page);
  if(date)label.append(element('small','row-date',date));
  link.append(label,element('div','frame',pageImage(page.art[0],eager)));
}

function external(href,cls,label){
  const a=element('a',cls,label);
  a.href=href;
  a.target='_blank';
  a.rel='noopener noreferrer';
  return a;
}
function bibliography(compact){
  const list=element('section','bibliography');
  for(const item of [...publications,talk]){
    if(!compact && (item===publications[0]||item===talk))
      list.append(element('h2','group-title',item===talk?'Conference presentation':'Publications'));
    const name=item.url?external(item.url,'paper-title',item.title):element('span','paper-title',item.title);
    const text=element('div','citation',name);
    const date=element('span','pub-date',item.date);
    const row=element('article','paper',date,text);
    if(compact){
      if(item===talk)date.append(' · SAH, accepted');
    }else{
      text.append(element('p','authors',item.by),element('p','venue',element('cite','',item.venue),', '+item.details));
      const links=element('div','access',item.url?external(item.url,'',item.access):item.access);
      if(item.doi)links.append(external('https://doi.org/'+item.doi,'','DOI'));
      row.append(links);
    }
    list.append(row);
  }
  return list;
}

export function renderIndex(selected,onOpen){
  const all=selected===3;
  const gallery=element('div',all?'gallery overview':['gallery register writings','gallery','gallery register research'][selected]);
  gallery.dataset.section=(names[selected]||'Work').toLowerCase();
  for(const group of all?[0,1,2]:[selected]){
    const section=all?element('section','collection'):gallery;
    if(all){
      const label=element('a','',names[group]);
      label.href=indexPath(group);
      section.append(element('h2','group-title',label));
      gallery.append(section);
    }
    if(group===2){
      section.append(bibliography(all));
      if(!all)section.append(element('h2','group-title','Project'));
    }
    for(const [i,record] of recordsFor(group).entries()){
      const row=group!==1;
      const link=element('a',row?'work reading-row':'work');
      link.href=projectPath(record);
      link.dataset.id=record.id;
      link.setAttribute('aria-label',record.title);
      if(row){
        readingRow(link,record,i<2);
      }else{
        const first=record.pages[0];
        const frame=element('div','frame',pageImage(first.art[0],i<2));
        const caption=element('div','caption',element('span','',record.title));
        const date=year(first);
        if(date)caption.append(element('small','',date));
        link.append(frame,caption);
      }
      link.onclick=e=>{
        if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button)return;
        e.preventDefault();
        onOpen(record);
      };
      section.append(link);
    }
  }
  $('#index-content').replaceChildren(gallery);
}

function clean(s){
  return s.replace(/\u00ad\s*/g,'').replace(/\s+/g,' ').trim()
    .replace('T h e o il is e x t r a c te d , re f in e d , a n d','The oil is extracted, refined, and')
    .replace('elec tricit y','electricity')
    .replace('o f t h e i r o w n c l i c k s h a s','of their own clicks has');
}
function element(tag,cls,...children){
  const node=document.createElement(tag);
  node.className=cls;
  node.append(...children);
  return node;
}
function pageImage([src,width,height],eager,alt=''){
  const img=new Image(width,height);
  img.alt=alt;
  img.loading=eager?'eager':'lazy';
  img.decoding='async';
  img.onerror=()=>{
    if(!img.isConnected)return;
    if(!img.dataset.retry){
      img.dataset.retry='1';
      img.src=src+'?retry=1';
      return;
    }
    const retry=element('button','placeholder','Placeholder');
    retry.style.aspectRatio=width+'/'+height;
    retry.setAttribute('aria-label','Retry image');
    retry.onclick=()=>{
      retry.replaceWith(img);
      img.src=src+'?retry='+Date.now();
    };
    if(img.closest('button,a'))img.replaceWith(element('span','placeholder','Placeholder'));
    else img.replaceWith(retry);
  };
  img.src=src;
  return img;
}

// The indices refer only to the current source spread.
export function renderSpread(page,index,title){
  const {key,copy,art,labels}=page;
  const section=element('section','folio');
  section.dataset.page=key;
  const block=([type,value])=>{
    const credit=type==='m'&&/^(Instructor|Collaborator)/.test(value);
    const text=credit?value.split('\n').map(clean).join('\n'):clean(value);
    return element(({h:'h2',t:'h1',m:'div',n:'div'})[type]||'p','source-'+type,text);
  };
  const prose=(list)=>element('div','prose',...list.map(block));
  const fig=(i,caption='')=>{
    const f=element('figure','art',pageImage(art[i],index===0,title+' · '+key+' / '+(i+1)));
    if(caption)f.append(element('figcaption','',clean(caption)));
    return f;
  };
  const row=(...items)=>{
    const group=element('div','sequence cols-'+items.length,...items);
    // Use the actual figure ratios to align parallel prints without cropping.
    if(items.length>1&&items[0].className!=='prose'){
      const columns=art.slice(0,items.length).map(([,w,h])=>(w/h).toFixed(5)+'fr');
      group.style.setProperty('--columns',columns.join(' '));
    }
    return group;
  };
  const panel=(i,list,cap='')=>element('div','study',fig(i,cap),prose(list));
  const pair=(a,b)=>element('div','duet',a,b);
  const body=copy.filter(c=>c[0]!=='c');
  const captions=copy.filter(c=>c[0]==='c').flatMap(c=>c[1].split('\n'));
  const add=(...nodes)=>section.append(...nodes);
  if(key==='22'){
    const contents=element('div','contents',block(copy[4]));
    for(let i=5;i<copy.length;i+=2){
      const item=ORDER.find(r=>r.title.toLowerCase()===clean(copy[i][1]).toLowerCase());
      const entry=element(item?'a':'div','entry',block(copy[i]),block(copy[i+1]));
      if(item)entry.href=projectPath(item);
      contents.append(entry);
    }
    add(element('div','essay',prose(copy.slice(0,4)),contents));
  }else if(copy[0]?.[0]==='n'){
    const split=body.findIndex(c=>c[0]==='p'||c[0]==='h');
    const meta=body.slice(0,split<0?body.length:split).filter(c=>c[0]==='m');
    const info=element('header','project-info',
      element('div','project-id',block(body[0]),block(meta[0])),
      ...body.filter(c=>c[0]==='t'||c[0]==='s').map(block),
      element('div','project-facts',
        element('div','',...meta.slice(1,3).map(block)),
        element('div','',...meta.slice(3).map(block))));
    const opening=element('div','opening',fig(0,captions[0]),info);
    add(opening);
    if(key==='23')add(pair(fig(1),prose(body.slice(split))));
    else if(split>=0)add(prose(body.slice(split)));
  }else if(key==='227'){
    const lines=copy[0][1].split('\n');
    add(block(['h',lines.slice(2).join(' ')]),
      row(...[0,1,2].map(i=>panel(i,copy.slice(i*2+1,i*2+3)))),
      pair(prose([['p',lines.slice(0,2).join(' ')]]),fig(3)));
  }else if(key==='F24'){
    add(block(copy[0]),row(panel(0,copy.slice(1,3)),fig(1),panel(2,[copy[5]])),prose(copy.slice(3,5)));
  }else if(art.length===3){
    const separate=key==='215'||key==='F17';
    if(!separate&&body.length)add(prose(body));
    add(row(...art.map((_,i)=>separate?panel(i,[body[i]],captions[i]):fig(i,captions[i]))));
  }else if(key==='F29'){
    const lines=body[1][1].split('\n');
    add(row(panel(0,[body[0]],lines.at(-2)),panel(1,[['p',lines.slice(0,-2).join(' ')]],lines.at(-1))));
  }else if(['F8','F9','F10'].includes(key)){
    add(prose(body),fig(0));
  }else if(key==='211'){
    const diagram=fig(0);
    diagram.append(element('figcaption','caption-pair',...captions.reverse().map(c=>element('span','',clean(c)))));
    add(prose(body),diagram);
  }else if(['24','25','210','212','213','217','226'].includes(key)){
    const cut={'24':5,'25':2,'210':3,'212':5,'213':3,'217':2,'226':5}[key];
    const start=['25','212'].includes(key)?1:0;
    if(start)add(block(body[0]));
    add(row(panel(0,body.slice(start,cut)),panel(1,body.slice(cut))));
  }else if(key==='28'){
    add(row(panel(0,body),fig(1,captions[0])));
  }else if(key==='F28'){
    add(prose(body),element('div','asymmetric',fig(0),fig(1)));
  }else if(art.length===2){
    if(body.length)add(prose(body));
    add(row(fig(0,captions[0]),fig(1,captions[1])));
  }else if(['F3','F5','F12','F22'].includes(key)){
    add(pair(prose(body),fig(0)));
  }else if(['224','225','27'].includes(key)){
    add(block(body[0]));
    const groups=[];
    for(const entry of body.slice(1)){
      if(!groups.length||entry[0]==='h')groups.push([]);
      groups.at(-1).push(entry);
    }
    add(prose(groups.shift()),fig(0));
    if(groups.length)add(row(...groups.map(prose)));
  }else{
    if(body.length)add(prose(body));
    add(fig(0));
  }
  if(labels.length){
    add(element('div','diagram-labels',labels.map(l=>clean(l[1])).join('\n')));
  }
  return section;
}
export function renderManuscript(record){
  const text=element('section','manuscript',element('h1','',record.title),
    ...record.paragraphs.map(paragraph=>element('p','',paragraph)));
  text.lang=record.lang;
  return text;
}

function renderDetail(record,onOpen){
  const plates=$('#project-plates');
  if(record.paragraphs){
    plates.replaceChildren(renderManuscript(record));
  }else{
    const spreads=record.pages.map((page,i)=>renderSpread(page,i,record.title));
    if(!record.cover)spreads.unshift(element('h1','source-t',record.title));
    plates.replaceChildren(...spreads);
  }
  const title=plates.querySelector('h1');
  title.id='detail-title';
  title.tabIndex=-1;
  plates.querySelectorAll('.entry[href]').forEach(link=>{
    const item=ORDER.find(r=>projectPath(r)===link.hash);
    link.onclick=e=>{
      if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button)return;
      e.preventDefault();
      onOpen(item);
    };
  });
  const next=$('#dock-next');
  const following=nextRecord(record);
  const action=record.paragraphs?'Next text':'Next project';
  next.title=action+' · '+following.title;
  next.setAttribute('aria-label',action);
  next.onclick=()=>onOpen(following);
  if(following.cover&&!navigator.connection?.saveData){
    const preload=new Image();
    preload.fetchPriority='low';
    preload.src=following.cover;
  }
}

export function renderView(route,onOpen,{initial,keyboardNav,previous}){
  const {state,selected,record}=route;
  const home=state==='home';
  const category=$('#category'),detail=$('#detail-card');
  document.body.classList.toggle('home',home);
  document.body.classList.toggle('index',!home);
  document.body.classList.toggle('detail-open',!!record);
  $('#home-labels').inert=!home;
  $('#scene').inert=!home;
  document.querySelectorAll('[data-dock]').forEach((button,i)=>{
    if(i===selected&&!home)button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  });
  document.title=home?'Yuanlong Zhu — '+names.join(', '):(record?.title||names[selected]||'Work')+' — Yuanlong Zhu';
  // Retain the active sheet under the moving objects until they reach the desk.
  category.inert=home||!!record;
  detail.inert=home||!record;
  if(home){
    if(keyboardNav&&!initial){
      const index=previous?.selected;
      $(index<3?'[data-category="'+index+'"]':'#menu-toggle')?.focus({preventScroll:true});
    }
    return;
  }
  category.hidden=!!record;
  detail.hidden=!record;
  if(record){
    renderDetail(record,onOpen);
  }else{
    $('#category-title').textContent=names[selected]||'Work';
    $('#project-plates').replaceChildren();
    renderIndex(selected,onOpen);
  }
  restoreView();
  if(!initial){
    if(record)$('#detail-title').focus({preventScroll:true});
    else if(keyboardNav){
      const link=previous?.record&&$('.work[data-id="'+previous.record.id+'"]');
      (link||$('.model-dock [aria-current]')||$('.work'))?.focus({preventScroll:true});
    }
  }
}

export function showInfo(){
  const dialog=$('#info');
  dialog.showModal();
  dialog.scrollTop=0;
}

// Every history entry owns its offset, including repeated visits to the same item.
let entry=null,serial=0,position=0;
const viewKey=()=>globalThis.crypto?.randomUUID?.()??Date.now()+'-'+(++serial);
const offsets=new Map();
function activePanel(){
  return $(document.body.classList.contains('detail-open')?'#detail-card':'#category');
}
export function rememberView(){
  if(!entry||document.body.classList.contains('home'))return;
  const panel=activePanel();
  if(!panel.hidden)offsets.set(entry,panel.scrollTop);
}
export function activateEntry(){
  if(!history.state?.viewId)history.replaceState({...history.state,viewId:viewKey(),position},'');
  entry=history.state.viewId;
  const last=position;
  position=history.state.position??0;
  return position<last;
}
export function pushView(data,url){
  const viewId=viewKey();
  history.pushState({...data,viewId,position:++position},'',url);
  entry=viewId;
}
export function restoreView(){
  const panel=activePanel();
  if(!panel.hidden)panel.scrollTo({top:offsets.get(entry)??history.state?.y??0,behavior:'instant'});
}
