'use strict';
// node tests/bench-harmony.cjs path/to/previous/dist [bars]
// Deterministic stress fixture. Compare detected pedal spans before timing.
const assert=require('node:assert/strict'),path=require('node:path');
const previous=require(path.resolve(process.argv[2],'piano-accompaniment.js'));
const current=require('../dist/piano-accompaniment.js');
const bars=Number(process.argv[3])||500;
const clock={secAt:t=>t*.5,pulseAt:b=>({index:Math.floor(b)%4,unit:1,count:4,next:Math.floor(b)+1,start:Math.floor(b)})};
const events=[];
for(let i=0;i<bars*4;i++){
 for(const pitch of [48,52,55,72]){
  const note={beat:i,duration:1,midi:pitch+Math.floor(i/4)%3,hand:pitch===72?'right':'left'};
  events.push({note,on:i*.5,end:i*.5+.46,keyEnd:i*.5+.46});
 }
}
function run(engine){
 const t=performance.now();
 const spans=engine.harmonicSegments(events,{clock,endBeat:bars*4});
 return {ms:performance.now()-t,spans};
}
const times=[[],[]];
for(let r=0;r<12;r++){
 const order=r%2?[previous,current]:[current,previous];
 const [a,b]=order.map(run);
 assert.deepEqual(a.spans,b.spans);
 assert.ok(a.spans.length>0);
 if(r>=3){times[r%2?0:1].push(a.ms);times[r%2?1:0].push(b.ms);}
}
const [beforeMs,afterMs]=times.map(row=>Number(row.sort((a,b)=>a-b)[4].toFixed(2)));
console.log({notes:events.length,matched:true,beforeMs,afterMs});
