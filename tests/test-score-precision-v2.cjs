'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync('dist/index.html','utf8'),read=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a))),script=marker=>[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(x=>x[1].includes(marker))[1];
const c={};vm.runInNewContext(fs.readFileSync('dist/score-evaluation.js','utf8'),c);vm.runInNewContext(read('function performanceInputTime(','function audibleNow('),c);
const n=(midi,time,duration=.5)=>({midi,time,duration});
const grade=(xs,ys,opts={})=>c.PulsoScore.grade(xs,ys,{level:'pulse',mode:'touch',beatSeconds:.5,fixedRhythm:true,...opts});
const dense=[n(60,0,.12),n(60,.125,.12),n(60,.25,.12),n(64,.375,.12)];
for(const mode of ['touch','midi','mic'])assert.equal(grade(dense,dense,{mode}).total,100,mode);
const late=grade(dense,dense.map(x=>({...x,time:x.time+.052})));assert.equal(late.matched,4);assert(late.pulse<100);assert(late.details.every(x=>x.status==='late'));assert(late.details.every(x=>x.toleranceMs<52));
const ordinary=[n(60,0),n(62,.5),n(64,1)],shift=delta=>ordinary.map(x=>({...x,time:x.time+delta}));
assert.equal(grade(ordinary,shift(5),{level:'rhythm'}).matched,0);
assert.equal(grade(ordinary,shift(.13),{level:'rhythm'}).total,100);
assert(grade(ordinary,shift(.13)).total<100);
const quick=[n(60,0,.04),n(61,.04,.04),n(62,.08,.04),n(64,.5),n(67,.5)];
assert.equal(grade(quick,quick,{level:'rhythm'}).total,100,'no merging separate dense inputs into chord');
const chord=[n(60,0),n(64,0),n(67,0)],spread=[n(60,-.06),n(64,0),n(67,.06)];
assert.equal(grade(chord,chord).total,100);
for(const level of ['pulse','rhythm']){
 const result=grade(chord,spread,{level});assert.equal(result.matched,3);assert(result.rhythm<100);assert.equal(result.details[0].coordinationMs,-60);assert.equal(result.details[2].coordinationMs,60);assert.equal(result.details[0].status,'early');assert.equal(result.details[2].status,'late');
 const live=c.PulsoScore.createLive(chord,{level,mode:'touch',beatSeconds:.5});for(const a of spread)live.attack(a);
 assert.equal(live.state(0).value,'timing');assert.equal(live.state(1).value,'hit');assert.equal(live.state(2).value,'timing');
}
const missed=grade(chord,[n(60,0),n(60,.016),n(67,0)],{level:'rhythm'});assert.equal(missed.matched,2);assert.equal(missed.extra,1);assert.equal(missed.details[1].status,'miss');
const gapGood=grade(ordinary,[ordinary[0],ordinary[2]]),gapLate=grade(ordinary,[ordinary[0],n(64,1.18)]);assert(gapGood.rhythm>gapLate.rhythm,'interval across omission still measured');
for(const level of ['pulse','rhythm','notes']){
 const s={level,input:'mic',outputDelay:.11,micOffsetMs:85},raw=1.195,off=1.495;
 const a=c.performanceInputTime(s,raw),b=c.performanceInputTime(s,off);assert(Math.abs(a-(level==='notes'?raw:1))<1e-8);assert(Math.abs((b-a)-.3)<1e-8);
 s.micOffsetMs=-40;assert(Math.abs(c.performanceInputTime(s,1.07)-(level==='notes'?1.07:1))<1e-8,'negative offset corrects prematurely dated attacks');
 s.input='midi';assert(Math.abs(c.performanceInputTime(s,1.11)-(level==='notes'?1.11:1))<1e-8,'MIDI residual unaffected');
}
assert(h.includes("if(s.level!=='notes'&&s.input==='mic')s.end+=Math.max(0,s.micOffsetMs||0)/1000"));
assert(h.includes("s.input==='mic'?Math.max(0,s.micOffsetMs||0)/1000:0"));
console.log('Scoring precision v2: dense/repeated onsets, simultaneity, relative rhythm vs absolute pulse, late detached attacks, duplicate/omission, residual latency sign, release duration and modality isolation.');
