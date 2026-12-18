import fs from 'node:fs';
import assert from 'node:assert/strict';
import {defaults,changes,fromChanges,projectTitle,previewKey} from '../editorial.js';
import {clock} from '../footer.js';
import {publish} from '../admin/github.js';

assert.deepEqual(changes(defaults),{});
assert.deepEqual(fromChanges({}),defaults);
const edit=structuredClone(defaults);
edit.writing[0].title='春天 · $& </script>';
edit.design.reverse();
edit.info.name='Testing';
edit.photography.reverse();
const patch=changes(edit);
assert.deepEqual(Object.keys(patch),['writing','design','info','photography']);
assert.deepEqual(fromChanges(patch),edit);
assert.throws(()=>fromChanges({test:[]}));
for(const mutate of [
 d=>d.writing[1].id=d.writing[2].id,
 d=>d.writing[0].en+='\n\nAnother paragraph.',
 d=>d.photography[0].src='https://example.org/image.jpg',
 d=>d.info.linkedin='javascript:wrong',
 d=>d.research[0].url='data:,Wrong',
 d=>d.design[0].pages.pop()
]){
 const bad=structuredClone(defaults);
 mutate(bad);
 assert.throws(()=>changes(bad));
}
const raw=JSON.parse(fs.readFileSync('editorial.json','utf8'));
for(const f of ['dist/index.html','dist/admin/index.html']){
 const doc=fs.readFileSync(f,'utf8');
 const slot=doc.match(/id="edition-data">([\s\S]*?)<\/script>/)[1];
 assert(!slot.includes('<'));
 assert.deepEqual(JSON.parse(slot),raw);
}
for(const f of ['admin/editor.js','admin/editor.css','admin/github.js','styles/outward.svg'])
 assert(fs.existsSync('dist/'+f));
assert.equal(clock(new Date('2026-07-02T16:38Z'),'America/Los_Angeles').text,'09:38');
assert.equal(clock(new Date('2026-01-02T16:38Z'),'America/Los_Angeles').text,'08:38');

const token='github_pat_test-fixture';
let writes=0;
function endpoint(previous,conflict=false){
 return async (url,opts)=>{
  assert.equal(new URL(url).origin,'https://api.github.com');
  assert(!url.includes(token));
  assert.equal(opts.headers.Authorization,'Bearer '+token);
  if(opts.method!=='PUT')return Response.json({sha:'base',content:Buffer.from(JSON.stringify(previous)).toString('base64')});
  writes++;
  const body=JSON.parse(opts.body);
  assert.equal(body.sha,'base');
  assert.equal(body.branch,'main');
  const text=Buffer.from(body.content,'base64').toString();
  assert.deepEqual(JSON.parse(text),patch);
  assert(!text.includes(token));
  return conflict?new Response(null,{status:409}):Response.json({commit:{sha:'next'}});
 };
}
await assert.rejects(()=>publish('',{},patch,endpoint({})),/fine-grained/);
await assert.rejects(()=>publish(token,{},patch,endpoint({info:defaults.info})),/changed/);
assert.equal(writes,0);
await assert.rejects(()=>publish(token,{},patch,endpoint({},true)),/changed/);
assert.equal(await publish(token,{},patch,endpoint({})),'next');
assert.equal(writes,2);
globalThis.document={getElementById:()=>({textContent:'{}'})};
globalThis.location={origin:'https://example.org',search:'?draft'};
globalThis.window={self:{},top:{},parent:{location:{origin:location.origin,pathname:'/project/admin/'}}};
globalThis.sessionStorage={getItem(k){assert.equal(k,previewKey);return JSON.stringify(patch)}};
const preview=await import('../dist/editorial.js?preview');
assert.deepEqual(preview.site,edit);
assert.equal(preview.manuscripts[0].title,edit.writing[0].title);
assert.equal(preview.builtProjects[0].title,projectTitle(edit.design[0]));
window.top=window.self;
const personal=await import('../dist/editorial.js?published');
assert.deepEqual(personal.site,defaults);
console.log('PASS: editor validation, build, local preview isolation, time zones, simulated publishing and stale edit protection.');
