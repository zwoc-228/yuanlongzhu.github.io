import {PROJECT_RECORDS,IMAGE_SIZES} from './content-data.js';
let detailExitTimer = 0;
let detailEnterTimer = 0;
let categoryEnterTimer = 0;
let detailOpener = null;

export function applyViewState({ state, selected, names, cats, statements = [], filter, onFilter, onPreviewOpen }) {
  document.body.classList.remove('home','preview','index');
  document.body.classList.add(state);

  const brand=document.querySelector('#brand');
  brand.hidden=state==='home';
  document.querySelector('#section-back').hidden=state==='home';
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
    clearTimeout(detailExitTimer);
    clearTimeout(detailEnterTimer);
    detail.hidden = true;
    detail.inert = true;
    detail.dataset.phase = 'idle';
    document.body.classList.remove('detail-open');
  }

  if (number) number.textContent = `0${selected + 1}`;
  if (title) title.textContent = names[selected]||'Work';
  if (statement) statement.textContent = statements[selected] || '';

  document.querySelectorAll('#sections button').forEach((b,i)=>b.setAttribute('aria-pressed',String(+b.dataset.section===selected)));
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
      meta.textContent=[record.location,record.year].filter(Boolean).join(' · ');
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
  const groups=selected===3?[1,0,2]:[selected];
  for(const group of groups)PROJECT_RECORDS[group].forEach((record,i)=>{
    if(filter!=='All'&&filter!==record.type)return;
    const button=document.createElement('button');
    button.type='button';button.className='work';
    const image=document.createElement('img');
    image.src=record.cover;
    image.alt='';image.decoding='async';image.loading=i<2?'eager':'lazy';
    const label=document.createElement('span');label.textContent=record.title;
    const meta=document.createElement('small');
    meta.textContent=[['Writing','Architecture','Research'][group],record.location,record.year].filter(Boolean).join(' · ');
    button.append(image,label,meta);
    button.onclick=()=>{detailOpener=button;onOpen({...record,selected:group,index:i});};
    wrap.append(button);
  });
  el.append(wrap);
  setTimeout(() => { if (wrap.isConnected) wrap.dataset.phase = 'ready'; }, 16);
}

export function showProjectDetail(record) {
  const {title,hero:image,type:category,year,selected=0,summary,subtitle,source,gallery=[],credit,instructors,location}=record;
  const card = document.querySelector('#detail-card');
  const img = document.querySelector('#detail-image');
  const heading = document.querySelector('#detail-title');
  const text = document.querySelector('#detail-text');
  const kicker = document.querySelector('#detail-kicker');
  const categoryNode = document.querySelector('#detail-category');
  const yearNode = document.querySelector('#detail-year');
  if (!card || !img || !heading || !text || !kicker || !categoryNode || !yearNode) return;

  clearTimeout(detailExitTimer);
  clearTimeout(detailEnterTimer);
  card.dataset.section=['writing','architecture','research'][selected];
  document.querySelector('#category').inert=true;
  document.querySelector('#scene').inert=true;
  card.inert = false;
  card.dataset.phase = 'enter';
  card.hidden = false;
  card.scrollTop=0;
  document.body.classList.add('detail-open');
  const lead=selected===1?record.hero:record.cover;
  const size=IMAGE_SIZES[lead];
  if(size)[img.width,img.height]=size;
  img.src=lead;
  document.querySelector('#detail-link').href=lead;
  img.alt = `${title} — project preview`;
  document.title=title+' — Yuanlong Zhu';
  heading.textContent = title;
  const phrase=document.createElement('span');
  phrase.textContent=record.subtitle.charAt(0).toUpperCase()+record.subtitle.slice(1);
  heading.append(phrase);
  const next=document.querySelector('#next-work');
  const group=PROJECT_RECORDS[selected],index=(record.index+1)%group.length;
  next.textContent=group[index].title+' →';
  next.setAttribute('aria-label','Next project: '+group[index].title);
  next.onclick=()=>openCase({...group[index],selected,index});
  kicker.textContent = [location,year].filter(Boolean).join(' · ');
  card.querySelector('.project-credits').open=false;
  categoryNode.textContent = [credit,instructors&&'Instructor: '+instructors].filter(Boolean).join(' · ');
  yearNode.textContent = source;
  text.replaceChildren(...summary.split('\n\n').map(copy=>{
    const p=document.createElement('p');
    p.textContent=copy;
    return p;
  }));
  const plates=document.querySelector('#project-plates');plates.replaceChildren();
  const sequence=gallery;
  for(const item of sequence){
    if(item.image===lead)continue;
    const figure=document.createElement('figure');const image=document.createElement('img');image.src=item.image;const size=IMAGE_SIZES[item.image];if(size){image.width=size[0];image.height=size[1];}if(size&&size[1]>size[0])figure.className='portrait';image.alt=item.caption;image.loading='lazy';image.decoding='async';const zoom=document.createElement('a');zoom.href=item.image;zoom.target='_blank';zoom.rel='noopener';zoom.setAttribute('aria-label','Open full-resolution image: '+item.caption);zoom.append(image);figure.append(zoom);plates.append(figure);}
  img.alt=title;

  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
    for(const [node,delay] of [[heading,65],[img,130]]){
      node.getAnimations().forEach(a=>a.cancel());
      node.animate([{opacity:0},{opacity:1}],
        {duration:280,delay,fill:'backwards',easing:'cubic-bezier(.2,.75,.2,1)'});
    }
  }
  detailEnterTimer = setTimeout(() => { if (!card.hidden) {card.dataset.phase = 'ready';document.querySelector('#detail-close')?.focus({preventScroll:true});} }, 16);
}

export function hideProjectDetail() {
  const card = document.querySelector('#detail-card');
  if (!card || card.hidden) return;
  clearTimeout(detailEnterTimer);
  clearTimeout(detailExitTimer);
  document.querySelector('#category').inert=false;
  document.querySelector('#scene').inert=false;
  card.inert = true;
  document.title=document.querySelector('#category-title').textContent+' — Yuanlong Zhu';
  card.dataset.phase = 'exit';
  document.body.classList.remove('detail-open');
  detailOpener?.focus({preventScroll:true});
  detailExitTimer = setTimeout(() => { card.hidden = true; card.dataset.phase = 'idle'; }, 170);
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
    const link=document.createElement('a');link.href='https://'+text;link.textContent='LinkedIn ↗';link.target='_blank';link.rel='noopener';paragraph.replaceChildren(link);
  }
  body.append(heading, paragraph);
  if(title!=='Contact'){
    const a=document.createElement('a');a.href='https://linkedin.com/in/yuanlongzhu';a.target='_blank';a.rel='noopener';a.textContent='LinkedIn ↗';body.append(a);
  }
  dialog.showModal();
}

export function openCase(record){
  const part=['writing','architecture','research'][record.selected];
  const method=document.body.classList.contains('detail-open')?'replaceState':'pushState';
  const returnMode=history.state?.caseId?history.state.returnMode:(document.body.classList.contains('preview')?'preview':'index');
  const origin=method==='replaceState'?history.state?.returnMode:location.hash==='#work'?'work':returnMode;
  history[method]({caseId:record.id,returnMode:origin},'', '#'+part+'/'+record.id);
  showProjectDetail(record);
}
