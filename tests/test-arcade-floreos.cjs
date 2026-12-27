'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),A=require('../dist/piano-arcade.js');
const html=fs.readFileSync('dist/index.html','utf8'),ctx=vm.createContext({});
for(const s of [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]).filter(x=>x.includes('root.PulsoPlayback=Object.freeze')||x.includes('root.PulsoTimeline=')))vm.runInContext(s,ctx);
const p={title:'QA floreo',bpm:150,meter:[4,4],notation:{measureStarts:[0,4]}},clock=ctx.PulsoTimeline.timeline(p),n=(midi,beat,duration=1,expr)=>({midi,beat,duration,expr});
const melody=[n(60,0,.25),n(62,.25,.25),n(60,.5,1),n(65,1.5,.25),n(67,1.75,.25),n(69,2,.25),n(69,2.25,.25),n(69,2.5,1)];
const copy=JSON.stringify(melody),c=A.challenge(p,melody,[],clock);assert.equal(JSON.stringify(melody),copy);
assert.equal(c.ornamentCount,1);assert.equal(c.notes.length,6);assert(c.previousOrnamentCode&&c.previousOrnamentCode!==c.code);
const o=c.notes[0];assert(o.ornament&&!o.staccato);
assert.deepEqual(o.ornamentSources.map(n=>n.midi),[60,62,60]);assert(Math.abs(o.end-.6)<1e-8);
const audio=A.ornamentEvents(c,o,ctx.PulsoPlayback.plan,0);assert.equal(audio.length,3);assert.deepEqual(Array.from(audio,e=>e.note.midi),[60,62,60]);assert.deepEqual(Array.from(audio,e=>Math.round(e.on*1000)),[0,100,200]);
assert(audio.every(e=>e.autoLegato));
assert.deepEqual(Array.from(audio,e=>e.legatoIn),[false,true,true]);
assert.deepEqual(Array.from(audio,e=>e.legatoOut),[true,true,false]);
assert(audio[0].end>=audio[1].on&&audio[1].end>=audio[2].on);
assert(audio[0].end-audio[1].on<=.012+1e-8);
assert(Math.abs(audio[2].end-o.end)<1e-8);
assert.equal(A.ornamentEvents(c,o,ctx.PulsoPlayback.plan,.102).length,2);
assert.equal(A.ornamentEvents(c,o,ctx.PulsoPlayback.plan,.23).length,1);assert.equal(A.ornamentEvents(c,o,ctx.PulsoPlayback.plan,.7).length,0);
const all=A.judge(c);for(const n of c.notes){all.on(n.midi,n.at,'f');all.off('f',n.at+n.targetDuration);}
assert.equal(all.finish(c.duration).points,10000);
const miss=A.judge(c);miss.tick(.2);assert.equal(miss.states[0].status,'miss');assert.equal(miss.states[0].attack,null);
const short=A.judge(c);short.on(o.midi,o.at,'f');short.off('f',.10);assert.equal(short.states[0].status,'miss');
const ordinary=A.challenge(p,[n(60,0,.25),n(62,.25,.25),n(60,.5,.25),n(64,.75,1)],[],clock);assert.equal(ordinary.ornamentCount,undefined);assert.equal(ordinary.notes.length,4);
const staccato=A.challenge(p,[n(60,0,.25,{staccato:true}),n(62,.25,.25),n(60,.5,1)],[],clock);assert.equal(staccato.ornamentCount,undefined);
const slow=A.challenge({...p,bpm:100},[n(60,0,.25),n(62,.25,.25),n(60,.5,1)],[],ctx.PulsoTimeline.timeline({...p,bpm:100}));assert.equal(slow.ornamentCount,undefined);
// Even when a compact window folds the principal, all three sounds keep
// their original pitches and are gated by the touch.
const wide=[n(36,0,.25),n(38,.25,.25),n(36,.5,1),...Array.from({length:20},(_,i)=>n(72+i%4,2+i*.25,.25)),n(96,8,1)];
const w=A.challenge({...p,notation:{measureStarts:[0,4,8,12]}},wide,[],clock),v=A.compactChart(w);
assert.equal(w.ornamentCount,1);assert.equal(v.notes[0].soundingMidi,36);assert.deepEqual(v.notes[0].ornamentSources.map(n=>n.midi),[36,38,36]);
assert.equal(v.notes.length,w.notes.length);assert.equal(v.autoMelody.length,0);
console.log('PASS fast returning ornament only, exact original audio, separate scoring, no auto for ordinary runs, compact compatibility');
