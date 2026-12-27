'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const A=require('../dist/piano-arcade.js');
const html=fs.readFileSync('dist/index.html','utf8'),code=html.slice(html.indexOf('function validMeter(v)'),html.indexOf('root.PulsoTimeline='));
const ctx=vm.createContext({});const complete=html.slice(html.lastIndexOf('(function(root)',html.indexOf('function validMeter(v)')),html.indexOf('</script>',html.indexOf('root.PulsoTimeline=')));
vm.runInContext(complete,ctx);const timeline=ctx.PulsoTimeline.timeline;
const n=(midi,beat,duration=1,expr)=>({midi,beat,duration,expr});
const p={title:'QA Arcade',composer:'QA',bpm:120,meter:[4,4],notation:{measureStarts:[0,4,8]}};
const right=[n(60,0,1),n(64,0,1),n(67,1,1,{staccato:true}),n(66,2,2),n(62,3,.5),n(60,4,2)];
const left=[n(48,0,4),n(50,4,4)];
const c=A.challenge(p,right,left,timeline(p));
assert.deepEqual(c.notes.map(n=>n.midi),[64,67,66,60]);
assert.equal(c.backing.length,4);assert.ok(c.backing.some(n=>n.midi===48&&n.duration===4));assert.ok(c.backing.some(n=>n.midi===62&&n.beat===3));
assert.equal(c.notes[0].minimum,.25);assert.equal(c.notes[2].minimum,.75);assert.equal(c.notes[3].minimum,.75);assert.equal(c.lead.duration,2);
assert.equal(A.countIn(timeline({...p,notation:{measureStarts:[0,1,5]}})).count,3);
assert.equal(A.countIn(timeline({...p,notation:{measureStarts:[0,2,6]}})).count,2);
assert.equal(A.countIn(timeline({...p,notation:{measureStarts:[0,3,7]}})).count,5);
assert.equal(A.countIn(timeline({...p,meter:[6,8],notation:{measureStarts:[0,2.5,5.5]}})).count,7);
const cut=timeline({...p,meter:[2,2],notation:{measureStarts:[0,2,6]}});
assert.equal(cut.leadCount,1);assert.equal(A.countIn(cut).count,3);assert.equal(A.countIn(cut).duration,3);assert.equal(A.countIn(cut,true).count,1);
assert.equal(A.countIn(timeline({...p,meter:[2,4],notation:{measureStarts:[0,1,3]}})).count,3);
assert.equal(A.countIn(timeline({...p,meter:[2,2],notation:{measureStarts:[0,4,8]}})).count,2);

assert.deepEqual(A.arcadeMeasures(timeline({...p,notation:{measureStarts:[0,1,5,9]}}),7),[0,1,5,9]);
const variable={title:'QA velocidad',bpm:60,meter:[4,4],tempi:[{beat:0,value:60},{beat:4,value:120}],notation:{measureStarts:[0,4,8]}},equalNotes=Array.from({length:8},(_,i)=>n(60+i%4,i,1));
const variableChart=A.challenge(variable,equalNotes,[],timeline(variable));
assert.equal(variableChart.goldMeasures[0].i,1,'same notes but faster measure is more demanding');

assert.equal(A.challenge({...p,id:'other'},right,left,timeline(p)).code,c.code);
assert.notEqual(A.challenge({...p,bpm:121},right,left,timeline({...p,bpm:121})).code,c.code);
assert.notEqual(A.challenge(p,right,[...left,n(45,5,1)],timeline(p)).code,c.code);
assert.ok(c.register.keys.every(k=>k.x>=0&&k.x+k.w<=1+1e-8));assert.ok(c.register.keys.some(k=>k.m===66&&k.dark));
const g=A.judge(c);for(const t of c.notes){assert.ok(g.on(t.midi,t.at,'a'+t.i));g.off('a'+t.i,t.at+(t.staccato?.001:t.targetDuration));}
assert.deepEqual(g.finish(c.duration),{points:10000,precisionPoints:8500,attackPoints:5100,durationPoints:3400,streakPoints:1500,extraPoints:0,correct:4,missed:0,extra:0,streak:4,best:4,count:4,goldPerfect:0,goldCount:0});
const live=A.judge(c);assert.equal(live.metrics().points,0);live.on(64,0,'a');const immediate=live.metrics();assert.ok(immediate.attackPoints>0);assert.equal(immediate.durationPoints,0);assert.equal(immediate.correct,0);live.tick(.16);const partial=live.metrics();assert.ok(partial.points>immediate.points&&partial.durationPoints>0);assert.equal(partial.correct,0);live.off('a',.20);assert.equal(live.metrics().correct,0);assert.equal(live.metrics().missed,1);assert.ok(live.metrics().points>=partial.points&&live.metrics().durationPoints>0);assert.equal(live.metrics().streakPoints,0);
const race=A.judge(c);race.on(64,0,'a');race.tick(.30);assert.equal(race.metrics().correct,1);race.off('a',.24);assert.equal(race.metrics().correct,0);assert.equal(race.metrics().missed,1);assert.equal(race.metrics().streakPoints,0);
const queued=A.judge(c);queued.tick(.30);assert.equal(queued.metrics().missed,1);assert.ok(queued.on(64,0,'queued'));queued.off('queued',.25);assert.equal(queued.metrics().correct,1);assert.equal(queued.metrics().missed,0);
// A half hold earns exactly half the *duration* points and full credit
// for a timely attack; the duration keeps accruing after the 50% threshold.
const one={notes:[{i:0,midi:60,at:0,end:1,length:1,targetDuration:1,minimum:.5,weight:1,window:.18,staccato:false}],duration:1.2};
const half=A.judge(one);half.on(60,0,'h');assert.equal(half.metrics().attackPoints,5100);assert.equal(half.metrics().durationPoints,0);half.off('h',.5);assert.equal(half.finish(1.2).durationPoints,1700);assert.equal(half.metrics().correct,1);assert.equal(half.metrics().points,8300);
const full=A.judge(one);full.on(60,0,'f');full.tick(.55);assert.equal(full.metrics().correct,1);assert.ok(full.metrics().durationPoints<3400);full.tick(.8);assert.ok(full.metrics().durationPoints>1700);full.off('f',1);assert.equal(full.finish(1.2).points,10000);
const late=A.judge(one);late.on(60,.12,'l');late.off('l',1.12);assert.equal(late.finish(1.3).durationPoints,3400);assert.ok(late.metrics().attackPoints<5100);
const early=A.judge(one);early.on(60,0,'e');early.off('e',.25);assert.equal(early.finish(1.2).durationPoints,850);assert.equal(early.metrics().points,5950);assert.equal(early.metrics().correct,0);
const leap=A.challenge(p,[n(60,0,1),n(72,1,1)],[],timeline(p));assert.ok(Math.abs(leap.notes[0].jumpAllowance-.115)<1e-9);assert.ok(Math.abs(leap.notes[0].targetDuration-.385)<1e-9);assert.equal(leap.notes[0].end,.5);assert.equal(leap.notes[1].at,.5);assert.equal(A.repeatGeometry(leap.notes[0],100).end,leap.notes[0].displayEnd);
const restLeap=A.challenge(p,[n(60,0,1),n(72,2,1)],[],timeline(p));assert.equal(restLeap.notes[0].jumpAllowance,0);
const quickLeap=A.challenge(p,[n(60,0,.25),n(84,.25,.25)],[],timeline(p));assert.equal(quickLeap.notes[0].jumpAllowance,.03125);
const jumpJudge=A.judge(leap);for(const n of leap.notes){jumpJudge.on(n.midi,n.at,'j'+n.i);jumpJudge.off('j'+n.i,n.at+n.targetDuration);}assert.equal(jumpJudge.finish(leap.duration).points,10000);
const noDeduction=A.judge(one);noDeduction.on(60,0,'a');noDeduction.off('a',1);const attained=noDeduction.metrics();noDeduction.on(61,1.08,'wrong');assert.equal(noDeduction.metrics().points,attained.points);assert.equal(noDeduction.metrics().streak,0);assert.equal(noDeduction.metrics().best,1);assert.equal(noDeduction.metrics().extra,1);
const g2=A.judge(c);g2.on(64,0,'a');g2.off('a',.20);g2.on(67,.5,'b');g2.off('b',.501);g2.on(66,1,'c');g2.off('c',1.7);g2.on(60,2,'d');g2.off('d',2.70);let s=g2.finish(c.duration);assert.equal(s.correct,1);assert.equal(s.missed,3);
// The 75% threshold preserves a streak and earns full duration points.
for(const fraction of [.65,.749,.75,.9,1]){
 const j=A.judge(c);
 for(const t of c.notes){j.on(t.midi,t.at,'long'+t.i);j.off('long'+t.i,t.at+(t.staccato?.001:t.targetDuration*(t.long?fraction:1)));}
 const result=j.finish(c.duration);
 assert.equal(result.correct,fraction>=.749?4:2);assert.equal(result.best,fraction>=.749?4:2);
 assert.equal(result.durationPoints,Math.round(3400*c.notes.reduce((sum,n)=>sum+n.weight*(n.long?(fraction>=.749?1:Math.min(1,.5+(fraction-.5)*.5/.25)):1),0)/c.notes.reduce((sum,n)=>sum+n.weight,0)));
}
const g3=A.judge(c);g3.on(64,0,'a');g3.on(64,0,'a');g3.on(65,.3,'x');g3.off('x',.31);g3.off('a',.5);for(const t of c.notes.slice(1)){g3.on(t.midi,t.at,'b'+t.i);g3.off('b'+t.i,t.at+t.targetDuration+.001)}s=g3.finish(c.duration);assert.equal(s.correct,4);assert.equal(s.extra,1);assert.equal(s.points,9625);assert.equal(s.extraPoints,0);assert.equal(s.streakPoints,1125);assert.equal(s.best,3);
const noPenalty=A.judge(c);noPenalty.on(64,0,'a');noPenalty.off('a',.5);const beforeExtra=noPenalty.metrics();assert.equal(beforeExtra.streak,1);noPenalty.on(65,.3,'wrong');const afterExtra=noPenalty.metrics();assert.equal(afterExtra.points,beforeExtra.points);assert.equal(afterExtra.extra,1);assert.equal(afterExtra.streak,0);assert.equal(afterExtra.extraPoints,0);noPenalty.off('wrong',.31);
const repeat=A.challenge(p,[n(64,0),n(64,1)],[],timeline(p)),g4=A.judge(repeat);g4.on(64,0,'a');g4.tick(1.2);assert.equal(g4.finish(2).correct,1,'holding one attack cannot replace a repeat');
const last=A.challenge(p,[n(60,0,.5)],[],timeline(p));assert.ok(last.notes[0].minimum===.1875);
assert.equal(c.previousNoPenaltyCode,'AR4-1bdf07d3f73e4bed');assert.equal(c.previousCode,'AR1-5f0c6257fe17e64f');assert.match(c.code,/^AR11-/);assert.equal(c.previousLockCode,'AR9-35d3ab8659283074');assert.equal(c.previousGraceCode,'AR8-b1292b1db62fcbc9');assert.equal(c.previousTouchCode,'AR7-7e9c8694ccf738e2');assert.equal(c.previousGoldCode,'AR6-63ba9fe33a43d4f7');assert.equal(c.previousRecoveryCode,'AR5-07fe0faa3c06dde4');assert.equal(c.previousHoldCode,'AR3-96153f6c383d2832');assert.equal(c.previousProgressCode,'AR2-e662c3c504d4a1eb');assert.notEqual(c.code,c.previousCode);
assert.equal(c.goldMeasures.length,0);
assert.deepEqual(c.notes.map(n=>n.weight),[1,1,1,1]);
// Repeated notes: minimum visual gap without changing their actual note or attack durations.
const original=JSON.stringify(repeat.notes);const shortGap=A.repeatGeometry(repeat.notes[0],100);assert.ok(Math.abs(shortGap.end-.46)<1e-8);assert.ok(Math.abs((shortGap.separator.to-shortGap.separator.from)*100-4)<1e-8);
assert.equal(repeat.notes[1].nextSameAt,null);assert.equal(A.repeatGeometry(repeat.notes[1],100).separator,null);
assert.equal(JSON.stringify(repeat.notes),original);assert.ok(A.repeatGeometry(repeat.notes[0],50).end>=repeat.notes[0].minimum);
const tiny={at:0,end:.01,nextSameAt:.01},v=A.repeatGeometry(tiny,100);assert.ok(v.end>=.0072-EPSILON());
function EPSILON(){return 1e-8}
assert.equal(A.repeatGeometry({at:0,end:.3,nextSameAt:.5},100).separator,null);
assert.ok(A.repeatGeometry({at:0,end:.7,nextSameAt:.5},100).end<.5);
// Density and gold selection use only melody, not the many backing notes.
const many={title:'QA density',bpm:120,meter:[4,4],notation:{measureStarts:Array.from({length:11},(_,i)=>i*4)}},fast=[];
for(let i=0;i<10;i++){const count=[1,4,8].includes(i)?16:i===5?8:2;for(let j=0;j<count;j++)fast.push(n(60+j%5,i*4+j*4/count,4/count));}
const low=Array.from({length:16},(_,i)=>n(40,i/4,.25));
const dense=A.challenge(many,fast,low,timeline(many));
assert.deepEqual(dense.goldMeasures.map(g=>g.i).sort((a,b)=>a-b),[1,4,8]);
assert.equal(dense.goldMeasures.every(g=>g.count===16),true);
assert.ok(dense.notes.find(n=>n.measure===1).weight>=1.49);
assert.ok(dense.notes.find(n=>n.measure===0).weight<1.25);
assert.ok(dense.notes.every(n=>n.weight>=1&&n.weight<=1.500001));
const changed=A.challenge({...many,notation:{measureStarts:[0,2,...many.notation.measureStarts.slice(1)]}},fast,low,timeline({...many,notation:{measureStarts:[0,2,...many.notation.measureStarts.slice(1)]}}));assert.notEqual(changed.code,dense.code);
// A miss in the fastest measure costs more than a miss in a slower measure.
const clean=dense.notes.map(n=>({...n}));const choose=(skip)=>{const j=A.judge({...dense,notes:clean});for(const n of clean){if(n.i===skip)continue;j.on(n.midi,n.at,'q'+n.i);j.off('q'+n.i,n.at+n.targetDuration+.001)}return j.finish(dense.duration)};
const slow=clean.find(n=>n.measure===0),rapid=clean.find(n=>n.measure===1);assert.ok(choose(slow.i).precisionPoints>choose(rapid.i).precisionPoints);
// Extra during a still-held note breaks the sequence at its own attack time.
const delayed=A.judge(c);delayed.on(64,0,'a');delayed.on(63,.20,'wrong');delayed.off('a',.26);for(const n of c.notes.slice(1)){delayed.on(n.midi,n.at,'a'+n.i);delayed.off('a'+n.i,n.at+n.targetDuration+.001)}const delayedResult=delayed.finish(c.duration);assert.equal(delayedResult.best,3);assert.equal(delayedResult.streakPoints,1125);

const backup=require('../dist/practica-backup.js'),profile={id:'a',name:'Ana',instrument:'piano',createdAt:'2026-03-01T10:00:00Z'},record={code:c.code,title:'QA',points:10000,best:4,when:1},prior={...record,code:c.previousCode,points:9999},prior2={...record,code:c.previousProgressCode,points:9998},prior3={...record,code:c.previousHoldCode,points:9997},prior4={...record,code:c.previousNoPenaltyCode,points:9996},data={scores:[],attempts:[],expression:[],prefs:{piano:{arcadeRecords:[record,prior,prior2,prior3,prior4]}}};
const copy=backup.make(profile,data,['piano']);assert.deepEqual(copy.data.prefs.piano.arcadeRecords,[record,prior,prior2,prior3,prior4]);assert.deepEqual(backup.parse(JSON.stringify(copy),['piano']),copy);assert.throws(()=>backup.make(profile,{...data,prefs:{piano:{arcadeRecords:[{...record,points:10001}]}}},['piano']));
console.log('Arcade: score-derived accompaniment, sustained upper voice, pickup/full measure, 50%/75%/staccato, repeated attacks, no extra deduction, edition code and backup.');

// UltraStar-inspired tiers give independent, encouraging feedback on the same AR5 score.
{
 const {performanceRating}=require('../dist/piano-arcade.js');
 const bands=[0,2000,4000,6000,8000,9000,9800,10000];
 const ratings=bands.map(performanceRating);
 require('node:assert/strict').equal(new Set(ratings.map(r=>r.label)).size,bands.length);
 require('node:assert/strict').equal(performanceRating(9999).label,'¡Estrella del piano!');
 require('node:assert/strict').equal(performanceRating(10000).label,'¡Interpretación perfecta!');
 require('node:assert/strict').equal(performanceRating(-5).label,'¡A seguir practicando!');
}
