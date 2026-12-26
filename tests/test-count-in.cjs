'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('dist/index.html','utf8'),read=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const timeline=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(x=>x[1].includes('function pulseFor(meter)'))[1];
const score=fs.readFileSync('dist/score-evaluation.js','utf8');
let events=[];
const ctx={playTone:(m,time)=>{events.push({m,time});return {}},Math};
vm.createContext(ctx);vm.runInContext(timeline+score+read('function countInNumber(','function advanceRecital(')+read('function advanceLessonClicks(','function expressionEligible('),ctx);
for(const [n,d] of [[2,4],[3,4],[4,4],[6,8],[9,8],[12,8],[2,2]]){
 const clock=ctx.PulsoTimeline.timeline({bpm:120,meter:[n,d]});assert.equal(clock.leadCount,n);
 assert.equal(clock.leadBeats,4/d);assert.equal(clock.leadUnit,2/d);
 const countAt=5,start=countAt+n*clock.leadUnit;
 assert.equal(ctx.countInNumber(clock,countAt,4.99),null);
 for(let i=0;i<n;i++)assert.equal(ctx.countInNumber(clock,countAt,countAt+i*clock.leadUnit),n-i);
 assert.equal(ctx.countInNumber(clock,countAt,start),0);
 for(const level of ['rhythm','pulse']){
   const s={level,met:clock,metronome:false,clickStep:0,countAt,start,end:2,musicEnd:1.6,clicks:[]};
   events=[];for(let t=countAt-.20;t<start+2;t+=.025)ctx.advanceLessonClicks(s,t);
   assert.equal(events.length,n,level+' '+n+'/'+d+' includes an audible full bar even with the performance click off');
   events.forEach((v,i)=>{assert(Math.abs(v.time-(countAt+i*clock.leadUnit))<1e-8);assert.equal(v.m,i===0?1:0)});
 }
}
const written=[{midi:60,time:0,duration:.5},{midi:62,time:.5,duration:.5},{midi:64,time:1,duration:.5}];
const play=written.map(n=>({...n,time:n.time+.09}));
const slow=written.map(n=>({...n,time:n.time*1.6,duration:n.duration*1.6}));
const opts={level:'rhythm',mode:'touch',beatSeconds:.5,fixedRhythm:true};
assert.equal(ctx.PulsoScore.grade(written,play,opts).total,100,'constant offset is not absolute pulse in Rhythm');
assert(ctx.PulsoScore.grade(written,slow,opts).rhythm<100,'tempo mismatch is now measured');
assert.equal(ctx.PulsoScore.grade(written,slow,{...opts,fixedRhythm:false}).rhythm,100,'legacy free rhythm remains separate in score engine');
assert.match(html,/s\.start=s\.level!=='notes'\?s\.countAt\+met\.leadDuration:now\(\)/);
assert.match(html,/if\(s\.level!=='notes'&&t<s\.start-/);
assert.match(html,/group:s\.level!=='notes'\?undefined:targetStep/);
assert.match(html,/if\(dt>=s.end\)finish\(true\)/);
assert.match(html,/s\.level!=='notes'\)s\.accomp\.startContinuous/);
console.log('Full audible count-in: 2/4, 3/4, 4/4, 6/8, 9/8, 12/8 and 2/2; automatic Rhythm, untagged attacks, fixed tempo and relative scoring.');
// A real lesson, not just a recital, follows the changing beat-count map.
// This uses only silent timing callbacks with no generated/played music.
const lessonSource=read('function lessonClock(','function indication(');
const meterPiece={bpm:90,meter:[4,4],meters:[{beat:0,value:[4,4]},{beat:4,value:[3,4]},{beat:10,value:[6,8]}],notation:{measureStarts:[0,4,7,10,13,16],end:16},tracks:[{}]};
Object.assign(ctx,{piece:meterPiece,part:0,segment:'all',writtenBounds:()=>[7,13]});
vm.runInContext(lessonSource,ctx);
const mixedClock=ctx.lessonClock(120);
assert.equal(mixedClock.leadCount,4);assert.equal(mixedClock.pulseAt(4).count,3);assert.equal(mixedClock.pulseAt(7).index,0);assert.equal(mixedClock.pulseAt(10).count,6);assert.equal(mixedClock.pulseAt(10.5).index,1);
const sm={level:'pulse',met:mixedClock,metronome:true,clickStep:0,countAt:5,start:7,end:8.42,musicEnd:8,clicks:[]};
events=[];for(let t=4.8;t<15.2;t+=.025)ctx.advanceLessonClicks(sm,t);
const performed=events.filter(e=>e.time>=7-1e-8).map(e=>[Math.round((e.time-7)*2000)/1000,e.m]);
assert.deepEqual(performed,[[0,1],[1,0],[2,0],[3,0],[4,1],[5,0],[6,0],[7,1],[8,0],[9,0],[10,1],[10.5,0],[11,0],[11.5,0],[12,0],[12.5,0],[13,1],[13.5,0],[14,0],[14.5,0],[15,0],[15.5,0]]);
ctx.segment='1';const fragmentClock=ctx.lessonClock(120);
assert.equal(fragmentClock.leadCount,3,'count-in uses the fragment first meter');
assert.equal(fragmentClock.pulseAt(0).index,0);assert.equal(fragmentClock.pulseAt(3).count,6);assert.equal(fragmentClock.pulseAt(3).index,0);
assert.equal(fragmentClock.pulseAt(3.5).unit,.5);
// Silence remains silence while the click toggle is off; turning it on must
// not replay missed ticks, and still resumes on the current measure.
const st={level:'rhythm',met:mixedClock,metronome:false,clickStep:0,countAt:5,start:7,end:8.42,musicEnd:8,clicks:[]};
events=[];for(let t=4.8;t<10.35;t+=.025)ctx.advanceLessonClicks(st,t);
st.metronome=true;for(let t=10.35;t<11;t+=.025)ctx.advanceLessonClicks(st,t);
assert.equal(events.filter(e=>e.time>=7).length,2);assert.equal(events.filter(e=>e.time>=7)[0].time,10.5);assert.equal(events.filter(e=>e.time>=7)[0].m,1);
console.log('Mixed meter: practice 4/4 → 3/4 → 6/8, accents, subdivisions, fragment and live toggle.');
// A written pickup occupies the end of the opening metric bar. Use only
// its missing beats as the count-in and never accent the pickup itself.
vm.runInContext(read('function scheduleRecitalClicks(','function startMetroClock('),ctx);
for(const [meter,pickup,leadCount,leadOffset,pickupIndex,firstPulse] of [[[4,4],1,3,3,3,0],[[4,4],.5,4,3.5,3,.5],[[3,4],1,2,2,2,0],[[6,8],.5,5,2.5,5,0]]){
 const length=meter[0]*4/meter[1],clock=ctx.PulsoTimeline.timeline({bpm:120,meter,notation:{measureStarts:[0,pickup,pickup+length]}});
 assert.equal(clock.pickup,pickup);assert.equal(clock.leadCount,leadCount);assert.equal(clock.leadDuration,leadOffset*.5);assert.equal(clock.leadMeterCount,meter[0]);assert.equal(clock.firstPulse,firstPulse);
 assert.equal(clock.pulseAt(0).index,pickupIndex);assert.equal(clock.pulseAt(pickup).index,0);
 const countAt=5,start=countAt+clock.leadDuration;
 assert.equal(ctx.countInNumber(clock,countAt,start-1e-5),1);assert.equal(ctx.countInNumber(clock,countAt,start),0);
 for(const metronome of [false,true]){
  const s={level:'pulse',met:clock,metronome,clickStep:0,countAt,start,end:3,musicEnd:3,clicks:[]};
  events=[];for(let t=4.8;t<start+pickup*.5+.2;t+=.025)ctx.advanceLessonClicks(s,t);
  const before=events.filter(e=>e.time<start-1e-8),after=events.filter(e=>e.time>=start-1e-8);
  assert.equal(before.length,leadCount);assert.equal(before[0].m,1);assert(before.slice(1).every(e=>e.m===0));
  if(!metronome)assert.equal(after.length,0);else{
   assert(Math.abs(after[0].time-(start+firstPulse*.5))<1e-8);
   const strong=after.find(e=>e.m===1);assert(Math.abs(strong.time-(start+pickup*.5))<1e-8);
  }
 }
 const recital={clock,clickStep:0,countAt,start,clicks:[]};events=[];for(let t=4.8;t<start+3;t+=.025)ctx.scheduleRecitalClicks(recital,t);assert.equal(events.length,leadCount);
}
const noPickup=ctx.PulsoTimeline.timeline({bpm:120,meter:[4,4],notation:{measureStarts:[0,1,5]},pickup:false});assert.equal(noPickup.leadCount,4,'an artificial MIDI fragment must not imply a pickup');
ctx.piece={bpm:90,meter:[4,4],notation:{measureStarts:[0,1,5,9],end:13},tracks:[{}]};ctx.segment='all';assert.equal(ctx.lessonClock(120).leadCount,3);
ctx.segment='1';ctx.writtenBounds=()=>[5,13];assert.equal(ctx.lessonClock(120).leadCount,4);
console.log('Pickup: quarter/eighth anacrusis in 4/4, 3/4 and 6/8; actual downbeat, no premature click, recital and selected range.');
