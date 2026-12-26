'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('dist/index.html','utf8'),code=fs.readFileSync('dist/score-evaluation.js','utf8'),c={};
vm.runInNewContext(code,c);const score=c.PulsoScore;
const expected=[{midi:60,time:0,duration:.5},{midi:62,time:.5,duration:.5},{midi:64,time:1,duration:.5}];
for(const [mode,offset] of [['touch',.085],['midi',.062],['mic',.09]]){
 const actual=expected.map(x=>({...x,time:x.time+offset}));
 const grades={};
 for(const difficulty of ['flexible','balanced','expert']){
   const opts={level:'pulse',mode,beatSeconds:.5,timingDifficulty:difficulty};
   grades[difficulty]=score.grade(expected,actual,opts);
   const live=score.createLive(expected,opts);
   for(const a of actual)live.attack(a);
   assert.equal(live.state(0).value,difficulty==='flexible'?'hit':'timing',mode+' '+difficulty);
   assert.equal(score.grade(expected,expected,opts).total,100,mode+' exact '+difficulty);
 }
 assert.equal(grades.flexible.pulse,100,mode);assert(grades.balanced.pulse<100);assert(grades.expert.pulse<grades.balanced.pulse);
 assert(grades.flexible.pulseToleranceMs>grades.balanced.pulseToleranceMs);
 const omit=score.grade(expected,actual.slice(0,2),{level:'pulse',mode,beatSeconds:.5,timingDifficulty:'flexible'});
 assert(omit.total<100&&omit.missed===1,'flexibility never waives omissions');
 assert.equal(score.grade(expected,expected.map(x=>({...x,time:x.time+10})),{level:'rhythm',mode,beatSeconds:.5,timingDifficulty:'flexible',fixedRhythm:true}).matched,0);
}
const dense=[0,.125,.25,.375].map((time,i)=>({midi:60,time,duration:.12}));
for(const difficulty of ['flexible','balanced','expert']){
 const opts={level:'pulse',mode:'midi',beatSeconds:.5,timingDifficulty:difficulty};
 assert.equal(score.grade(dense,dense,opts).matched,4);
 assert.equal(score.grade(dense,dense.slice(0,3),opts).matched,3);
}
// Separate ranked records and backup preferences; old results are balanced.
const read=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
vm.runInNewContext(read('function scoringRevision(','function persistResult('),c);
const row={pieceId:'p1',mode:'pulse',input:'touch',part:'Piano',inst:'piano',bpm:120,recital:false,segment:'all',evaluationVersion:2};
assert(c.sameRankConfiguration(row,{...row,timingDifficulty:'balanced'}));
assert(!c.sameRankConfiguration(row,{...row,timingDifficulty:'flexible'}));
assert.equal(c.timingDifficultyLabel({...row,timingDifficulty:'expert'}),'Experta');
const backup=require('../dist/practica-backup.js'),profile={id:'a',name:'Ana',instrument:'piano',createdAt:'2026-03-01T10:00:00Z'};
assert.equal(backup.make(profile,{scores:[],attempts:[],expression:[],prefs:{piano:{timingDifficulty:'flexible'}}},['piano']).data.prefs.piano.timingDifficulty,'flexible');
assert.throws(()=>backup.make(profile,{scores:[],attempts:[],expression:[],prefs:{piano:{timingDifficulty:'other'}}},['piano']));
assert.match(html,/id="timingDifficulty" aria-label="Exigencia rítmica"/);
assert.match(html,/id="rankDifficulty"/);
console.log('Exigencia: tres márgenes de ataque/intervalo/duración, mismo criterio live/final, notas omitidas no se perdonan, no doble crédito, rankings y preferencias separados.');
