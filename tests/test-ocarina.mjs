import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
globalThis.window={};globalThis.document={readyState:'loading',addEventListener(){}};
const {windPosition,position,toggleWindKey,generalNotes,cleanWindPosition}=await import('../dist/fingering-guide/guide.js');
const {renderFingering}=await import('../dist/fingering-guide/vendor/src/render.js');
// Expected open or closed states read separately from STL's 12-hole C chart.
const expected=[
 ['A3','l1 l2 l3 l4 ls r1 r2 r3 r4 rs lt rt'],
 ['Bb3','l1 l2 l3 l4 ls r1 r2 r3 r4 lt rt'],
 ['B3','l1 l2 l3 l4 r1 r2 r3 r4 rs lt rt'],
 ['C4','l1 l2 l3 l4 r1 r2 r3 r4 lt rt'],
 ['C#4','l1 l2 l3 l4 r1 r2 r3 rs lt rt'],
 ['D4','l1 l2 l3 l4 r1 r2 r3 lt rt'],
 ['Eb4','l1 l2 l3 l4 r1 r2 rs lt rt'],
 ['E4','l1 l2 l3 l4 r1 r2 lt rt'],
 ['F4','l1 l2 l3 l4 r1 lt rt'],
 ['F#4','l1 l2 l3 l4 r3 lt rt'],
 ['G4','l1 l2 l3 l4 lt rt'],
 ['Ab4','l1 l3 l4 r3 lt rt'],
 ['A4','l1 l3 l4 lt rt'],
 ['Bb4','l1 l4 r3 lt rt'],
 ['B4','l1 l4 lt rt'],
 ['C5','l1 lt rt'],
 ['C#5','l1 r3 rt'],
 ['D5','l1 rt'],
 ['Eb5','l1 r3'],
 ['E5','l1'],
 ['F5','']
];
for(let i=0;i<expected.length;i++){
 const midi=57+i;const [name,down]=expected[i];const fing=windPosition('ocarina',midi);
 assert.equal(fing.layout.keys.length,12);assert.deepEqual(fing.f.down.slice().sort(),(down?down.split(' '):[]).sort(),name);
 assert.deepEqual(windPosition('ocarina',midi+12,0).f,fing.f);
 assert.equal((renderFingering(fing.layout,fing.f,{title:false,twoTone:'hand'}).match(/class="fc-key"/g)||[]).length,12,name);
}
assert.equal(windPosition('ocarina',56).f,undefined);assert.equal(windPosition('ocarina',78).f,undefined);
assert.deepEqual(generalNotes({instrument:'ocarina',transpose:12}).map(n=>n.midi),Array.from({length:21},(_,i)=>57+i));
const fp=windPosition('ocarina',60);const custom=cleanWindPosition(fp.layout,toggleWindKey(fp.layout,fp.f,'ls'));
assert(custom.down.includes('ls'));
assert.deepEqual(position({instrument:'ocarina',transpose:0,offset:0},{midi:72,beat:0},{},{60:custom}).f,custom);
const require=createRequire(import.meta.url),backup=require('../dist/practica-backup.js'),storeApi=require('../dist/users-store.js');
const mem=new Map(),store=storeApi.createStore({getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)},['ocarina'],undefined,()=> 'user1');
const profile=store.add({name:'QA',instrument:'ocarina'});store.setPrefs(profile.id,'ocarina',{generalFingerings:{60:custom},micAdaptive:false});
const saved=backup.parse(JSON.stringify(backup.make(profile,store.retrieve(profile.id).data,['ocarina'])),['ocarina']);
assert.equal(saved.data.prefs.ocarina.micAdaptive,false);assert.deepEqual(saved.data.prefs.ocarina.generalFingerings[60],custom);
const html=fs.readFileSync('dist/index.html','utf8'),code=html.slice(html.indexOf('function ocarinaRange('),html.indexOf('function practiceTracks('));
const ctx={};vm.runInNewContext(code,ctx);
const tr=(a,b,fields={})=>({...fields,notes:[{midi:a},{midi:b}]});
assert.equal(ctx.ocarinaTranspose({},tr(60,77)),12);
assert.equal(ctx.ocarinaTranspose({},tr(69,89,{transpose:0})),0);
assert.equal(ctx.ocarinaTranspose({},tr(69,89)),0);
assert(ctx.ocarinaRange(tr(57,77),12));assert(!ctx.ocarinaRange(tr(57,78),12));
assert(ctx.ocarinaRange(tr(69,89),0));assert(!ctx.ocarinaRange(tr(68,89),0));
assert.match(html,/'ocarina','Ocarina alto en Do · 12 agujeros','Oc','Micrófono',12/);
assert.match(html,/'warmOctaves'\)\.disabled=instrumentId==='ocarina'/);
const sound=JSON.parse(fs.readFileSync('dist/sounds/ocarina.json','utf8'));
assert.deepEqual(Object.keys(sound).map(Number),[69,72,76,80,84,89]);
assert(Object.values(sound).every(x=>Buffer.from(x,'base64').length>1000));
console.log('Ocarina: 21 digitaciones verificadas, gráfico de 12 agujeros, nota real/escrita, editor de diagramas, copia de usuario, límites físicos, calentamiento y muestras aisladas.');
