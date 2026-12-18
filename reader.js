import {photos,cv,resume} from './photography.js';

const $=s=>document.querySelector(s);
const count=(position,total)=>[position+1,total].map(n=>String(n).padStart(2,'0')).join(' / ');
const wrap=(i,n)=>(i+n)%n;
const motion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
function swipe(element,step){
  let start;
  element.addEventListener('touchstart',e=>{start=e.touches.length===1?e.touches[0]:null},{passive:true});
  element.addEventListener('touchend',e=>{
    if(!start||e.touches.length)return;
    const end=e.changedTouches[0],dx=start.pageX-end.pageX,dy=start.pageY-end.pageY;
    start=null;
    if(Math.abs(dx)>45&&Math.abs(dx)>2*Math.abs(dy))step(Math.sign(dx));
  },{passive:true});
}

function preview(container,item,large=false){
  const img=new Image(item.width,item.height);
  img.alt=item.alt;
  img.draggable=false;
  img.decoding='async';
  const src=large&&item.large||item.src;
  img.onload=()=>{
    if(motion())img.animate([{opacity:.25},{opacity:1}],{duration:180,easing:'ease-out'});
  };
  img.onerror=()=>{
    // Keep the source available if the photo CDN is unreachable.
    if(img.src===item.large){img.src=item.src;return}
    if(!img.isConnected)return;
    const retry=document.createElement('span');
    retry.className='retry';
    retry.textContent='Retry';
    retry.onclick=e=>{e.stopPropagation();preview(container,item,large)};
    container.replaceChildren(retry);
  };
  container.replaceChildren(img);
  img.src=src;
}

let fullScreen;
export function setupViewer(){
  const dialog=$('#loupe'),view=dialog.querySelector('.viewport');
  const zoom=dialog.querySelector('.magnify'),position=dialog.querySelector('.position');
  let items=[],current=0,zoomed=false,sync=null;
  function dimensions(){
    const img=view.querySelector('img');
    if(!img)return;
    const {width,height}=items[current];
    const ratio=width/height;
    const fitted=Math.min(view.clientWidth,view.clientHeight*ratio);
    const size=zoomed?Math.max(fitted*2,Math.min(width,fitted*3.25)):fitted;
    img.style.width=size+'px';
    img.style.height=size/ratio+'px';
  }
  function enlarge(enabled,point){
    const img=view.querySelector('img');
    const box=img?.getBoundingClientRect();
    const u=box&&point?(point.clientX-box.left)/box.width:.5;
    const v=box&&point?(point.clientY-box.top)/box.height:.5;
    zoomed=enabled;
    view.classList.toggle('zoomed',enabled);
    zoom.setAttribute('aria-pressed',String(enabled));
    zoom.setAttribute('aria-label',enabled?'Fit image':'Zoom in');
    dimensions();
    view.scrollLeft=view.scrollWidth*u-view.clientWidth/2;
    view.scrollTop=view.scrollHeight*v-view.clientHeight/2;
  }
  function show(i){
    current=wrap(i,items.length);
    preview(view,items[current],true);
    position.textContent=count(current,items.length);
    enlarge(false);
    sync?.(current);
  }
  fullScreen=(collection,index,onChange)=>{
    items=collection;
    sync=onChange;
    dialog.showModal();
    show(index);
  };
  for(const el of dialog.querySelectorAll('[data-dir]'))el.onclick=()=>show(current+Number(el.dataset.dir));
  dialog.querySelector('.dismiss').onclick=()=>dialog.close();
  zoom.onclick=()=>enlarge(!zoomed);
  // A click toggles magnification. A drag pans the enlarged drawing without
  // triggering a second zoom on release. Touch uses native inertial scrolling.
  let drag=null,moved=false;
  view.addEventListener('pointerdown',e=>{
    moved=false;
    if(!zoomed||e.pointerType!=='mouse'||e.button||e.target.tagName!=='IMG')return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:view.scrollLeft,top:view.scrollTop};
    e.target.setPointerCapture(e.pointerId);
  });
  view.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    const dx=drag.x-e.clientX,dy=drag.y-e.clientY;
    if(!moved&&Math.hypot(dx,dy)<4)return;
    moved=true;
    view.scrollLeft=drag.left+dx;
    view.scrollTop=drag.top+dy;
  });
  view.addEventListener('lostpointercapture',()=>{drag=null});
  view.addEventListener('click',e=>{
    if(moved){moved=false;return}
    if(e.target.tagName==='IMG')enlarge(!zoomed,e);
    else if(e.target===view)dialog.close();
  });
  swipe(view,step=>{if(!zoomed)show(current+step)});
  dialog.addEventListener('keydown',e=>{
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();
      show(current+(e.key==='ArrowRight'?1:-1));
    }else if(e.key==='+'||e.key==='-'||e.key==='0'){
      e.preventDefault();
      enlarge(e.key==='+');
    }
  });
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    sync=null;
    items=[];
    view.replaceChildren();
  });
  new ResizeObserver(()=>{if(dialog.open)dimensions()}).observe(view);
  // Delegate to the current project only. The outgoing page can still be
  // visible for part of an animated turn.
  $('#project-plates').addEventListener('click',e=>{
    const button=e.target.closest('.plate-open');
    if(!button)return;
    const buttons=[...$('#project-plates').querySelectorAll('.plate-open')];
    const collection=buttons.map(n=>{
      const img=n.querySelector('img');
      return {src:n.dataset.src,width:+n.dataset.width,height:+n.dataset.height,alt:img?.alt||n.ariaLabel};
    });
    fullScreen(collection,buttons.indexOf(button),null);
  });
}

export function mountEditions(root){
  const tabs=[...root.querySelectorAll('.edition-tabs button')];
  const sources=[...root.querySelectorAll('.sources a')];
  const proof=root.querySelector('.proof');
  const position=root.querySelector('.position');
  const groups=[photos,cv,resume];
  const indexes=[0,0,0];
  let group=0;
  function choose(g,i){
    const list=groups[g];
    const index=wrap(i,list.length);
    const item=list[index];
    indexes[g]=index;
    group=g;
    tabs.forEach((t,j)=>{
      t.setAttribute('aria-pressed',String(g===j));
      sources[j].hidden=j!==g;
    });
    proof.classList.toggle('document',g!==0);
    proof.setAttribute('aria-label','Enlarge · '+item.alt);
    if(!g)sources[0].href=item.link;
    position.textContent=count(index,list.length);
    preview(proof,item);
  }
  const move=d=>choose(group,indexes[group]+d);
  tabs.forEach((t,j)=>t.onclick=()=>choose(j,indexes[j]));
  root.querySelectorAll('[data-dir]').forEach(b=>b.onclick=()=>move(Number(b.dataset.dir)));
  proof.onclick=()=>fullScreen(groups[group],indexes[group],i=>{
    if(i!==indexes[group])choose(group,i);
  });
  root.addEventListener('keydown',e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();
      move(e.key==='ArrowLeft'?-1:1);
    }
  });
  swipe(proof,move);
  choose(0,0);
}

export function pageProgress(top,height,viewport){
  const span=height-viewport;
  if(span<=1||top>=span-.5)return 1;
  return Math.max(0,top/span);
}

export function bindProgress(){
  const meter=$('#read-range'),label=$('#read-percent');
  const panels=[$('#category'),$('#detail-card')];
  let active;
  function update(){
    if(!active||active.hidden)return;
    const progress=pageProgress(active.scrollTop,active.scrollHeight,active.clientHeight);
    const percent=(progress<1?Math.floor(progress*100):100)+'%';
    const value=Math.round(progress*1000);
    if(Number(meter.value)!==value)meter.value=value;
    if(label.textContent!==percent)label.textContent=percent;
    meter.style.setProperty('--fill',value/10+'%');
    meter.setAttribute('aria-valuetext',percent);
    meter.disabled=active.scrollHeight-active.clientHeight<=1;
  }
  meter.addEventListener('input',()=>{
    if(active)active.scrollTop=(active.scrollHeight-active.clientHeight)*Number(meter.value)/1000;
  });
  meter.addEventListener('keydown',e=>{
    const dir={ArrowLeft:-1,ArrowRight:1,ArrowUp:1,ArrowDown:-1}[e.key];
    if(!dir||!active)return;
    e.preventDefault();
    active.scrollTop+=dir*Math.max(1,(active.scrollHeight-active.clientHeight)/100);
  });
  const observer=new ResizeObserver(update);
  for(const panel of panels){
    panel.addEventListener('scroll',()=>{if(panel===active)update()},{passive:true});
    observer.observe(panel);
    observer.observe(panel.lastElementChild);
  }
  document.fonts.ready.then(update);
  return route=>{
    active=route.state==='home'?null:panels[route.record?1:0];
    update();
  };
}
