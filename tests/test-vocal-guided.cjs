'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const V=require('../dist/vocal-mode.js');
function stream(gate,from,end,sample,target=60,step=.016){
 const rows=[];for(let t=from;t<=end+1e-8;t+=step){const row=gate.tick({t,...sample},target);if(row.locked||row.advance||row.missedNow||row.ready)rows.push({...row,t});}return rows;
}
const pitched=(midi,cents=0)=>({midi,cents,confidence:.95,rms:.04,quietThreshold:.003});
const quiet={midi:null,cents:null,confidence:0,rms:.0008,quietThreshold:.003};
const noisy={midi:null,cents:null,confidence:.2,rms:.03,quietThreshold:.003};
for(const m of [48,60,72]){
 const g=V.createNoteGate({difficulty:'advanced'});
 assert.equal(stream(g,0,.32,pitched(m,5)).length,0);
 const locked=stream(g,.336,.40,pitched(m,5));assert(locked.some(x=>x.locked));
 assert.equal(g.state.phase,'release');
 assert.equal(stream(g,.416,.7,pitched(m,5)).length,0,'held pitch cannot advance');
 assert.equal(stream(g,.716,.85,noisy).length,0,'unvoiced but loud cannot advance');
 const done=stream(g,.866,1.02,quiet);assert.equal(done.filter(x=>x.advance).length,1);assert(done[0].t>=.966);
 assert.equal(stream(g,1.036,1.30,quiet).length,0,'only one advancement');
}
const g=V.createNoteGate({difficulty:'advanced'});
assert(stream(g,0,.20,pitched(60,40)).some(x=>x.missedNow));
assert.equal(stream(g,.216,.40,pitched(60,40)).length,0,'record first incorrect attack only once');
assert(stream(g,.416,.82,pitched(60,8)).some(x=>x.locked));
assert(stream(g,.836,1.02,quiet).some(x=>x.advance&&x.missed));
g.reset({requireSilence:true});assert.equal(stream(g,1.1,1.65,pitched(60)).length,0,'reference playback must not count');
assert(stream(g,1.67,1.82,quiet).some(x=>x.ready));
assert(stream(g,1.84,2.25,pitched(60)).some(x=>x.locked));
assert(stream(g,2.27,2.47,quiet).some(x=>x.advance));
const fast=V.createNoteGate({difficulty:'medium'});
stream(fast,0,.16,pitched(60));stream(fast,.176,.24,quiet);assert(!stream(fast,.256,.48,pitched(60)).some(x=>x.locked),'long dropout resets hold');
const exact=V.createNoteGate({exact:true,difficulty:'easy'});assert(stream(exact,0,.42,pitched(48)).some(x=>x.missedNow));assert.equal(exact.state.phase,'tune');
const easy=V.createNoteGate({difficulty:'easy'}),intermediate=V.createNoteGate({difficulty:'medium'});assert(stream(easy,0,.42,pitched(60,40)).some(x=>x.locked));assert(!stream(intermediate,0,.42,pitched(60,40)).some(x=>x.locked));
const h=fs.readFileSync('dist/index.html','utf8'),code=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(x=>x[1].includes('function gradeWithIntonation'))[1];
const c={};vm.createContext(c);vm.runInContext(code,c);
const expected=[{midi:60,time:0,duration:.5},{midi:60,time:.5,duration:.5}];
const done=c.PulsoScore.grade(expected,[{midi:60,time:.2,group:0,voiceAttemptMiss:true},{midi:60,time:.7,group:0},{midi:60,time:1.6,group:1}],{level:'notes',mode:'mic',firstAttempt:true});
assert.equal(done.notesResult.correct,1);assert.equal(done.notesResult.wrong,1);assert.equal(done.details[0].corrected,true);
const omitted=c.PulsoScore.grade(expected,[{midi:60,time:.2,group:0,voiceAttemptMiss:true}],{level:'notes',mode:'mic',firstAttempt:true});assert.equal(omitted.notesResult.wrong,1);assert.equal(omitted.notesResult.omitted,1);
assert.match(h,/onFrame:s\.voiceGate\?f=>/);assert.match(h,/onNoteOn:\(m,t,meta\)=>\{if\(session===s&&!s\.resultPending&&!s\.voiceGate\)/);
assert.match(h,/voiceRefUntil=now\(\)\+\.70/);
assert.match(h,/row\.mode==='notes'\?10:11/);
console.log('Afinación guiada: octavas, niveles, 350 ms, silencio real, anticipaciones/ruido, referencia y primera tentativa verificados.');
(async()=>{
 const detector=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(x=>x[1].includes('function detectPitch(samples'))[1];
 let clk=.01,cb=null,errors=[],step=0,advances=[],locks=[];
 const rate=48000,targets=[60,60,62],gate=V.createNoteGate({difficulty:'advanced'});gate.reset({requireSilence:true});
 const track={readyState:'live',addEventListener(){},removeEventListener(){},stop(){}};
 const node=()=>({connect(){},disconnect(){}});
 const context={navigator:{mediaDevices:{getUserMedia:async()=>({getAudioTracks:()=>[track],getTracks:()=>[track]})}},requestAnimationFrame:f=>(cb=f,1),cancelAnimationFrame(){cb=null}};
 const notes=[{start:.2,end:.9,m:48},{start:1.13,end:1.8,m:72},{start:2.03,end:2.7,m:62}];
 function signal(t){const n=notes.find(x=>t>=x.start&&t<x.end);if(!n)return 0;const a=2*Math.PI*440*2**((n.m-69)/12)*(t-n.start),env=Math.min(1,(t-n.start)/.01,(n.end-t)/.01);return env*.045*(Math.sin(a)+.21*Math.sin(2*a)+.11*Math.sin(3*a));}
 const audio={sampleRate:rate,state:'running',get currentTime(){return clk},destination:{},createMediaStreamSource:node,createGain:()=>({...node(),gain:{value:0}}),createAnalyser:()=>({...node(),getFloatTimeDomainData(x){for(let i=0;i<x.length;i++)x[i]=signal(clk-(x.length-i)/rate);}})};
 vm.runInNewContext(detector,context);
 const mic=context.PulsoAudio.createMic({audioContext:audio,sensitivity:95,onFrame:f=>{if(step>=targets.length)return;const q=gate.tick(f,targets[step]);if(q.locked)locks.push(f.t);if(q.advance){advances.push(f.t);step++;gate.reset();}},onError:e=>errors.push(String(e))});
 await mic.start();
 for(;clk<3.15;){clk+=.016;cb?.()}mic.stop();
 assert.deepEqual(errors,[]);assert.equal(step,3);assert.equal(locks.length,3);assert.equal(advances.length,3);
 for(let i=0;i<3;i++){assert(locks[i]-notes[i].start>=.32);assert(advances[i]-notes[i].end>=.08);assert(advances[i]-notes[i].end<.35);}
 console.log('Detector acústico real + puerta vocal: 3 notas, octavas distintas y repetición, avance tras silencios observados.');
})().catch(e=>{console.error(e);process.exitCode=1;});
