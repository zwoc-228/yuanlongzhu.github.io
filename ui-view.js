import {PROJECT_RECORDS,ORDER} from './content-data.js';
let detailEnterTimer = 0;
let categoryEnterTimer = 0;
let detailOpener = null;

export function applyViewState({ state, selected, names, cats, statements = [], filter, onFilter, onPreviewOpen }) {
  document.body.classList.remove('home','preview','index');
  document.body.classList.add(state);

  highlightModel(selected);
  const brand=document.querySelector('#brand');
  brand.hidden=state==='home';
  const homeLabels = document.querySelector('#home-labels');
  const footer = document.querySelector('footer');
  const category = document.querySelector('#category');
  const number = document.querySelector('#number');
  const title = document.querySelector('#category-title');
  const filters = document.querySelector('#filters');
  const statement = document.querySelector('#category-statement');
  const detail = document.querySelector('#detail-card');

  document.title=state==='home'?'Yuanlong Zhu — Writing, Architecture, Research':(names[selected]||'Work')+' — Yuanlong Zhu';
  if (homeLabels) homeLabels.inert = state !== 'home';
  if (footer) footer.inert = state !== 'home';

  if (category) {
    category.inert=false;
    clearTimeout(categoryEnterTimer);
    if (state === 'home') {
      category.hidden = true;
      category.dataset.phase = 'idle';
    } else {
      category.scrollTop=0;
      category.dataset.phase = 'enter';

      category.hidden = false;
      categoryEnterTimer = setTimeout(() => { if (!category.hidden) category.dataset.phase = 'ready'; }, 16);
    }
  }

  if (detail) {
    clearTimeout(detailEnterTimer);
    detail.hidden = true;
    detail.inert = true;
    detail.dataset.phase = 'idle';
    document.body.classList.remove('detail-open');
  }

  if (number) number.textContent = `0${selected + 1}`;
  if (title) title.textContent = names[selected]||'Work';
  if (statement) statement.textContent = statements[selected] || '';

  category.dataset.group=selected;
  const roleMap = [2, 0, 1];
  document.querySelectorAll('.profession [data-role-index]').forEach((node) => {
    node.classList.toggle('active', state !== 'home' && Number(node.dataset.roleIndex) === roleMap[selected]);
  });

  const works=document.querySelector('#preview-works');
  works.replaceChildren();
  if(state==='preview'){
    PROJECT_RECORDS[selected].forEach((record,index)=>{
      const link=document.createElement('a');
      link.href='#'+names[selected].toLowerCase()+'/'+record.id;
      const meta=document.createElement('small');
      meta.textContent=record.cover?[record.location,record.year].filter(Boolean).join(' · '):'Portfolio preface';
      const label=document.createElement('span');
      label.textContent=record.title;
      link.append(label,meta);
      link.onclick=e=>{
        if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
        e.preventDefault();
        detailOpener=link;
        onPreviewOpen({...record,selected,index});
      };
      works.append(link);
    });
  }
  if (!filters) return;
  filters.replaceChildren();
  if(selected===3){filters.hidden=true;return}
  filters.hidden=cats[selected].length<2;
  const values = state === 'index' ? ['All', ...cats[selected]] : cats[selected];

  for (const value of values) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = value;
    button.classList.toggle('active', value === filter);
    button.addEventListener('click', () => onFilter(value));
    filters.append(button);
  }
}

export function syncFilterButtons(filter) {
  document.querySelectorAll('#filters button').forEach((button) => {
    button.classList.toggle('active', button.textContent === filter);
  });
}

export function renderIndex({ state, selected, filter, cats, titles, subs, onOpen }) {
  const el = document.querySelector('#index-content');
  if (!el) return;
  el.replaceChildren();
  if (state !== 'index') return;

  const wrap = document.createElement('div');
  wrap.className = 'gallery unified-gallery';
  wrap.dataset.section=['writing','architecture','research','work'][selected];
  wrap.dataset.phase = 'enter';

  el.scrollTop=0;
  document.querySelector('#category').scrollTop=0;
  for(const record of ORDER){
    if(selected!==3&&record.selected!==selected)continue;
    const button=document.createElement('button');
    button.className='work';
    button.dataset.id=record.id;
    const frame=document.createElement('div');
    frame.className='frame';
    if(record.cover)frame.append(pageImage(record.pages[0].art[0],wrap.childElementCount<2));
    else{
      frame.className='frame paper';
      frame.textContent=clean(record.pages[0].copy[2][1]).match(/^[^.]+\./)[0];
    }
    const foot=document.createElement('div'),title=document.createElement('span');
    foot.className='caption';
    title.textContent=record.title;
    foot.append(title);
    button.append(frame,foot);
    button.onclick=()=>{detailOpener=button;onOpen(record)};
    wrap.append(button);
  }
  el.append(wrap);
  if(!document.body.classList.contains('is-transitioning'))arrive(wrap);
}

const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
function arrive(node,distance=18){
  node.getAnimations().forEach(a=>a.cancel());
  if(!reducedMotion.matches)node.animate([{transform:'translateY('+distance+'px)'},{transform:'translateY(0)'}],
   {duration:410,easing:'cubic-bezier(.22,1,.36,1)'});
}
function clean(s){
  return s.replace(/\u00ad\s*/g,'').replace(/\s+/g,' ').trim();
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
    if(img.closest('button'))img.replaceWith(element('span','placeholder','Placeholder'));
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
  const block=([type,value])=>element(({h:'h2',t:'h2',m:'div',n:'div'})[type]||'p','source-'+type,clean(value));
  const prose=(list)=>element('div','prose',...list.map(block));
  const fig=(i,caption='')=>{
    const f=element('figure','art',pageImage(art[i],index===0,title+' · '+key+' / '+(i+1)));
    if(caption)f.append(element('figcaption','',clean(caption)));
    return f;
  };
  const row=(...items)=>element('div','sequence cols-'+items.length,...items);
  const panel=(i,list,cap='')=>element('div','study',fig(i,cap),prose(list));
  const pair=(a,b)=>element('div','duet',a,b);
  const body=copy.filter(c=>c[0]!=='c');
  const captions=copy.filter(c=>c[0]==='c').flatMap(c=>c[1].split('\n'));
  const add=(...nodes)=>section.append(...nodes);
  if(key==='22'){
    add(element('div','essay',prose(copy.slice(0,4)),prose(copy.slice(4))));
  }else if(copy[0]?.[0]==='n'){
    const split=body.findIndex(c=>['h','p'].includes(c[0]));
    const info=prose(split<0?body:body.slice(0,split));
    if(key==='23')info.append(fig(1));
    if(split>=0&&key!=='223')info.append(...body.slice(split).map(block));
    add(element('div','opening',fig(0,captions[0]),info));
    if(key==='223')add(prose(body.slice(split)));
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
    add(prose(groups.shift()),fig(0),row(...groups.map(prose)));
  }else{
    if(body.length)add(prose(body));
    add(fig(0));
  }
  if(labels.length){
    add(element('div','diagram-labels',labels.map(l=>clean(l[1])).join('\n')));
  }
  return section;
}
export function showProjectDetail(record){
  const card=document.querySelector('#detail-card'),plates=document.querySelector('#project-plates');
  const heading=document.querySelector('#detail-title');
  const next=document.querySelector('#dock-next');
  const following=ORDER[(ORDER.findIndex(r=>r.id===record.id)+1)%ORDER.length];
  next.title='Next project · '+following.title;
  next.onclick=()=>openCase(following);
  highlightModel(record.selected);
  document.querySelector('#category').inert=true;
  document.querySelector('#scene').inert=true;
  card.inert=false;
  card.hidden=false;
  document.body.classList.add('detail-open');
  heading.textContent=record.title;
  document.title=record.title+' — Yuanlong Zhu';
  plates.replaceChildren(...record.pages.map((page,i)=>renderSpread(page,i,record.title)));
  restoreView();
  heading.focus({preventScroll:true});
  arrive(plates,24);
}

export function hideProjectDetail() {
  const card = document.querySelector('#detail-card');
  if (!card || card.hidden) return;
  clearTimeout(detailEnterTimer);
  document.querySelector('#category').inert=false;
  document.querySelector('#scene').inert=false;
  highlightModel(Number(document.querySelector('#category').dataset.group));
  card.inert = true;
  document.title=document.querySelector('#category-title').textContent+' — Yuanlong Zhu';
  card.dataset.phase = 'exit';
  document.body.classList.remove('detail-open');
  if(detailOpener?.isConnected)detailOpener.focus({preventScroll:true});
  else document.querySelector('.model-dock [aria-current],.work')?.focus({preventScroll:true});
  detailOpener=null;
  document.querySelector('#project-plates').replaceChildren();
  card.hidden=true;
  arrive(document.querySelector('#index-content'),-12);
  card.dataset.phase='idle';
}

export function showInfo(title, text) {
  const dialog = document.querySelector('#info');
  const body = document.querySelector('#info-body');
  if (!dialog || !body) return;

  body.replaceChildren();
  const heading = document.createElement('h2');
  heading.textContent=title;
  const paragraph = document.createElement('p');
  paragraph.textContent = text;
  if(title==='Contact'){
    const link=document.createElement('a');link.href='https://'+text;link.textContent='LinkedIn';link.target='_blank';link.rel='noopener';paragraph.replaceChildren(link);
  }
  body.append(heading, paragraph);
  if(title!=='Contact'){
    const a=document.createElement('a');a.href='https://linkedin.com/in/yuanlongzhu';a.target='_blank';a.rel='noopener';a.textContent='LinkedIn';body.append(a);
  }
  dialog.showModal();
}

// Each history entry owns its scroll offset, including repeated visits to one project.
let entry=0,serial=0;
const viewKey=()=>globalThis.crypto?.randomUUID?.()??Date.now()+'-'+(++serial);
const offsets=new Map();
export function rememberView(){
  const detail=document.body.classList.contains('detail-open');
  const container=document.querySelector(detail?'#detail-card':'#category');
  if(entry&&!container.hidden)offsets.set(entry,container.scrollTop);
}
export function activateEntry(){
  if(!history.state?.viewId)history.replaceState({...history.state,viewId:viewKey()},'');
  entry=history.state.viewId;
}
export function pushView(data,url){
  const viewId=viewKey();
  history.pushState({...data,viewId},'',url);
  entry=viewId;
}
export function restoreView(){
  const detail=document.body.classList.contains('detail-open');
  const container=document.querySelector(detail?'#detail-card':'#category');
  if(!container.hidden)container.scrollTo({top:offsets.get(entry)??history.state?.y??0,behavior:'instant'});
}
export function openCase(record){
  const part=['writing','architecture','research'][record.selected];
  const previous=document.body.classList.contains('detail-open');
  rememberView();
  const returnMode=previous?'detail':location.hash==='#work'?'work':'index';
  pushView({caseId:record.id,returnMode},'#'+part+'/'+record.id);
  showProjectDetail(record);
}

function highlightModel(index){
  document.querySelectorAll('[data-dock]').forEach((node,i)=>{
    if(i===index)node.setAttribute('aria-current','true');
    else node.removeAttribute('aria-current');
  });
}
