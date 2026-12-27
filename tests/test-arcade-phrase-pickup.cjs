'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const A=require('../dist/piano-arcade.js'),E=require('../dist/arcade-compact-editor.js');
const html=fs.readFileSync('dist/index.html','utf8'),ctx=vm.createContext({});
for(const s of [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]).filter(x=>x.includes('root.PulsoTimeline=')))vm.runInContext(s,ctx);
const timeline=p=>ctx.PulsoTimeline.timeline(p);
const metric=(meter,measureStarts,end,extra={})=>{const p={meter,bpm:120,notation:{measureStarts,end},...extra};const clock=timeline(p);return {p,clock,boundaries:A.phraseMetricBoundaries(clock,end)};};
const regularStarts=(pickup,bar,count)=>pickup?[0,...Array.from({length:count},(_,i)=>pickup+i*bar)]:Array.from({length:count+1},(_,i)=>i*bar);
const four=metric([4,4],regularStarts(1,4,36),143.5);
assert.equal(four.clock.pickup,1);
for(const [bars,beat,level] of [[2,8,2],[4,16,4],[8,32,8],[16,64,16],[32,128,32]]){
 const row=four.boundaries.find(x=>x.bars===bars);assert.equal(row.beat,beat);assert.equal(row.downbeat,beat+1);assert.equal(row.level,level);
}
// 4/4 pickup quarter-note: compás 4 starts at 13; its third beat
// starts at 15, and its fourth beat at 16 is the next pickup.
assert.equal(four.boundaries.find(x=>x.bars===4).measure,4);
for(const meter of [[3,4],[6,8]]){
 const half=metric(meter,regularStarts(.5,3,10),30);
 assert.equal(half.clock.pickup,.5);assert.equal(half.boundaries.find(x=>x.bars===4).beat,12);
 assert.equal(half.boundaries.find(x=>x.bars===4).downbeat,12.5);
}
const no=metric([4,4],regularStarts(0,4,10),40);assert.equal(no.clock.pickup,0);assert.equal(no.boundaries.find(x=>x.bars===4).beat,16);assert.equal(no.boundaries.find(x=>x.bars===4).downbeat,16);
const explicitlyNone=metric([4,4],regularStarts(1,4,10),40,{pickup:false});assert.equal(explicitlyNone.clock.pickup,0);assert.equal(explicitlyNone.boundaries.find(x=>x.bars===4).beat,17);
const mixed=metric([4,4],[0,1,5,9,12,15,18,21],24,{meters:[{beat:0,value:[4,4]},{beat:9,value:[3,4]}]});
assert.equal(mixed.boundaries.find(x=>x.bars===4).beat,14);assert.equal(mixed.boundaries.find(x=>x.bars===4).downbeat,15);
// Performed repeated visits with complementary short final bars
// and separate returning pickups: never subtract the pickup twice.
const repeated=metric([4,4],[0,1,5,9,13,16,17,21,25,29,32,33,37],41);
assert.deepEqual(repeated.boundaries.filter(x=>x.level>=4).map(x=>x.beat),[16,32]);
assert.deepEqual(repeated.boundaries.filter(x=>x.level>=4).map(x=>x.offset),[0,0]);
// An actual terminal pickup-sized short bar isn't a repeat entrance.
const short=metric([4,4],[0,1,5,9,13,17],18);assert.equal(short.boundaries.find(x=>x.bars===4).beat,16);assert(short.boundaries.every(x=>x.beat<18));
const complement=metric([4,4],[0,1,5,9,13],16);assert(!complement.boundaries.some(x=>x.beat>=16));
// Fixed synthetic, randomly constructed pitches, not an existing melody.
// This case previously switched at compás 5's downbeat; the new metric
// evidence permits the octave shift as the next pickup enters instead.
const p={title:'Synthetic phrase',bpm:120,meter:[4,4],notation:{measureStarts:Array.from({length:11},(_,i)=>i?i*4-3:0),end:40}},clock=timeline(p);
const pitches=[65,67,65,60,62,64,64,65,64,65,67,64,76,64,67,71,83,79,83,83,84,83,79,84,72,69,81,79,71,81,71,79,84,72,81,71,77,84,67,77],right=pitches.map((midi,beat)=>({midi,beat,duration:1}));
const full=A.challenge(p,right,[],clock),map=A.compactAutomatic(full),compact=A.compactChart(full);
assert.equal(full.code,'AR11-9107c21c017a1afe'); // 1.1.122 identity, unchanged
assert.notEqual(compact.code,'AR11-c451c931a8fb24a7'); // old automatic mapping, actually changed
assert.equal(map.keys[15]-pitches[15],0);assert.equal(map.keys[16]-pitches[16],-12);assert.equal(map.keys[17]-pitches[17],-12);
assert.deepEqual(compact.notes.map(n=>A.soundingPitch(n,n.midi)),pitches);assert.deepEqual(compact.notes.map(n=>[n.at,n.end]),full.notes.map(n=>[n.at,n.end]));
// A held note crossing the preferred boundary remains indivisible.
const long=right.filter(n=>n.beat!==16).map(n=>n.beat===15?{...n,duration:2}:n),withHold=A.challenge(p,long,[],clock);
const i=withHold.sourceTargets.findIndex(n=>n.beat===15);
const compactHold=A.compactChart(withHold);
assert.equal(withHold.sourceTargets[i].duration,2);
assert.deepEqual(compactHold.notes.map(n=>[n.at,n.end]),withHold.notes.map(n=>[n.at,n.end]));
assert.deepEqual(compactHold.notes.map(n=>A.soundingPitch(n,n.midi)),withHold.notes.map(n=>n.midi));
// A prior manual map that happens to match the new automatic suggestion
// keeps its 1.1.122 manual record identity and only resets by explicit action.
const saved={...full,arcadeCompact:map},manual=A.compactChart(saved);
assert.equal(manual.code,'AR11-12337b0918af8b8f');assert.equal(manual.manualCompact,true);assert(A.validCompactMap(full,map));
// The previous editor stays unchanged: a converged saved map appears
// automatic there, but it does not overwrite the persisted manual chart.
const editor=E.createModel(A,saved);assert.equal(editor.changed,false);assert.equal(editor.manual,false);
assert.deepEqual(editor.draft,map);
assert.equal(A.compactChart(saved).code,manual.code);
console.log('PASS pickup-aware 2/4/8/16/32 phrases, fractional and absent pickup, mixed meter, repeated complementary bars, short ending, held-note integrity, automatic shift at beat 16 and preserved manual identity');
