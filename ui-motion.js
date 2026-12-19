const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const ease='cubic-bezier(.22,.75,.19,1)';
const travelEase='cubic-bezier(.32,.06,.15,1)';
let stopMotion=null;

// Recover the full image plane from the cover's object-fit crop. Both ends of
// the journey use uniform scale, including a portrait opening out of a tile.
export function imagePlane(box,ratio,x=.5,y=.5,zoom=1){
  const width=Math.max(box.width,box.height*ratio)*zoom;
  const height=width/ratio;
  const left=(width-box.width)*x,top=(height-box.height)*y;
  return {
    x:box.left-left,y:box.top-top,width,height,
    clip:[top/height,(width-left-box.width)/width,(height-top-box.height)/height,left/width]
  };
}
function cover(panel,record){
  if(!record?.cover)return null;
  const img=panel.querySelector('.work[data-id="'+record.id+'"] img,.opening > .art img');
  if(!img)return null;
  const ratio=Number(img.getAttribute('width'))/Number(img.getAttribute('height'));
  if(!Number.isFinite(ratio)||ratio<=0)return null;
  const frame=img.closest('.frame');
  const element=frame||img;
  const box=element.getBoundingClientRect();
  const edge=parseFloat(getComputedStyle(panel).paddingTop)||0;
  if(box.bottom<=edge||box.top>=innerHeight-72||!box.width||!box.height)return null;
  const [x,y]=getComputedStyle(img).objectPosition.split(' ').map(n=>parseFloat(n)/100);
  // Resolve object-fit inside the actual image first, then clip to its frame.
  // This also handles portrait windows cut from a wider original scan.
  const bounds=img.getBoundingClientRect();
  const plane=imagePlane(bounds,ratio,x,y);
  const {width:w,height:h,x:left,y:top}=plane;
  plane.clip=[(box.top-top)/h,(left+w-box.left-box.width)/w,
              (top+h-box.top-box.height)/h,(box.left-left)/w];
  return {img,element,plane,radius:parseFloat(getComputedStyle(element).borderRadius)||0};
}
function keyframe({plane,radius},base){
  const scale=plane.width/base;
  const crop=plane.clip.map(n=>Math.max(n,0)*100+'%').join(' ');
  return {
    transform:'translate3d('+plane.x+'px,'+plane.y+'px,0) scale('+scale+')',
    clipPath:'inset('+crop+' round '+radius/scale+'px)'
  };
}
function heading(panel,record){
  if(!record?.paragraphs)return null;
  const el=panel.querySelector('.work[data-id="'+record.id+'"] .row-title,.manuscript h1');
  if(!el||el.textContent!==record.title)return null;
  const box=el.getBoundingClientRect();
  const css=getComputedStyle(el);
  // Long edited titles may wrap. Preserve those line breaks with a dissolve.
  if(box.height>parseFloat(css.lineHeight)*1.35)return null;
  if(!box.width||!box.height||box.top<parseFloat(getComputedStyle(panel).paddingTop)-1||box.bottom>innerHeight-76)return null;
  return {el,x:box.left+box.width/2,y:box.top+box.height/2,size:parseFloat(css.fontSize),color:css.color};
}
function cancel(){stopMotion?.()}

export function changePage(previous,next,back,commit){
  cancel();
  if(!previous||previous.path===next.path||previous.state==='home'||next.state==='home'||reduce.matches||
      !Element.prototype.animate||document.hidden||document.body.classList.contains('is-transitioning')){
    commit();
    return;
  }
  const main=document.querySelector('main');
  const old=document.querySelector(previous.record?'#detail-card':'#category');
  const target=document.querySelector(next.record?'#detail-card':'#category');
  const shared=!!previous.record!==!!next.record ? previous.record||next.record : null;
  // Never animate a cover from an unrelated page or underneath the toolbar.
  const source=cover(old,shared||previous.record);
  const startTitle=heading(old,shared);
  const sheet=document.createElement('div');
  sheet.className='page-surface leaving'+(previous.record?' reading-surface':'');
  sheet.inert=true;
  sheet.setAttribute('aria-hidden','true');
  const offset=old.scrollTop;
  const layer=old.querySelector(previous.record?'.plates':'.gallery');
  // Move the real outgoing sheet. Never clone a long, lazily loaded project.
  const retired=document.createElement('div');
  retired.className=layer.className;
  // Hold the end position as the single live footer moves to the next view.
  const imprint=old.querySelector(':scope > .colophon');
  if(imprint&&offset){
    retired.style.marginBottom=imprint.offsetHeight+parseFloat(getComputedStyle(imprint).marginTop)+'px';
  }
  retired.append(...layer.childNodes);
  retired.querySelector('#detail-title')?.removeAttribute('id');
  sheet.append(retired);
  main.append(sheet);
  sheet.scrollTop=offset;
  commit();

  const dest=source?.img.naturalWidth&&shared&&cover(target,shared);
  const endTitle=startTitle&&heading(target,shared);
  const incoming=previous.record&&next.record&&cover(target,next.record);
  const turn=source?.img.naturalWidth&&incoming&&incoming.img.naturalWidth&&
    Math.abs(source.plane.y-incoming.plane.y)<2&&Math.abs(source.plane.width-incoming.plane.width)<2&&
    Math.abs(source.plane.height-incoming.plane.height)<incoming.plane.height*.025;
  const animations=[];
  const animate=(node,frames,duration,delay=0,easing=ease)=>{
    const a=node.animate(frames,{duration,delay,easing,fill:'both'});
    animations.push(a);
    return a;
  };
  let flight;
  const direction=back?-1:1;
  const events=new AbortController();
  const finish=()=>{
    events.abort();
    for(const a of animations){a.onfinish=a.oncancel=null;a.cancel()}
    flight?.remove();
    sheet.remove();
    if(dest)dest.element.style.visibility='';
    if(endTitle)endTitle.el.style.visibility='';
    stopMotion=null;
  };
  stopMotion=finish;
  for(const event of ['wheel','touchmove','keydown','resize','pagehide']){
    window.addEventListener(event,cancel,{capture:true,passive:true,signal:events.signal});
  }
  // The cover carries the eye through the change. Move only the printed matter
  // inside each scrollport, leaving the navigation and scrollbar stationary.
  const enter=target.querySelector(next.record?'.plates':'.gallery');
  const axis=previous.selected===next.selected||shared&&[previous.selected,next.selected].includes(3)?'Y':'X';
  const sign=axis==='Y'?direction:Math.sign(next.selected-previous.selected)||direction;
  const shift=value=>'translate'+axis+'('+(value*sign)+'px)';
  // Use the same boundary for both text layers. Only the image spans this point.
  const duration=dest?130:95;
  animate(sheet,[{opacity:1},{opacity:0}],duration,0,'cubic-bezier(.4,0,.68,1)');
  animate(retired,[{transform:'none'},{transform:shift(-6)}],duration,0,'ease-in');
  let last=animate(enter,[{opacity:0,translate:axis==='Y'?'0 '+sign*8+'px':sign*8+'px 0'},
                         {opacity:1,translate:'0 0'}],endTitle?220:dest?325:265,endTitle?215:duration);
  if(endTitle){
    const size=Math.max(startTitle.size,endTitle.size);
    flight=document.createElement('span');
    flight.className='moving-title';
    flight.lang=shared.lang;
    flight.textContent=shared.title;
    flight.setAttribute('aria-hidden','true');
    Object.assign(flight.style,{left:'0',top:'0',fontSize:size+'px',letterSpacing:'.055em',lineHeight:'1.36'});
    startTitle.el.style.visibility=endTitle.el.style.visibility='hidden';
    main.append(flight);
    const frames=[startTitle,endTitle].map(p=>({
      color:p.color,
      transform:'translate('+p.x+'px,'+p.y+'px) translate(-50%,-50%) scale('+p.size/size+')'
    }));
    last=animate(flight,frames,460,0,travelEase);
  }
  if(dest||turn){
    const width=dest?Math.max(source.plane.width,dest.plane.width):source.plane.width;
    flight=source.img.cloneNode();
    flight.className='moving-cover';
    flight.alt='';
    flight.loading='eager';
    flight.style.width=width+'px';
    source.element.style.visibility='hidden';
    main.append(flight);
    if(dest){
      dest.element.style.visibility='hidden';
      last=animate(flight,[keyframe(source,width),keyframe(dest,width)],460,0,travelEase);
    }else{
      // Dissolve matching covers in place, without a moving seam.
      const start=keyframe(source,width);
      const end={...start,opacity:0};
      last=animate(flight,[{...start,opacity:1},end],315,100,'cubic-bezier(.38,.05,.18,1)');
    }
  }
  // An interrupted transition must restore both the real title and the cover.
  last.onfinish=last.oncancel=()=>{if(stopMotion===finish)finish()};
}
