const dialog=document.createElement('dialog');
dialog.className='viewer';dialog.setAttribute('aria-label','Image viewer');
dialog.innerHTML='<div class="viewport"><img alt=""></div><nav><button aria-label="Previous image">←</button><button aria-label="Zoom in">+</button><button aria-label="Next image">→</button><button aria-label="Close viewer">×</button></nav>';
document.body.append(dialog);
const [prev,zoom,next,close]=dialog.querySelectorAll('button'),img=dialog.querySelector('img'),view=img.parentNode;
let links=[],index=0;
function size(large){
 dialog.classList.toggle('zoom',large);
 zoom.textContent=large?'−':'+';
 zoom.setAttribute('aria-label',large?'Zoom out':'Zoom in');
 view.scrollTop=large?(view.scrollHeight-view.clientHeight)/2:0;
 view.scrollLeft=large?(view.scrollWidth-view.clientWidth)/2:0;
}
function render(i){
 index=(i+links.length)%links.length;
 img.src=links[index].href;img.alt=links[index].firstElementChild.alt;
 size(false);
}
document.querySelector('#detail-card').addEventListener('click',e=>{
 const a=e.target.closest('a');if(!a||e.metaKey||e.ctrlKey||e.shiftKey)return;
 e.preventDefault();
 links=[...document.querySelectorAll('#detail-card a')];
 dialog.showModal();render(links.indexOf(a));close.focus();
});
prev.onclick=()=>render(index-1);next.onclick=()=>render(index+1);
close.onclick=()=>dialog.close();zoom.onclick=img.onclick=()=>size(!dialog.classList.contains('zoom'));
dialog.onkeydown=e=>{
 e.stopPropagation();
 if(e.key==='ArrowLeft')prev.click();
 if(e.key==='ArrowRight')next.click();
};
