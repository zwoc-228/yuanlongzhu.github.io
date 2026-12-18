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

export function bindProfile(panel,buttons,motion){
  let effect;
  const close=()=>{
    effect?.cancel();
    effect=null;
    panel.close();
    panel.classList.remove('closing');
  };
  function dismiss(){
    if(!panel.open||effect?.playbackRate<0)return;
    if(motion.matches||!effect)return close();
    panel.classList.add('closing');
    effect.onfinish=close;
    effect.playbackRate=-1.45;
    effect.play();
  }
  for(const b of buttons)b.onclick=()=>{
    if(panel.open)return;
    panel.showModal();
    panel.querySelector('#info-body').scrollTop=0;
    if(motion.matches||!panel.animate)return;
    effect=panel.animate([
      {transform:'translateY(14px) scale(.975)',opacity:0},
      {transform:'none',opacity:1}
    ],{duration:310,easing:'cubic-bezier(.22,.75,.19,1)'});
  };
  panel.querySelector('.close').onclick=dismiss;
  panel.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
  let outside=false;
  const onBackdrop=e=>{
    if(e.target!==panel)return false;
    const r=panel.getBoundingClientRect();
    return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom;
  };
  panel.addEventListener('pointerdown',e=>{outside=onBackdrop(e)});
  panel.addEventListener('click',e=>{if(outside&&onBackdrop(e))dismiss()});
  window.addEventListener('popstate',()=>{if(panel.open)close()});
}
