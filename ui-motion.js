// The scene owns the home labels. Only the dialog animates independently.
export function initUIMotion(){
  const dialog=document.querySelector('#info');
  const body=document.querySelector('#info-body');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function onOpen(){
    if(!dialog.open||!globalThis.gsap||reduced.matches)return;
    globalThis.gsap.fromTo(body,{opacity:0},{opacity:1,duration:.23,overwrite:true,clearProps:'opacity'});
  }
  dialog.addEventListener('toggle',onOpen);
  return ()=>dialog.removeEventListener('toggle',onOpen);
}
