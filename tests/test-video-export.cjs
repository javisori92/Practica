'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const api=require('../dist/video-export.js'),html=fs.readFileSync('dist/index.html','utf8');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]),ctx={};
vm.createContext(ctx);
for(const s of scripts.filter(x=>x.includes('root.PulsoPlayback=Object.freeze')||x.includes('root.PulsoTimeline=Object.freeze')))vm.runInContext(s,ctx);
const original={title:'Prueba aislada',bpm:120,meter:[4,4],tempi:[{beat:0,value:120},{beat:2,value:60}],meters:[{beat:0,value:[4,4]},{beat:2,value:[3,4]}]};
const model={title:'Prueba aislada',composer:'QA',piece:original,track:{},instrument:'piano',timbre:'piano',transpose:0,
 tempo:ctx.PulsoTimeline.timeline(original),endBeat:4,
 notes:[{midi:60,beat:0,duration:1,expr:{staccato:true,dyn:'p'},playback:{sustainUntil:2,velocity:40}},{midi:62,beat:1,duration:1,playback:{velocity:96,measuredVelocity:true}},{midi:64,beat:2,duration:2,expr:{tenuto:true},playback:{velocity:82}}],
 controllers:[{beat:0,value:127,channel:0},{beat:2,value:0,channel:0}]};
const t=api.prepareTimeline(model,120,ctx.PulsoPlayback),midi=api.makeMidi(model,t,ctx.PulsoPlayback.velocity);
assert.equal(t.total,13);assert.equal(t.musicEnd,3);
assert.equal(t.events[0].keyEnd,.25);assert.equal(t.events[0].end,1);
assert.equal(midi.sustainFolded,0);assert.equal(midi.controllers,2);
assert.deepEqual(api.dimensions('portrait',1080),{width:1080,height:1920});
assert.deepEqual(api.dimensions('landscape',720),{width:1280,height:720});
function decode(bytes){
 assert.equal(Buffer.from(bytes.slice(0,4)).toString(),'MThd');
 assert.equal(Buffer.from(bytes.slice(14,18)).toString(),'MTrk');
 const ppq=bytes[12]*256+bytes[13];let i=22,last=0,now=0,tempo=500000;
 const notes=[],offs=[],pedal=[];let end=0;
 function variable(){let a=0,c;do{c=bytes[i++];a=a*128+(c&127)}while(c>=128);return a}
 while(i<bytes.length){
  const tick=last+variable();now+=(tick-last)*tempo/ppq/1e6;last=tick;
  const status=bytes[i++];if(status===255){const type=bytes[i++],len=variable(),a=bytes.slice(i,i+len);i+=len;
   if(type===0x51)tempo=a[0]*65536+a[1]*256+a[2];
   if(type===0x2f){end=now;break}
  }else if((status&0xf0)===0xc0)i++;
  else {const pitch=bytes[i++],v=bytes[i++];if((status&0xf0)===0x90&&v)notes.push([now,pitch,v]);if((status&0xf0)===0x80)offs.push([now,pitch]);if((status&0xf0)===0xb0&&pitch===64)pedal.push([now,v])}
 }
 return {notes,offs,pedal,end};
}
const decoded=decode(midi.bytes);
assert.deepEqual(decoded.notes,[[5,60,40],[5.5,62,96],[6,64,82]]);
assert.deepEqual(decoded.offs,[[5.25,60],[6,62],[8,64]]);
assert.deepEqual(decoded.pedal,[[5,127],[6,0],[8,0]]);
assert.equal(decoded.end,13);
const scaled=api.prepareTimeline(model,60,ctx.PulsoPlayback),slow=decode(api.makeMidi(model,scaled,ctx.PulsoPlayback.velocity).bytes);
assert.deepEqual(slow.notes,[[5,60,40],[6,62,96],[7,64,82]]);
assert.equal(slow.end,16);
const fallback=api.makeMidi({...model,controllers:[]},t,ctx.PulsoPlayback.velocity),decodedFallback=decode(fallback.bytes);
assert.equal(fallback.sustainFolded,1);assert.deepEqual(decodedFallback.offs[0],[6,60]);assert.equal(decodedFallback.end,13);
const k=api.keyLayout(60,72);assert.equal(k.count,8);assert.equal(k.map.get(60).x,0);assert.equal(k.map.get(72).x,7/8);
for(const [width,height] of [[1280,720],[720,1280],[1920,1080],[1080,1920]])for(let mask=1;mask<8;mask++){
 const opts={score:!!(mask&1),cascade:!!(mask&2),keyboard:!!(mask&4)};
 const p=api.panels(width,height,opts,model,()=>[48,72]);const rects=[p.score,p.cascade,p.keys].filter(Boolean);
 for(const r of rects)assert(r.w>0&&r.h>0&&r.y>=0&&r.y+r.h<=height+.001);
 for(const [i,r] of rects.entries())for(const s of rects.slice(i+1))assert(r.y+r.h<=s.y+.001);
}
const measure={beat:0,end:4,x:20,sx:100,xAnchors:[{beat:0,x:35},{beat:1,x:50},{beat:3,x:95}]};
assert.equal(api.nativeCursor(measure,0),35);assert.equal(api.nativeCursor(measure,1),50);assert.equal(api.nativeCursor(measure,2),72.5);
assert(api.staffHasTiming({exactMeasures:true,measures:[measure]},[{beat:1}]));
assert(!api.staffHasTiming({exactMeasures:true,measures:[measure]},[{beat:2}]));
assert.deepEqual(api.mimeCandidates({isTypeSupported:t=>t==='video/webm;codecs=vp8,opus'}),['video/webm;codecs=vp8,opus']);
console.log('Vídeo/MIDI: 28 combinaciones de vistas/orientación, cursor en columna nativa, tempo y 5 s exactos, ataque/duración/velocity/CC64 y alternativa sin controladores comprobados.');
