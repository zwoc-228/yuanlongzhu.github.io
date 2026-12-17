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
    frame.append(pageImage(record.pages[0],wrap.childElementCount<2));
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
function pageImage(page,eager){
  const img=new Image(2679,1895);
  img.alt='';
  img.loading=eager?'eager':'lazy';
  img.decoding='async';
  img.onerror=()=>{
    const fallback=document.createElement('div');
    fallback.className='placeholder';
    fallback.textContent='Placeholder';
    img.replaceWith(fallback);
  };
  img.src=page.image;
  return img;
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
  plates.replaceChildren(...record.pages.map((page,i)=>{
    const section=document.createElement('section');
    section.className='folio';
    section.dataset.page=page.key;
    const img=pageImage(page,i<2);
    img.alt=record.title+' · '+(i+1);
    section.append(img);
    if(page.text){
      const copy=document.createElement('details'),toggle=document.createElement('summary'),body=document.createElement('p');
      toggle.textContent='Text';
      body.textContent=page.text.replace(/\u00ad\s*/g,'').replace(/ *\n/g,'\n');
      copy.append(toggle,body);
      section.append(copy);
    }
    return section;
  }));
  card.scrollTo({top:history.state?.y||0,behavior:'instant'});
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
  detailOpener?.focus({preventScroll:true});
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

export function openCase(record){
  const part=['writing','architecture','research'][record.selected];
  const previous=document.body.classList.contains('detail-open');
  if(previous)history.replaceState({...history.state,y:document.querySelector('#detail-card').scrollTop},'');
  const returnMode=previous?'detail':location.hash==='#work'?'work':'index';
  history.pushState({caseId:record.id,returnMode},'', '#'+part+'/'+record.id);
  showProjectDetail(record);
}

function highlightModel(index){
  document.querySelectorAll('[data-dock]').forEach((node,i)=>{
    if(i===index)node.setAttribute('aria-current','true');
    else node.removeAttribute('aria-current');
  });
}
