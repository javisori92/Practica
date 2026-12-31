const fs=require('node:fs'),vm=require('node:vm');
const assert=require('node:assert/strict');
process.chdir(require('node:path').resolve(__dirname,'../dist'));
const api=require(process.cwd()+'/piano-accompaniment.js');
let m={PracticaAccompaniment:api,clearTimeout(){},setTimeout(){return 0;},console};
vm.runInNewContext(fs.readFileSync('msbasic-engine.js','utf8').replace('root.PracticaMSBasic=Object.freeze({','root.PracticaMSBasic=Object.freeze({states,'),m);
let proc;
vm.runInNewContext(fs.readFileSync('sounds/msbasic-engine/processor.js','utf8'),{sampleRate:48000,currentFrame:0,AudioWorkletProcessor:class{constructor(){this.port={}}},registerProcessor:(name,C)=>{proc=C}});
const c={currentTime:0,destination:{}},msgs=[];
m.PracticaMSBasic.states.set(c,{ready:true,node:{port:{postMessage:x=>msgs.push(x)}},presets:new Set(['0:0'])});

for(const count of [16,64,128]){
 const p=new proc();p.ready=true;msgs.length=0;
 for(let i=0;i<count;i++)m.PracticaMSBasic.play(c,{note:i,time:.2,velocity:85,duration:12,mixEnvelope:[{at:0,gain:.81}]});
 for(const x of msgs){assert.equal(x.gainCurve.length,0);p.message(x)}
 assert.equal(p.events.filter(e=>e.type==='play').length,count);
 assert.equal(p.events.filter(e=>e.type==='off').length,count);
}
msgs.length=0;
const p=new proc();p.ready=true;
for(let i=0;i<64;i++)m.PracticaMSBasic.play(c,{note:i,time:.2,velocity:85,duration:15,mixEnvelope:[{at:0,gain:0},{at:14,gain:1}]});
for(const x of msgs){
 assert.ok(x.gainCurve.length<=101);
 assert.equal(Math.round(100*Math.sqrt(x.gainCurve.at(-1).gain)),100);
 p.message(x);
}
assert.equal(p.events.filter(e=>e.type==='play').length,64);
assert.equal(p.events.filter(e=>e.type==='off').length,64);
assert.ok(p.events.length<=4096);
