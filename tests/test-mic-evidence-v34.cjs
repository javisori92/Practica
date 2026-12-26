'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('dist/index.html','utf8'),code=marker=>[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(x=>x[1].includes(marker))[1];
const c={};vm.runInNewContext(fs.readFileSync('dist/score-evaluation.js','utf8'),c);vm.runInNewContext(code('function detectPitch(samples'),c);
const n=(midi,time,duration=.5,evidence)=>({midi,time,duration,durationEvidence:evidence}),expected=[n(60,0),n(62,.5),n(64,1)];
const good=expected.map(x=>({...x,duration:null,durationEvidence:'unknown'}));
const score=c.PulsoScore;
for(const level of ['pulse','rhythm']){
 const opts={level,mode:'mic',beatSeconds:.5,fixedRhythm:true};
 const r=score.grade(expected,good,opts);
 assert.equal(r.total,100,'exact attacks, no invented length penalty '+level);
 assert(r.details.every(d=>d.durationUnavailable&&!Object.hasOwn(d,'durationScore')));
 const late=good.map((x,i)=>({...x,time:x.time+(i===1?.20:0)}));assert(score.grade(expected,late,opts).total<100);
 const mixed=good.map((x,i)=>i===1?({...x,duration:.10,durationEvidence:'acoustic'}):x);
 assert(score.grade(expected,mixed,opts).total<100,'a clearly too short measured note still penalized');
 const live=score.createLive(expected,opts);
 const a={...good[0]};live.attack(a);live.release(a);
 assert(live.state(0).caption.includes('final no medible'));assert.equal(live.state(0).value,'hit');
}
const single=score.grade([expected[0]],[good[0]],{level:'rhythm',mode:'mic',beatSeconds:.5,fixedRhythm:true});
assert.equal(single.rhythm,null,'a single attack with no duration cannot measure rhythmic interval');
assert.equal(single.total,100);assert(single.details[0].durationUnavailable);
const touch=score.grade(expected,good,{level:'pulse',mode:'touch',beatSeconds:.5});
assert(touch.total<100,'do not waive duration for a dependable key input');
const normal=score.grade(expected,expected.map(x=>({...x,duration:.40,durationEvidence:'acoustic'})),{level:'pulse',mode:'mic',beatSeconds:.5});
assert.equal(normal.total,100,'human 20% sound duration margin');
const pitch=c.PulsoAudio;
const quiet=Float32Array.from({length:2048},(_,i)=>.00062*Math.sin(2*Math.PI*440*i/48000));
assert.equal(pitch.detectPitch(quiet,48000,{minRms:.004/pitch.sensitivityGain(100)}).midi,null);
assert.equal(pitch.detectPitch(quiet,48000,{minRms:.004/pitch.sensitivityGain(150)}).midi,69);
// A clean amplitude crossing within an actual 40 ms trailing window; no
// claimed timestamp if one side of the transition is absent.
const rate=48000,block=384,length=block*5,base=2,peak=.04;
const rise=Float32Array.from({length},(_,i)=>i>=block*2?peak*Math.sin(2*Math.PI*440*i/rate):0);
const fall=Float32Array.from({length},(_,i)=>i<block*2?peak*Math.sin(2*Math.PI*440*i/rate):0);
assert(Math.abs(pitch.acousticEdge(rise,rate,base,.004,true)-(2-.024))<1e-8);
assert(Math.abs(pitch.acousticEdge(fall,rate,base,.004,false)-(2-.024))<1e-8);
assert.equal(pitch.acousticEdge(new Float32Array(length),rate,base,.004,true),null);
const poly={};vm.runInNewContext(fs.readFileSync('dist/piano-polyphonic.js','utf8'),poly);const events=[];
const rec=poly.PianoPolyphonic._reconciler((p,t)=>events.push({type:'on',p,t}),(p,t,m)=>events.push({type:'off',p,t,...m}));
rec.feed({notes:[{pitch:60,startTime:.1,endTime:.14},{pitch:60,startTime:.164,endTime:.205}]},0,.35,.40);
assert.equal(events.filter(x=>x.type==='on').length,2,'two written attacks from the same model window 64 ms apart remain distinct');
assert.equal(events.filter(x=>x.type==='off'&&x.evidence==='acoustic').length,2);
rec.feed({notes:[{pitch:64,startTime:.38,endTime:.52}]},0,.52,.52,true);
assert(events.some(x=>x.p===64&&x.type==='off'&&x.evidence==='unknown'),'note cut by capture boundary has no reliable ending');
assert.match(html,/if\(s.input==='mic'\)\{ev.duration=null;ev.durationEvidence='unknown';\}/);
console.log('Audio evidence v34: 4× lower threshold, observed amplitude edges, no fabricated release, conservative unknown-duration score, real wrong timing/length still penalized, rapid same-pitch model attacks and truncated offsets.');
