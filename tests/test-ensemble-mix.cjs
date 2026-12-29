'use strict';
const assert=require('node:assert/strict'),E=require('../dist/ensemble-mix.js'),A=require('../dist/piano-accompaniment.js'),backup=require('../dist/practica-backup.js');
const n=(midi,beat=0,duration=1,program=0,id='n')=>({midi,beat,duration,sourceEventId:id,playback:{program,velocity:90}});
const x={name:'Flauta',sourceTrackId:'a',notes:[n(60,0,1,73,'a1'),n(62,1,1,71,'a2')]},y={name:'Violín',sourceTrackId:'b',notes:[n(60,0,1,40,'b1')]},d={name:'Percusión',sourceTrackId:'d',percussion:true,notes:[n(36,0,1,0,'d1'),n(null,1,1,0,'d2')]};
const p={id:'score',tracks:[{xmlPart:'P1',...x},{xmlPart:'P2',...y}],playbackOnlyTracks:[d]};assert(E.isEnsemble(p));
const events=A.prepare(E.mixTracks([x,y,d],{}));assert.equal(events.length,4);assert.deepEqual(events.filter(e=>e.midi===60).map(e=>e.timbre),['flute','violin']);assert.equal(events.find(e=>e.midi===62).timbre,'clarinet');assert.equal(events.find(e=>e.midi===36).percussion,true);
const settings={a:{volume:40,mute:false,solo:true},b:{volume:100,mute:false,solo:false},d:{volume:100,mute:true,solo:false}};assert.equal(E.mixTracks([x,y,d],settings).length,1);const all=E.mixTracks([x,y,d],settings,true);assert.equal(all.filter(t=>t.mixMuted).length,2);assert.equal(all[0].volume,40);
const played=[],stops=[];const S=A.create(A.prepare(E.mixTracks([x,y,d],{})),{play:(m,t,d,timbre,event)=>{played.push([m,t,d,timbre,event.trackId]);return {m}},stop:n=>stops.push(n)});S.startContinuous(10,b=>b*.5);S.tick(9.9);S.tick(10.47);assert.equal(played.length,4);assert(played.some(n=>n[0]===36&&n[3]==='drums'&&n[4]==='d'));S.stop();assert(stops.length>0);
const b=backup.make({id:'qa',name:'QA',instrument:'piano',createdAt:'2026-01-01T00:00:00Z'},{scores:[],attempts:[],expression:[],prefs:{piano:{ensembleMix:{score:settings}}}},['piano']);assert.deepEqual(backup.parse(JSON.stringify(b),['piano']).data.prefs.piano.ensembleMix,{score:settings});assert.throws(()=>E.validate({score:{a:{volume:101,mute:false,solo:false}}}));
const nodes=[],params=()=>({setValueAtTime(){},exponentialRampToValueAtTime(){},value:0});let connected=0,stopped=0;
const audio={sampleRate:1000,currentTime:0,destination:{},createGain(){return {gain:params(),connect(){connected++},disconnect(){}}},createOscillator(){const o={frequency:params(),connect(){},disconnect(){},start(){},stop(){stopped++}};nodes.push(o);return o},createBufferSource(){const o={connect(){},disconnect(){},start(){},stop(){stopped++}};nodes.push(o);return o},createBiquadFilter(){return{frequency:params(),Q:params(),connect(){},disconnect(){}}},createBuffer(_,n){return{getChannelData:()=>new Float32Array(n)}}};
for(const m of [36,38,42,45,49,56]){const v=E.drum(audio,m,1,95,80);assert(v);v.o.stop()}assert(connected===6&&stopped>0);
console.log('Ensemble: distinct unisons/timbres, program change, percussion without pitch targets, solo/mute/volume, shared timing, percussion synthesis and backup.');
// Complete engine must receive the selected drum kit and the original key.
const calls=[];
globalThis.PulsoTimbres={engineFor:()=> 'complete',play:(...args)=>{calls.push(args);return {}}};
try{
 const kit=E.noteTimbre({playback:{program:8}},d);
 assert(E.drum(audio,38,1,95,80,audio.destination,kit));
 assert.equal(calls[0][8],'drums-8');assert.equal(calls[0][1],38);assert.equal(calls[0][4],'percussion');
 assert.equal(E.drum(audio,null,1),null);assert.equal(calls.length,1);
}finally{delete globalThis.PulsoTimbres;}
