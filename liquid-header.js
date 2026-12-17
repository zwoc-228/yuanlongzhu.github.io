export function headerMetrics(width){
 return {center:width/2,width:Math.min(234,width-80),height:54};
}
export function createLiquidHeader(){
 const el=document.querySelector('.site-header');
 const toggle=el.querySelector('#menu-toggle'),menu=el.querySelector('#menu');
 let timer;
 function expand(open){
   clearTimeout(timer);
   el.classList.toggle('open',open);
   toggle.setAttribute('aria-expanded',String(open));
   toggle.tabIndex=open?-1:0;
   menu.inert=!open;
 }
 function defer(ms){clearTimeout(timer);timer=setTimeout(()=>expand(false),ms)}
 el.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')expand(true)});
 el.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'&&!menu.querySelector(':focus-visible'))defer(380)});
 toggle.onclick=e=>{
   expand(true);
   if(e.detail===0)menu.querySelector('button').focus();
   else defer(4000);
 };
 menu.addEventListener('click',e=>{if(e.target.closest('button'))expand(false)});
 el.addEventListener('focusout',e=>{if(!el.contains(e.relatedTarget))defer(250)});
 el.addEventListener('keydown',e=>{
   if(e.key==='Escape'){e.preventDefault();expand(false);toggle.focus()}
 });
 document.addEventListener('pointerdown',e=>{if(!el.contains(e.target))expand(false)});
 window.addEventListener('popstate',()=>expand(false));
 return {syncLayout(){},transientObjects:[]};
}
