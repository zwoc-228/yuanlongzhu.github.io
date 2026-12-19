export function clock(now,timeZone){
  const options={hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone};
  const text=new Intl.DateTimeFormat('en-GB',options).format(now);
  const [h,m]=text.split(':').map(Number);
  return {text,hour:(h%12)*30+m/2,minute:m*6};
}

export function bindFooter(){
  const root=document.documentElement,button=document.getElementById('appearance');
  const meta=document.querySelector('meta[name="theme-color"]');
  const footer=document.querySelector('.colophon'),utilities=button.parentElement;
  const main=document.querySelector('main'),article=document.getElementById('detail-card');
  const narrow=matchMedia('(max-width: 640px)');
  let internal=false,preference=false,reading=false;
  // Keep the complete imprint at the end of narrow articles. Only the
  // controls stay in the thumb zone, clear of the last line of text.
  function placeImprint(){
    const inArticle=narrow.matches&&reading;
    if(inArticle===article.contains(footer))return;
    if(inArticle){
      main.before(button);
      article.append(footer);
    }else{
      main.before(footer);
      utilities.append(button);
    }
  }
  narrow.addEventListener('change',placeImprint);
  try{preference=localStorage.getItem('portfolio.mode')==='dark'}catch{}
  function renderMode(){
    const dark=internal&&preference;
    button.hidden=!internal;
    root.dataset.mode=dark?'dark':'light';
    meta.content=dark?'#191b1c':'#ffffff';
    button.setAttribute('aria-pressed',String(dark));
    button.title=dark?'Switch to light mode':'Switch to dark mode';
  }
  renderMode();
  button.onclick=()=>{
    if(!internal)return;
    preference=!preference;
    renderMode();
    try{localStorage.setItem('portfolio.mode',root.dataset.mode)}catch{}
  };
  window.addEventListener('storage',e=>{
    if(e.key==='portfolio.mode'){preference=e.newValue==='dark';renderMode()}
  });
  let timer;
  function tick(){
    clearTimeout(timer);
    if(document.hidden)return;
    const now=new Date();
    for(const [id,zone] of [['pacific','America/Los_Angeles'],['visitor',undefined]]){
      const node=document.getElementById(id);
      const {text,hour,minute}=clock(now,zone);
      node.textContent=node.dateTime=text;
      node.parentElement.style.setProperty('--hour',hour+'deg');
      node.parentElement.style.setProperty('--minute',minute+'deg');
    }
    const local=document.getElementById('visitor');
    local.parentElement.hidden=local.textContent===document.getElementById('pacific').textContent;
    local.setAttribute('aria-label','Your local time '+local.textContent);
    document.getElementById('edition-year').textContent=now.getFullYear();
    timer=setTimeout(tick,60000-now.getTime()%60000+25);
  }
  document.addEventListener('visibilitychange',tick);
  window.addEventListener('pageshow',tick);
  window.addEventListener('pagehide',()=>clearTimeout(timer));
  tick();
  return route=>{
    internal=route.state!=='home';
    reading=!!route.record;
    placeImprint();
    renderMode();
  };
}
