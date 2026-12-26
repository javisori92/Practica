const assert=require('node:assert/strict'),api=require('../dist/recital-recordings.js'),piano=require('../dist/piano-free.js');require('../dist/wind-free.js');const wind=globalThis.PracticaWindFree;
const timing={tempos:[{beat:0,startMs:0,bpm:120},{beat:2,startMs:1000,bpm:60}]};
const base={profileId:'a',pieceId:'b',title:'Fixture',performer:'Javi',instrument:'piano',start:10,reference:[],backing:[],timing,now:()=>12,scorePart:1,scoreTranspose:0,scoreHand:'right',referenceHz:440};
(async()=>{
const m=api.makeCapture({...base,input:'midi'});
m.on(62,10.031,'midi:2:62',102);m.control(2,64,78,10.05);m.off(10.49,'midi:2:62',44);m.control(2,64,0,10.76);m.on(63,11.02,'midi:2:63',80);const r=await m.finish(12,true);
const p=api.imitation(r,{piano,wind});assert.equal(p.omitted,1);assert.equal(p.record.format,piano.FORMAT);assert.equal(p.record.notes[0].velocity,102);assert.equal(p.record.notes[0].releaseVelocity,44);assert.equal(p.record.notes[0].channel,2);assert.equal(p.record.notes[0].hand,'right');assert.equal(p.record.notes[0].startMs.toFixed(1),r.notes[0].startMs.toFixed(1));assert.equal(p.record.pedal[0].value,78);assert.equal(p.record.pedal[1].value,0);
const w=api.makeCapture({...base,input:'mic',instrument:'alto-sax',scoreTranspose:-9,recordAudio:false});w.measuredOn(61,10.02,{freshAttack:true});w.measuredReading({midi:61,cents:-8,confidence:.95});w.measuredOff(61,10.50,{evidence:'acoustic'});w.measuredOn(63,11.51,{});w.measuredOff(63,11.72,{evidence:'unknown'});const d=await w.finish(12,true),a=api.imitation(d,{piano,wind});assert.equal(a.kind,'wind');assert.equal(a.omitted,1);assert.equal(a.record.notes[0].midi,70);assert.equal(a.record.transpose,-9);assert.equal(a.record.notes[0].end, d.detected[0].endMs/1000);
assert.throws(()=>api.imitation({...d,scoreTranspose:undefined},{piano,wind}),/transposición/);assert.throws(()=>api.imitation({...d,detected:d.detected.filter(n=>n.uncertain)},{piano,wind}),/fiables/);assert.equal(api.beatAtMs(r,1500),2.5);
const layout={measures:[{beat:0,end:4,x:0,sx:400,xAnchors:[{beat:0,x:20},{beat:1,x:80},{beat:3,x:300}]}]};assert.equal(api.cursorX(layout,2),190);assert.equal(api.cursorX(layout,0),20);
console.log('PASS portable MIDI/pedal/velocity exact, uncertain releases omitted, transposing monophonic recorded note converted without inventing ending, tempo cursor interpolation');
})();
