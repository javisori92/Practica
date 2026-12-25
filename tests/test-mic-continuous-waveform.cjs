'use strict';
// Synthetic sliding analyser windows at 48kHz, not independent pure-tone
// frames. All attack/release ground truths are defined in the audio signal.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync('dist/index.html','utf8'),code=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(x=>x[1].includes('function detectPitch(samples'))[1];
const rate=48000;
const note=(t,end,hz,amp=.04,tremolo=false)=>({t,end,hz,amp,tremolo,m:Math.round(69+12*Math.log2(hz/440))});
function signal(t,notes,noise=0){
 let result=noise*(Math.sin(2*Math.PI*1389.34*t)+Math.sin(2*Math.PI*2873.15*t)+Math.sin(2*Math.PI*816.11*t))/3;
 for(const n of notes){if(t<n.t||t>=n.end)continue;const dt=t-n.t,tail=n.end-t,env=Math.min(1,dt/.004,tail/.007),trem=n.tremolo?(.77+.22*Math.sin(2*Math.PI*6*dt)):1;result+=n.amp*trem*env*(Math.sin(2*Math.PI*n.hz*dt)+.22*Math.sin(4*Math.PI*n.hz*dt)+.08*Math.sin(6*Math.PI*n.hz*dt))}
 return result;
}
async function run(notes,noise,sensitivity){
 let clock=.01,cb,errors=[],events=[],track={readyState:'live',addEventListener(){},removeEventListener(){},stop(){}};
 const node=()=>({connect(){},disconnect(){}});
 const c={navigator:{mediaDevices:{getUserMedia:async()=>({getAudioTracks:()=>[track],getTracks:()=>[track]})}},requestAnimationFrame:f=>(cb=f,1),cancelAnimationFrame(){cb=null}};
 const a={sampleRate:rate,state:'running',get currentTime(){return clock},destination:{},createMediaStreamSource:node,createGain:()=>({...node(),gain:{value:0}}),createAnalyser:()=>({...node(),getFloatTimeDomainData(x){for(let i=0;i<x.length;i++)x[i]=signal(clock-(x.length-i)/rate,notes,noise)}})};
 vm.runInNewContext(code,c);const m=c.PulsoAudio.createMic({audioContext:a,sensitivity,onNoteOn:(m,t,meta)=>events.push({type:'on',m,t,meta}),onNoteOff:(m,t,meta)=>events.push({type:'off',m,t,ev:meta?.evidence}),onError:e=>errors.push(String(e))});
 await m.start();
 const end=Math.max(.6,...notes.map(n=>n.end))+.25;for(;clock<end;){clock+=.016;cb?.()}m.stop();assert.deepEqual(errors,[]);return events;
}
const mean=x=>x.reduce((a,b)=>a+b,0)/x.length;
(async()=>{
 const cases=[
  {name:'estable',notes:[note(.2,.65,440),note(.8,1.3,440),note(1.38,1.67,523.251)]},
  {name:'repetidas, 25 ms de separación',notes:[note(.2,.33,440),note(.355,.485,440),note(.51,.63,440),note(.66,.80,493.88)]},
  {name:'legato',notes:[note(.2,.45,440),note(.45,.7,493.88),note(.7,.95,523.251)]},
  {name:'pianissimo',notes:[note(.2,.55,440,.00070),note(.62,.95,493.88,.00065)],noise:.000035},
  {name:'tremolo sostenido, sin reataques',notes:[note(.2,1.4,440,.035,true)]}
 ];
 let n=0,onErrors=[],offErrors=[];
 for(const test of cases){
  const events=await run(test.notes,test.noise,150),ons=events.filter(e=>e.type==='on'),offs=events.filter(e=>e.type==='off');
  assert.deepEqual(ons.map(e=>e.m),test.notes.map(n=>n.m),test.name+' attacks');
  assert.deepEqual(offs.map(e=>e.m),test.notes.map(n=>n.m),test.name+' releases');
  assert(offs.every(e=>e.ev==='acoustic'));
  for(let i=1;i<ons.length;i++){if(ons[i-1].m===ons[i].m)assert.equal(ons[i].meta.freshAttack,true,test.name+' fresh repeated attack');else assert.equal(ons[i].meta.changedPitch,true,test.name+' stable change of pitch')}
  const a=ons.map((e,i)=>Math.abs(e.t-test.notes[i].t)*1000),b=offs.map((e,i)=>Math.abs(e.t-test.notes[i].end)*1000);
  assert(a.every(x=>x<=35),test.name+' attack <=35ms');
  assert(b.every(x=>x<=35),test.name+' ending <=35ms');
  onErrors.push(...a);offErrors.push(...b);n+=test.notes.length;
  console.log(test.name+': '+ons.length+'/'+test.notes.length+' ataques; error medio '+mean(a).toFixed(1)+' ms, finales '+mean(b).toFixed(1)+' ms.');
 }
 assert.deepEqual(await run([], .00009,150),[],'no false attacks from low-level nonperiodic background');
 assert.deepEqual(await run(cases[3].notes,cases[3].noise,100),[],'previous threshold misses the two quiet notes');
 console.log('Conjunto sintético: '+n+'/'+n+' ataques y finales; error medio '+mean(onErrors).toFixed(1)+'/'+mean(offErrors).toFixed(1)+' ms. No implica medición de micrófono físico.');
})().catch(err=>{console.error(err);process.exitCode=1;});
