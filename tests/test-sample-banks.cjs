'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const path=require('node:path');
const root='dist/sounds',manifest=JSON.parse(fs.readFileSync(path.join(root,'sample-banks-v1.json')));
assert.equal(manifest.length,25);
for(const row of manifest){const data=fs.readFileSync(path.join(root,row.file)),bank=JSON.parse(data);
 assert.equal(crypto.createHash('sha256').update(data).digest('hex'),row.sha256);
 assert.equal(data.length,row.bytes);assert.equal(bank.format,'practica-samples-v1');assert.deepEqual(bank.layers,row.layers);assert.equal(bank.program,row.program);
 assert.deepEqual(Object.keys(bank.samples).map(Number),row.roots);
 for(const files of Object.values(bank.samples)){assert.equal(files.length,row.layers.length);for(const sample of files)assert.ok(Buffer.from(sample,'base64').length>500);}
 if(row.file.endsWith('/piano.json')){assert.equal(row.roots[0],21);assert.equal(row.roots.at(-1),108);assert.equal(row.layers.length,3);assert.ok(row.bytes<3100000);}
 else if(row.file.startsWith('salamander-v1/')){assert.deepEqual(row.roots,Array.from({length:15},(_,i)=>21+6*i).concat(108));assert.deepEqual(bank.recordedLayers,row.recordedLayers);assert.ok(row.bytes<7000000);}
 else assert.ok(row.bytes<500000);
}
const parts=['piano','alta','completa'].map(n=>JSON.parse(fs.readFileSync(path.join(root,'salamander-v1',n+'.json'))));
assert.deepEqual(parts[0].layers,[40,78,110]);assert.deepEqual(parts[1].recordedLayers,[1,6,8,12,16]);assert.deepEqual(parts[2].recordedLayers,[2,3,5,7,9,11,13,15]);
assert.equal(new Set([4,10,14,...parts[1].recordedLayers,...parts[2].recordedLayers]).size,16);
assert.equal(parts[0].samples['21'].length+parts[1].samples['21'].length+parts[2].samples['21'].length,16);
for(let n=21;n<=108;n++){
 const pitch=Object.keys(parts[0].samples).map(Number).reduce((a,v)=>Math.abs(v-n)<Math.abs(a-n)?v:a);
 assert.ok(Math.abs(pitch-n)<=3);
 const distinct=parts.flatMap(b=>b.samples[String(pitch)]).map(m=>crypto.createHash('sha256').update(m).digest('hex'));
 assert.equal(new Set(distinct).size,16);
}
const B=require('../dist/practica-backup.js'),p={id:'a',name:'QA',instrument:'piano',createdAt:'2026-01-01T10:00:00Z'},data={scores:[],attempts:[],expression:[],prefs:{piano:{pianoSoundBank:'salamander'}}};
for(const quality of ['salamander','salamander-alta','salamander-completa'])assert.equal(B.make(p,{...data,prefs:{piano:{pianoSoundBank:quality}}},['piano']).data.prefs.piano.pianoSoundBank,quality);
assert.throws(()=>B.make(p,{...data,prefs:{piano:{pianoSoundBank:'untrusted'}}},['piano']));
const sw=fs.readFileSync('dist/sw.js','utf8'),shell=sw.slice(sw.indexOf('const SHELL'),sw.indexOf('self.addEventListener'));
assert(!/msbasic-v1|salamander-v1/.test(shell),'banks are never precached at install');
console.log('PASS 25 verified local sample bank assets, byte/hash/range/program/layer budgets; portable piano preference and no eager SW precaching.');
