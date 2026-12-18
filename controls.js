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
