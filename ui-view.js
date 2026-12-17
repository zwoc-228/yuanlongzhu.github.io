import {PROJECT_RECORDS,IMAGE_SIZES} from './content-data.js';
let detailExitTimer = 0;
let detailEnterTimer = 0;
let categoryEnterTimer = 0;
let detailOpener = null;

export function applyViewState({ state, selected, names, cats, statements = [], filter, onFilter, onPreviewOpen }) {
  document.body.classList.remove('home','preview','index');
  document.body.classList.add(state);

  highlightModel(selected);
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
  const groups=selected===3?[1,2,0]:[selected];
  for(const group of groups)PROJECT_RECORDS[group].forEach((record,i)=>{
    if(filter!=='All'&&filter!==record.type)return;
    const button=document.createElement('button');
    button.type='button';button.className='work';
    const image=document.createElement('img');
    const frame=document.createElement('div');frame.className='frame';
    button.dataset.id=record.id;
    if(record.cover){
      image.src=record.cover;image.style.objectPosition=record.focus;frame.append(image);
    }else{
      frame.classList.add('paper');frame.textContent='“As an architect, instead of falling into an excessive admiration for images, I choose to become a critic of the medium in this media age.”';
    }
    button.style.setProperty('--n',Math.min(4,wrap.childElementCount));
    image.alt='';image.decoding='async';image.loading=i<2?'eager':'lazy';
    const label=document.createElement('span');label.textContent=record.title;
    const meta=document.createElement('small');
    meta.textContent=[['Writing','Architecture','Research'][group],record.location,record.year].filter(Boolean).join(' · ');
    const foot=document.createElement('div');foot.className='caption';
    foot.append(label,meta);button.append(frame,foot);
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
  highlightModel(selected);
  card.dataset.section=['writing','architecture','research'][selected];
  document.querySelector('#category').inert=true;
  document.querySelector('#scene').inert=true;
  card.inert = false;
  card.dataset.phase = 'enter';
  card.hidden = false;
  card.scrollTop=0;
  document.body.classList.add('detail-open');
  const lead=record.cover;
  const size=IMAGE_SIZES[lead];
  if(size)[img.width,img.height]=size;
  img.parentElement.hidden=!lead;
  if(lead)img.src=lead;else img.removeAttribute('src');
  if(lead)img.parentElement.href=lead;else img.parentElement.removeAttribute('href');
  img.alt = `${title} — project preview`;
  document.title=title+' — Yuanlong Zhu';
  heading.textContent = title;
  const phrase=document.createElement('span');
  phrase.textContent=record.subtitle.charAt(0).toUpperCase()+record.subtitle.slice(1);
  heading.append(phrase);
  const next=document.querySelector('#next-work');
  const order=[1,2,0].flatMap(g=>PROJECT_RECORDS[g].map((r,index)=>({...r,selected:g,index})));
  const group=order,index=(order.findIndex(r=>r.id===record.id)+1)%order.length;
  next.textContent=group[index].title;
  next.setAttribute('aria-label','Next project: '+group[index].title);
  next.onclick=()=>{
    if(history.state?.returnMode!=='work'&&group[index].selected!==selected){
      const local=PROJECT_RECORDS[selected];
      if(local.length===1)return document.querySelector('#detail-close').click();
      return openCase({...local[0],selected,index:0});
    }
    openCase(group[index]);
  };
  if(history.state?.returnMode!=='work'&&group[index].selected!==selected){
    const local=PROJECT_RECORDS[selected];
    next.textContent=local.length===1?'Back':local[0].title;
    next.setAttribute('aria-label',next.textContent);
  }
  kicker.textContent = [location||'Yuanlong Zhu',year].filter(Boolean).join(' · ');
  card.querySelector('.project-credits').open=false;
  categoryNode.textContent = [credit,instructors&&'Instructor: '+instructors].filter(Boolean).join(' · ');
  yearNode.textContent = source;
  text.replaceChildren(...summary.split('\n\n').map(copy=>{
    const p=document.createElement('p');
    p.textContent=copy;
    return p;
  }));
  const plates=document.querySelector('#project-plates');plates.replaceChildren();
  for(const chapter of record.chapters){
    const section=document.createElement('section');
    const prose=document.createElement('div');prose.className='prose';
    const h=document.createElement('h3');h.textContent=chapter.title;prose.append(h);
    for(const str of chapter.copy.split('\n\n')){
      const paragraph=document.createElement('p');paragraph.textContent=str;prose.append(paragraph);
    }
    const spread=document.createElement('div');spread.className='spread';
    if(chapter.images.length===1){
      const [w,h]=IMAGE_SIZES[chapter.images[0].image];
      if(h>w*.95)section.className='diptych';
    }
    for(const item of chapter.images){
      const fig=document.createElement('figure'),link=document.createElement('a'),photo=document.createElement('img');
      [photo.width,photo.height]=IMAGE_SIZES[item.image];
      photo.alt=item.caption;photo.loading='lazy';photo.decoding='async';photo.src=item.image;
      link.href=item.image;link.target='_blank';link.rel='noopener';link.append(photo);
      const cap=document.createElement('figcaption');cap.textContent=item.caption;
      fig.append(link,cap);spread.append(fig);
    }
    section.append(prose);if(spread.childElementCount)section.append(spread);plates.append(section);
  }
  card.getAnimations().forEach(a=>a.cancel());
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
    const from=card.dataset.current&&!card.inert&&card.dataset.current!==record.id&&card.dataset.active==='yes'?'inset(0 0 0 100% round 26px)':originMask();
    card.animate([{clipPath:from},{clipPath:fullMask}],{duration:580,easing:'cubic-bezier(.22,.76,.18,1)'});
  }
  card.dataset.current=record.id;card.dataset.active='yes';
  detailEnterTimer = setTimeout(() => { if (!card.hidden) {card.dataset.phase = 'ready';document.querySelector('#detail-close')?.focus({preventScroll:true});} }, 16);
}

const fullMask='inset(0px 0px 0px 0px round 0px)';
function originMask(){
 const rect=detailOpener?.getBoundingClientRect();
 if(!rect||rect.width===0||rect.bottom<=0||rect.top>=innerHeight)return 'inset(100% 3% 0 3% round 32px)';
 return 'inset('+[rect.top,innerWidth-rect.right,innerHeight-rect.bottom,rect.left].map(x=>Math.max(x,0)+'px').join(' ')+' round 26px)';
}
export function hideProjectDetail() {
  const card = document.querySelector('#detail-card');
  if (!card || card.hidden) return;
  clearTimeout(detailEnterTimer);
  clearTimeout(detailExitTimer);
  document.querySelector('#category').inert=false;
  document.querySelector('#scene').inert=false;
  highlightModel(Number(document.querySelector('#sections [aria-pressed=true]')?.dataset.section));
  card.inert = true;
  document.title=document.querySelector('#category-title').textContent+' — Yuanlong Zhu';
  card.dataset.phase = 'exit';
  document.body.classList.remove('detail-open');
  detailOpener?.focus({preventScroll:true});
  card.dataset.active='no';
  card.getAnimations().forEach(a=>a.cancel());
  const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?0:420;
  if(duration)card.animate([{clipPath:fullMask},{clipPath:originMask()}],{duration,easing:'cubic-bezier(.55,0,.25,1)',fill:'forwards'});
  detailExitTimer = setTimeout(() => { card.hidden = true; card.dataset.phase = 'idle'; }, duration);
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
  const method=document.body.classList.contains('detail-open')?'replaceState':'pushState';
  const returnMode=history.state?.caseId?history.state.returnMode:(document.body.classList.contains('preview')?'preview':'index');
  const origin=method==='replaceState'?history.state?.returnMode:location.hash==='#work'?'work':returnMode;
  history[method]({caseId:record.id,returnMode:origin},'', '#'+part+'/'+record.id);
  showProjectDetail(record);
}

function highlightModel(index){
  document.querySelectorAll('[data-dock]').forEach((node,i)=>{
    if(i===index)node.setAttribute('aria-current','true');
    else node.removeAttribute('aria-current');
  });
}
