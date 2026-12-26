'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('dist/index.html','utf8');
const program=fs.readFileSync('dist/score-evaluation.js','utf8');
const context={};
vm.runInNewContext(program,context);
const written=(midi,time)=>({midi,time,duration:.5});
const p=(midi,group,time)=>({midi,group,time,duration:.5});
const W=[written(60,0),written(62,1),written(60,2),written(64,3)];
const grade=(expected,actual,mode='touch')=>context.PulsoScore.grade(expected,actual,{level:'notes',firstAttempt:true,mode});
const counts=x=>[x.notesResult.correct,x.notesResult.wrong,x.notesResult.omitted];
const labels=x=>Array.from(x.details,d=>d.status);
for(const mode of ['touch','mic']){
 const r=grade(W,[p(61,0,0),p(61,0,.2),p(60,0,.4),p(62,1,1),p(60,2,2),p(64,3,3)],mode);
 assert.equal(r.total,75);
 assert.deepEqual(counts(r),[3,1,0]);
 assert.deepEqual(labels(r),['wrong','hit','hit','hit']);
 assert.equal(r.details[0].corrected,true);
}
const incomplete=grade(W,[p(60,0,0),p(66,1,1)]);
assert.deepEqual(counts(incomplete),[1,1,2]);
assert.deepEqual(labels(incomplete),['hit','wrong','miss','miss']);
assert.equal(incomplete.details[1].corrected,false);
const chord=[written(60,0),written(64,0),written(67,0),written(60,1)];
let r=grade(chord,[p(67,0,0),p(63,0,0),p(63,0,.02),p(64,0,.07),p(60,0,.1),p(60,1,.25),p(72,2,.3)]);
assert.deepEqual(counts(r),[3,1,0]);
assert.deepEqual(labels(r),['hit','wrong','hit','hit']);
r=grade(chord,[p(67,0,0),p(60,0,.02),p(60,0,.07),p(64,0,.08),p(60,1,.2)]);
assert.equal(r.total,100);
assert.deepEqual(counts(r),[4,0,0]);
assert.deepEqual(counts(grade(W,[])),[0,0,4]);
// Do not give a perfect score when one error survives rounding on a long piece.
const long=Array.from({length:300},(_,i)=>written(60,i));
assert.equal(grade(long,[p(61,0,0),...long.map((n,i)=>p(n.midi,i,i+.01))]).total,99);
for(const level of ['pulse','rhythm']){
 const other=context.PulsoScore.grade(W,W.map((n,i)=>({...n,group:i})),{level,firstAttempt:true});
 assert.equal(other.notesResult,undefined);
 assert.equal(other.matched,4);
}
const correctedRhythm=context.PulsoScore.grade(W,[p(61,0,0),p(60,0,.2),p(62,1,1),p(60,2,2),p(64,3,3)],{level:'rhythm',mode:'mic'});
assert.equal(correctedRhythm.details[0].corrected,true);
assert.equal(correctedRhythm.details[1].corrected,undefined);
assert.equal(correctedRhythm.matched,4);assert.equal(correctedRhythm.extra,1);assert.equal(correctedRhythm.notesResult,undefined);
console.log('Primer intento: espera, corrección, repetición, acordes, omisiones, micro/táctil y otros modos verificados.');
const polyExtra=context.PulsoScore.grade([written(60,0),written(64,0),written(67,1)],[p(60,0,0),p(64,0,.01),p(65,0,.02),p(67,1,1)],{level:'notes',firstAttempt:true,polyphonic:true,mode:'mic'});
assert.deepEqual(counts(polyExtra),[2,1,0]);assert.equal(polyExtra.details[1].corrected,true);assert.equal(polyExtra.details[2].status,'hit');
