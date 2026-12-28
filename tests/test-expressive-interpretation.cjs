/* Independent synthetic exercises, not a reconstruction of any composition. */
const assert=require('node:assert/strict');
const E=require('../dist/piano-accompaniment.js');
const eps=1e-6;
const clock=(count=4,unit=1,pickup=0)=>({secAt:b=>b,beatAt:s=>s,pulseAt:b=>{const origin=pickup&&b<pickup-eps?pickup-count*unit:pickup,position=(b-origin)/unit,i=Math.floor(position+1e-8),start=origin+i*unit;return {index:((i%count)+count)%count,count,unit,start,next:start+unit};}});
const note=(beat,duration,midi,voiceKey='P:1:1',extra={})=>({beat,duration,midi,voiceKey,...extra});
const plan=(rows,secAt=b=>b)=>rows.map(n=>({note:n,on:secAt(n.beat),keyEnd:secAt(n.beat+n.duration*(n.expr?.staccato?.5:.92)),end:secAt(n.beat+n.duration*(n.expr?.staccato?.5:.92)),gain:1,endGain:.8,release:.045}));
function metric(count,unit,expected){const t=clock(count,unit),rows=Array.from({length:count},(_,i)=>note(i*unit,unit,60+i));const out=E.expressivePass(plan(rows),{clock:t});assert.deepEqual(out.map(e=>e.velocityScale),expected);assert.ok(out[0].gain>1);assert.ok(out[0].endGain>.8);}
metric(4,1,[1.075,1,1.04,1]);metric(3,1,[1.075,1,1]);metric(2,1,[1.075,1]);metric(6,.5,[1.075,1,1,1.04,1,1]);metric(9,.5,[1.075,1,1,1.04,1,1,1.04,1,1]);
assert.equal(E.metricAccent(clock(4,1,1),0),1);assert.equal(E.metricAccent(clock(4,1,1),1),1.075);assert.equal(E.metricAccent(clock(),.25),.98);
// Voice numbering is staff-relative: staff 2's first voice may be XML 5.
const voices=[note(0,1,64,'P:1:1'),note(0,1,67,'P:1:2'),note(0,1,40,'P:2:5'),note(0,1,43,'P:2:6')];
const balanced=E.expressivePass(plan(voices),{clock:clock()});assert.ok(balanced[0].gain>balanced[1].gain);assert.ok(balanced[2].gain>balanced[3].gain);assert.equal(balanced[0].gain,balanced[2].gain);assert.equal(balanced[1].gain,balanced[3].gain);
// Explicit dynamics form the base rather than switching off all expression.
const dynamics=plan([note(0,1,60,'P:1:1',{playback:{velocity:49}}),note(1,1,62,'P:1:1',{playback:{velocity:49}}),note(2,1,64,'P:1:1',{expr:{accent:true},playback:{velocity:106,noteDynamic:true}})]);
dynamics[0].gain=.4;dynamics[1].gain=.4;dynamics[2].gain=.8;const shaped=E.harmonicPlan(dynamics,{clock:clock(),endBeat:4,explicitPedal:true,pedals:[{beat:0,value:127},{beat:4,value:0}]}).events;
assert.ok(shaped[0].gain>shaped[1].gain);assert.ok(shaped[0].gain<shaped[2].gain);assert.equal(shaped[2].gain,.8);assert.ok(shaped[0].legatoOut);assert.equal(shaped[0].keyEnd,1);
const marked=plan([note(0,1,60,'P:1:1',{expr:{staccato:true,writtenArticulation:true}}),note(1,1,62),note(2,1,64,'P:1:1',{expr:{writtenArticulation:true}}),note(3,1,66)]);const articulation=E.expressivePass(marked,{clock:clock()});assert.equal(articulation[0].end,.5);assert.equal(articulation[2].end,marked[2].end);assert.ok(!articulation[0].autoLegato&&!articulation[2].autoLegato);
const recorded=plan([note(0,1,60,'P:1:1',{playback:{measuredVelocity:true,velocity:68}}),note(1,1,62)]);assert.deepEqual(E.expressivePass(recorded,{clock:clock()}),recorded);
// Sparse arpeggiated bass, repeated across bars, with an intentionally
// omitted third. Every sounding bar receives a separate damper lift/start.
const arpeggios=[];for(let m=0;m<3;m++){for(let i=0;i<8;i++)arpeggios.push(note(4*m+i*.5,.5,i%2?43:48,'P:2:5'));for(let i=0;i<4;i++)arpeggios.push(note(4*m+i,1,i%2?67:60,'P:1:1'));}
const opts={clock:clock(),endBeat:12,allowSingleVoice:false};const r=E.harmonicPlan(plan(arpeggios),opts);assert.deepEqual(r.spans.map(s=>s.startBeat),[0,4,8]);assert.ok(r.spans.every(s=>s.joint));assert.ok(r.events.some(e=>e.note.voiceKey==='P:1:1'&&e.end>e.keyEnd+.01));
// A shared rest gets exactly half its length, rather than a dry cut or
// a complete sustained gap; written symbols/pedals remain authoritative.
const gap=[note(0,.5,48,'P:2:5'),note(0,.5,52,'P:2:5'),note(0,.5,55,'P:2:5'),note(0,.5,60),note(2,1,48,'P:2:5'),note(2,1,52,'P:2:5'),note(2,1,55,'P:2:5'),note(2,1,64)];
const g=E.harmonicPlan(plan(gap),{clock:clock(),endBeat:4});assert.ok(g.spans.some(s=>Math.abs(s.endBeat-1.25)<eps),JSON.stringify(g.spans));
const coverage=E.harmonicPlan(plan(arpeggios),{...opts,pedals:[{beat:4,value:127},{beat:8,value:0}],explicitPedal:true});assert.deepEqual(coverage.spans.map(s=>s.startBeat),[0,8]);assert.ok(coverage.events[0].velocityScale>1);
const melodyOnly=[note(0,1,60),note(1,1,62),note(2,1,64),note(3,1,66)];assert.equal(E.harmonicPlan(plan(melodyOnly),{clock:clock(),endBeat:4,allowSingleVoice:false}).spans.length,0);
// Separate ensemble tracks belonging to the same instrument share pedal
// analysis and voice ranking; unrelated instruments do not get piano pedal.
const ens=arpeggios.map(n=>({...n,timbre:'piano',ensemble:true,trackId:n.voiceKey.includes(':2:')?'LH':'RH',writtenDuration:n.duration,velocity:79,volume:88}));ens.push({...note(0,1,72,'wind:1:1'),timbre:'flute',ensemble:true,trackId:'flute',writtenDuration:1,velocity:70,volume:65});
const express=E.express(ens,{clock:clock(),plan,ensembleOptions:new Map([['piano',{trackIds:['LH','RH'],piano:true}],['flute',{trackIds:['flute'],piano:false}]])});
assert.equal(express.length,ens.length);assert.equal(express.at(-1).volume,65);assert.ok(express.at(-1).expression.sampleVelocity>70);assert.ok(express.slice(0,-1).some(n=>n.duration>n.writtenDuration+.01));assert.equal(express.at(-1).duration,.92);assert.equal(express[0].trackId,ens[0].trackId);
// The explicitly notated voice, not the top pitch, determines the lead.
const primary=[note(0,1,60),note(2,1,62)],secondary=[note(0,1,72,'P:1:2'),note(1,1,74,'P:1:2')];
const role=E.pianoMelody([...primary,...secondary]);assert.deepEqual(role.melody,primary);assert.ok(secondary.every(role.isBacking));assert.ok(!role.isBacking(primary[0]));
assert.equal(E.pianoMelody(secondary),null);
// Legacy isolated secondary excerpts keep the native numbering while
// not confusing a locally numbered primary left hand (staff 2, voice 2).
const isolated=E.metricAndVoices(plan([note(0,1,60,'P:1:2'),note(0,1,40,'P:2:6'),note(0,1,43,'Q:2:2')]),{clock:clock()});
assert.equal(isolated[0].velocityScale,1.075*.87);assert.equal(isolated[1].velocityScale,1.075*.87);assert.equal(isolated[2].velocityScale,1.075);
const windRows=[{...note(0,1,65,'W:1:1',{expr:{staccato:true}}),ensemble:true,trackId:'flute1',timbre:'flute',writtenDuration:1,velocity:70},{...note(0,1,72,'W:1:2'),ensemble:true,trackId:'flute2',timbre:'flute',writtenDuration:1,velocity:70}];
const windGroups=new Map([['flute',{trackIds:['flute1','flute2'],piano:false}]]);
const wind=E.express(windRows,{clock:clock(),plan,ensembleOptions:windGroups});assert.ok(wind[0].expression.gain>wind[1].expression.gain);assert.equal(wind[0].duration,.5);
const disabledWind=E.express(windRows,{clock:clock(),plan,ensembleOptions:windGroups,enabled:false});assert.equal(disabledWind[0].duration,.5);assert.equal(disabledWind[0].expression.sampleVelocity,70);assert.equal(disabledWind[1].expression.sampleVelocity,70);
console.log('PASS meter/pickup, voice balance, dynamics/articulation precedence, legato, recorded velocities, inferred pedal at measure starts, shared-rest midpoint and grouped ensemble');
