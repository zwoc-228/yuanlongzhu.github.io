import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {fromChanges} from '../editorial.js';
import {DYNAMIC_ASSETS} from '../runtime-assets.js';
const root=fileURLToPath(new URL('../',import.meta.url)),out=path.join(root,'dist'),files=new Set();
function include(relative){
 const clean=path.normalize(relative),p=path.resolve(root,clean);
 if(!p.startsWith(root)||clean.startsWith('dist/'))throw Error('Invalid dependency: '+clean);
 if(files.has(clean))return;
 if(!fs.statSync(p).isFile())throw Error('Missing file: '+clean);
 files.add(clean);
 if(!/\.(js|css|html)$/.test(clean))return;
 const text=fs.readFileSync(p,'utf8');
 const refs=[...text.matchAll(/(?:from\s*|import\s*|@import\s*)['"](\.?\.?\/[^'"]+|[^'"\n]+\.css)['"]/g)];
 if(clean.endsWith('.html'))refs.push(...text.matchAll(/(?:src|href)=["']([^"']+)["']/g));
 if(clean.endsWith('.css'))refs.push(...text.matchAll(/url\(['"]?([^'"\)]+)['"]?\)/g));
 for(const m of refs){if(/^(data:|https?:|#)/.test(m[1]))continue;include(path.join(path.dirname(clean),m[1]));}
}
const edition=JSON.parse(fs.readFileSync(path.join(root,'editorial.json'),'utf8'));
fromChanges(edition);
const safeEdition=JSON.stringify(edition).replaceAll('<','\\u003c');
include('index.html');
include('admin/index.html');
DYNAMIC_ASSETS.forEach(include);
fs.readdirSync(path.join(root,'assets')).filter(n=>n.includes('LICENSE')).forEach(n=>include('assets/'+n));
// dist is generated exclusively from the canonical root. Never package its old contents.
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
// Invalidate the entire module graph together, including nested CSS imports.
const sourceFiles=[...files].filter(f=>/\.(html|css|js)$/.test(f)).sort();
const digest=crypto.createHash('sha256');
for(const f of [...sourceFiles,'scripts/build.mjs','editorial.json'])digest.update(f).update(fs.readFileSync(path.join(root,f)));
const version=digest.digest('hex').slice(0,12);
function versionImports(file,bytes){
 if(!sourceFiles.includes(file))return bytes;
 const pattern=file.endsWith('.html')?/(?:src|href)=["']([^"']+\.(?:css|js))(?=["'])/g
   :file.endsWith('.css')?/@import\s+(?:url\()?['"]([^'"]+\.css)(?=['"])/g
   :/(?:from|import)\s*['"](\.\.?\/[^'"]+\.js)(?=['"])/g;
 const text=bytes.toString('utf8').replace(pattern,(match,ref)=>{
   if(!files.has(path.join(path.dirname(file),ref)))throw Error('Unknown module '+ref);
   return match+'?v='+version;
 });
 if(!file.endsWith('.html'))return Buffer.from(text);
 const target='id="edition-data">{}</script>';
 if(!text.includes(target))throw Error('Missing edition slot in '+file);
 return Buffer.from(text.replace(target,()=> 'id="edition-data">'+safeEdition+'</script>'));
}
const hashes={};for(const f of [...files].sort()){
 const bytes=versionImports(f,fs.readFileSync(path.join(root,f))),target=path.join(out,f);
 fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,bytes);
 hashes[f]=crypto.createHash('sha256').update(bytes).digest('hex');
}
// A bare nested import would instantiate a second copy of Three.js in the browser.
for(const file of sourceFiles.filter(f=>f.endsWith('.js'))){
 const built=fs.readFileSync(path.join(out,file),'utf8');
 if(/['"][^'"]*\/three\.module\.js['"]/.test(built))throw Error('Unversioned Three.js in '+file);
}
fs.writeFileSync(path.join(out,'build-manifest.json'),JSON.stringify({build:'round93',files:hashes},null,2));
for(const [f,hash] of Object.entries(hashes)){
 if(crypto.createHash('sha256').update(fs.readFileSync(path.join(out,f))).digest('hex')!==hash)throw Error('Copy mismatch: '+f);
}
console.log(`Built and verified ${files.size} runtime files from canonical source.`);
