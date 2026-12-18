// GitHub is the only write endpoint. No credentials belong in draft state.
const endpoint='https://api.github.com/repos/zwoc-228/Portfolio_2026/contents/editorial.json';
const encoder=new TextEncoder();
function encode(content){
  const bytes=encoder.encode(content);
  if(bytes.length>950000)throw Error('This edition exceeds the editor size limit.');
  let buffer='';
  for(let i=0;i<bytes.length;i+=8192)buffer+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(buffer);
}
function decode(content){
  const bytes=Uint8Array.from(atob(content),s=>s.charCodeAt(0));
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
const conflict='The published copy has changed. Save your draft and reload before publishing.';
export async function publish(token,baseline,next,request=fetch){
  if(!token.startsWith('github_pat_'))throw Error('Use a fine-grained GitHub token.');
  const options={
    credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
    headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token,'Content-Type':'application/json'}
  };
  const file=await request(endpoint+'?ref=main',options);
  if(!file.ok)throw Error('GitHub could not read this repository. Check your token and access.');
  const current=await file.json();
  if(!current.sha||!current.content||JSON.stringify(JSON.parse(decode(current.content)))!==JSON.stringify(baseline))
    throw Error(conflict);
  const body=JSON.stringify({
    message:'Update portfolio content from the editor',branch:'main',sha:current.sha,
    content:encode(JSON.stringify(next,null,2)+'\n')
  });
  const res=await request(endpoint,{...options,method:'PUT',body});
  if(res.status===409||res.status===422)throw Error(conflict);
  if(!res.ok)throw Error('GitHub did not accept this update. Check Contents write access and branch permissions.');
  const {commit}=await res.json();
  return commit.sha;
}
