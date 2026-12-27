'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),A=require('../dist/piano-arcade.js');
const html=fs.readFileSync('dist/index.html','utf8'),ctx=vm.createContext({});
vm.runInContext(html.match(/<script>(\/\* Pulso · tiempo original[\s\S]*?)<\/script>/)[1],ctx);
const make=(notes,piece)=>A.challenge(piece,notes,[],ctx.PulsoTimeline.timeline(piece));
const motif=[60,64,62,67,65,69,67,64],dur=[1,.5,.5,1,1,.5,.5,1];
const notes=[];let beat=1;
for(const shift of [12,0,12]){
 for(let i=0;i<motif.length;i++){notes.push({midi:motif[i]+shift,beat,duration:dur[i],keyFifths:0});beat+=dur[i];}
 beat+=2;
}
notes.push({midi:36,beat:0,duration:1,keyFifths:0},{midi:96,beat,duration:1,keyFifths:1});
notes.sort((a,b)=>a.beat-b.beat);
const p={title:'Synthetic phrase testing',bpm:120,meter:[4,4],notation:{measureStarts:[0,1,...Array.from({length:10},(_,i)=>5+4*i)]}};
const full=make(notes,p),snapshot=JSON.stringify(full.notes),compact=A.compactChart(full);
assert(compact);assert.equal(compact.register.whites,12);
const keys=compact.notes.map(n=>n.midi);
assert.deepEqual(keys.slice(1,9),keys.slice(9,17));assert.deepEqual(keys.slice(9,17),keys.slice(17,25));
assert.deepEqual(compact.notes.map(n=>A.soundingPitch(n,n.midi)),full.notes.map(n=>n.midi));
assert.deepEqual(compact.notes.map(n=>[n.at,n.end]),full.notes.map(n=>[n.at,n.end]));
assert.equal(JSON.stringify(full.notes),snapshot);assert.equal(compact.code,A.compactChart(make(notes,{...p,id:'other'})).code);
const judge=A.judge(compact);for(const n of compact.notes){judge.on(n.midi,n.at,'f');judge.off('f',n.at+n.targetDuration);}
assert.equal(judge.finish(compact.duration).points,10000);
// Odd phrase lengths and mixed meter are valid; preferences must not force a
// new octave every second or fourth measure.
const irregular=[60,62,64,65,67,69,71,72,74,76,77,79,81,83,84,86,88,89,91,93]
 .map((midi,i)=>({midi,beat:i*.5,duration:.5,keyFifths:i<9?0:3}));
const weird={...p,meter:[5,8],meters:[{beat:0,value:[5,8]},{beat:5,value:[7,8]}],notation:{measureStarts:[0,2.5,5,8.5,12]}};
const f=make(irregular,weird),c=A.compactChart(f);assert(c);assert.equal(c.notes.length,irregular.length);
assert(c.notes.every((n,i)=>n.midi>=c.register.lo&&n.midi<=c.register.hi&&(f.notes[i].midi-n.midi)%12===0));
assert.deepEqual(c.notes.map(n=>[n.at,n.end]),f.notes.map(n=>[n.at,n.end]));
// Performance and deterministic handling of a long repetitive input.
const long=Array.from({length:30000},(_,i)=>({midi:24+(i%24)*3%72,at:i*.12,end:(i+1)*.12,measure:Math.floor(i/8)}));
const start=performance.now(),mapped=A.phraseOctaves(long,60,79);
assert(mapped.every((m,i)=>m>=60&&m<=79&&(m-long[i].midi)%12===0));assert.equal(mapped.length,long.length);
console.log('PASS repeated octave themes, pickup, odd/mixed meter, original audio/time, perfect play, 30k attacks ('+Math.round(performance.now()-start)+'ms)');
// Fixed baseline from the previous release, for an unchanged synthetic chart.
const oldPiece={title:'Ranking legacy synthetic',bpm:120,meter:[4,4],notation:{measureStarts:[0,4,8]}};
const oldNotes=[60,64,67,72,77,81,84,72].map((midi,beat)=>({midi,beat,duration:1}));
const unchanged=make(oldNotes,oldPiece);
assert.equal(unchanged.code,'AR11-ed3d5bfb3b912fa7');
assert.equal(A.compactChart(unchanged).code,'AR11-ee45156dcb07a2ab');
