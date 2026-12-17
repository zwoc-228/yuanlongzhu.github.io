import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ORDER,PORTFOLIO_ASSETS} from '../content-data.js';
assert.deepEqual(ORDER.map(r=>r.id),['information-relays','resource-paradox','reimagine-everydayness','preface','static-travel','reproduce-tradition','the-fusion','spectacle']);
assert.deepEqual(ORDER.map(r=>r.pages.length),[9,10,9,1,6,7,7,5]);
const keys=[...Array.from({length:28},(_,i)=>'F'+(i+2)),...Array.from({length:26},(_,i)=>'2'+(i+2))];
assert.deepEqual(ORDER.flatMap(r=>r.pages.map(p=>p.key)),keys);
assert.deepEqual(PORTFOLIO_ASSETS,keys.map(k=>'assets/spreads/'+k+'.webp'));
for(const file of PORTFOLIO_ASSETS){
 const data=fs.readFileSync(file);
 assert(data.length>1000&&data.toString('ascii',8,12)==='WEBP',file);
}
for(const r of ORDER){
 assert.equal(r.cover,r.pages[0].image);
 for(const p of r.pages)if(p.key!=='F23')assert(p.text.trim().length);
}
console.log('PASS: 54 original spreads in source order, no duplicates or cross-project substitutions.');
