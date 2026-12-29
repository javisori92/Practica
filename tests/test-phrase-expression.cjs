'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const E=require('../dist/piano-accompaniment.js');
const html=fs.readFileSync('dist/index.html','utf8'),context=vm.createContext({});
for(const x of html.matchAll(/<script>([\s\S]*?)<\/script>/g))if(x[1].includes('root.PulsoPlayback=Object.freeze')||x[1].includes('root.PulsoTimeline='))vm.runInContext(x[1],context);
let prefs={expressive:true,pedalMode:'written'};globalThis.PracticaOutput={get:()=>prefs};context.PracticaOutput=globalThis.PracticaOutput;globalThis.PulsoPlayback=context.PulsoPlayback;
const clock=context.PulsoTimeline.timeline({bpm:120,meter:[4,4],notation:{measureStarts:[0,1,5,9,13,17,21,25,29],end:33}}),plan=context.PulsoPlayback.plan;
const notes=[{midi:60,beat:0,duration:1,voiceKey:'P:1:1',keyFifths:0,expr:{dyn:'p'}}];
for(let bar=0;bar<8;bar++){
 const start=1+4*bar,root=[60,62,64,62,64,65,67,60][bar];
 for(let j=0;j<4;j++)notes.push({midi:root+[0,2,4,0][j],beat:start+j,duration:1,voiceKey:'P:1:1',keyFifths:0,expr:{dyn:'p'},playback:{velocity:49}});
 notes.push({midi:[48,50,52,55,48,53,55,48][bar],beat:start,duration:4,voiceKey:'P:2:1',hand:'left',keyFifths:0,expr:{dyn:'p'},playback:{velocity:49}});
}
const immutable=JSON.stringify(notes);
const args={clock,endBeat:33,plan,groupOf:()=>({piano:true})},old=E.interpret(notes,args),newp=E.interpret(notes,{...args,phrasing:true});
assert(newp.events.some((event,i)=>event.gain!==old.events[i].gain),'phrase is active');
assert.deepEqual(newp.events.map(e=>[e.on,e.end,e.keyEnd,e.note.midi]),old.events.map(e=>[e.on,e.end,e.keyEnd,e.note.midi]));
assert.deepEqual(newp.spans,old.spans);assert.equal(JSON.stringify(notes),immutable);
const analysis=E.phraseAnalysis(notes,clock,33);
assert(analysis.phrases[0].pickup);assert.equal(analysis.phrases.reduce((s,p)=>s+p.bars,0),8);assert(analysis.points.length>=32);
const lead=newp.events.filter(e=>e.note.voiceKey==='P:1:1');assert(lead.some(e=>e.phraseIntensity>0));assert(lead.some(e=>e.phraseIntensity<0));
const protectedNotes=notes.map((n,i)=>({...n,playback:{...n.playback,...(i%3===0?{endVelocity:60}:i%3===1?{noteDynamic:true}:{})},expr:{...n.expr,...(i%3===2?{accent:true}:{})}}));
const a=E.interpret(protectedNotes,args),b=E.interpret(protectedNotes,{...args,phrasing:true});assert.deepEqual(a,b,'written hairpin/accents and local dynamics stay exact');
const midi=notes.filter(n=>n.voiceKey==='P:1:1').map(n=>({...n,expr:undefined,playback:{velocity:80,measuredVelocity:true}}));
assert(E.mechanicalMidi(midi));const mp=E.interpret(midi,{...args,phrasing:true}),m0=E.interpret(midi,args);assert(mp.events.some((e,i)=>e.gain!==m0.events[i].gain));assert.deepEqual(mp.events.map(e=>[e.on,e.end]),m0.events.map(e=>[e.on,e.end]));
for(const recorded of [midi.map((n,i)=>({...n,playback:{velocity:72+i%8*3,measuredVelocity:true}})),midi.map((n,i)=>({...n,beat:n.beat+(i%2?.037:0)}))]){
 assert(!E.mechanicalMidi(recorded));assert.deepEqual(E.interpret(recorded,{...args,phrasing:true}),E.interpret(recorded,args));
}
prefs.expressive=false;assert.deepEqual(E.interpret(notes,{...args,phrasing:true}),E.interpret(notes,args));
prefs.expressive=true;
const base=E.interpret(notes,args);assert.deepEqual(base,old); 
const contour=lead.filter(e=>e.note.beat>=1).map(e=>[e.note.beat,Math.round((e.velocityScale??1)*49),Number(e.phraseIntensity.toFixed(2))]);console.log('PASS phrase analysis: ',JSON.stringify(analysis.phrases),JSON.stringify(contour));
const midiRows=midi.map(n=>({...n,ensemble:true,trackId:'midi:1',timbre:'piano',volume:63,velocity:80,writtenDuration:n.duration,duration:n.duration+.05}));
const exArgs={clock,plan,ensembleOptions:new Map([['physical',{trackIds:['midi:1'],piano:true}]])};
const midiBase=E.express(midiRows,exArgs),midiShape=E.express(midiRows,{...exArgs,phrasing:true});
assert.deepEqual(midiRows,midiBase);assert(midiShape.some(n=>n.expression&&n.expression.sampleVelocity!==80));
assert.deepEqual(midiShape.map(n=>[n.beat,n.midi,n.duration,n.volume]),midiBase.map(n=>[n.beat,n.midi,n.duration,n.volume]));
prefs.expressive=false;assert.deepEqual(E.express(midiRows,{...exArgs,phrasing:true}),midiBase);
prefs.expressive=true;const nuanced=midiRows.map((n,i)=>({...n,velocity:75+i%5*3,playback:{measuredVelocity:true,velocity:75+i%5*3}}));assert.deepEqual(E.express(nuanced,{...exArgs,phrasing:true}),E.express(nuanced,exArgs));
console.log('PASS MIDI ensemble: scaled only the existing playback envelope; original timing/mix unchanged, global disable and performed MIDI identical');
