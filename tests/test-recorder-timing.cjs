'use strict';const a=require('node:assert/strict'),api=require('../dist/piano-free.js');
const original={format:api.FORMAT,version:1,id:'qa',title:'QA',subtitle:'',composer:'',performer:'Test',input:'midi',created:1,duration:1.75,notes:[{id:'a',midi:60,start:.125,end:.375,hand:'right',velocity:98,releaseVelocity:45,channel:0},{id:'b',midi:64,start:.585,end:.732,hand:'right',velocity:75,channel:0}],pedal:[{at:.2,channel:0,value:127},{at:1.225,channel:0,value:0}]};
let old=api.validate(original);a.deepEqual(old.timing,{mode:'free'});a.equal(old.notes[0].startMs,125);
let met=api.validate({...original,timing:{mode:'tempo',bpm:110,beats:3}});a.deepEqual(met.timing,{mode:'tempo',bpm:110,beats:3});a.deepEqual(met.notes,old.notes);a.deepEqual(met.pedal,old.pedal);
let plan=api.schedulePlan(met,met.notes,1);a.equal(plan[0].at,.125);a.ok(Math.abs(plan[0].duration-1.1)<1e-8);a.equal(plan[1].velocity,75);
let slower=api.schedulePlan(met,met.notes,.5);a.equal(slower[0].at,.25);a.equal(slower[0].duration,plan[0].duration*2);
a.throws(()=>api.validate({...original,timing:{mode:'tempo',bpm:0,beats:3}}));console.log('PASS old recordings, exact ms, tempo metadata, pedal & velocity, playback rate');
