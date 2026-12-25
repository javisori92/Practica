'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const h=fs.readFileSync('dist/index.html','utf8'),read=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a)));
const code=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(x=>x[1].includes('function gradeFirstTry('))[1],c={};vm.runInNewContext(code,c);
const n=(midi,time,duration=.5,expr,voiceKey)=>({midi,time,duration,expr,voiceKey}),a=(midi,time,duration=0)=>({midi,time,duration});
const one=(xs,options={})=>c.PulsoScore.createLive(xs,{level:'pulse',mode:'touch',beatSeconds:.5,...options});
const values=(l,t)=>Array.from(l.drain(t)?.updates||[],x=>[x.index,x.value]);
// Correct first attack, buffered for the audible count-in; its real length
// is not evaluated while the key is held. A short release is orange.
let l=one([n(60,0),n(62,.5),n(64,1)]),e=a(60,-.04);l.attack(e);assert.equal(l.drain(-.001),null);assert.deepEqual(values(l,0),[[0,'hit']]);
assert.match(l.state(0).caption,/Entrada correcta/);e.duration=.21;l.release(e);assert.deepEqual(values(l,.26),[[0,'timing']]);assert.match(l.state(0).caption,/Duración corta/);
let late=a(62,.62);l.attack(late);assert.deepEqual(values(l,.62),[[1,'timing']]);assert.match(l.state(1).caption,/Retrasada · 120 ms/);
l.tick(1.25);assert.equal(l.state(2),null);l.tick(1.34);assert.equal(l.state(2).value,'miss');assert.match(l.state(2).caption,/omitida/);
// Correct, once per physical onset; even the same pitch written twice
// cannot be credited by a held key or by duplicate event delivery.
l=one([n(60,0,.12),n(60,.12,.12),n(60,.24,.12)]);e=a(60,0);l.attack(e);l.attack(e);assert.equal(l.state(1),null);l.attack(a(60,.119));assert.equal(l.state(1).value,'hit');l.tick(.65);assert.equal(l.state(2).value,'miss');
// Wrong then correct chord pitches remain separate; note order inside the
// chord is unrestricted. A duplicate known pitch isn't an error on another.
l=one([n(60,0),n(64,0),n(67,0)]);const g=a(67,0);l.attack(g);l.attack(a(67,.005));assert.equal(l.state(0),null);assert.equal(l.state(1),null);l.attack(a(63,.016));assert.equal(l.state(1).value,'miss');l.attack(a(64,.03));assert.equal(l.state(1).value,'hit');l.attack(a(60,.043));assert.equal(l.state(0).value,'hit');assert.equal(l.state(2).value,'hit');
// In rhythm (not pulse), a constant lead/lag is not itself wrong: intervals
// must still correspond to written duration. Complete mode shows absolute offsets.
let xs=[n(60,0),n(62,.5),n(64,1)];let r=one(xs,{level:'rhythm'});l=one(xs);
for(const [i,t] of [.13,.63,1.26].entries()){r.attack(a(xs[i].midi,t));l.attack(a(xs[i].midi,t))}
assert.equal(r.state(0).value,'hit');assert.equal(r.state(1).value,'hit');assert.equal(r.state(2).value,'timing');assert.equal(l.state(0).value,'timing');assert.equal(l.state(1).value,'timing');
// Actual length/articulation only after release; legato waits for the next
// attack before grading the gap. A notated staccato at 50% is correct.
l=one([n(60,0,.5,{legato:true},'R'),n(62,.5,.5,{staccato:true},'R')]);e=a(60,0);l.attack(e);e.duration=.49;l.release(e);assert.match(l.state(0).caption,/enlace pendiente/);let f=a(62,.5);l.attack(f);assert.equal(l.state(0).value,'hit');f.duration=.25;l.release(f);assert.equal(l.state(1).value,'hit');
// A match delayed in delivery can replace a provisional miss if its original
// timestamp fits. The finalized score independently aligns the whole take.
l=one([n(60,0)]);l.tick(.5);assert.equal(l.state(0).value,'miss');let delayed=a(60,.01,.5);l.attack(delayed);l.release(delayed);assert.equal(l.state(0).value,'hit');assert.equal(c.PulsoScore.grade([n(60,0)],[delayed],{level:'pulse',mode:'touch',beatSeconds:.5}).total,100);
// A stream of attacks is bounded by nearby score candidates rather than the
// growing whole performance. Repeat in 8,000 groups to catch accidental O(n²).
const many=Array.from({length:8000},(_,i)=>n(60+i%6,i*.2,.2));l=one(many);const started=Date.now();for(const x of many){const ev=a(x.midi,x.time,.2);l.attack(ev);l.release(ev);l.tick(x.time);l.drain(x.time)}assert(Date.now()-started<12000);assert.equal(l.state(7999).value,'hit');
// Preserve user preferences; the absent bool is automatic, exported bools
// still override. A one-pixel cursor itself follows the shared music clock.
assert.match(h,/line===null\?level!=='notes':line===true/);assert.match(h,/p.scoreLineMode=v.line/);assert.match(h,/\(\(near\|\|flow\|\|clock\)\?'1px'/);assert.match(h,/clock,null,!hearing&&guidePausedBeat===null&&!review\)/);
assert.match(h,/if\(!s.polyphonic\)\{\s*const seconds=b=>/);assert.match(h,/if\(dt<0\)return;\s*if\(!s.live\)/);assert.match(h,/Evaluación al terminar/);
// The production capture path accepts rapid correct attacks without imposing
// the metronome in Solo notas. The cursor immediately targets the next group.
const fake={instrumentId:'violin',groups:[{beat:0,notes:[{midi:60,beat:0,duration:1}]},{beat:1,notes:[{midi:60,beat:1,duration:1}]},{beat:2,notes:[{midi:62,beat:2,duration:1}]}],notes:[],segment:'all',timeBeat:0,
 session:{level:'notes',input:'touch',start:10,step:0,accepted:new Set(),actual:[],held:new Map(),beatSeconds:.6},now:()=>10.05,cap:(x,a,b)=>Math.max(a,Math.min(x,b)),PulsoEngrave:{feedback(){}},chooseBase(){},status(){},showTarget(){},relativeTime:t=>t-10,beginRollTail(){},name:m=>String(m)};
fake.notes=fake.groups.flatMap(g=>g.notes);vm.createContext(fake);vm.runInContext(read('function performanceInputTime(','function audibleNow(')+read('function motionSlice(','function beginRollTail(')+read('function scoreFeedbackTarget(','function captureOff('),fake);
fake.captureOn(60,10.05,'one');assert.equal(fake.session.step,1);assert.equal(fake.timeBeat,1);fake.captureOn(60,10.09,'two');assert.equal(fake.session.step,2);assert.equal(fake.timeBeat,2);fake.captureOn(62,10.13,'three');assert.equal(fake.session.step,3);assert.equal(fake.session.actual.length,3);
assert.equal(c.PulsoScore.grade(fake.notes.map(x=>n(x.midi,x.beat*.6,.6)),fake.session.actual,{level:'notes',mode:'touch',beatSeconds:.6,firstAttempt:true}).total,100);
console.log('Live timed feedback: count-in, hold/release, late/early, omissions, extra keys, chord pitches, repeated notes, articulation, delayed input, independent rhythm/pulse and rapid Solo notas.');
