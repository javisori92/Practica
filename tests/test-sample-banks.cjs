'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const path=require('node:path');
const root='dist/sounds',manifest=JSON.parse(fs.readFileSync(path.join(root,'sample-banks-v1.json')));
assert.equal(manifest.length,23);
for(const row of manifest){const data=fs.readFileSync(path.join(root,row.file)),bank=JSON.parse(data);
 assert.equal(crypto.createHash('sha256').update(data).digest('hex'),row.sha256);
 assert.equal(data.length,row.bytes);assert.equal(bank.format,'practica-samples-v1');assert.deepEqual(bank.layers,row.layers);assert.equal(bank.program,row.program);
 assert.deepEqual(Object.keys(bank.samples).map(Number),row.roots);
 for(const files of Object.values(bank.samples)){assert.equal(files.length,row.layers.length);for(const sample of files)assert.ok(Buffer.from(sample,'base64').length>500);}
 if(row.file.endsWith('/piano.json')){assert.equal(row.roots[0],21);assert.equal(row.roots.at(-1),108);assert.equal(row.layers.length,3);assert.ok(row.bytes<3100000);}
 else assert.ok(row.bytes<500000);
}
const B=require('../dist/practica-backup.js'),p={id:'a',name:'QA',instrument:'piano',createdAt:'2026-01-01T10:00:00Z'},data={scores:[],attempts:[],expression:[],prefs:{piano:{pianoSoundBank:'salamander'}}};
assert.equal(B.make(p,data,['piano']).data.prefs.piano.pianoSoundBank,'salamander');
assert.throws(()=>B.make(p,{...data,prefs:{piano:{pianoSoundBank:'untrusted'}}},['piano']));
const sw=fs.readFileSync('dist/sw.js','utf8'),shell=sw.slice(sw.indexOf('const SHELL'),sw.indexOf('self.addEventListener'));
assert(!/msbasic-v1|salamander-v1/.test(shell),'banks are never precached at install');
console.log('PASS 23 verified local sample bank assets, byte/hash/range/program/layer budgets; portable piano preference and no eager SW precaching.');
