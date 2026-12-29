'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const Accomp=require('../dist/piano-accompaniment.js');
const prepared=Accomp.prepare([
 {name:'left',notes:[{midi:48,beat:0,duration:3},{midi:50,beat:2,duration:1},{midi:52,beat:4,duration:1}]},
 {name:'clarinet',transpose:-2,timbre:'clarinet',notes:[{midi:62,beat:2,duration:1}]},
 {notes:[{midi:48,beat:0,duration:.5},{midi:48,beat:0,duration:3},{midi:-1,beat:2,duration:1},{midi:48,beat:NaN,duration:1}]}
],1,4.5);
assert.deepEqual(prepared,[
 {beat:0,duration:2,midi:48,timbre:'piano'},
 {beat:1,duration:1,midi:50,timbre:'piano'},
 {beat:1,duration:1,midi:60,timbre:'clarinet'},
 {beat:3,duration:.5,midi:52,timbre:'piano'}
]);
const plays=[],stops=[];
const ac=Accomp.create(prepared,{play:(m,t,d,timbre)=>{const event={m,t,d,timbre};plays.push(event);return event},stop:e=>stops.push(e)});
assert.equal(ac.end,3.5);
assert.equal(ac.playSlice(0,1,5,b=>b*.75),5.75);
ac.tick(4.5);assert.equal(plays.length,0);
ac.tick(5);assert.deepEqual(plays,[{m:48,t:5,d:1.5,timbre:'piano'}]);
ac.tick(5.8);assert.equal(plays.length,1,'pauses at next expected attack');
ac.playSlice(1,2,7,b=>b*.5);ac.tick(7);
assert.equal(plays.length,3);assert.deepEqual(plays.slice(1).map(e=>[e.m,e.t,e.d,e.timbre]),[[50,7,.5,'piano'],[60,7,.5,'clarinet']]);
assert.deepEqual(stops,[],'no note-off/restart at the next learner attack, even after a pause');
ac.stop();assert.equal(stops.length,2);ac.tick(9);assert.equal(plays.length,3,'no pending playback after cancellation');
const played=[];const c=Accomp.create(prepared,{play:(m,t,d,ti)=>{played.push([m,t,d,ti]);return {}},stop:()=>{}});
const clock=b=>b<1?b:b*.5+.5;
c.startContinuous(10,clock);c.tick(9);c.tick(9.9);c.tick(10.9);c.tick(11.9);
assert.deepEqual(played.map(([m,t,d])=>[m,Number(t.toFixed(2)),Number(d.toFixed(2))]),[[48,10,1.5],[50,11,.5],[60,11,.5],[52,12,.25]]);
const html=fs.readFileSync('dist/index.html','utf8');
for(const script of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(script[1]);
const hands=html.slice(html.indexOf('function baseAccompanimentTracks('),html.indexOf('function accompanimentEvents('));
const p={tracks:[{name:'right',notes:[{}]},{name:'left',notes:[{}]},{name:'both',notes:[{}]}]};
const context={pianoHands:()=>[0,1,2],principalAccompanimentTracks:()=>[{notes:[{}],soundInstrument:'clarinet',transpose:-2}]};
vm.createContext(context);vm.runInContext(hands,context);
assert.equal(context.accompanimentTracks(p,0,'piano')[0].name,'left');
assert.equal(context.accompanimentTracks(p,1,'piano')[0].name,'right');
assert.equal(context.accompanimentTracks(p,2,'piano').length,0);
assert.equal(context.accompanimentTracks(p,0,'flute')[0].timbre,'clarinet');
assert.match(html,/accEnabled&&input==='mic'&&!\$\('accompHeadphones'\).checked/);
assert.match(html,/s\.accomp\.playSlice\(g\.beat,next,begin,b=>staffClock\?staffClock\.secAt\(b\):b\*s\.beatSeconds\)/);
assert.match(html,/s\.accomp\.startContinuous\(s\.start,b=>s\.clock\?s\.clock\.secAt\(b\):b\*beatSeconds\)/);
assert.match(html,/s\.mic\?\.stop\(\);s\.midi\?\.stop\(\);s\.accomp\?\.stop\(\)/);
// Exercise the real scoring input path: wrong notes and partial chords never trigger
// accompaniment, the other hand never inserts simulated input events.
const captureCode=html.slice(html.indexOf('function performanceInputTime('),html.indexOf('function audibleNow('))+html.slice(html.indexOf('function scoreFeedbackTarget('),html.indexOf('function captureOff('));
const calls=[];
const s={input:'touch',level:'notes',step:0,accepted:new Set(),actual:[],held:new Map(),beatSeconds:.5,accomp:{end:3,until:0,playSlice:(from,to,t,sec)=>calls.push([from,to,t,sec(to)-sec(from)]),tick:()=>{}}};
const inputCtx={instrumentId:'piano',piece:p,part:2,pianoHands:()=>[0,1,2],session:s,groups:[{beat:0,notes:[{midi:60,beat:0,duration:1},{midi:64,beat:0,duration:1}]},{beat:1,notes:[{midi:62,beat:1,duration:1}]}],relativeTime:t=>t,segment:'all',PulsoEngrave:{feedback:()=>{}},now:()=>12,chooseBase:()=>{},status:()=>{},name:m=>String(m),beginRollTail:()=>{},showTarget:()=>{}};
vm.createContext(inputCtx);vm.runInContext(fs.readFileSync('dist/score-evaluation.js','utf8'),inputCtx);vm.runInContext(html.slice(html.indexOf('function motionSlice('),html.indexOf('function beginRollTail('))+captureCode,inputCtx);
inputCtx.captureOn(61,1,'p1');assert.equal(calls.length,0);
inputCtx.captureOn(60,2,'p2');assert.equal(calls.length,0);
inputCtx.captureOn(64,2.1,'p3');assert.deepEqual(calls,[[0,1,12,.5]]);
assert.equal(s.step,1);assert.equal(s.actual.length,3);assert.equal(inputCtx.motionAt(s.motion,12.25),.5);
inputCtx.captureOn(62,12.25,'early');assert.equal(s.step,1);assert.equal(s.actual.length,3);assert.equal(calls.length,1);
inputCtx.now=()=>12.51;inputCtx.captureOn(62,12.51,'p4');assert.deepEqual(calls,[[0,1,12,.5],[1,3,12.51,1]]);
assert.equal(s.actual.length,4);assert.equal(s.step,2);
console.log('Acompañamiento: mano complementaria, pistas externas, recortes y transposición, pausa, tempo variable y cancelación comprobados.');
// A sustained voice crossing several learner attacks stays intact even if
// the student is slightly early; finishing must wait for its real release.
const events=[prepared[0]];
const trace=[],cancel=[];
const held=Accomp.create(events,{play:(m,t,d,timbre)=>{const n={m,t,d,timbre};trace.push(n);return n},stop:n=>cancel.push(n)});
held.playSlice(0,.5,30,b=>b*.5);held.tick(30);
held.playSlice(.5,1,30.23,b=>b*.5);held.tick(30.23);
held.playSlice(1,1.5,30.46,b=>b*.5);held.tick(30.46);
held.playSlice(1.5,2,30.69,b=>b*.5);held.tick(30.69);
assert.equal(trace.length,1);assert.equal(trace[0].d,1);assert.equal(cancel.length,0);
assert.equal(held.until,31,'the final accepted attack must not truncate earlier sustained notes');
held.stop();assert.equal(cancel.length,1);
// A new onset with the same pitch remains a distinct event, not an artificial tie.
const repeat=Accomp.create([{...prepared[0],duration:1},{...prepared[0],beat:1,duration:1}],{play:(m,t,d)=>{trace.push({m,t,d});return {}},stop:()=>{}});
repeat.playSlice(0,1,40,b=>b*.5);repeat.tick(40);
repeat.playSlice(1,2,40.5,b=>b*.5);repeat.tick(40.5);
assert.equal(trace.length,3);assert.equal(trace[1].m,trace[2].m);assert.equal(trace[2].t,40.5);
repeat.stop();
console.log('Regresión: duración completa, ataques contiguos, repeticiones escritas y final sin corte.');
