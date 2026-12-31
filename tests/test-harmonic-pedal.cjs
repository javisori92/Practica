'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const E=require('../dist/piano-accompaniment.js'),A=require('../dist/piano-arcade.js'),B=require('../dist/practica-backup.js');
const html=fs.readFileSync('dist/index.html','utf8'),ctx=vm.createContext({});
for(const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))if(m[1].includes('root.PulsoPlayback=Object.freeze')||m[1].includes('root.PulsoTimeline='))vm.runInContext(m[1],ctx);
const n=(midi,beat,duration=.5,hand='left',expr={},playback={})=>({midi,beat,duration,hand,expr,playback,voiceKey:'P1:'+(hand==='left'?'2':'1')+':1'});
const clock=ctx.PulsoTimeline.timeline({bpm:120,meter:[4,4],notation:{measureStarts:Array.from({length:11},(_,i)=>i*4)}});
const notes=[...[52,55,59,55,52,55,60,55,60,52,55,60,52,55,60,55].map((m,i)=>n(m,i*.5)),n(72,.75,.2,'right'),n(67,2,.25,'right'),n(72,3,1.0,'right')].sort((a,b)=>a.beat-b.beat||a.midi-b.midi);
const plan=(rows,end)=>ctx.PulsoPlayback.plan(rows,clock.secAt,end);
const before=plan(notes,8),dryKeys=E.harmonicPlan(before,{clock,endBeat:8,bass:E.leftHand,autoPedal:false}).events,result=E.harmonicPlan(before,{clock,endBeat:8,bass:E.leftHand,allowSingleVoice:false,shapeDynamics:true});
assert.deepEqual(result.spans.map(s=>[s.startBeat,s.endBeat,s.root,s.kind]),[[0,2,4,'minor'],[2,4,0,'major'],[4,8,0,'major']]);
assert(result.events[0].end>before[0].end);
for(let i=0;i<before.length;i++){assert.equal(result.events[i].note,before[i].note);assert.equal(result.events[i].on,before[i].on);assert.equal(result.events[i].keyEnd,dryKeys[i].keyEnd);assert(result.events[i].end>=before[i].end);}
const high=notes.find(x=>x.hand==='right'&&x.duration===.25),hi=notes.indexOf(high);assert(result.events[hi].end>before[hi].end,'consonant fast RH shares piano damper');assert(!result.spans[0].midiSafe||!result.spans[1].midiSafe,'shared physical pedal not used for dry melody');
const firstB=notes.findIndex(x=>x.midi===59);assert(result.events[firstB].end<=clock.secAt(2)+1e-8&&clock.secAt(2)-result.events[firstB].end<.015,'release incompatible B at C-major onset');
assert(result.events.some(e=>e.velocityScale!==undefined&&e.velocityScale!==1));
const chords=[[48,52,55],[50,53,57],[52,55,59],[55,59,62]].flatMap((a,i)=>a.map(m=>n(m,i,1)));
const each=E.harmonicPlan(plan(chords,4),{clock,endBeat:4});
assert.deepEqual(each.spans.map(s=>s.startBeat),[0,1,2,3]);assert.deepEqual(E.pedalControllers(each.spans,0,2),[{at:0,value:127},{at:.5,value:0},{at:.5,value:127},{at:1,value:0},{at:1,value:127},{at:1.5,value:0},{at:1.5,value:127},{at:2,value:0}]);
const long=Array.from({length:10},(_,i)=>[48,52,55,48,52,55,48,52].map((m,j)=>n(m,i*4+j*.5))).flat(),original=plan(long,40);
const controls=k=>Array.from({length:k},(_,i)=>[{beat:i*4+.25,value:127},{beat:i*4+.5,value:127},{beat:(i+1)*4-.25,value:0}]).flat();
const legato=E.harmonicPlan(original,{clock,endBeat:40,autoPedal:false}).events;
let partial=E.harmonicPlan(original,{clock,endBeat:40,pedals:controls(2),explicitPedal:true});
assert.equal(partial.coverage.covered,2);assert.equal(partial.coverage.total,10);assert.ok(partial.spans.length&&partial.spans.every(s=>s.startBeat>=8));
for(const [i,e] of partial.events.entries())if(e.note.beat<8)assert.equal(e.end,legato[i].end);
let mostly=E.harmonicPlan(original,{clock,endBeat:40,pedals:controls(6),explicitPedal:true});
assert.equal(mostly.coverage.covered,6);assert(!mostly.coverage.blockedAll);assert(mostly.spans.length&&mostly.spans.every(s=>s.startBeat>=24));for(const [i,e] of mostly.events.entries())if(e.note.beat<24)assert.equal(e.end,legato[i].end);
const tail=n(48,0,1,'left',{staccato:true},{sustainUntil:2.5}),withPedal=[tail,n(52,0,1),n(55,0,1),...long.filter(n=>n.beat>=4)];
const explicit=plan(withPedal,40),out=E.harmonicPlan(explicit,{clock,endBeat:40,pedals:[{beat:0,value:127},{beat:2.5,value:0}],explicitPedal:true});
assert.equal(out.events[0].keyEnd,explicit[0].keyEnd);assert.equal(out.events[0].end,explicit[0].end);assert(out.events[0].end>out.events[0].keyEnd);
const recorded=plan([n(48,0,1,'left',{}, {velocity:52,measuredVelocity:true}),n(52,1,1),n(55,2,1)],4);
assert.equal(JSON.stringify(E.harmonicPlan(recorded,{clock,endBeat:4,backing:true,shapeDynamics:true}).events),JSON.stringify(recorded));
const ambiguous=[n(60,0,.5,'right'),n(61,.5,.5,'right'),n(62,1,.5,'right')];assert.equal(E.harmonicPlan(plan(ambiguous,2),{clock,endBeat:2,allowSingleVoice:false}).spans.length,0);
const staccato=[...chords,n(72,.5,.25,'right',{staccato:true})].sort((a,b)=>a.beat-b.beat||a.midi-b.midi);
const staccatoPlan=plan(staccato,4),dry=E.harmonicPlan(staccatoPlan,{clock,endBeat:4,bass:E.leftHand});assert(dry.spans.some(s=>s.startBeat===0&&s.endBeat===1&&!s.midiSafe),'virtual LH sustain remains independent of RH staccato, shared CC64 withheld');
assert(dry.events[0].end>staccatoPlan[0].end);const si=staccato.findIndex(n=>n.hand==='right');assert.equal(dry.events[si].end,staccatoPlan[si].end);
const detached=[...chords,n(48,.5,.25,'left',{staccato:true})].sort((a,b)=>a.beat-b.beat||a.midi-b.midi);
const blocked=E.harmonicPlan(plan(detached,4),{clock,endBeat:4,bass:E.leftHand});assert(blocked.spans.every(s=>s.endBeat<=.5+1e-6||s.startBeat>=.75-1e-6));
const accompaniment=E.prepare([{timbre:'piano',notes:[n(48,0,1,'left',{staccato:true,dyn:'p'},{sustainUntil:1.75,velocity:49}),n(52,1,1,'left',{dyn:'f'},{velocity:96})]}]);
const opts={clock,offset:0,explicitPedal:true,pedals:[{beat:0,value:127},{beat:1.75,value:0}],plan:ctx.PulsoPlayback.plan};
const on=E.express(accompaniment,{...opts,enabled:true}),off=E.express(accompaniment,{...opts,enabled:false});
// The expressive pass can shade gain. Both modes must keep written events and the pedal release.
const written=rows=>rows.map(({expression,...event})=>event);
assert.deepEqual(written(on),written(off));
for(const rows of [on,off]){
 assert.equal(rows[0].duration,1.75);
 assert(rows[0].expression.gain<rows[1].expression.gain);
}
assert(on[0].duration>1&&on[0].expression.gain<on[1].expression.gain);
const p={id:'a',name:'QA',instrument:'piano',createdAt:'2026-01-01T10:00:00Z'},data={scores:[],attempts:[],expression:[],prefs:{piano:{playerExpressive:false}}};
assert.equal(B.make(p,data,['piano']).data.prefs.piano.playerExpressive,false);
console.log('PASS harmonic pedal: same-bass inversion change, pedal renewal at barlines, beat-level changes, passing RH dry, CC64 ordered, partial 2/10 vs 6/10, explicit held staccato, measured MIDI, ambiguity, opt-out preference, exact attack/key duration.');
// The generated piano of an ensemble gets the same inferred envelopes but
// never pools notes across unrelated parts, and never modifies other timbres.
const ensembleRows=[
 {ensemble:true,trackId:'piano-a',volume:43,timbre:'piano',notes:chords},
 {ensemble:true,trackId:'piano-b',volume:66,timbre:'piano',notes:[n(60,0,.5,'right'),n(61,.5,.5,'right'),n(62,1,.5,'right')]},
 {ensemble:true,trackId:'recorded',volume:55,timbre:'piano',notes:[n(48,0,1,'left',{}, {velocity:52,measuredVelocity:true,sustainUntil:2}),n(52,1,1),n(55,2,1)]},
 {ensemble:true,trackId:'written',volume:67,timbre:'piano',notes:[n(48,0,1,'left',{staccato:true,dyn:'p'},{sustainUntil:2,velocity:49}),n(52,1,1,'left',{dyn:'f'},{velocity:96})]},
 {ensemble:true,trackId:'flute',volume:70,timbre:'flute',notes:[n(72,0,1)]},
 {ensemble:true,trackId:'drums',volume:75,timbre:'percussion',percussion:true,notes:[n(36,0,1)]}
];
const mix=E.prepare(ensembleRows),map=new Map(ensembleRows.filter(r=>r.timbre==='piano').map(r=>[r.trackId,r.trackId==='written'?{explicitPedal:true,pedals:[{beat:0,value:127},{beat:2,value:0}]}:{}]));
const slowed={...clock,secAt:b=>clock.secAt(b)*1.5,beatAt:t=>clock.beatAt(t/1.5)};
const settings={clock:slowed,plan:ctx.PulsoPlayback.plan,ensembleOptions:map};
const wet=E.express(mix,settings),dryMix=E.express(mix,{...settings,enabled:false});
for(const [i,n] of mix.entries()){
 const w=wet[i],d=dryMix[i];assert.equal(w.beat,n.beat);assert.equal(w.midi,n.midi);assert.equal(w.trackId,n.trackId);assert.equal(w.volume,n.volume);assert.equal(w.writtenDuration,n.writtenDuration);
 if(['recorded','drums'].includes(n.trackId)){assert.equal(w,n);assert.equal(d,n);}
 if(n.trackId==='flute')assert(w.duration<=n.writtenDuration&&d.duration<=n.writtenDuration);
 if(n.trackId==='written')assert.deepEqual(written([w]),written([d]));
 if(n.trackId==='piano-b'){assert(w.duration>=d.duration&&w.duration<=n.writtenDuration+1e-8,'legato without pedal overlap');}
 if(n.trackId==='written'&&n.midi===48){assert.equal(w.writtenDuration,1);assert.equal(w.duration,2);}
}
assert.ok(wet.some((n,i)=>n.trackId==='piano-a'&&n.duration>dryMix[i].duration),'isolated accompaniment piano receives expressive pedal at actual player tempo');
assert.match(html,/defaultEnabled=eligible;/);
assert(html.includes("flowMode==='player'?(options.clock||makePlayerBaseClock())"));
console.log('PASS ensemble expression: separate piano tracks, identical note attacks/written durations/volume, exact measured MIDI, no flute pedal, drums untouched, written pedal honored with automatic option off, shared player clock and default enabled with local authored marks.');
const waves=[...Array.from({length:3},(_,m)=>[
 n(m===2?50:48,m*4,4),
 ...Array.from({length:16},(_,i)=>n((m===2?[65,69,74,69]:[64,67,72,67])[i%4],m*4+i*.25,.25,'right'))
]).flat()].sort((a,b)=>a.beat-b.beat||a.midi-b.midi);
const wavesPlan=plan(waves,12),wavesWet=E.harmonicPlan(wavesPlan,{clock,endBeat:12,bass:E.leftHand,allowSingleVoice:false});
assert.deepEqual(wavesWet.spans.map(s=>[s.startBeat,s.endBeat,s.jointPattern]),[[0,4,true],[4,8,true],[8,12,true]]);
assert(wavesWet.events.some((e,i)=>e.note.hand==='right'&&e.end>wavesPlan[i].end+.05));
assert(wavesWet.spans.every(s=>s.midiSafe),'consonant figure can use physical shared CC64');
const chromatic=[n(48,0,4),...Array.from({length:16},(_,i)=>n(60+i%12,i*.25,.25,'right'))];
assert(!E.harmonicPlan(plan(chromatic,4),{clock,endBeat:4,bass:E.leftHand,allowSingleVoice:false}).spans.some(s=>s.jointPattern));
const articulated=[n(48,0,4),n(64,0,.5,'right'),n(67,.5,.5,'right'),n(67,1,.5,'right'),n(64,1.5,.5,'right',{staccato:true}),n(65,2,.5,'right'),n(69,2.5,.5,'right')].sort((a,b)=>a.beat-b.beat||a.midi-b.midi);
const artPlan=plan(articulated,4),smooth=E.smoothRightHand(artPlan,{clock,bass:E.leftHand,shapeDynamics:true});
for(let i=0;i<artPlan.length;i++){assert.equal(smooth[i].on,artPlan[i].on);assert.equal(smooth[i].keyEnd,smooth[i].legatoOut?clock.secAt(artPlan[i].note.beat+artPlan[i].note.duration):artPlan[i].keyEnd);assert.equal(smooth[i].note,artPlan[i].note);}
assert(smooth[1].legatoOut&&smooth[2].legatoIn);assert.equal(smooth[2].end,artPlan[2].end,'repeated pitches not legato-overlapped');assert.equal(smooth[4].end,artPlan[4].end,'authored staccato unchanged');
assert.deepEqual(E.smoothRightHand(recorded,{clock,bass:E.leftHand}),recorded);
console.log('PASS pattern: stable bass with repeated right-hand chord tones, per-measure shared damper, actual bass change, chromatic ambiguity dry; separate optional right-hand legato, same pitch, written marks and measured unchanged.');
const heldChange=[n(52,0,4),...Array.from({length:16},(_,i)=>n((i<8?[64,67,71,67]:[64,67,72,67])[i%4],i*.25,.25,'right'))];
const heldChangePlan=E.harmonicPlan(plan(heldChange,4),{clock,endBeat:4,bass:E.leftHand,allowSingleVoice:false});
assert.deepEqual(heldChangePlan.spans.map(s=>[s.startBeat,s.endBeat,s.root,s.kind]),[[0,2,4,'minor'],[2,4,0,'major']]);
console.log('PASS repeated figure over unchanged whole bass: genuine mid-measure harmonic change, no micro-lifts on every treble attack.');
const inheritedRows=Array.from({length:6},(_,m)=>n(m<2?48:55,m*4,4));
const inheritedPedal=E.writtenPedalSegments({chords:[{beat:0,root:0,pcs:[0,4,7],kind:'major'},{beat:8,root:7,pcs:[0,4,7],kind:'major'},{beat:16,cancel:true}],starts:[0,4,8,12,16,20],sounding:inheritedRows,end:24},clock,24);
assert.deepEqual(inheritedPedal.map(s=>[s.startBeat,s.endBeat,s.root]),[[0,4,0],[4,8,0],[8,12,7],[12,16,7]]);
console.log('PASS written pedal inherits chords in measures with no symbol until explicit NC.');
