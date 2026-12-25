'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const html=fs.readFileSync('dist/index.html','utf8');
const read=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const ctx={black:m=>[1,3,6,8,10].includes(m%12),cap:(v,l,h)=>Math.max(l,Math.min(v,h))};
vm.createContext(ctx);
vm.runInContext(read('function fitPianoRange(','function handForNote(')+read('function pianoHeightBudget(','function calibratedTouchKeyWidth('),ctx);
const white=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i).filter(m=>!ctx.black(m)).length;
for(const width of [768,1024,1133,1366])for(const target of [60,90,120,180])for(const [a,b] of [[60,72],[62,66],[21,108],[48,84],[100,108],[0,127]]){
 const [lo,hi]=ctx.pianoAdaptiveRegister(a,b,1,width,230,true,true,target);
 assert(lo<=a&&hi>=b&&hi-lo>=12&&lo>=0&&hi<=127);
 assert(!ctx.black(lo)&&!ctx.black(hi));
 const min=ctx.fitPianoRange(a,b,Math.max(1,Math.ceil((b-a)/12)));
 const expected=Math.max(white(...min),Math.min(white(min[0]>=21&&min[1]<=108?21:0,min[0]>=21&&min[1]<=108?108:127),Math.round(width/target)));
 assert.equal(white(lo,hi),expected);
}
for(const [width,height] of [[390,844],[844,390],[360,800],[800,360]])for(const [a,b] of [[60,72],[62,66],[48,84],[21,108]]){
 const budget=ctx.pianoHeightBudget(width,height),range=ctx.pianoAdaptiveRegister(a,b,1,width,budget,true,true);
 const minimum=ctx.fitPianoRange(a,b,Math.max(1,Math.ceil((b-a)/12)));
 assert(range[0]<=a&&range[1]>=b);
 if(white(...range)>white(...minimum))assert(width/white(...range)>=32);
}
const backup=require('../dist/practica-backup.js'),profile={id:'a',name:'Ana',instrument:'piano',createdAt:'2026-03-01T10:00:00Z'};
const data={scores:[],attempts:[],expression:[],prefs:{piano:{touchKeyCalibration:92}}};
assert.equal(backup.make(profile,data,['piano']).data.prefs.piano.touchKeyCalibration,92);
assert.throws(()=>backup.make(profile,{...data,prefs:{piano:{touchKeyCalibration:999}}},['piano']));
assert.match(html,/id="touchKeyReference"/);
assert.match(html,/flowMode!=='player'&&window.innerWidth>=600&&window.innerHeight>=550/);
console.log('Touch: 96 tablet range/width combinations, 16 phone ranges, no required pitch clipped, calibration backup and minimum usable width.');
