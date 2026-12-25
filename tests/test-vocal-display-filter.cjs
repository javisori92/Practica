'use strict';
const assert=require('node:assert/strict'),V=require('../dist/vocal-mode.js');
function feed(filter,raw,time,target=60,exact=true){return filter.push({raw,target,time,beat:time*2,exact});}
const f=V.createVisualPitchFilter();
assert.equal(feed(f,60,0).pending,true);let r=feed(f,60.1,.04);assert.equal(r.frames.length,2);assert.equal(r.frames[0].time,0);
assert.equal(feed(f,83,.06).pending,true);r=feed(f,60,.08);assert(!r.frames.some(x=>x.midi>61));assert.equal(r.pitch,60);
assert.equal(feed(f,37,.10).pending,true);r=feed(f,60,.12);assert(r.pitch>59&&r.pitch<61);
for(const [raw,t] of [[72,.14],[72.02,.16],[71.98,.18]])assert(feed(f,raw,t).pending);
r=feed(f,72,.20);assert(!r.pending);assert.equal(r.frames.length,4);assert(r.frames[0].breakLine);assert.equal(r.frames[0].time,.14);assert(Math.abs(r.pitch-72)<.1,'confirmed octave must not be suppressed in exact mode');
r=feed(f,72.05,.22);assert(Math.abs(r.pitch-72)<.1);
assert.equal(feed(f,null,.24).pitch,null);assert.equal(feed(f,null,.40).pitch,null);
assert(feed(f,48,.42,48).pending);r=feed(f,48,.46,48);assert.equal(r.pitch,48,'true lower register after silence');
f.reset();feed(f,48,1,60,false);r=feed(f,48,1.05,60,false);assert.equal(r.pitch,60);
assert(feed(f,60,1.07,60,false).pending);r=feed(f,48,1.10,60,false);assert.equal(r.pitch,60,'isolated octave ghost cannot rebase');
for(const t of [1.12,1.14,1.16])assert(feed(f,60,t,60,false).pending);
r=feed(f,60,1.18,60,false);assert(!r.pending&&r.pitch===60,'real octave in free-octave mode is rebased only after confirmation');
const notes=[{midi:60,beat:0,duration:1},{midi:62,beat:1,duration:1}];
for(const exact of [true,false])for(const mode of ['notes','rhythm','pulse','recital']){
 const arcs=[],lines=[],ctx=new Proxy({measureText:s=>({width:s.length*8}),arc:(x,y,r)=>arcs.push({x,y,r}),lineTo:(x,y)=>lines.push([x,y])},{get:(t,k)=>k in t?t[k]:()=>{},set:(t,k,v)=>(t[k]=v,true)});
 const range=V.pitchRange(notes,250,100);
 V.draw(ctx,400,250,{notes,beat:.4,zoom:100,labels:false,hasLyrics:false,trace:[{beat:.2,time:.1,midi:60,mapped:true},{beat:.3,time:.12,midi:90,mapped:true,breakLine:true}],marks:new Map(),difficulty:'medium',guided:mode==='notes',targetIndex:0,gate:mode==='notes'?{phase:'hold',progress:.5}:null,livePitch:60.2,livePitchMapped:true,range,exact});
 assert(arcs.some(a=>a.r>=9&&a.x>60&&a.y>=16&&a.y<=232),mode);
 assert(lines.every(([x,y])=>Number.isFinite(x)&&Number.isFinite(y)));
}
console.log('Visual pitch: isolated extreme high/low spikes rejected, stable leap/actual octave retained with original timestamps, fixed range and circle in all vocal modes.');
