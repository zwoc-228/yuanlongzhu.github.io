export function headerMetrics(width){
 return {center:width/2,width:Math.min(234,width-80),height:54};
}
export function createLiquidHeader(){
 const el=document.querySelector('.site-header');
 function syncLayout(){el.style.width=headerMetrics(innerWidth).width+'px'}
 syncLayout();
 return {syncLayout,transientObjects:[]};
}
