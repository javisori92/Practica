'use strict';
const assert=require('node:assert/strict');
global.PracticaVoice=require('../dist/vocal-mode.js');
const R=require('../dist/vocal-review.js');
const notes=[{midi:60,beat:0,duration:1,writtenLabel:'Do'},{midi:62,beat:1,duration:1,writtenLabel:'Re'}];
const trace=R.createTrace({difficulty:'medium',exact:false,mode:'pulse'});
for(const [time,x,raw,target,reference] of [[0,0,48,60,0],[.04,.08,48.02,60,0],[.1,.2,75,60,0],[.14,.28,48.25,60,0],[.22,.44,48.65,60,0],[.28,.56,50,60,0],[.5,1,null,62,1],[.7,1.4,50,62,1],[.75,1.5,50,62,1]])trace.add({time,x,raw,target,reference,confidence:.95});
const review=trace.finish(notes,1);
assert.equal(review.points[0].raw,48);assert.equal(review.points[0].corrected,60);assert.equal(review.points[0].cents,0);assert.equal(review.reference.length,2);
assert(review.points.some(p=>p.raw===75),'all measured raw readings preserved, including isolated glitches');
assert(!R.visualPoints(review,false).some(p=>p.raw===75),'visual filter hides isolated spike only by default');
assert(R.visualPoints(review,true,true).some(p=>p.raw===75&&p.midi===75),'show all/real register can inspect actual reading');
assert.deepEqual(['good','near','far','unknown'],[R.quality(20,'medium'),R.quality(75,'medium'),R.quality(170,'medium'),R.quality(null,'medium')]);
const gui=R.createTrace({mode:'notes',exact:true});gui.add({time:.2,x:.2,raw:60,target:60,reference:0});gui.add({time:1.0,x:1,raw:61,target:60,reference:0});gui.add({time:1.5,x:1.5,raw:62,target:62,reference:1});gui.add({time:2.5,x:2.5,raw:62,target:62,reference:1});
const guided=gui.finish(notes,3);assert.equal(guided.mode,'notes');assert.equal(guided.reference[0].start,.2);assert.equal(guided.reference[1].start,1.5);assert(guided.reference[0].end<=guided.reference[1].start);assert.equal(guided.end,3);
const bounded=R.createTrace({mode:'notes'});for(let i=0;i<40000;i++)bounded.add({time:i*.025,x:i*.025,raw:60,target:60,reference:0});const large=bounded.finish(notes,1000);assert(large.points.length<18000&&large.decimated);assert.equal(large.points[0].time,0);
for(const [w,h] of [[390,490],[844,200],[1024,600],[1366,700]]){
 const args=[],ctx=new Proxy({measureText:s=>({width:s.length*8}),fillRect:(...a)=>args.push(a),arc:(...a)=>args.push(a),lineTo:(...a)=>args.push(a)},{get:(t,k)=>k in t?t[k]:()=>{},set:(t,k,v)=>(t[k]=v,true)});
 const range=R.fixedRange(review),points=R.visualPoints(review,true),geom=R.draw(ctx,w,h,{model:review,points,range,pan:0,span:review.end,selected:points[0],real:false});assert(geom.width>0);assert(args.flat().every(Number.isFinite));
}
console.log('Vocal review: true raw/cents retained; display filtering optional; reference bars and actual Solo notas time; green/yellow/red thresholds; bounded memory and four layouts.');
