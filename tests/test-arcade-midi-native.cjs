'use strict';
// Synthetic control-message regression. No real song or external score data.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync('dist/index.html','utf8');
vm.runInThisContext(h.slice(h.indexOf('/* Pulso: importación MusicXML/SMF'),h.indexOf('</script><script>/* Pulso: confidence-gated')));
vm.runInThisContext(h.slice(h.indexOf('/* Pulso · tiempo original'),h.indexOf('</script><script>window.PulsoBank')));
const A=require('../dist/piano-arcade.js'),B=require('../dist/portable-books.js'),P=require('../dist/arcade-parc.js'),V=require('../dist/voice-track.js');
global.PracticaVoiceTrack=V;global.PracticaParc=P;
const chunk=(tag,body)=>{const head=Buffer.alloc(8);head.write(tag);head.writeUInt32BE(body.length,4);return Buffer.concat([head,Buffer.from(body)])};
const vlq=n=>{let b=[n&127];while(n>>=7)b.unshift((n&127)|128);return b};
const ev=(d,...data)=>[...vlq(d),...data];
const track=[
 ...ev(0,0xff,0x51,3,7,161,32), // 120 BPM
 ...ev(0,0xc0,0),...ev(0,0xc1,24),...ev(0,0xc9,0),...ev(0,0xb1,7,100),...ev(0,0xb1,10,0),
 ...ev(0,0x90,60,90),...ev(0,0x91,60,80),...ev(0,0x99,38,100),
 ...ev(120,0xb1,10,127),...ev(0,0xe1,0,96),...ev(0,0xb1,101,0),...ev(0,0xb1,100,0),...ev(0,0xb1,6,12),
 ...ev(0,0xa1,60,42),...ev(0,0xd1,50),...ev(0,0xff,5,2,81,65),
 ...ev(120,0xb1,64,127),...ev(120,0x80,60,27),...ev(0,0x81,60,25),...ev(0,0x89,38,0),
 ...ev(120,0xb1,64,0),...ev(0,0xff,0x51,3,6,26,128), // 150 BPM
 ...ev(240,0x90,84,85),...ev(240,0x80,84,29),...ev(0,0xff,0x2f,0)
];
const bytes=Buffer.concat([chunk('MThd',[0,0,0,1,1,224]),chunk('MTrk',track)]);
const file=new File([bytes],'control-qa.mid');
function chart(p){
 const tr=p.tracks.find(t=>t.midiChannel===0&&!t.compositeTrack),back=[...p.tracks,...p.playbackOnlyTracks].filter(t=>t!==tr&&!t.compositeTrack).flatMap(t=>t.notes);
 return A.challenge({...p,arcadeSource:tr.sourceTrackId,principalOnlySound:true},tr.notes,back,PulsoTimeline.timeline(p));
}
(async()=>{
 const p=await PulsoImport.read(file,{nativeArcade:true}),standard=await PulsoImport.read(file);
 assert(!standard.midiNative);assert(!standard.tracks[0].notes[0].midiEventId);
 p.arcadeMidiNative=true;p.arcadeOnly=true;p.arcadePrincipal=V.sourceConfig(p,p.tracks.findIndex(t=>t.midiChannel===0));p.title='QA MIDI';p.arcadeCodeIdentity={title:p.title,composer:'',edition:null};
 const c=chart(p),raw=p.midiNative.events,plan=c.nativeMidi;
 assert.equal(plan.excluded,2);assert.equal(plan.events.length,raw.length-4);
 // Same pitch on a different channel is retained, including exact note-off.
 assert(plan.events.some(e=>e[1]===0x91&&e[2]===60&&e[3]===80));
 assert(plan.events.some(e=>e[1]===0x81&&e[3]===25));
 assert(!plan.events.some(e=>(e[1]===0x90||e[1]===0x80)));
 const expected=raw.filter(r=>!r[6]||!p.tracks.find(t=>t.midiChannel===0).notes.some(n=>n.midiEventId===r[6])).map(r=>[c.clock.secAt(r[0]/p.midiNative.division),r[3],r[4],r[5]]);
 assert.deepEqual(plan.events,expected);assert.equal(plan.lyrics[0][1],'QA');assert.equal(plan.endBeat,2);assert.equal(c.duration,.9);
 assert.equal(A.compactChart(c)?.nativeMidi,plan);
 const source=await PulsoImport.notationSource(file),meta={title:p.title,subtitle:'',composer:'',instruments:null,order:null,arcadeMidiNative:true,arcadeOnly:true,arcadePrincipal:p.arcadePrincipal};
 const json=await P.pack({title:p.title,identity:p.arcadeCodeIdentity,selection:0,lesson:{meta,source},full:c,compact:A.compactChart(c),rules:A.RULES});
 const unpacked=await P.unpack(json);assert(unpacked.lesson.meta.arcadeMidiNative);assert.deepEqual(Buffer.from(unpacked.lesson.source.bytes),bytes);
 const restored=await PulsoImport.read(new File([unpacked.lesson.source.bytes],'roundtrip.mid'),{nativeArcade:true});Object.assign(restored,{title:p.title,arcadeMidiNative:true,arcadeCodeIdentity:unpacked.identity});
 const rc=chart(restored);await P.verify(unpacked,rc,A.compactChart(rc),A.RULES);
 assert.deepEqual(rc.nativeMidi.events,plan.events);
 // Execute the production processor's raw-message route with a spy.
 const calls=[],messages=[];let Processor;
 const M=new Proxy({},{get:(_,key)=>(...args)=>{calls.push([key,...args]);return 0;}});
 const host={AudioWorkletGlobalScope:{wasmModule:M},AudioWorkletProcessor:class{constructor(){this.port={postMessage:x=>messages.push(x)};}},registerProcessor:(_n,c)=>Processor=c,currentFrame:0,sampleRate:48000};
 vm.runInNewContext(fs.readFileSync('dist/sounds/msbasic-engine/processor.js','utf8'),host);
 const proc=new Processor();proc.ready=true;proc.synth=1;proc.font=2;proc.render=()=>{};
 proc.message({type:'midiPrepare',token:1});assert(messages.some(x=>x.type==='midiPrepared'));
 calls.length=0;proc.message({type:'midiStart',token:2,start:0,events:plan.events});
 for(let i=0;i<Math.ceil(c.duration*48000/128)+1;i++){host.currentFrame=i*128;proc.process([],[[new Float32Array(128),new Float32Array(128)]]);}
 assert.equal(proc.raw.index,plan.events.length);
 assert(calls.some(x=>x[0]==='_fluid_synth_cc'&&x[2]===161&&x[3]===10&&x[4]===127));
 assert(calls.some(x=>x[0]==='_fluid_synth_pitch_bend'&&x[2]===161&&x[3]===12288));
 assert(calls.some(x=>x[0]==='_fluid_synth_noteon'&&x[2]===169&&x[3]===38));
 assert(calls.some(x=>x[0]==='_fluid_synth_key_pressure'&&x[2]===161));
 assert(calls.some(x=>x[0]==='_fluid_synth_channel_pressure'&&x[2]===161));
 assert(!calls.some(x=>x[0]==='_fluid_synth_noteon'&&x[2]===160));
 proc.message({type:'midiStop',token:2});assert.equal(proc.raw,null);
 assert(calls.some(x=>x[0]==='_fluid_synth_all_sounds_off'&&x[2]===169));
 console.log('PASS native MIDI: original event order, same-pitch separate channels, CC, pitch bend, RPN, pressure, pedal, tempo, lyrics, compact and portable round-trip');
})().catch(e=>{console.error(e);process.exit(1)});
