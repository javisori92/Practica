'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const A=require('../dist/piano-arcade.js');
const html=fs.readFileSync('dist/index.html','utf8'),ctx=vm.createContext({});
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
for(const s of scripts.filter(s=>s.includes('root.PulsoPlayback=Object.freeze')||s.includes('root.PulsoTimeline=')))vm.runInContext(s,ctx);
const n=(midi,beat,duration=.5,expr={},playback={})=>({midi,beat,duration,expr,playback});
const piece={title:'Prueba sintética',bpm:120,meter:[4,4],notation:{measureStarts:[0,4,8]}};
const melody=[n(72,0,8)],build=(rows,meta=piece)=>{const chart=A.challenge(meta,melody,rows,ctx.PulsoTimeline.timeline(meta)),plan=ctx.PulsoPlayback.plan(chart.backing,chart.clock.secAt,chart.endBeat);return {chart,plan,out:A.expressiveBacking(chart,plan)}};
const eq=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} vs ${b}`);
const rows=[n(48,0,.5,{dyn:'p'}),n(52,.5,.5),n(55,1,.5,{dyn:'f'}),n(50,1.5,.5),n(53,1.5,.5),n(57,1.5,.5),n(57,2,.5),n(60,2.5,.5,{staccato:true}),n(48,4,.5),n(55,5,.5)];
const copy=JSON.stringify(rows),{chart,plan,out}=build(rows);
assert.equal(JSON.stringify(rows),copy);
assert.equal(plan.length,out.length);
for(let i=0;i<plan.length;i++){
 assert.equal(out[i].note,plan[i].note);eq(out[i].on,plan[i].on);if(out[i].autoLegato)assert(out[i].keyEnd>out[i].on&&out[i].keyEnd<=out[i].end);else eq(out[i].keyEnd,plan[i].keyEnd);assert(out[i].end>=plan[i].end);
 // Dynamics remain the base level under the metric accents introduced in 1.1.203.
 const ratio=(out[i].velocityScale??1)/(plan[i].velocityScale??1);
 eq(out[i].gain,plan[i].gain*Math.pow(ratio,1.45));
}
assert(out[0].end>plan[0].end+0.12,'recognizable arpeggio sustains acoustically');
assert(out[0].end<=chart.clock.secAt(1.5)+1e-8&&chart.clock.secAt(1.5)-out[0].end<.015,'clear at chord change without an audible silence');
const repeated=out.find(e=>e.note.midi===57&&e.note.beat===1.5);
assert(repeated.end<=Math.max(plan.find(e=>e.note===repeated.note).end,chart.clock.secAt(2)-.025)+1e-8);
const staccato=out.findIndex(e=>e.note.expr.staccato);
eq(out[staccato].end,plan[staccato].end);
for(const i of [out.length-2,out.length-1])eq(out[i].end,plan[i].end); // isolated pitches separated by rests
assert.equal(A.expressiveBacking(chart,plan,false),plan); // off == original
assert.equal(chart.code,build(rows).chart.code);
assert.equal(A.judge(chart).finish(chart.duration+.22).points,A.judge(A.challenge(piece,melody,rows,ctx.PulsoTimeline.timeline(piece))).finish(chart.duration+.22).points);
function checkWrittenPedal({out,plan}){
 for(const [i,e] of out.entries()){
  // Automatic legato can close a short articulation gap without adding pedal.
  if(e.autoLegato && e.note.playback.sustainUntil==null){
   assert(Math.abs(e.end-plan[i].end)<.05);
   assert(e.end<=e.on+e.note.duration*.5+1e-8);
  }else eq(e.end,plan[i].end);
 }
}
const marked=build([n(48,0,.5,{}, {sustainUntil:1.75}),n(52,.5,.5),n(55,1,.5)]);
assert(marked.chart.explicitPedal);checkWrittenPedal(marked);
const metadataOnly=build(rows,{...piece,tracks:[{playbackPedals:[{beat:0,value:127}]}]});
assert(metadataOnly.chart.explicitPedal);checkWrittenPedal(metadataOnly);
const dynamics=build([n(48,0,.5,{}, {velocity:78,measuredVelocity:true}),n(52,.5,.5),n(55,1,.5)]);
eq(dynamics.out[0].end,dynamics.plan[0].end);
console.log('PASS expressive backing: unchanged attacks, written durations, current rules and dynamics ratios; arpeggio/harmony release, rests, repeated pitch, recorded velocity, explicit pedal, opt-out');
