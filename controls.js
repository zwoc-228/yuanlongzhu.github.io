// Hover and keyboard users can open Work directly. A first tap on the
// compact handle reveals its label, with a second tap activating the link.
export function bindArchive(button,open){
  let timer,touch=false;
  const fold=()=>{
    clearTimeout(timer);
    button.classList.remove('expanded','over');
  };
  button.addEventListener('pointerdown',e=>{touch=e.pointerType!=='mouse'});
  button.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')button.classList.add('over')});
  button.addEventListener('pointerleave',()=>button.classList.remove('over'));
  button.addEventListener('blur',fold);
  button.addEventListener('keydown',e=>{if(e.key==='Escape')fold()});
  button.addEventListener('click',e=>{
    if(e.detail&&touch&&!button.classList.contains('expanded')){
      button.classList.add('expanded');
      timer=setTimeout(fold,3000);
      return;
    }
    fold();
    open();
  });
  window.addEventListener('pointerdown',e=>{if(!button.contains(e.target))fold()},{passive:true});
  window.addEventListener('popstate',fold);
  window.addEventListener('blur',fold);
}

// Preserve the native link for open-in-new-tab, copy link and modified clicks.
export function bindProfile(links,open){
  for(const link of links)link.addEventListener('click',event=>{
    if(event.defaultPrevented||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button)return;
    event.preventDefault();
    open();
  });
}

// The small reading handle is the same control in its folded state.
export function bindCapsule(nav){
  const handle=nav.querySelector('#unfold');
  let timer,open=false;
  function set(value,focus=false){
    clearTimeout(timer);
    if(open===value)return;
    open=value;
    nav.classList.toggle('compact',!open);
    handle.setAttribute('aria-expanded',String(open));
    if(focus)(open?nav.querySelector('#dock-home'):handle).focus({preventScroll:true});
    else if(open)delay();
  }
  function delay(){
    clearTimeout(timer);
    if(open&&!nav.querySelector(':focus-visible'))timer=setTimeout(()=>set(false),3000);
  }
  handle.addEventListener('click',e=>set(true,!e.detail));
  nav.addEventListener('pointermove',delay,{passive:true});
  nav.addEventListener('pointerdown',()=>clearTimeout(timer));
  nav.addEventListener('pointerup',delay);
  nav.addEventListener('input',delay);
  nav.addEventListener('pointerleave',delay);
  nav.addEventListener('click',e=>{
    if(e.target!==handle&&e.target.closest('button'))set(false);
  });
  nav.addEventListener('focusout',e=>{
    if(open&&e.relatedTarget&&!nav.contains(e.relatedTarget))set(false);
  });
  window.addEventListener('pointerdown',e=>{if(!nav.contains(e.target))set(false)},{passive:true});
  window.addEventListener('keydown',e=>{
    if(!open)return;
    if(e.key==='Escape'){
      e.preventDefault();
      set(false,true);
    }else if(nav.contains(e.target))clearTimeout(timer);
  },true);
  for(const event of ['wheel','touchmove','blur','popstate','pagehide'])
    window.addEventListener(event,e=>{if(!nav.contains(e.target instanceof Node?e.target:null))set(false)},{passive:true});
}
