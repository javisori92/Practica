'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync('dist/index.html','utf8'),read=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a)));
const scoreCode=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(x=>x[1].includes('function gradeFirstTry('))[1];
let wall=10,feedback=[],statuses=[];
const groups=[60,62,62,64].map((midi,beat)=>({beat,notes:[{midi,beat,duration:1}]}));
const fake={instrumentId:'flute',groups,notes:groups.flatMap(g=>g.notes),segment:'all',timeBeat:0,
 session:{level:'notes',input:'mic',transpose:0,start:10,step:0,accepted:new Set(),actual:[],held:new Map(),beatSeconds:.6},
 now:()=>wall,cap:(x,a,b)=>Math.max(a,Math.min(x,b)),PulsoEngrave:{feedback(...x){feedback.push(x)}},chooseBase(){},status(s){statuses.push(s)},showTarget(){},relativeTime:t=>t-10,beginRollTail(){},name:m=>String(m),finish(){}};
vm.createContext(fake);vm.runInContext(scoreCode+read('function performanceInputTime(','function audibleNow(')+read('function motionSlice(','function beginRollTail(')+read('function scoreFeedbackTarget(','function touchScoreTime('),fake);
const s=fake.session, on=(m,t,meta={})=>{wall=t;fake.captureOn(m,t,'mic'+m,meta)},off=(m,t,evidence='acoustic')=>{wall=t;fake.captureOff(t,'mic'+m,{evidence})};
on(60,10.05,{freshAttack:true});assert.equal(s.step,1);
off(60,10.065,'unknown');on(60,10.07,{freshAttack:false});assert.equal(s.actual.length,1,'residual previous pitch cannot score as next note');
on(61,10.08,{changedPitch:true});off(61,10.10);assert.equal(s.actual.length,1,'short transition overtone not a miss');
on(62,10.11,{changedPitch:true,freshAttack:false});assert.equal(s.step,2,'legato advances immediately without a gap');
off(62,10.13,'unknown');on(62,10.14,{freshAttack:false});assert.equal(s.step,2,'uncertain same-note rediscovery does not advance');
off(62,10.17);on(62,10.195,{freshAttack:true,gap:.025});assert.equal(s.step,3,'real repeated attack after silence advances');
off(62,10.21);on(65,10.22,{changedPitch:true});assert.equal(s.actual.length,3,'wrong pitch waits for settling');wall=10.30;fake.flushMonoNotesAttack(s,{midi:65,confidence:.95},wall);assert.equal(s.actual.length,4,'a genuinely sustained wrong note is still scored');assert.equal(s.retriedStep,3);
off(65,10.31);on(64,10.32,{changedPitch:true});assert.equal(s.step,4);
assert.deepEqual(Array.from(s.actual,e=>e.midi),[60,62,62,65,64]);
assert.deepEqual(feedback.map(x=>x[1]),['hit','hit','hit','miss','corrected']);
console.log('Solo notas mic: prior pitch and transient ignored; immediate stable legato; repeated note requires new acoustic attack; genuine wrong and correction recorded.');
