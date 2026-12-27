'use strict';
const assert=require('node:assert/strict'),A=require('../dist/piano-arcade.js'),fs=require('fs'),vm=require('vm');
const h=fs.readFileSync('dist/index.html','utf8'),ctx={};vm.runInNewContext(h.slice(h.lastIndexOf('(function(root)',h.indexOf('function validMeter(v)')),h.indexOf('</script>',h.indexOf('root.PulsoTimeline='))),ctx);
const p={title:'QA touch',bpm:120,meter:[4,4],notation:{measureStarts:[0,4,8]}},clock=ctx.PulsoTimeline.timeline(p),n=(midi,beat,duration)=>({midi,beat,duration});
const c=A.challenge(p,[n(60,0,.25),n(62,.25,.5),n(64,.75,1),n(65,1.75,2),n(67,3.75,4)],[],clock);
assert.equal(c.notes[0].length,.125);assert.ok(Math.abs(c.notes[0].minimum-.125*.35)<1e-8);assert.equal(c.notes[0].fullRatio,.65);
assert(c.notes[1].fullRatio>.65&&c.notes[1].fullRatio<.75);assert.equal(c.notes[2].fullRatio,.75);assert.equal(c.notes[3].minimum,c.notes[3].targetDuration*.75);
const game=A.judge(c);
for(const note of c.notes){assert(game.on(note.midi,note.at,'n'+note.i));game.off('n'+note.i,note.at+note.targetDuration*note.fullRatio);}
assert.equal(game.finish(c.duration).points,10000);assert.equal(game.metrics().best,c.notes.length);
function single(row){return A.judge({notes:[row],duration:row.end+1});}
let note=c.notes[0],g=single(note);g.on(note.midi,note.at,'a');g.off('a',note.at+note.minimum);assert.equal(g.metrics().correct,1);assert(g.metrics().durationPoints>0&&g.metrics().durationPoints<3400);
g=single(note);g.on(note.midi,note.at,'a');g.off('a',note.at+note.minimum-.001);assert.equal(g.metrics().missed,1);
let long={i:0,midi:60,at:0,end:1,length:1,targetDuration:1,minimum:.75,long:true,fullRatio:.75,weight:1,window:.18,staccato:false};
g=single(long);g.on(60,.075,'a');g.off('a',.9);assert.equal(g.metrics().correct,1);assert.equal(g.metrics().durationPoints,3400);assert(g.metrics().attackPoints<5100);
g=single(long);g.on(60,0,'a');g.tick(.5);const progress=g.metrics().durationPoints;g.tick(.7);assert(g.metrics().durationPoints>progress);g.off('a',.75);assert.equal(g.metrics().points,10000);
g=single(long);g.on(60,.5,'a');g.off('a',.75);assert.equal(g.metrics().durationPoints,1700);assert.equal(g.metrics().attackPoints,0);assert.equal(g.metrics().streak,0);assert.equal(g.metrics().missed,1);
g=single(long);g.on(60,.5,'a');g.off('a',.625);assert.equal(g.metrics().durationPoints,850);
g=single(long);assert.equal(g.on(60,.75,'a'),null);assert.equal(g.finish(2).points,0);
g=single(long);g.on(60,0,'a');g.tick(.95);g.off('a',.7);assert.equal(g.metrics().missed,1,'real release timestamp corrects queued render');
const repeat=A.challenge(p,[n(60,0,.25),n(60,.25,.25),n(60,.5,.25)],[],clock);
for(const x of repeat.notes){const visual=A.repeatGeometry(x,400);assert(visual.end+1e-9>=x.at+x.targetDuration*x.fullRatio);}
assert.match(c.code,/^AR11-/);assert.match(c.previousGoldCode,/^AR6-/);
console.log('PASS rapid touch tolerance, 75% long full points, partial sustain, late hit no double penalty, recovery ends at written threshold, no reused attacks, repeat geometry and rule isolation.');
// 40 ms release grace only for long notes with a valid attack.
g=single(long);g.on(60,0,'a');g.off('a',.71);assert.equal(g.metrics().correct,1);assert.equal(g.metrics().points,10000);
g=single(long);g.on(60,0,'a');g.off('a',.709);assert.equal(g.metrics().missed,1);assert(g.metrics().durationPoints<3400);
g=single(long);g.on(60,0,'a');g.tick(.98);g.off('a',.71);assert.equal(g.metrics().correct,1);assert.equal(g.metrics().points,10000);
g=single(long);g.on(60,.5,'a');g.off('a',.71);assert.equal(g.metrics().correct,0);assert.equal(g.metrics().attackPoints,0);assert(g.metrics().durationPoints<1700);
const shortFinal={...long,end:.2,length:.2,targetDuration:.2,minimum:.15};
g=single(shortFinal);g.on(60,0,'a');g.off('a',.129);assert.equal(g.metrics().missed,1,'grace capped at 10% of available length');
g=single(shortFinal);g.on(60,0,'a');g.off('a',.13);assert.equal(g.metrics().correct,1);
console.log('PASS 40 ms grace, short-note cap, late recovery unchanged and corrected delayed release.');
