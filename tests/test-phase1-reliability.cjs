'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync('dist/index.html','utf8'),code=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)];
const c={};vm.runInNewContext(code.find(x=>x[1].includes('function detectPitch(samples'))[1],c);vm.runInNewContext(code.find(x=>x[1].includes('function gradeFirstTry('))[1],c);
const d=c.PulsoAudio.detectRegisterPitch;let count=0,harmonicCount=0;
for(const rate of [44100,48000,96000])for(const ref of [440,442]){
 let pure=0,harmonic=0;const len=rate>=85000?16384:8192;
 for(let midi=21;midi<=108;midi++){
  const hz=ref*2**((midi-69)/12);
  for(const kind of ['pure','harmonic']){
   const x=Float32Array.from({length:len},(_,i)=>{const a=2*Math.PI*hz*i/rate;return kind==='pure'?.045*Math.sin(a):.005*Math.sin(a)+.045*Math.sin(2*a)+.001*Math.sin(3*a)});
   const r=d(x,rate,{referenceHz:ref,minRms:.00025});
   if(kind==='pure'){assert.equal(r.midi,midi,rate+' '+ref+' '+midi);assert(Math.abs(r.cents)<10);pure++}else if(r.midi===midi)harmonic++;
  }
 }assert(harmonic>=80);count+=pure;harmonicCount+=harmonic;
}
console.log('Notas aisladas: '+count+'/528 tonos puros, '+harmonicCount+'/528 segundo armónico dominante.');
const a=require('../dist/adaptive-mic.js');
function gate(dt){const x=a.create(.004);for(let t=0;t<3;t+=dt)x.update(.007,{dt});for(let t=0;t<2;t+=dt)x.update(.0001,{dt});return x.gate}
assert(Math.abs(gate(.016)-gate(.066))<.0002);
const g=c.PulsoScore.grade,exp=[{midi:60,time:0,duration:1}];
const opt={mode:'mic',level:'pulse',evaluateIntonation:true,timingDifficulty:'expert'};
let a0=g(exp,[{...exp[0],cents:0}],opt),a30=g(exp,[{...exp[0],cents:32}],opt),unknown=g(exp,[exp[0]],opt);
assert.equal(a0.total,100);assert(a30.total<a0.total);assert.equal(unknown.total,100);assert.equal(unknown.intonation.unavailable,1);
assert.equal(g(exp,[{...exp[0],cents:40}],{...opt,mode:'touch'}).total,100);console.log('Afinación experta: mayor precisión, más puntos; evidencia no medida sin penalización.');
const U=require('../dist/users-store.js'),B=require('../dist/practica-backup.js');let seq=0,raw=null,limit=Infinity;
const storage={getItem:()=>raw,setItem:(k,v)=>{if(v.length>limit)throw Error('quota');raw=v}};
const store=()=>U.createStore(storage,['piano','flute'],undefined,()=>('qa-'+ ++seq));
const s=store(),p=s.add({name:'QA',instrument:'piano'}),q=s.add({name:'QA',instrument:'flute'});
const base={profileId:p.id,pieceId:'qa-score',title:'QA aislada',part:'Melodía',inst:'piano',total:90,bpm:100,when:1660000000000,mode:'pulse',input:'mic',segment:'all',recital:false};
const old=Array.from({length:2000},(_,i)=>({...base,when:base.when+i}));
s.setList(p.id,'attempts',old);
const t=store(),k=store();t.list(p.id,'attempts');k.list(p.id,'attempts');
const sim=(a,b)=>a.pieceId===b.pieceId&&a.inst===b.inst;
t.recordAttempt(p.id,{...base,when:1,attemptId:'one',total:99},true,sim);
k.recordAttempt(p.id,{...base,when:2,attemptId:'two',total:80},true,sim);
assert.equal(s.list(p.id,'attempts').length,2002);assert.equal(s.list(p.id,'scores')[0].total,99);
assert.equal(s.list(q.id,'attempts').length,0);
s.setPrefs(p.id,'piano',{micAdaptive:false,micSensitivity:125,pianoMicMode:'normal',scoreZoom:75});
const x=s.retrieve(p.id),copy=B.make(x,x.data,['piano','flute']),parsed=B.parse(JSON.stringify(copy),['piano','flute']);
assert.equal(parsed.data.prefs.piano.micAdaptive,false);assert.equal(parsed.data.attempts.length,2002);assert.equal(parsed.data.attempts[0].attemptId,'two');
assert.throws(()=>B.make(x,{...x.data,prefs:{piano:{micAdaptive:'false'}}},['piano','flute']));
const before=raw;limit=raw.length;assert.throws(()=>s.recordAttempt(p.id,{...base,when:3,title:'x'.repeat(300)},true,sim),/espacio disponible/);assert.equal(raw,before);limit=Infinity;
const clone=s.restore(parsed.profile,parsed.data);assert.notEqual(clone.id,p.id);assert.equal(s.allResults().attempts.length,4004);assert(s.allResults().attempts.some(r=>r.profileId===clone.id));
console.log('Copias, 2002 intentos sin truncar, escritura atómica, aislamiento, recuperación y cuota.');
