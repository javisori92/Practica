const assert=require('node:assert/strict');
const api=require('../dist/piano-free.js');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const notes=[
 {id:'a',midi:60,start:.06,end:.26,hand:'right',velocity:null,channel:null},
 {id:'b',midi:62,start:.19,end:.33,hand:'right',velocity:null,channel:null},
 {id:'c',midi:60,start:.29,end:.55,hand:'left',velocity:null,channel:null},
 {id:'d',midi:67,start:.79,end:.92,hand:'right',velocity:null,channel:null}
];
const raw={notes,pedal:[],duration:1};
const base={format:api.FORMAT,version:api.VERSION,id:'original',title:'Original test',subtitle:'',composer:'',performer:'QA',input:'touch',created:1};
for(const [grid,beats] of Object.entries(api.QUANTIZE_GRIDS)){
 const timing={mode:'tempo',bpm:120,beats:4,metronome:false,quantize:grid};
 const q=api.quantizeTake(raw,timing),r=api.validate({...base,timing,...q});
 assert.equal(r.notes.length,notes.length); assert.equal(r.rawDuration,1);
 for(const n of r.notes){const src=notes.find(x=>x.id===n.id);near(n.start,Math.round(src.start/(beats*.5))*beats*.5);near(n.end-n.start,src.end-src.start);assert.equal(n.rawStart,src.start);assert.equal(n.rawEnd,src.end);assert.equal(n.hand,src.hand)}
 const exported=api.parse(JSON.stringify(r));assert.deepEqual(exported,r);
 const restored=api.restoreTiming(exported);
 assert.equal(restored.rawDuration,undefined);assert.equal(restored.timing.quantize,undefined);assert.equal(restored.duration,raw.duration);
 assert.deepEqual(restored.notes.map(({id,start,end})=>({id,start,end})),notes.map(({id,start,end})=>({id,start,end})));
 const regrid=api.quantizeTake(r,{...timing,quantize:'eighth'});near(regrid.notes.find(n=>n.id==='c').start,.25);
}
assert.strictEqual(api.quantizeTake(raw,{mode:'free'}),raw);
const timing={mode:'tempo',bpm:120,beats:4,metronome:false,quantize:'quarter'};
const nearLimit={notes:[{...notes[0],start:599.92,end:599.99}],pedal:[],duration:600};
const limit=api.quantizeTake(nearLimit,timing);near(limit.notes[0].start,599.5);near(limit.notes[0].end-limit.notes[0].start,.07); assert.equal(limit.duration,600);
const midiRaw={notes:[{...notes[0],velocity:93,releaseVelocity:30,channel:2}],pedal:[{at:.15,channel:2,value:127},{at:.9,channel:2,value:0}],duration:1};
const midiQ=api.validate({...base,input:'midi',timing,...api.quantizeTake(midiRaw,timing)});
assert.deepEqual(midiQ.pedal.map(({at,channel,value})=>({at,channel,value})),midiRaw.pedal);assert.equal(midiQ.notes[0].velocity,93);assert.equal(midiQ.notes[0].releaseVelocity,30);assert.equal(midiQ.notes[0].channel,2);
assert.throws(()=>api.validate({...base,timing,...api.quantizeTake(raw,timing),rawDuration:0}));
assert.deepEqual(api.timingSettings({mode:'tempo',bpm:100,beats:4}),{mode:'tempo',bpm:100,beats:4});
console.log('PASS all grids: nearest attacks, unchanged lengths, overlapping notes retained, raw import/export/restore, MIDI dynamics/pedal, max limit and legacy recordings');
