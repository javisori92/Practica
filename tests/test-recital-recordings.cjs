const assert=require('node:assert/strict'),api=require('../dist/recital-recordings.js');
const timing={tempos:[{beat:0,startMs:0,bpm:120},{beat:2,startMs:1000,bpm:60}],meters:[{beat:0,value:[4,4]}]};
const info={profileId:'a',pieceId:'orig',title:'Fixture',instrument:'piano',start:10,reference:[],backing:[{midi:50,startMs:0,endMs:1000,timbre:'piano'}],timing,now:()=>12};
(async()=>{
const m=api.makeCapture({...info,input:'midi'});
m.on(60,10.05,'midi:1:60',91);m.control(1,64,127,10.1);m.off(10.49,'midi:1:60',42);m.control(1,64,0,10.8);m.on(64,11.02,'midi:1:64',78);m.off(11.57,'midi:1:64');
const r=await m.finish(12,true);assert.equal(r.notes[0].velocity,91);assert.equal(r.notes[0].releaseVelocity,42);assert.equal(r.pedal[0].value,127);assert.equal(r.notes[0].endMs.toFixed(1),'490.0');assert.equal(api.playbackNotes(r)[0].endMs.toFixed(1),'800.0');
const q=api.quantizedCopy(r,.25);assert.notEqual(q.id,r.id);assert.equal(q.derivedFrom,r.id);assert.deepEqual(q.pedal,r.pedal);assert.deepEqual(q.timing,r.timing);assert.deepEqual(q.backing,r.backing);assert.equal(q.notes[0].startMs,0);assert.equal(r.notes[0].startMs.toFixed(1),'50.0');assert.equal(q.notes[0].velocity,91);
const mid=api.toMidi(r);assert.equal(Buffer.from(mid.subarray(0,4)).toString(),'MThd');assert(mid.includes(91));assert(mid.includes(176|1));assert(mid.includes(64));assert(mid.includes(127));
const mic=api.makeCapture({...info,input:'mic',recordAudio:false});mic.measuredOn(61,10.02,{freshAttack:true});mic.measuredReading({midi:61,cents:-8,confidence:.95});mic.measuredReading({midi:61,cents:7,confidence:.98});mic.measuredOff(61,10.50,{evidence:'acoustic'});
mic.measuredOn(63,11.51,{});mic.measuredOff(63,11.72,{evidence:'unknown'});const d=await mic.finish(12,true);assert.equal(d.notes.length,0);assert.equal(d.audio,null);assert.equal(d.detected.length,2);assert.equal(d.detected[0].uncertain,false);assert.equal(d.detected[1].endMs,null);assert.equal(d.detected[1].uncertain,true);assert(api.toMidi(d).includes(61));assert.deepEqual(api.decodeState([d])[0],d);
console.log('PASS MIDI edges/CC64/velocity, timestamps, pedal playback, quantized duplicate/tempo map, detected-only microphone confidence/uncertainty, export MIDI');
})();
