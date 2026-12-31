'use strict';
const assert=require('node:assert/strict'),E=require('../dist/piano-accompaniment.js'),R=require('../dist/expressive-rubato.js');
const clock={secAt:b=>.5*b,beatAt:t=>2*t,pulseAt:b=>({index:Math.floor(b)%4,count:4,unit:1,start:Math.floor(b),next:Math.floor(b)+1})};
const notes=[48,64,67,72].map(midi=>({midi,beat:0,duration:1}));
const input=notes.map(note=>({note,on:0,keyEnd:.5,end:.5,gain:1}));
const run=()=>E.phrasePass(input,{clock,endBeat:1,leadNotes:[notes[1]]});
const result=run();
assert.ok(result[1].gain>result[0].gain&&result[0].gain>result[3].gain&&result[3].gain<1);
assert.ok(Math.abs(result.reduce((sum,e)=>sum+e.gain,0)-4)<.005);
assert.deepEqual(result,run());assert.ok(input.every(e=>e.gain===1));
notes[1].expr={accent:true};assert.equal(run()[1].gain,1);
const rows=Array.from({length:64},(_,i)=>({beat:i/4,duration:.25,midi:60+i%5,voiceKey:'one'}));
for(const level of [0,.5,1,1.5]){
 globalThis.PracticaOutput={get:()=>({rubatoAmount:level})};
 const t=R.build(clock,rows,{endBeat:16});
 if(!level)assert.equal(t,clock);else assert.ok(t.rubato);
 assert.ok(Math.abs(t.secAt(16)-8)<1e-8);
 for(let i=1;i<=1024;i++){
  const beat=i/64;
  assert.ok(Math.abs(128*(t.secAt(beat)-t.secAt(beat-1/64))-1)<=.034001);
  assert.ok(Math.abs(t.beatAt(t.secAt(beat))-beat)<1e-6);
 }
}
