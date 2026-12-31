'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('dist/index.html','utf8'),code=fs.readFileSync('dist/score-evaluation.js','utf8'),c={};
vm.runInNewContext(code,c);const score=c.PulsoScore;
// Synthetic isolated events; no musical repertoire or recording required.
const note=(time,duration,expr,midi=60)=>({midi,time,duration,expr});
for(const mode of ['touch','midi'])for(const level of ['pulse','rhythm'])for(const [timingDifficulty,minimum] of [['flexible',.25],['balanced',.50],['expert',.75]]){
 const opts={mode,level,beatSeconds:.5,fixedRhythm:true,timingDifficulty};
 for(const value of [.125,.25,.5,1.5]){
   const expected=[note(0,value)];
   for(const [ratio,correct] of [[minimum,true],[minimum+.001,true],[minimum-.001,false],[0,false]]){
     const event=note(0,value*ratio),result=score.grade(expected,[event],opts),detail=result.details[0];
     assert.equal(detail.durationMinimumPercent,minimum*100);
     assert.equal(detail.durationMinimumMet,correct);
     assert.equal(detail.durationScore===100,correct,[mode,level,timingDifficulty,value,ratio].join(' '));
     assert.equal(detail.durationScore>=75,correct);
     assert.equal(result.total===100,correct);
     const live=score.createLive(expected,opts);live.attack(event);live.release(event);
     assert.equal(live.state(0).value,correct?'hit':'timing');
   }
 }
 const staccato=[note(0,.5,{staccato:true})];
 for(const d of [0,.001,.04,.20]){
   const actual=note(0,d),result=score.grade(staccato,[actual],opts);
   assert.equal(result.details[0].durationScore,100);assert.equal(result.total,100);
   const live=score.createLive(staccato,opts);live.attack(actual);live.release(actual);
   assert.equal(live.state(0).value,'hit');
 }
 const tooLong=note(0,.5),r=score.grade(staccato,[tooLong],opts);assert(r.details[0].durationScore<75);assert(r.total<100);
 const liveLong=score.createLive(staccato,opts);liveLong.attack(tooLong);liveLong.release(tooLong);assert.equal(liveLong.state(0).value,'timing');
 // A tap is not permission to miss the correct attack.
 const late=score.grade(staccato,[note(1,.001)],opts);assert.equal(late.matched,0);assert(late.total<100);
 const ties=score.grade([note(0,.5,{tied:true})],[note(0,.125)],opts);
 assert(!('durationMinimumPercent' in ties.details[0]));assert(ties.total<100);
 const tenuto=score.grade([note(0,.5,{tenuto:true})],[note(0,.1)],opts);assert(tenuto.details[0].durationScore<75);
}
// Touch uses an arcade transition; MIDI retains the physical key criterion.
for(const mode of ['touch','midi'])for(const level of ['pulse','rhythm'])for(const [difficulty,scale] of [['flexible',1.30],['balanced',1],['expert',.72]])for(const dur of [.125,.5]){
 const opts={mode,level,beatSeconds:.5,fixedRhythm:true,timingDifficulty:difficulty};
 const expected=[note(0,dur,{legato:true}),note(dur,dur,undefined,62)];
 const easy=mode==='touch'&&difficulty==='flexible';
 const limit=mode==='touch'?(easy?dur*.75:Math.min(difficulty==='expert'?.06:.10,dur*(difficulty==='expert'?.25:.48))):Math.min(.025,dur*.30)*scale;
 for(const [gap,correct] of [[limit,true],[limit+.001,false]]){
   const actual=[note(0,dur-gap),note(dur,dur,undefined,62)];
   const r=score.grade(expected,actual,opts);
   if(easy){assert.equal(r.details[0].connectionToleranceMs,undefined);assert.equal(r.details[0].durationMinimumMet,correct)}
   else assert.equal(r.details[0].connectionToleranceMs,Math.round(limit*1000));
   assert.equal(r.details[0].articulationScore>=75,correct,[mode,level,difficulty,dur,gap]);
   const live=score.createLive(expected,opts);live.attack(actual[0]);live.release(actual[0]);live.attack(actual[1]);live.release(actual[1]);
   assert.equal(live.state(0).value,correct?'hit':'timing');
 }
}
// Unplayed next note cannot be pardoned by easy legato.
const easy={mode:'touch',level:'pulse',beatSeconds:.5,timingDifficulty:'flexible'};
assert.equal(score.grade([note(0,.5,{legato:true}),note(.5,.5,undefined,62)],[note(0,.125)],easy).missed,1);
// Wind mic and strict acoustic/expression paths preserve original criteria.
for(const timingDifficulty of ['flexible','balanced','expert'])for(const mode of ['mic','touch','midi']){
 const opts={mode,level:'pulse',beatSeconds:.5,timingDifficulty,strictDuration:mode!=='mic'};
 const r=score.grade([note(0,.5)],[note(0,.125)],opts);
 assert(!('durationMinimumPercent' in r.details[0]));assert(r.total<100);
 const s=score.grade([note(0,.5,{staccato:true})],[note(0,0)],opts);assert(s.total<100);
}
// No pitch/attack/tempo changes for Solo notas.
const before=score.grade([note(0,.5)],[note(0,.001)],{mode:'touch',level:'notes',timingDifficulty:'flexible'});
const after=score.grade([note(0,.5)],[note(0,.001)],{mode:'touch',level:'notes',timingDifficulty:'expert'});assert.deepEqual(before,after);
// The grading revision applies to each level and both input types, including
// recital, preserving older rankings without coalescing them.
const read=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
vm.runInNewContext(read('function scoringRevision(','function persistResult('),c);
for(const input of ['touch','midi'])for(const mode of ['pulse','rhythm'])for(const timingDifficulty of ['flexible','balanced','expert']){
 const row={input,mode,timingDifficulty,inst:'piano',pieceId:'qa',part:'Piano',bpm:120,segment:'all'};
 const revision=input==='touch'?17:15;assert.equal(c.scoringRevision(row),revision);assert.equal(c.scoringRevision({...row,recital:true}),revision);
 for(const evaluationVersion of [2,4,6,7,14,15,17]){
  const a={...row,evaluationVersion};
  assert.equal(c.rankCriterionMatches(a,'current'),evaluationVersion===revision);
  assert.equal(c.sameRankConfiguration(a,{...row,evaluationVersion:revision}),evaluationVersion===revision);
 }
 assert.equal(c.scoringRevision({...row,mode:'notes'}),2);
}
assert.equal(c.scoringRevision({input:'mic',mode:'pulse',timingDifficulty:'expert',inst:'oboe'}),13);
assert.equal(c.scoringRevision({input:'mic',mode:'pulse',timingDifficulty:'balanced',inst:'oboe'}),16);
// Call the real settings synchronization function with a DOM fixture, not a
// separate implementation: verify that mic labels do not advertise piano thresholds.
c.freeBackingActive=()=>false;const setting={options:[{},{},{}]},panel={},hint={};c.$=id=>({timingDifficulty:setting,timingDifficultyPanel:panel,timingDifficultyHint:hint})[id];c.safeGet=()=>c.selected;c.flowMode='recital';c.level='pulse';c.session=c.hearing=c.introAwaiting=c.preparingIntroStart=null;c.instrumentId='piano';
vm.runInNewContext(read('function syncTimingDifficulty(){','function syncTempo(){'),c);
for(const input of ['touch','midi','mic'])for(const [selected,percent] of [['flexible',25],['balanced',50],['expert',75]]){
 c.input=input;c.selected=selected;c.syncTimingDifficulty();
 assert.equal(setting.value,selected);assert.equal(panel.hidden,false);
 if(input==='mic')assert(!hint.textContent.includes('%'));
 else{assert(hint.textContent.includes(percent+'%'));assert(setting.options.some(o=>o.textContent.includes(percent+'%')));}
}
console.log('Piano: límites 25/50/75% inclusive, staccato breve, sobre-sostén y ataques, legato arcade 100/60ms y MIDI 25ms adaptativo, feedback live/final, criterios antiguos y ajustes por entrada comprobados.');
// The release margin is shared with Arcade only for ordinary long tactile
// notes. Preserve each selected practice level's duration floor and MIDI.
for(const level of ['pulse','rhythm'])for(const [timingDifficulty,minimum] of [['flexible',.25],['balanced',.50],['expert',.75]]){
 const expected=[{...note(0,.5),touchLong:true}],opts={mode:'touch',level,timingDifficulty,beatSeconds:.25,fixedRhythm:true};
 const atMargin=note(0,.5*minimum-.04),beforeMargin=note(0,.5*minimum-.041);
 let r=score.grade(expected,[atMargin],opts);
 assert.equal(r.details[0].durationScore,100);assert.equal(r.details[0].durationReleaseMarginMs,40);
 assert.equal(score.grade(expected,[beforeMargin],opts).details[0].durationMinimumMet,false);
 const live=score.createLive(expected,opts);live.attack(atMargin);live.release(atMargin);assert.equal(live.state(0).value,'hit');
 assert.equal(score.grade(expected,[atMargin],{...opts,mode:'midi'}).details[0].durationMinimumMet,false);
 assert.equal(score.grade([note(0,.5)],[atMargin],opts).details[0].durationMinimumMet,false);
}
console.log('PASS 40 ms release margin for long tactile notes only, all difficulty levels and live/final result.');
