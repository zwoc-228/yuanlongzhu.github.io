import {PROJECT_RECORDS,IMAGE_SIZES} from './content-data.js';
let detailExitTimer = 0;
let detailEnterTimer = 0;
let categoryEnterTimer = 0;
let detailOpener = null;

export function applyViewState({ state, selected, names, cats, statements = [], filter, onFilter }) {
  document.body.className = state;

  const homeLabels = document.querySelector('#home-labels');
  const footer = document.querySelector('footer');
  const category = document.querySelector('#category');
  const number = document.querySelector('#number');
  const title = document.querySelector('#category-title');
  const filters = document.querySelector('#filters');
  const statement = document.querySelector('#category-statement');
  const detail = document.querySelector('#detail-card');

  if (homeLabels) homeLabels.inert = state !== 'home';
  if (footer) footer.inert = state !== 'home';

  if (category) {
    clearTimeout(categoryEnterTimer);
    if (state === 'home') {
      category.hidden = true;
      category.dataset.phase = 'idle';
    } else {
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
  if (title) title.textContent = names[selected];
  if (statement) statement.textContent = statements[selected] || '';

  const roleMap = [2, 0, 1];
  document.querySelectorAll('.profession [data-role-index]').forEach((node) => {
    node.classList.toggle('active', state !== 'home' && Number(node.dataset.roleIndex) === roleMap[selected]);
  });

  if (!filters) return;
  filters.replaceChildren();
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
  wrap.dataset.section=['writing','architecture','research'][selected];
  wrap.dataset.phase = 'enter';

  el.scrollTop=0;
  document.querySelector('#category').scrollTop=0;
  const stage=document.createElement('button');
  stage.type='button';stage.className='stage';
  const list=document.createElement('div');list.className='directory';
  const rows=[];
  let active=-1;
  function select(index){
    if(index===active)return;
    active=index;
    rows.forEach(({button,img},n)=>{
      button.classList.toggle('current',n===index);
      img.classList.toggle('current',n===index);
    });
    stage.setAttribute('aria-label','Open '+rows[index].record.title);
  }
  PROJECT_RECORDS[selected].forEach((record,i)=>{
    if(filter!=='All'&&filter!==record.type)return;
    const button=document.createElement('button');
    button.type='button';button.className='entry';
    const img=document.createElement('img');
    const src=selected===2?record.gallery[[2,1,5][i]].image:record.hero;
    img.src=src;img.alt='';img.decoding='async';
    const thumb=img.cloneNode();thumb.className='thumb';
    const title=document.createElement('span');title.textContent=record.title;
    button.append(thumb,title);
    const n=rows.length;
    rows.push({record,button,img});
    button.onpointerenter=e=>{if(e.pointerType==='mouse')select(n)};
    button.onfocus=()=>select(n);
    button.onclick=()=>{select(n);detailOpener=button;onOpen({...record,selected,index:i});};
    stage.append(img);list.append(button);
  });
  stage.onclick=()=>rows[active].button.click();
  select(0);
  wrap.append(list,stage);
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
  card.scrollTop=0;
  card.inert = false;
  card.dataset.phase = 'enter';
  card.hidden = false;
  document.body.classList.add('detail-open');
  const lead=selected===2?gallery[[2,1,5][record.index]].image:record.cover;
  img.src=lead;
  document.querySelector('#detail-link').href=lead;
  img.alt = `${title} — project preview`;
  heading.textContent = title;
  kicker.textContent = [location,year].filter(Boolean).join(' · ');
  card.querySelector('.project-credits').open=false;
  categoryNode.textContent = [credit,instructors&&'Instructor: '+instructors].filter(Boolean).join(' · ');
  yearNode.textContent = source;
  text.textContent=summary; text.hidden=!summary;
  const plates=document.querySelector('#project-plates');plates.replaceChildren();
  for(const item of gallery){
    if(item.image===lead)continue;
    const figure=document.createElement('figure');const image=document.createElement('img');image.src=item.image;const size=IMAGE_SIZES[item.image];if(size){image.width=size[0];image.height=size[1];}image.alt=item.caption;image.loading='lazy';image.decoding='async';const zoom=document.createElement('a');zoom.href=item.image;zoom.target='_blank';zoom.rel='noopener';zoom.setAttribute('aria-label','Open full-resolution image: '+item.caption);zoom.append(image);figure.append(zoom);plates.append(figure);}
  img.alt=title+' — original portfolio rendering';

  detailEnterTimer = setTimeout(() => { if (!card.hidden) {card.dataset.phase = 'ready';document.querySelector('#detail-close')?.focus({preventScroll:true});} }, 16);
}

export function hideProjectDetail() {
  const card = document.querySelector('#detail-card');
  if (!card || card.hidden) return;
  clearTimeout(detailEnterTimer);
  clearTimeout(detailExitTimer);
  card.inert = true;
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
  heading.textContent = title;
  const paragraph = document.createElement('p');
  paragraph.textContent = text;
  if(title==='Contact'){
    const link=document.createElement('a');link.href='https://'+text;link.textContent='LinkedIn ↗';link.target='_blank';link.rel='noopener';paragraph.replaceChildren(link);
  }
  body.append(heading, paragraph);
  dialog.showModal();
}
