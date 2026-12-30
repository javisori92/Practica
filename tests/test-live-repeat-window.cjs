const assert=require('node:assert/strict');
require('../dist/score-evaluation.js');
for(const mode of ['midi','touch','mic'])for(const level of ['pulse','rhythm']){
 const note=(time,midi=60)=>({time,midi,duration:.10});
 const opts={mode,level,beatSeconds:.5,fixedRhythm:true};
 const expected=[note(0),note(0,64),note(.125)],actual=[note(0,64),note(.070),note(.130)];
 const live=PulsoScore.createLive(expected,opts);
 for(const a of actual){live.attack(a);live.release(a);live.drain(a.time);}
 live.tick(.5);
 assert.equal(PulsoScore.grade(expected,actual,opts).matched,3);
 for(let i=0;i<3;i++)assert.notEqual(live.state(i).value,'miss',mode+level+i);
 if(level==='pulse')assert.equal(live.state(2).value,'hit');
}
