const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const D=require('../dist/score-difficulty.js'),Books=require('../dist/portable-books.js');
const N=(n,step=1,pitches=[60,62,64,65])=>Array.from({length:n},(_,i)=>({midi:pitches[i%pitches.length],beat:i*step,duration:step,expr:{legato:false}}));
const P=(id,n,step=1,bpm=60,pitches,extra={})=>({id,title:'Fixture '+id,subtitle:'Subtitulo',composer:'Autor',author:'Partitura importada',tracks:[{name:'Melodía',notes:N(n,step,pitches)}],bpm,meter:[4,4],diff:'Fácil',difficultyRuleVersion:1,importSource:{id:'orig-'+id,filename:id+'.musicxml'},...extra});
const easy=P('easy',16,1,60),busy=P('busy',64,.25,60,[48,60,67,84]),long=P('long',240,1,60);
assert.equal(D.duration(easy).seconds,D.duration(busy).seconds);assert(D.analyze(busy).score>D.analyze(easy).score);assert.notEqual(D.classify(easy),D.classify(busy));
assert.equal(D.classify(easy),D.classify(long));assert.equal(D.duration(easy).label,'Corta');assert.equal(D.duration(long).label,'Larga');
assert.equal(D.durationLabel(59.999),'Corta');assert.equal(D.durationLabel(60),'Media');assert.equal(D.durationLabel(180),'Media');assert.equal(D.durationLabel(180.001),'Larga');
const sameSlow=P('slow',48,.5,60),sameFast=P('fast',48,.5,60,undefined,{tempi:[{beat:0,value:60},{beat:8,value:180}]});assert(D.analyze(sameFast).score>D.analyze(sameSlow).score);assert(D.duration(sameFast).seconds<D.duration(sameSlow).seconds);assert(D.analyze(sameFast).features.tempo>0);
const repeat=P('repeat',40,.125,120,[60]),repeatSlow=P('repSlow',40,1,60,[60]);assert(D.analyze(repeat).features.repeat>D.analyze(repeatSlow).features.repeat);
const leap=P('leap',24,.5,120,[48,72,60,84]),step=P('step',24,.5,120,[60,62,64,65]);assert(D.analyze(leap).features.jump>D.analyze(step).features.jump);
const chords={...step,tracks:[{name:'Piano',notes:step.tracks[0].notes.flatMap(n=>[n,{...n,midi:n.midi+7},{...n,midi:n.midi+12}])}]};assert(D.analyze(chords).features.chord>0);
const pair={...easy,tracks:[{name:'Mano derecha',xmlPart:'P1',xmlStaff:'1',notes:N(12,1,[72])},{name:'Mano izquierda',xmlPart:'P1',xmlStaff:'2',notes:N(12,1,[48])}]};assert.equal(D.analyze(pair).features.chord,0); // span between two hands is not a one-hand chord
const independent={...pair,tracks:[{...pair.tracks[0],notes:pair.tracks[0].notes.map(n=>({...n,duration:1.75}))},{...pair.tracks[1],notes:pair.tracks[1].notes.map(n=>({...n,beat:n.beat+.5,duration:1.75}))}]};assert(D.analyze(independent).features.independence>D.analyze(pair).features.independence);
const tuplets=P('tuplets',24,1/3,80,[60,62,64]);assert(D.analyze(tuplets).features.rhythmic>0);
const sync={...easy,tracks:[{notes:N(16,1,[60]).map(n=>({...n,beat:n.beat+.5,duration:.85}))}]};assert(D.analyze(sync).features.rhythmic>D.analyze(easy).features.rhythmic);
const factory={...easy,diff:'Intermedia'},chart={notes:easy.tracks[0].notes.map(n=>({midi:n.midi,at:n.beat,end:n.beat+n.duration})),duration:16,clock:{secAt:b=>b,beatAt:s=>s,bpm:60,bpmAt:()=>60}};
const arcadeBefore=D.arcade(chart,factory).difficulty;D.setSelection(factory,'Experta');assert.equal(D.arcade(chart,factory).difficulty,arcadeBefore);assert.equal(factory.diff,'Experta');D.setSelection(factory,'auto');assert.equal(factory.diff,D.classify(factory));
const old=[{...easy,diff:'Intermedio'},{...busy,diff:'Fácil'},P('manual',1,1,60,undefined,{difficultyMode:'manual',diff:'Experto'}),P('future',1,1,60,undefined,{difficultyRuleVersion:3,diff:'Difícil'}),{id:'malformed',tracks:[{}],diff:'Anterior'}];
let raw=JSON.stringify(old),writes=0;const storage={getItem:k=>k===D.KEY?raw:k==='pulso.users.v1'?'unchanged':null,setItem:(k,v)=>{assert.equal(k,D.KEY);writes++;raw=v}};
const r=D.migrateStorage(storage);assert.equal(r.migrated,3);assert.equal(writes,1);assert.equal(r.catalog[2].diff,'Experta');assert.equal(r.catalog[2].difficultyOverride,'Experta');assert.equal(r.catalog[3].difficultyRuleVersion,3);
for(let i=0;i<old.length;i++){const {diff,difficultyOverride,difficultyRuleVersion,...a}=old[i],{diff:_,difficultyOverride:__,difficultyRuleVersion:___,...b}=r.catalog[i];assert.deepEqual(a,b)}
assert.equal(D.migrateStorage(storage).migrated,0);assert.equal(writes,1);
const quotaRaw=JSON.stringify(old),f=D.migrateStorage({getItem:()=>quotaRaw,setItem:()=>{throw Error('Cuota agotada')}});assert(f.error);assert.deepEqual(f.catalog,old);assert.equal(f.migrated,0);
const malformed=D.migrateStorage({getItem:()=>'{invalid',setItem:()=>{throw Error('No debe escribir')}});assert(malformed.error);assert.equal(malformed.catalog,null);
(async()=>{const lesson={meta:{title:'Test',subtitle:'',composer:'',performer:'',description:'',style:'',film:'',type:'',instruments:null,order:1,difficultyOverride:'Difícil'},source:{format:'musicxml',bytes:new TextEncoder().encode('<score-partwise version="4.0"/>')}};
 const packed=await Books.packBatch([lesson],new Set(['piano'])),back=await Books.unpackBatch(packed,new Set(['piano']));assert.equal(back[0].meta.difficultyOverride,'Difícil');delete lesson.meta.difficultyOverride;const legacy=await Books.unpackBatch(await Books.packBatch([lesson],new Set(['piano'])),new Set(['piano']));assert.equal(legacy[0].meta.difficultyOverride,undefined);
 console.log('PASS 5-level heuristic, duration separate, variable tempo, density/leaps/repeats/subdivisions/syncopation/chords/hands, Arcade target independence, v1 migration/manual override, portable compatibility and quota safety');
})().catch(e=>{console.error(e);process.exit(1)});
