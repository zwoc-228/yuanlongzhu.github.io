// One timer per floating control. A pointer resting over it, keyboard use and
// a scrub in progress always take priority over the idle timeout.
function floating(root,render){
  let timer,over=false,pressed=false,visible=false,pinned=false;
  function draw(value){
    clearTimeout(timer);
    visible=value;
    render(value,over);
  }
  function fold(){
    over=pressed=false;
    if(!pinned)draw(false);
  }
  function idle(ms=3000){
    clearTimeout(timer);
    if(!pinned&&visible&&!over&&!pressed&&!root.querySelector?.(':focus-visible')&&!root.matches?.(':focus-visible'))
      timer=setTimeout(fold,ms);
  }
  function reveal(){
    if(root.inert)return;
    draw(true);
    idle();
  }
  root.addEventListener('pointerenter',e=>{
    if(e.pointerType!=='mouse'||root.inert)return;
    over=true;
    reveal();
  });
  root.addEventListener('pointerleave',e=>{
    if(e.pointerType!=='mouse'&&e.pointerType)return;
    over=false;
    if(visible)idle(650);
  });
  root.addEventListener('pointerdown',e=>{
    pressed=true;
    if(e.pointerType!=='mouse')over=false;
    clearTimeout(timer);
  });
  const release=()=>{if(pressed){pressed=false;idle()}};
  window.addEventListener('pointerup',release,{passive:true});
  window.addEventListener('pointercancel',release,{passive:true});
  root.addEventListener('input',()=>idle());
  root.addEventListener('focusin',e=>{
    if(e.target.matches(':focus-visible'))clearTimeout(timer);
  });
  root.addEventListener('focusout',e=>{
    if(visible&&!root.contains(e.relatedTarget))queueMicrotask(()=>idle());
  });
  window.addEventListener('pointerdown',e=>{if(!root.contains(e.target))fold()},{passive:true});
  for(const type of ['touchmove','wheel']){
    window.addEventListener(type,e=>{
      if(visible&&!pressed&&!root.contains(e.target)&&!root.querySelector?.(':focus-visible'))fold();
    },{passive:true});
  }
  window.addEventListener('blur',fold);
  window.addEventListener('pagehide',fold);
  return {
    reveal,fold,
    setPinned(value){pinned=value;clearTimeout(timer)},
    get pinned(){return pinned},
    get visible(){return visible}
  };
}

export function bindArchive(button,open){
  let touch=false;
  const cap=floating(button,(visible,over)=>{
    button.classList.remove('expanded','over');
    if(visible)button.classList.add(over?'over':'expanded');
  });
  button.addEventListener('pointerdown',e=>{touch=e.pointerType!=='mouse'});
  button.addEventListener('keydown',e=>{if(e.key==='Escape')cap.fold()});
  button.addEventListener('click',e=>{
    if(e.detail&&touch&&!cap.visible){cap.reveal();return}
    cap.fold();
    open();
  });
  return cap;
}

// Preserve native link actions and modified clicks.
export function bindProfile(links,open){
  for(const link of links)link.addEventListener('click',event=>{
    if(event.defaultPrevented||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button)return;
    event.preventDefault();
    open();
  });
}

export function bindCapsule(nav){
  const handle=nav.querySelector('#unfold');
  const cap=floating(nav,visible=>{
    nav.classList.toggle('compact',!visible);
    handle.setAttribute('aria-expanded',String(visible));
  });
  handle.addEventListener('click',e=>{
    cap.reveal();
    if(!e.detail)nav.querySelector('#dock-home').focus({preventScroll:true});
  });
  window.addEventListener('keydown',e=>{
    if(cap.pinned||!cap.visible||e.key!=='Escape'||document.querySelector('dialog[open]'))return;
    // Revealing controls on arrival must not steal the page's Back shortcut.
    if(!nav.contains(e.target)){cap.fold();return}
    e.preventDefault();
    cap.fold();
    handle.focus({preventScroll:true});
  },true);
  return cap;
}

export function bindNavigation(nav,archive,open){
  const work=bindArchive(archive,open),pages=bindCapsule(nav);
  let active;
  window.addEventListener('pageshow',e=>{if(e.persisted)active?.reveal()});
  return route=>{
    active=route.state==='home'?work:pages;
    // Only the desk and the Work overview use a disappearing handle.
    pages.setPinned(active===pages&&route.path!=='#work');
    (active===work?pages:work).fold();
    active.reveal();
  };
}
