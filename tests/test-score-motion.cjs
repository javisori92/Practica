'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync('dist/index.html','utf8'),read=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a)));
const ctx={cap:(v,a,b)=>Math.max(a,Math.min(v,b)),view:'staff',timeBeat:4,notes:[{beat:4,duration:2}],now:()=>10,close:(a,b)=>Math.abs(a-b)<.001};
vm.createContext(ctx);vm.runInContext(read('function motionSlice(','function captureOn(')+read('function nativeX(','let noteNamesEnabled'),ctx);
const near=(v,w)=>assert(Math.abs(v-w)<1e-8,v+' != '+w);
for(const bpm of [40,60,90,120,180]){
 const seconds=60/bpm;
 for(const duration of [.25,.5,1,1.5,2,4,8]){
  const slice=ctx.motionSlice(3,3+duration,10,seconds);
  near(ctx.motionAt(slice,9),3);near(ctx.motionAt(slice,10),3);
  near(ctx.motionAt(slice,10+duration*seconds*.5),3+duration*.5);
  near(ctx.motionAt(slice,10+duration*seconds),3+duration);
  near(ctx.motionAt(slice,1000),3+duration);
 }
}
const s={level:'notes',beatSeconds:.5},g={beat:4,notes:[{beat:4,duration:2}]};
ctx.beginRollTail(s,g,10);assert(s.rollTail,'staff receives same final timed tail');
near(ctx.tailBeat(s.rollTail,10.5),5);near(ctx.tailBeat(s.rollTail,11),6);
const m={beat:0,end:4,x:0,sx:400,xAnchors:[{beat:0,x:20},{beat:1,x:110},{beat:3,x:310}]};
near(ctx.nativeX(m,.5,true).x,65);near(ctx.nativeX(m,2,true).x,210);near(ctx.nativeX(m,3.5,true).x,354);
assert.match(h,/s\.motion=motionSlice\(g\.beat,next,begin,s\.beatSeconds,staffClock\)/);
assert.match(h,/const clock=!!\(session&&!session.pending\|\|hearing\)/);
assert.match(h,/targetMeasure\.xAnchors\.find\(a=>close\(a.beat,target.beat\)\)/);
assert.match(h,/followContinuous\(crop,scale,x,outer,clock\)/);
assert.match(h,/s\.level!=='notes'\?s\.countAt\+met\.leadDuration:now\(\)/);
assert.match(h,/else if\(s\.level!=='notes'\)\{\s*const c=s.met/);
assert(!h.includes('timeBeat+.21*(dest-timeBeat)'));
console.log('Motion: six duration values and five tempos, initial/final waits, note-position interpolation, next-note highlight, portrait guide and deferred mic re-anchor.');
