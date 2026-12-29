'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync('dist/index.html','utf8');
const selector=h.slice(h.indexOf("const enginePreference='practica.audio.engine.v1'"),h.indexOf("function setEngineMode",h.indexOf("const enginePreference='practica.audio.engine.v1'")));
function route(nav){
 const box={navigator:nav,compatibleContexts:new WeakSet(),localStorage:{getItem:()=> 'complete'}};
 vm.runInNewContext(selector+";globalThis.mode=engineFor(null);globalThis.apple=appleTouch();",box);return [box.mode,box.apple];
}
assert.deepEqual(route({userAgent:'Mozilla iPhone',platform:'iPhone',maxTouchPoints:5}),['compatible',true]);
assert.deepEqual(route({userAgent:'Mozilla iPad',platform:'MacIntel',maxTouchPoints:5}),['complete',true]);
assert.deepEqual(route({userAgent:'Mozilla Macintosh',platform:'MacIntel',maxTouchPoints:0}),['complete',false]);
require('../dist/audio-output.js');const O=global.PracticaOutput;
const node=()=>({connect(){},disconnect(){},gain:{value:0,cancelScheduledValues(){},setTargetAtTime(v){this.value=v}},threshold:{value:0},knee:{value:0},ratio:{value:0},attack:{value:0},release:{value:0}});
let compressors=0,shapers=0;
const ctx={state:'running',currentTime:0,destination:node(),createGain:node,createDynamicsCompressor(){compressors++;return node()},createWaveShaper(){shapers++;return node()}};
const output=O.create({navigator:{userAgent:'Mozilla iPhone'},schedule:null,unschedule:null});
assert(output.output(ctx));assert.equal(compressors,1);assert.equal(shapers,0);
const desktop=O.create({navigator:{userAgent:'Mozilla Macintosh'},schedule:null,unschedule:null});
assert(desktop.output({...ctx}));assert.equal(shapers,2);
assert(h.includes('PracticaMSBasic.prepareOfflineMidi(a,c.nativeMidi,c.duration'));
assert(h.includes('c.nativeFallback=true'));
const sw=fs.readFileSync('dist/sw.js','utf8');assert(sw.includes("'midi-offline-worker.js'"));
console.log('PASS iPhone live compatibility, iPad/desktop preference retained, mobile output graph and original MIDI offline fallback');
