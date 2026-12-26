'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),A=require('../dist/piano-arcade.js');
const html=fs.readFileSync('dist/index.html','utf8'),ctx={};vm.runInNewContext(html.slice(html.lastIndexOf('(function(root)',html.indexOf('function validMeter(v)')),html.indexOf('</script>',html.indexOf('root.PulsoTimeline='))),ctx);const timeline=ctx.PulsoTimeline.timeline;
const row=(i,midi,at,end,extra={})=>({i,midi,at,end,length:end-at,targetDuration:end-at,minimum:(end-at)*.75,fullRatio:.75,weight:1,window:.18,staccato:false,...extra});
const chart={notes:[row(0,60,0,2)],duration:2};
let g=A.judge(chart);g.on(60,.7,'late');assert(g.states[0].recovered);assert.equal(g.metrics().attackPoints,0);assert.equal(g.metrics().streak,0);g.tick(1.4);assert(g.metrics().durationPoints>0);g.off('late',2.4);let r=g.finish(2.4);assert.deepEqual([r.attackPoints,r.durationPoints,r.streakPoints,r.correct,r.missed,r.extra,r.recoveredNotes,r.recoveredDurationPoints],[0,2210,0,0,1,0,1,2210]);
g=A.judge(chart);g.on(60,.7,'a');g.off('a',1.2);assert.equal(g.metrics().durationPoints,1381);assert.equal(g.on(60,1.3,'b'),null,'no repeated recovery');g.off('b',2);assert.equal(g.finish(2).durationPoints,1381);
g=A.judge(chart);assert.equal(g.on(60,2,'a'),null);assert.equal(g.finish(2.3).points,0);
g=A.judge({notes:[row(0,60,0,2,{staccato:true})],duration:2});assert.equal(g.on(60,.7,'a'),null,'staccato is only attack');assert.equal(g.finish(2.3).points,0);
g=A.judge(chart);g.on(60,.17,'a');g.off('a',2.17);assert(g.finish(2.4).attackPoints>0,'within window normal scoring');
g=A.judge({notes:[row(0,60,0,.7),row(1,60,.7,1.4)],duration:1.4});g.on(60,.64,'a');g.off('a',1.34);r=g.finish(1.7);assert.equal(r.correct,1);assert.equal(r.missed,1);assert.equal(r.recoveredNotes,undefined);assert.equal(g.states[1].attack,.64,'timely next note takes priority over late prior one');
g=A.judge({notes:[row(0,60,0,2,{targetDuration:1.8})],duration:2});g.on(60,.7,'a');g.off('a',2.2);assert.equal(g.finish(2.3).durationPoints,Math.round(3400*1.1/1.8));
const n=(midi,beat,duration=1)=>({midi,beat,duration});const p={title:'QA Relative',bpm:120,meter:[4,4],notation:{measureStarts:Array.from({length:9},(_,i)=>i*4)}};const uniform=[];for(let i=0;i<8;i++)for(let j=0;j<16;j++)uniform.push(n(60+j%4,i*4+j*.25,.25));let c=A.challenge(p,uniform,[],timeline(p));assert.equal(c.goldMeasures.length,0);assert(!c.notes.some(x=>x.gold));
const leap=[];for(let i=0;i<32;i++)leap.push(n(i===13?79:60+i%3,i));c=A.challenge(p,leap,[],timeline(p));assert(c.notes[13].gold,'rare large jump');assert(c.goldMeasures.length<=3);assert(c.notes.filter(x=>x.gold).length<c.notes.length/2);
// Same large jumps throughout are not special merely because they are large.
const leapUniform=Array.from({length:32},(_,i)=>n(i%2?72:60,i));c=A.challenge(p,leapUniform,[],timeline(p));assert.equal(c.goldMeasures.length,0);
const backing=Array.from({length:128},(_,i)=>n(40,i*.25,.25));c=A.challenge(p,Array.from({length:32},(_,i)=>n(60+i%3,i)),backing,timeline(p));assert.equal(c.goldMeasures.length,0,'accompaniment does not count');
console.log('AR8: late remaining duration only, no attack or streak, caps, re-use, staccato, next attack priority, relative gold and accompaniment isolation.');
