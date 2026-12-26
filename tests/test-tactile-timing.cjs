'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const t=require('../dist/piano-timing.js'),near=(a,b)=>assert(Math.abs(a-b)<.00001,`${a} vs ${b}`);
const p=10000,origin=1700000000000;
const audio={currentTime:10.1,getOutputTimestamp:()=>({contextTime:9.99,performanceTime:10000}),baseLatency:.01,outputLatency:.1};
near(t.eventPerformanceTime(origin+9980,p,origin),9980);
near(t.renderTime(audio,9980,p,origin),10.08); // input callback delayed 20 ms
near(t.outputTime(audio,9980,p,origin),9.97); // audible clock, no double compensation
near(t.outputTime(audio,null,p,origin),9.99);
const fallback={currentTime:10.1,baseLatency:.01,outputLatency:.1};
near(t.outputTime(fallback,9980,p,origin),9.97);
near(t.outputTime({currentTime:10.1,getOutputTimestamp:()=>({contextTime:0,performanceTime:0})},9980,p,origin),10.08);
near(t.renderTime(null,9980,p,origin),9.98);
assert.deepEqual(t.calibrationResult([19,22,25,26,28,30,31,33]),{ok:true,ms:25,mad:4,count:8});
assert.equal(t.calibrationResult([10,20,30,40,50]).ok,false);
assert.equal(t.calibrationResult([-180,-135,-80,0,80,130,165,200]).ok,false);
assert.equal(t.calibrationResult([-22,-26,-30,-24,-25,-25,0,220]).ms,-25);
const html=fs.readFileSync('dist/index.html','utf8');
assert.match(html,/setInterval\(tick,25\)/);
assert.match(html,/clearInterval\(s\.metTimer\)/);
assert.match(html,/const at=touchScoreTime\(e\);markKeyDown\(m,at\);playTone[\s\S]*?captureOn\(m,at,id\)/);
assert.match(html,/captureOff\(touchScoreTime\(e\),id\)/);
// Grading: an actual -40 or +40 ms offset can be removed with calibration
// without changing the note duration or intervals.
const score=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(x=>x[1].includes('function gradeFirstTry(')),ctx={};
vm.runInNewContext(score[1],ctx);
const notes=[{midi:60,time:0,duration:.5},{midi:62,time:.5,duration:.5}];
const shifted=notes.map(n=>({...n,time:n.time+.095}));
assert(ctx.PulsoScore.grade(notes,shifted,{mode:'touch',level:'pulse',beatSeconds:.5,latencyMs:0}).pulse<100);
assert.equal(ctx.PulsoScore.grade(notes,shifted.map(n=>({...n,time:n.time-.095})),{mode:'touch',level:'pulse',beatSeconds:.5,latencyMs:0}).pulse,100);
console.log('Tactile timing: event timestamps, epoch normalization, audio output clock, fallback, median calibration, jitter rejection and pulse grading verified.');

const justOutsideOld=notes.map(n=>({...n,time:n.time+.067}));
const touch=ctx.PulsoScore.grade(notes,justOutsideOld,{mode:'touch',level:'pulse',beatSeconds:.5,latencyMs:0});
assert(touch.pulse===100&&touch.pulseToleranceMs===73);
assert(ctx.PulsoScore.grade(notes,justOutsideOld,{mode:'midi',level:'pulse',beatSeconds:.5,latencyMs:0}).pulse<100);
assert(touch.details.every(d=>d.elapsedMs===67),'tolerance must not change measured timing');
console.log('Additional 20 ms touch tolerance without changing measured offsets or MIDI scoring.');
