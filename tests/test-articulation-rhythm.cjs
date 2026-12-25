'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('dist/index.html','utf8');
const code=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(x=>x[1].includes('function gradeFirstTry('))[1],ctx={};vm.runInNewContext(code,ctx);
const score=ctx.PulsoScore;
const e=(midi,time,duration,expr,voiceKey)=>({midi,time,duration,expr,voiceKey});
const p=(midi,time,duration,group)=>({midi,time,duration,group});
for(const mode of ['touch','midi','mic'])for(const level of ['rhythm','pulse']){
 const opts={mode,level,beatSeconds:.5};
 const melody=[e(60,0,.5,{legato:true}),e(62,.5,.5,{staccato:true}),e(64,1,.5,{tenuto:true}),e(64,1.5,.5),e(64,2,.5)];
 const perf=[p(60,0,.49,0),p(62,.5,.25,1),p(64,1,.49,2),p(64,1.5,.475,3),p(64,2,.5,4)];
 let r=score.grade(melody,perf,opts);
 assert.equal(r.total,100,mode+' '+level);assert.equal(r.articulation,100);
 assert.equal(r.details[0].articulation,'legato');assert.equal(r.details[0].connectionMs,10);
 assert.equal(r.details[1].articulation,'staccato');assert.equal(r.details[1].durationPercent,50);
 assert.equal(r.details[3].connectionMs,25);assert(r.details[3].repeated);
 const wrong=perf.map(x=>({...x}));wrong[0].duration=.24;wrong[1].duration=.5;
 r=score.grade(melody,wrong,opts);assert(r.total<100);assert(r.articulation<75);
 assert.equal(r.details[0].connectionMs,260);
 // Same pitch slurred: reattack with tiny separation, not a held tied note.
 const repeat=[e(70,0,.5,{legato:true}),e(70,.5,.5),e(71,1,.5)];
 r=score.grade(repeat,[p(70,0,.475,0),p(70,.5,.5,1),p(71,1,.5,2)],opts);
 assert.equal(r.total,100);assert(r.details[0].repeated);
 // Ties already combined by the parser: not scored as a reattack.
 const tied=[e(60,0,1,{tied:true,legato:true}),e(62,1,.5)];
 r=score.grade(tied,[p(60,0,1,0),p(62,1,.5,1)],opts);assert.equal(r.total,100);assert.equal(r.articulation,null);
 // A rest between notes cannot be treated as legato.
 r=score.grade([e(60,0,.5,{legato:true}),e(62,1,.5)],[p(60,0,.5,0),p(62,1,.5,1)],opts);assert.equal(r.articulation,null);
 // A slur continues in its own voice, not with the other hand.
 const poly=[e(48,0,1,undefined,'L'),e(60,0,.5,{legato:true},'R'),e(62,.5,.5,undefined,'R'),e(50,1,1,undefined,'L'),e(64,1,.5,undefined,'R')];
 const played=[p(48,0,1,0),p(60,0,.49,0),p(62,.5,.5,1),p(50,1,1,2),p(64,1,.5,2)];
 r=score.grade(poly,played,opts);assert.equal(r.total,100);assert.equal(r.details[1].articulationScore,100);
}
assert.match(html,/expr:n\.expr,voiceKey:n\.voiceKey\}\)\),s\.actual/);
console.log('Articulación escrita y repetición: táctil, MIDI y micrófono simulados; ritmo y pulso; staccato, legato, tenuto, ligaduras de unión, silencios y separación de voces.');
// Ordinary piano notes: at balanced difficulty half duration is the exact full-credit threshold;
// attack timing, written articulations and acoustic evaluation keep their rules.
for(const mode of ['touch','midi'])for(const level of ['rhythm','pulse'])for(const duration of [.5,.25]){
 const written=[e(60,0,duration),e(62,duration,duration)];
 const actual=written.map(n=>({...n,duration:n.duration*.5}));
 const opts={mode,level,beatSeconds:.5,fixedRhythm:true};
 const r=score.grade(written,actual,opts);assert.equal(r.total,100);assert(r.details.every(d=>d.durationScore===100&&d.durationMinimumPercent===50));
 const live=score.createLive(written,opts);live.attack(actual[0]);live.release(actual[0]);assert.equal(live.state(0).value,'hit');
 const tooShort=actual.map(n=>({...n,duration:duration*.49}));
 assert(score.grade(written,tooShort,opts).details.every(d=>d.durationScore<75));
 const liveShort=score.createLive(written,opts);liveShort.attack(tooShort[0]);liveShort.release(tooShort[0]);assert.equal(liveShort.state(0).value,'timing');
 assert(score.grade(written,actual,{...opts,timingDifficulty:'expert'}).total<100);
 assert(score.grade(written,actual,{...opts,strictDuration:true}).total<100);
 const ties=written.map(n=>({...n,expr:{tied:true}}));assert(score.grade(ties,actual,opts).total<100);
 const wind=score.grade(written,actual,{...opts,mode:'mic'});assert(wind.total<100);assert(wind.details.every(d=>!('durationMinimumPercent' in d)));
}
console.log('Piano normal: 50% exact minimum for touch/MIDI, live/final agree; wind and expression unaffected; expert requires more.');
