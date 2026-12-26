'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const h=fs.readFileSync('dist/index.html','utf8'),code=h.split('/* Pulso: importación MusicXML/SMF, sin dependencias ni envíos de archivos. */')[1].split('</script>')[0],c={TextDecoder,TextEncoder,Uint8Array,DataView};vm.runInNewContext(code,c);
const vlq=n=>{let b=[n&127];while(n>>=7)b.unshift((n&127)|128);return b};
const chunk=(tag,arr)=>{const head=Buffer.alloc(8);head.write(tag,0);head.writeUInt32BE(arr.length,4);return Buffer.concat([head,Buffer.from(arr)])};
const track=(events)=>chunk('MTrk',[...events,0,0xff,0x2f,0]);
const smf=(format,rows)=>Buffer.concat([chunk('MThd',[0,format,0,rows.length,1,224]),...rows.map(track)]);
const file=b=>({size:b.length,name:'qa.mid',arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)});
const off=vlq(480),V=require('../dist/vocal-mode.js');
(async()=>{
 const p=await c.PulsoImport.read(file(smf(0,[[0,0xc0,73,0,0x90,60,95,0,0xc1,40,0,0x91,60,80,0,0x99,36,100,...off,0x80,60,21,0,0x81,60,15,0,0x89,36,0,0,0xc0,71,0,0x90,62,70,...off,0x80,62,20]])));
 const real=p.tracks.filter(t=>!t.compositeTrack);
 assert.equal(p.playbackRevision,2);assert.equal(real.length,2);assert.equal(p.playbackOnlyTracks.length,1);
 assert.equal(real[0].soundInstrument,'flute');assert.equal(real[1].soundInstrument,'violin');
 assert.deepEqual(Array.from(real[0].notes,n=>n.playback.program),[73,71]);
 assert.equal(real[0].notes[0].playback.releaseVelocity,21);
 assert.equal(p.playbackOnlyTracks[0].notes[0].midi,36);
 assert.equal(p.playbackOnlyTracks[0].notes[0].playback.velocity,100);
 assert(real.every(t=>t.sourceTrackId&&t.notes.every(n=>n.sourceEventId)));
 assert.equal(new Set(real.flatMap(t=>t.notes.map(n=>n.sourceEventId))).size,3);
 assert.equal(p.tracks.find(t=>t.compositeTrack).notes.length,3,'no drum in scored aggregate');
 assert.deepEqual(Array.from(c.PulsoImport.primaryTracks(p)),[0,1]);
 const v=V.melody(p,1);assert.equal(v.notes.length,1);assert.equal(v.remaining.length,1);assert.equal(v.remaining[0].notes.length,2,'same pitch simultaneous unison in other channel preserved');
 assert.equal(V.melody(p).sourceIndex,0,'new import no cross-piste merge');
 assert.equal(V.melody(p,2),null,'composite may not be vocal principal');
 const repeat=await c.PulsoImport.read(file(smf(0,[[0,0xc0,73,0,0x90,60,95,0,0xc1,40,0,0x91,60,80,0,0x99,36,100,...off,0x80,60,21,0,0x81,60,15,0,0x89,36,0,0,0xc0,71,0,0x90,62,70,...off,0x80,62,20]])));
 assert.deepEqual(repeat.tracks.map(t=>t.sourceTrackId),p.tracks.map(t=>t.sourceTrackId));
 // Format 1 has a shared program/channel map even when program events live
 // in a track separate from the notes; SMF2 is explicitly independent.
 const tracks=[[0,0xc0,73,...off,0xc0,40],[0,0x90,60,77,...off,0x80,60,0,0,0x90,62,78,...off,0x80,62,0]];
 const f1=await c.PulsoImport.read(file(smf(1,tracks)));assert.deepEqual(Array.from(f1.tracks[0].notes,n=>n.playback.program),[73,40]);
 const f2=await c.PulsoImport.read(file(smf(2,tracks)));assert.deepEqual(Array.from(f2.tracks[0].notes,n=>n.playback.program),[0,0]);
 const legacy={tracks:[{name:'a',notes:[{midi:60,beat:0,duration:1}]},{name:'b',notes:[{midi:60,beat:0,duration:1}]}]};
 assert.equal(V.melody(legacy,0).remaining.length,1,'legacy sources get event identity without rewriting input');
 const hydrate=vm.runInNewContext(h.slice(h.indexOf('function restoreSourceMetadata('),h.indexOf('const multitrackLoads='))+'\nrestoreSourceMetadata');
 const old={id:'legacy',playbackRevision:1,tracks:JSON.parse(JSON.stringify(real)),warnings:['Se ha omitido la percusión del canal 10.']};
 for(const t of old.tracks){delete t.sourceTrackId;delete t.programs;for(const n of t.notes){delete n.sourceEventId;delete n.playback.program;}}
 const edited=JSON.parse(JSON.stringify(old));edited.tracks[0].notes[0].midi=61;assert.equal(hydrate(edited,p),false);assert.equal(edited.playbackRevision,1);
 assert.equal(hydrate(old,p),true);assert.equal(old.id,'legacy');assert.equal(old.legacySourceSelection,true);assert.equal(old.playbackOnlyTracks.length,1);assert.equal(old.tracks[0].notes[0].playback.program,73);
 assert.equal(V.melody(old).sourceIndex,undefined,'legacy automatic scoring remains separate');

 console.log('Multitrack import: source IDs and exact note timing, programs across SMF0/1, independent SMF2, drum event retention, no percussion in score, voice choice/unison, legacy IDs.');
})().catch(e=>{console.error(e);process.exitCode=1});
