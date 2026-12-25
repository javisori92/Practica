'use strict';
const assert=require('node:assert/strict');
const V=require('../dist/vocal-mode.js');global.PracticaVoice=V;
const R=require('../dist/vocal-review.js');
const notes=[{midi:60,beat:0,duration:4}];
function filtered(frames){
 const f=V.createVisualPitchFilter(),out=[];
 for(const [time,raw,bridgeable] of frames)out.push(...f.push({time,raw,bridgeable,beat:time*2,target:60,exact:true}).frames);
 return out;
}
function canvas(){
 const segments=[],dots=[];let path=[];
 const ctx=new Proxy({measureText:s=>({width:s.length*8}),beginPath:()=>{path=[]},moveTo:(x,y)=>path.push([x,y]),lineTo:(x,y)=>path.push([x,y]),stroke(){if(['#afffe5','#ffd18d','#64e6ac','#ffd369','#ff7384','#b9cadb'].includes(ctx.strokeStyle))segments.push(path.slice());},arc:(x,y,r)=>dots.push({x,y,r})},{get:(t,k)=>k in t?t[k]:()=>{},set:(t,k,v)=>(t[k]=v,true)});
 return {ctx,segments,dots};
}
const first=[[0,60,false],[.04,60.1,false]];
function live(frames){
 const c=canvas();V.draw(c.ctx,400,250,{notes,beat:.35,zoom:100,labels:false,hasLyrics:false,trace:filtered(frames),marks:new Map(),difficulty:'medium',guided:false,exact:true,range:V.pitchRange(notes,250,100)});
 return c;
}
function review(frames){
 const t=R.createTrace({mode:'pulse',exact:true});for(const [time,raw,bridgeable] of frames)t.add({time,x:time*2,raw,target:60,reference:0,confidence:raw===null?.1:.95,bridgeable});
 const model=t.finish(notes,4),c=canvas();R.draw(c.ctx,400,250,{model,points:R.visualPoints(model,false),range:R.fixedRange(model),pan:0,span:4});return {model,...c};
}
const dropout=[...first,[.08,null,true],[.12,60.2,false]];
const silence=[...first,[.08,null,false],[.12,60.2,false]];
const transition=[...first,[.07,null,true],[.08,null,false],[.12,60.2,false]];
const prolonged=[...first,[.10,null,true],[.24,null,true],[.28,60.2,false],[.32,60.2,false]];
for(const renderer of [live,review]){
 assert.equal(renderer(dropout).segments.length,2,'short audible dropout connects measured endpoints');
 assert.equal(renderer(silence).segments.length,1,'real acoustic silence does not connect even at short intervals');
 assert.equal(renderer(transition).segments.length,1,'quiet transition after uncertain frame is a hard break');
 assert.equal(renderer(prolonged).segments.length,2,'long dropout separates trace; new confirmed pitch has its own segment');
 assert.equal(renderer([[0,null,true],[.04,null,true]]).segments.length,0,'no pitch is invented for sound alone');
 assert.equal(renderer([[0,null,true],[.04,null,true]]).dots.length,0,'no dot without a detected pitch');
}
const m=review(transition).model;
assert(m.points.some(p=>p.raw===null&&p.bridgeable===true));
assert(m.points.some(p=>p.raw===null&&p.bridgeable===false));
assert.equal(m.points.filter(p=>p.raw!==null).length,3,'no synthetic raw samples');
assert.equal(V.canJoinTrace({time:0},{time:.18}),true);
assert.equal(V.canJoinTrace({time:0},{time:.181}),false);
assert.equal(V.canJoinTrace({time:.1},{time:0}),false);
assert.equal(V.canJoinTrace({time:0},{time:.03,breakLine:true}),false);
console.log('Vocal trace: short audible gaps joined only between detected endpoints; genuine silence and extended gaps break live and review traces; no synthetic samples.');
const long=R.createTrace({mode:'pulse',exact:true});
for(let i=0;i<18000;i++)long.add({time:i*.025,x:i*.025,raw:i===17?null:60,target:60,reference:0,bridgeable:false});
const dec=long.finish(notes,450);
assert(dec.decimated);
assert(dec.points.some(p=>p.breakLine&&Math.abs(p.time-18*.025)<1e-8),'decimation preserves hard silence boundary even when skipped sample is removed');
