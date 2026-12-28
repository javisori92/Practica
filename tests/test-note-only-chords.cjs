const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const index=fs.readFileSync(require.resolve('../dist/index.html'),'utf8'),code=index.slice(index.indexOf('function requireHeldChord('),index.indexOf('function touchScoreTime('));
assert.ok(code.includes('function captureOff('));
const feedback=[],messages=[],finishes=[],shows=[];
const ctx={console,Map,Set,Math,Number,Array,session:null,groups:[],notes:[],segment:'all',instrumentId:'piano',timeBeat:0,
 now:()=>9,relativeTime:t=>t-ctx.session.start,performanceInputTime:(s,t)=>t,monoNotesAttack:()=>true,
 PulsoEngrave:{feedback:(...x)=>feedback.push(x)},scoreFeedbackTarget:n=>n.map(x=>x.midi),
 motionSlice:(...args)=>args,motionDuration:()=>0,beginRollTail:()=>{},chooseBase:()=>{},name:m=>String(m),
 status:m=>messages.push(m),showTarget:()=>shows.push(true),finish:v=>finishes.push(v),
 vocalMarks:new Map(),windMarks:new Map()
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(require.resolve('../dist/score-evaluation.js'),'utf8'),ctx);
vm.runInContext(fs.readFileSync(require.resolve('../dist/piano-polyphonic.js'),'utf8'),ctx);
vm.runInContext(code,ctx);
function setup(pitches,input,poly=false,next=[72]){
 const groups=[pitches,next].map((p,beat)=>({beat,notes:p.map(midi=>({midi,beat,duration:1}))}));
 ctx.groups=groups;ctx.notes=groups.flatMap(g=>g.notes);
 ctx.session={level:'notes',input,polyphonic:poly,step:0,accepted:new Set(),actual:[],held:new Map(),start:0,beatSeconds:1,rollSparkQueue:[]};
 feedback.length=messages.length=finishes.length=0;return ctx.session;
}
function on(m,t,tag){ctx.captureOn(m,t,tag);}
function off(t,tag,mic=false){ctx.captureOff(t,tag,mic?{evidence:'acoustic'}:undefined);}
function grade(){const s=ctx.session;return ctx.PulsoScore.grade(ctx.notes.map(n=>({midi:n.midi,time:n.beat,duration:n.duration})),s.actual,{level:'notes',mode:s.input,firstAttempt:true,polyphonic:s.polyphonic||s.input==='midi',simultaneousNotes:true});}
for(const input of ['touch','midi']){
 let s=setup([60,64],input);
 on(60,0.2,'a');off(0.3,'a');on(64,0.4,'b');off(0.5,'b');
 assert.equal(s.step,0);assert.equal(s.accepted.size,0);assert.equal(feedback.length,0);assert.equal(grade().matched,0);
 on(64,1,'b');on(60,2.4,'a');assert.equal(s.step,1);assert.equal(feedback.at(-1)[1],'corrected');assert.equal(s.rollSparkQueue.length,2);
 off(2.5,'a');off(2.6,'b');on(72,3,'next');off(3.1,'next');
 let r=grade();assert.equal(r.rhythm,null);assert.equal(r.notesResult.correct,1);assert.equal(r.notesResult.wrong,2);assert.equal(r.details.filter(d=>d.corrected).length,2);
 // A voluntarily staggered chord is accepted, without an attack-time window.
 s=setup([60,64,67],input);on(60,0.1,'a');on(67,.8,'c');assert.equal(s.step,0);on(64,2.0,'b');assert.equal(s.step,1);assert.equal(feedback.at(-1)[1],'hit');
 off(2.1,'a');off(2.2,'b');off(2.3,'c');on(72,4,'next');off(4.1,'next');
 r=grade();assert.equal(r.total,100);assert.equal(r.rhythm,null);assert.equal(r.notesResult.correct,4);
 // The same pitch pressed by two contacts remains held until the last release.
 s=setup([60,64],input);on(60,.1,'a1');on(60,.2,'a2');off(.3,'a1');assert.equal(s.accepted.has(60),true);
 on(64,.5,'b');assert.equal(s.step,1);assert.equal(feedback.at(-1)[1],'hit');
 // Old-step held pitches do not automatically satisfy a repeated pitch.
 s=setup([60,64],input,false,[60,67]);on(60,.1,'a');on(64,.2,'b');assert.equal(s.step,1);on(67,.4,'c');assert.equal(s.step,1);off(.5,'a');on(60,.6,'a');assert.equal(s.step,2);
 // Single-note behavior unchanged.
 s=setup([60],input);on(60,.1,'a');assert.equal(s.step,1);off(.2,'a');on(72,.3,'b');assert.equal(s.step,2);off(.4,'b');assert.equal(grade().total,100);
 console.log('PASS',input,'2/3-note chords, sequential refusal/correction, staggered full points, duplicate contacts, repeated pitch & single notes');
}
// Existing model reconciliation supplies sorted note-on/off events with actual
// estimated spans in full frame inference, not onset-only artificial releases.
let s=setup([60,64],'mic',true);
const tracker=ctx.PianoPolyphonic._reconciler((m,t)=>on(m,t,'mic'+m),(m,t,meta)=>ctx.captureOff(t,'mic'+m,meta));
tracker.feed({notes:[{pitch:60,startTime:.1,endTime:.2},{pitch:64,startTime:.3,endTime:.4}]},0,.6,.7,true,false);
assert.equal(s.step,0);assert.equal(grade().matched,0);
tracker.feed({notes:[{pitch:60,startTime:.1,endTime:.45},{pitch:64,startTime:.25,endTime:.5}]},.7,1.3,1.4,true,false);
assert.equal(s.step,1);assert.equal(feedback.at(-1)[1],'corrected');
console.log('PASS synthetic full-frame mic reconciliation, non-overlap rejected and overlap accepted');
