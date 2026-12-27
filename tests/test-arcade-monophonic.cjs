'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),A=require('../dist/piano-arcade.js');
const html=fs.readFileSync('dist/index.html','utf8'),ctx=vm.createContext({});
for(const s of [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]).filter(x=>x.includes('root.PulsoPlayback=Object.freeze')||x.includes('root.PulsoTimeline=')))vm.runInContext(s,ctx);
const n=(midi,beat,duration=1,expr)=>({midi,beat,duration,expr}),p={title:'QA overlap',bpm:120,meter:[4,4],notation:{measureStarts:[0,4,8]}},clock=ctx.PulsoTimeline.timeline(p);
const right=[n(60,0,4),n(64,1,3),n(67,2,1),n(60,5,1)],left=[n(48,0,4)],copy=JSON.stringify({right,left});
const c=A.challenge(p,right,left,clock),eq=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} vs ${b}`);
assert.equal(JSON.stringify({right,left}),copy,'original score immutable');
assert.equal(c.notes.length,4);assert.deepEqual(c.notes.map(n=>n.midi),[60,64,67,60]);assert.equal(c.continuations.length,2);
assert(c.notes.slice(0,-1).every((n,i)=>n.end<=c.notes[i+1].at+1e-8&&n.at+n.targetDuration<=c.notes[i+1].at+1e-8));
assert.equal(c.notes[0].handoffAt,c.notes[1].at);assert.equal(c.notes[1].handoffAt,c.notes[2].at);assert.equal(c.notes[2].handoffAt,undefined);
const tails=A.continuationEvents(c,ctx.PulsoPlayback.plan);
assert.equal(tails.length,2);eq(tails[0].on,.5);eq(tails[1].on,1);
for(const e of tails){assert(e.end>e.on&&e.arcadeContinuationAge>0&&e.note.arcadeContinuation);assert(e.end<=clock.secAt(4));}
assert.equal(c.backing.length,1);eq(c.duration,4);
const judge=A.judge(c);for(const n of c.notes){judge.on(n.midi,n.at,'finger');judge.off('finger',n.at+n.targetDuration*(n.fullRatio??.75)+1e-7);}
assert.equal(judge.finish(c.duration).points,10000,'one finger can attain full score');
assert.match(c.code,/^AR11-/);assert.match(c.previousMonoCode,/^AR10-/);
assert.equal(A.challenge({...p,id:'other'},right,left,clock).code,c.code);
// Same pitch reattack does not create an automatic duplicate; a lower note
// beneath the written upper voice remains normal accompaniment.
const repeated=A.challenge(p,[n(60,0,4),n(60,1,1),n(59,1.5,.25),n(65,2,1)],[],clock);
assert.equal(repeated.continuations.length,0);eq(repeated.notes[0].end,.5);assert(repeated.backing.some(n=>n.midi===59));
// Written staccato that ended before the next attack must not be sustained automatically.
const staccato=A.challenge(p,[n(60,0,4,{staccato:true}),n(64,3,1)],[],clock);
assert.equal(A.continuationEvents(staccato,ctx.PulsoPlayback.plan).length,0);
// Preserve old chart identifiers and playing duration across the rules change.
assert.equal(c.previousMonoCode,'AR10-7f709ec4ad10d312');
console.log('PASS monophonic Arcade targets, one-finger full score, original tails/articulations, previous code, same-pitch reattacks');
