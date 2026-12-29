'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const E=require('../dist/piano-accompaniment.js');
const html=fs.readFileSync('dist/index.html','utf8'),context=vm.createContext({});
for(const x of html.matchAll(/<script>([\s\S]*?)<\/script>/g))if(x[1].includes('root.PulsoPlayback=Object.freeze')||x[1].includes('root.PulsoTimeline='))vm.runInContext(x[1],context);
let prefs={expressive:true,pedalMode:'automatic'};globalThis.PracticaOutput={get:()=>prefs};context.PracticaOutput=globalThis.PracticaOutput;
const clock=context.PulsoTimeline.timeline({bpm:120,meter:[4,4],notation:{measureStarts:[0,4],end:8}}),plan=context.PulsoPlayback.plan;
const notes=[];
for(const id of ['one','two','flute','recorded'])for(let m=0;m<2;m++)for(let i=0;i<8;i++){
 const n={group:id,midi:[48,52,55,52,48,52,55,52][i]+(id==='two'?2:id==='flute'?12:0),beat:m*4+i*.5,duration:.5,voiceKey:id+':2:1',playback:id==='recorded'?{measuredVelocity:true,velocity:47}:id==='one'?{sustainUntil:m*4+4}:undefined};
 notes.push(n);
}
notes.push({group:'drums',midi:38,beat:0,duration:.5,playback:{measuredVelocity:true,velocity:75}});
const before=JSON.stringify(notes),groups={one:{id:'one',piano:true,pedals:[{beat:0,value:127},{beat:8,value:0}],explicitPedal:true},two:{id:'two',piano:true},flute:{id:'flute',piano:false},recorded:{id:'recorded',piano:true},drums:{id:'drums',percussion:true}};
const render=()=>E.interpret(notes,{clock,plan,endBeat:8,groupOf:n=>groups[n.group]});
const automatic=render(),find=(r,id,i=0)=>r.events.filter(e=>e.note.group===id)[i];
assert(find(automatic,'one').end>=2,'written pedal retained');
assert(find(automatic,'two').end>find(automatic,'two').keyEnd+.1,'second piano still receives inferred pedal');
assert(find(automatic,'flute').end<=find(automatic,'flute').keyEnd+1e-8,'no wind pedal');
assert.equal(find(automatic,'recorded').gain,plan(notes.filter(n=>n.group==='recorded'),clock.secAt,8)[0].gain);
assert.equal(find(automatic,'recorded').end,.25);
assert.equal(find(automatic,'drums').end,.25);
prefs={expressive:true,pedalMode:'written'};const written=render();assert(find(written,'one').end>=2);assert.equal(find(written,'two').end,find(written,'two').keyEnd);assert.equal(written.spans.length,0);
prefs={expressive:true,pedalMode:'off'};const off=render();assert(find(off,'one').end<.3,'written pedal disabled on demand');assert.equal(off.spans.length,0);
prefs={expressive:false,pedalMode:'automatic'};const noShape=render();assert(find(noShape,'two').end>find(noShape,'two').keyEnd+.1);assert.equal(find(noShape,'two').velocityScale,undefined);assert.equal(find(noShape,'two').gain,plan(notes.filter(n=>n.group==='two'),clock.secAt,8)[0].gain);assert.equal(JSON.stringify(notes),before);
for(const r of [written,off,noShape])assert.deepEqual(r.events.map(e=>[e.on,e.note.group,e.note.midi]),automatic.events.map(e=>[e.on,e.note.group,e.note.midi]));
console.log('PASS unified expressive policy: independent pianos, written/off/inferred pedal, independent expression toggle, recorded MIDI and drums, fixed attacks and immutable score');
