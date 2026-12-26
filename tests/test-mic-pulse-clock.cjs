'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync('dist/index.html','utf8'),read=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a))),script=piece=>[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(x=>x[1].includes(piece))[1];
const timing=require('../dist/piano-timing.js');
(async()=>{
 const sr=48000,latency=.11,pulse=1,beat=.5,expected=[{midi:69,time:0,duration:.30},{midi:71,time:.5,duration:.30},{midi:72,time:1,duration:.30}];
 let clock=.01,next=null;const errors=[],events=[],track={readyState:'live',addEventListener(){},removeEventListener(){},stop(){}},node=()=>({connect(){},disconnect(){}});
 // At a physical pulse the output audio is 110ms behind the render clock.
 // Generate known microphone sine attacks in trailing 2048-sample frames,
 // with exact 300ms notes (hardware input latency is intentionally zero in
 // this deterministic model; actual microphone latency needs a device test).
 const audio={sampleRate:sr,state:'running',get currentTime(){return clock},getOutputTimestamp:()=>({contextTime:Math.max(0,clock-latency),performanceTime:1000+clock*1000}),destination:{},createMediaStreamSource:node,createGain:()=>({...node(),gain:{value:0}}),createAnalyser:()=>({...node(),getFloatTimeDomainData(a){for(let i=0;i<a.length;i++){const t=clock-(a.length-1-i)/sr-latency-pulse;const n=expected.find(n=>t>=n.time&&t<n.time+n.duration);a[i]=n?.midi?.valueOf()?Math.sin(2*Math.PI*440*2**((n.midi-69)/12)*t)*.1:0;}}})};
 const c={navigator:{mediaDevices:{getUserMedia:async()=>({getAudioTracks:()=>[track],getTracks:()=>[track]})}},requestAnimationFrame:f=>(next=f,1),cancelAnimationFrame(){next=null}};
 vm.runInNewContext(script('function detectPitch(samples'),c);vm.runInNewContext(fs.readFileSync('dist/score-evaluation.js','utf8'),c);vm.runInNewContext(read('function performanceInputTime(','function audibleNow('),c);
 // Establish shared audio delay at count-in; keep one stable conversion for
 // onset, duration, metronome and final grading.
 clock=.6;const output=timing.outputTime(audio,null,1000+clock*1000,0),s={level:'pulse',input:'mic',outputDelay:clock-output};assert(Math.abs(s.outputDelay-latency)<.00001);
 const live=c.PulsoScore.createLive(expected,{level:'pulse',mode:'mic',beatSeconds:beat}),held=new Map(),raw=[];
 const mic=c.PulsoAudio.createMic({audioContext:audio,onNoteOn(m,t){raw.push({m,t});const ev={midi:m,time:c.performanceInputTime(s,t)-pulse,duration:0};held.set(m,ev);events.push(ev);live.attack(ev);},onNoteOff(m,t){const ev=held.get(m);if(ev){ev.duration=c.performanceInputTime(s,t)-pulse-ev.time;held.delete(m);live.release(ev)}},onError:e=>errors.push(e)});
 await mic.start();
 while(clock<2.6){clock+=.016;const f=next;assert(f);f();const dt=timing.outputTime(audio,null,1000+clock*1000,0)-pulse;live.tick(dt);live.drain(dt)}
 assert.equal(errors.length,0);assert.deepEqual(events.map(x=>x.midi),[69,71,72]);assert.equal(held.size,0);
 const offsets=events.map((e,i)=>Math.round((e.time-expected[i].time)*1000)),lengths=events.map((e,i)=>Math.round((e.duration-expected[i].duration)*1000));
 assert(offsets.every(x=>Math.abs(x)<=35),'attack offsets '+offsets);assert(lengths.every(x=>Math.abs(x)<=45),'length offsets '+lengths);
 assert(events.every((e,i)=>live.state(i).value==='hit'));assert.equal(c.PulsoScore.grade(expected,events,{level:'pulse',mode:'mic',beatSeconds:beat}).pulse,100);
 assert(c.PulsoScore.grade(expected,events.map(e=>({...e,time:e.time+latency})),{level:'pulse',mode:'mic',beatSeconds:beat}).pulse<100,'missing output-clock correction causes timing error');
 console.log('Mic waveform with 110 ms output delay: corrected onset offsets '+offsets.join(', ')+' ms; measured lengths '+lengths.join(', ')+' ms from written duration. Real iPhone input latency not modeled.');
 mic.stop();
})().catch(e=>{console.error(e);process.exitCode=1});
