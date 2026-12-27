'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),A=require('../dist/piano-arcade.js');
const html=fs.readFileSync('dist/index.html','utf8'),ctx=vm.createContext({});
for(const s of [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]).filter(x=>x.includes('root.PulsoPlayback=Object.freeze')||x.includes('root.PulsoTimeline=')))vm.runInContext(s,ctx);
const p={title:'QA compacto',bpm:120,meter:[4,4],notation:{measureStarts:[0,4,8]}},clock=ctx.PulsoTimeline.timeline(p);
const right=[60,64,67,72,77,81,84,72].map((midi,beat)=>({midi,beat,duration:1})),left=[{midi:48,beat:0,duration:4}],full=A.challenge(p,right,left,clock),snapshot=JSON.stringify(full.notes);
const compact=A.compactChart(full);assert(compact);assert.equal(full.register.whites,15);assert.equal(compact.register.whites,12);
assert.equal(compact.notes.length,8);assert.equal(compact.autoMelody.length,0);assert.equal(compact.foldedCount,2);
assert.equal(compact.duration,full.duration);assert.equal(compact.endBeat,full.endBeat);assert.equal(compact.fullCode,full.code);assert.notEqual(compact.code,full.code);assert.match(compact.code,/^AR11-[a-f0-9]{16}$/);
assert.equal(A.compactChart(A.challenge({...p,id:'other'},right,left,clock)).code,compact.code);assert.equal(JSON.stringify(full.notes),snapshot);
assert(compact.notes.every((n,i)=>n.i===i&&n.midi>=compact.register.lo&&n.midi<=compact.register.hi));assert(compact.notes.filter(n=>Number.isInteger(n.soundingMidi)).every(n=>Math.abs(n.soundingMidi-n.midi)%12===0));assert.deepEqual(compact.notes.map(n=>A.soundingPitch(n,n.midi)),full.notes.map(n=>n.midi));
assert.deepEqual(compact.notes.map(n=>n.at),full.notes.map(n=>n.at));
let g=A.judge(compact);for(const n of compact.notes){g.on(n.midi,n.at,'f');g.off('f',n.at+n.targetDuration);}
assert.equal(g.finish(compact.duration).points,10000);
assert.equal(A.compactChart(A.challenge(p,[{midi:60,beat:0,duration:1},{midi:79,beat:1,duration:1}],[],clock)),null);
// No duplicate automatic tails when a long note is moved entirely outside the register.
const span=[{midi:36,beat:0,duration:2},...Array.from({length:8},(_,i)=>({midi:72+i%3,beat:i+.5,duration:.5})),{midi:96,beat:9,duration:1}];
const overlap=A.challenge({...p,notation:{measureStarts:[0,4,8,12]}},span,[],clock),v=A.compactChart(overlap);assert(v.notes.some(n=>n.soundingMidi===36));assert.deepEqual(v.continuations,overlap.continuations);
const B=require('../dist/practica-backup.js'),profile={id:'a',name:'QA',instrument:'piano',createdAt:'2026-03-01T10:00:00Z'},prefs={piano:{arcadeRecords:[{code:full.code,title:p.title,points:8000,best:4,when:1},{code:compact.code,title:p.title,points:10000,best:6,when:2}]}};
const backup=B.make(profile,{scores:[],attempts:[],expression:[],prefs},['piano']);assert.deepEqual(B.parse(JSON.stringify(backup),['piano']).data.prefs,prefs);
console.log('PASS deterministic 12-white-key compact window, folded display notes, original sounding pitches, unchanged full codes, separate marks and perfect scoring');
