'use strict';
const assert=require('node:assert/strict');
const timing=require('../dist/piano-timing.js'),near=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} vs ${b}`);
let now=10000,lag=1.3,stale=0,frozen=null;
const origin=1700000000000;
const audio={state:'running',baseLatency:.01,outputLatency:.02,get currentTime(){return now/1000},getOutputTimestamp(){return frozen||{contextTime:(now-stale)/1000-lag,performanceTime:now-stale}}};
const wait=async ms=>{now+=ms};
(async()=>{
 for(const normal of [0,.02,.12,.35,.79,.8]){
  now=10000;lag=normal;const clock=timing.createArcadeOutputClock();await clock.prime(audio,true,()=>now,wait);
  for(const stamp of [null,now-30,origin+now-10])near(clock.time(audio,stamp,now,origin,true),timing.outputTime(audio,stamp,now,origin));
 }
 // Reported latency 30ms disagrees with a fresh, advancing 1300ms output clock.
 lag=1.3;now=10000;const c=timing.createArcadeOutputClock();
 near(c.time(audio,null,now,origin,true),9.97); // first sample not trusted
 await c.prime(audio,true,()=>now,wait);
 near(c.time(audio,null,now,origin,true),now/1000-1.3);
 near(c.time(audio,now-30,now,origin,true),now/1000-1.33);
 near(c.time(audio,origin+now-50,now,origin,true),now/1000-1.35);
 now+=50;near(c.time(audio,null,now,origin,true),now/1000-1.3);assert(c.healthy());
 // Same output sample may be reused briefly, but not indefinitely.
 frozen=audio.getOutputTimestamp();now+=60;near(c.time(audio,null,now,origin,true),now/1000-1.3);assert(c.healthy());
 now+=61;c.time(audio,null,now,origin,true);assert(c.healthy());now+=81;c.time(audio,null,now,origin,true);assert(!c.healthy());
 // New run with frozen timestamp never enters exceptional mode.
 c.reset();await c.prime(audio,true,()=>now,wait);near(c.time(audio,null,now,origin,true),timing.outputTime(audio,null,now,origin));
 frozen=null;c.reset();lag=2.1;await c.prime(audio,true,()=>now,wait);near(c.time(audio,null,now,origin,true),timing.outputTime(audio,null,now,origin));
 // Backward timestamp, changing lag, and late clock changes cannot change a run.
 c.reset();lag=1.3;await c.prime(audio,true,()=>now,wait);lag=1.7;now+=45;c.time(audio,null,now,origin,true);now+=81;c.time(audio,null,now,origin,true);assert(!c.healthy());
 c.reset();lag=.1;await c.prime(audio,true,()=>now,wait);lag=1.3;now+=80;near(c.time(audio,null,now,origin,true),timing.outputTime(audio,null,now,origin));
 // An isolated invalid sample recovers within the grace period.
 c.reset();await c.prime(audio,true,()=>now,wait);stale=200;now+=16;c.time(audio,null,now,origin,true);assert(c.healthy());
 stale=0;now+=16;c.time(audio,null,now,origin,true);now+=32;near(c.time(audio,null,now,origin,true),now/1000-1.3);assert(c.healthy());
 // Resume a verified exceptional run after long suspension; re-check evidence.
 c.reset();await c.prime(audio,true,()=>now,wait);now+=2000;assert(await c.prime(audio,true,()=>now,wait,true));assert(c.healthy());
 stale=200;now+=2000;assert(!(await c.prime(audio,true,()=>now,wait,true)));assert(!c.healthy());
 console.log('PASS normal exact equality, 1300ms correction, epoch/late events, frozen/stale/backward limits, no mid-run mode switch, resume');
})().catch(e=>{console.error(e);process.exitCode=1;});
