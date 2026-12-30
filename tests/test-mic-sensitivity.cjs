'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('dist/index.html','utf8');
const audioScript=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]).find(x=>x.includes('function detectPitch(samples'));
assert(audioScript);
const backup=require('../dist/practica-backup.js');
const store=require('../dist/users-store.js');
const storage=new Map(),registry=store.createStore({getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},['piano','violin'],undefined,(()=>{let n=0;return()=>String(++n)})());
const a=registry.add({name:'Ana',instrument:'piano'}),b=registry.add({name:'Luis',instrument:'violin'});
registry.setPrefs(a.id,'piano',{micSensitivity:85});
registry.setPrefs(a.id,'violin',{micSensitivity:23});
assert.equal(registry.prefs(a.id,'piano').micSensitivity,85);
assert.equal(registry.prefs(a.id,'violin').micSensitivity,23);
assert.equal(registry.prefs(b.id,'violin').micSensitivity,undefined);
const p=registry.retrieve(a.id),copy=backup.make(p,p.data,['piano','violin']);
assert.equal(backup.parse(JSON.stringify(copy),['piano','violin']).data.prefs.piano.micSensitivity,85);
assert.throws(()=>backup.parse(JSON.stringify(copy).replace('"micSensitivity":85','"micSensitivity":151'),['piano','violin']));
const context={};
vm.runInNewContext(audioScript,context);
const audio=context.PulsoAudio;
assert.equal(audio.sensitivityValue(null),50);
assert.equal(audio.sensitivityValue('75'),50);
assert.equal(audio.sensitivityValue(Infinity),50);
assert.equal(audio.sensitivityValue(-1),0);
assert.equal(audio.sensitivityGain(0),.25);
assert.equal(audio.sensitivityGain(50),1);
assert.equal(audio.sensitivityGain(100),4);assert.equal(audio.sensitivityGain(150),16);assert.equal(audio.sensitivityValue(190),150);
// Automatic calibration: quiet instrument in a quiet room, louder instrument,
 // piano-specific threshold, insufficient/noisy capture and preserved defaults.
const quiet=Array(40).fill(.0002),quietPiano=Array(80).fill(.005),quietViolin=Array(80).fill(.0018);
const violinAuto=audio.calibrateSensitivity(quiet,quietViolin);
assert(violinAuto.ok&&violinAuto.value>50&&violinAuto.gate<.00126);
const pianoAuto=audio.calibrateSensitivity(quiet,quietPiano,true);
assert(pianoAuto.ok&&pianoAuto.value>=90);
const loudAuto=audio.calibrateSensitivity(Array(40).fill(.005),Array(80).fill(.05));
assert(loudAuto.ok&&loudAuto.value<50);
assert(!audio.calibrateSensitivity(Array(40).fill(.004),Array(80).fill(.005)).ok);
assert(!audio.calibrateSensitivity([],quietPiano,true).ok);
assert(!audio.calibrateSensitivity(quiet,Array(80).fill(0)).ok);
const quietExtra=audio.calibrateSensitivity(Array(40).fill(.000065),Array(80).fill(.0007));assert(quietExtra.ok&&quietExtra.value>100);
assert(!audio.calibrateSensitivity(Array(40).fill(.020),Array(80).fill(.07)).ok);
// A quiet 440 Hz signal below the default RMS threshold.
const signal=Float32Array.from({length:2048},(_,i)=>.003*Math.sin(2*Math.PI*440*i/48000));
for(const [v,expected] of [[0,null],[50,null],[100,69]]){
 const pitch=audio.detectPitch(signal,48000,{minRms:.004/audio.sensitivityGain(v)});
 assert.equal(pitch.midi,expected);
 assert.ok(pitch.level>.002&&pitch.level<.0022);
}
assert(html.includes("strategy:pianoStrategy,requiresHold:()=>session===s&&requireHeldChord(s,groups[s.step]),sensitivity:safeGet('micSensitivity',50)"));
assert(html.includes("audioContext:a,sensitivity:safeGet('micSensitivity',50),onReading"));
assert.match(html,/micDialog\.addEventListener\('close',\(\)=>\{stopTouchCalibration\(\);stopMicTest\(\);PracticaOutput\.restore\(\)\}/);
async function modelTest(v,strategy,amp,count){
 let clock=0,proc,stops=0;const buffers=[];
 const tr={readyState:'live',stop(){stops++},addEventListener(){},removeEventListener(){}};
 const stream={getAudioTracks:()=>[tr],getTracks:()=>[tr]};
 const c={navigator:{mediaDevices:{getUserMedia:async()=>stream}},performance:{now:()=>clock*1000},setTimeout,clearTimeout};
 vm.runInNewContext(fs.readFileSync('dist/piano-polyphonic.js','utf8'),c);
 const dummy=()=>({connect(){},disconnect(){}});
 const ctx={sampleRate:48000,state:'running',get currentTime(){return clock},destination:{},
  createMediaStreamSource:dummy,createScriptProcessor(){return proc=dummy()},createGain(){return {...dummy(),gain:{value:1}}},
  createBuffer(ch,len,rate){const x=new Float32Array(len);return {sampleRate:rate,length:len,numberOfChannels:1,getChannelData:()=>x}}
 };
 const model={async transcribeFromAudioBuffer(b){buffers.push(b.getChannelData(0).reduce((max,x)=>Math.max(max,Math.abs(x)),0));return {notes:[]}}};
 const mic=c.PianoPolyphonic.createMic({audioContext:ctx,strategy,sensitivity:v,modelLoader:async()=>model});
 await mic.start();
 const samples=new Float32Array(2048).fill(amp);
 for(let i=0;i<count;i++){clock+=samples.length/ctx.sampleRate;proc.onaudioprocess({inputBuffer:{getChannelData:()=>samples}})}
 await mic.flush(clock);
 assert.equal(stops,1);
 return buffers;
}
(async()=>{
 // Guided attack level is lower at high sensitivity; default and low reject .007.
 assert.equal((await modelTest(0,'guided',.007,22)).length,0);
 assert.equal((await modelTest(50,'guided',.007,22)).length,0);
 const high=await modelTest(100,'guided',.007,22);
 assert.equal((await modelTest(100,'guided',.0016,22)).length,0);
 const extra=await modelTest(150,'guided',.0016,22);assert.equal(extra.length,1);assert(Math.abs(extra[0]-.0256)<1e-6);
 assert.equal(high.length,1);assert.ok(Math.abs(high[0]-.028)<1e-6);
 for(const [v,expected] of [[0,.01],[50,.04],[100,.16]]){
  const frames=await modelTest(v,'deferred',.04,48);
  assert.equal(frames.length,1);assert.ok(Math.abs(frames[0]-expected)<1e-6);
 }
 assert.equal((await modelTest(100,'deferred',.8,48))[0],1);
 console.log('Sensibilidad: aislada por usuario/instrumento, copia válida, notas suaves, umbrales de piano, ganancia diferida y limitación de saturación.');
})().catch(err=>{console.error(err);process.exitCode=1;});
