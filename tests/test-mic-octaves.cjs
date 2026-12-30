const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const ctx={};
vm.runInNewContext([...fs.readFileSync('dist/index.html','utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)].find(x=>x[1].includes('function detectPitch(samples'))[1],ctx);
for(const rate of [44100,48000,96000])for(const midi of [26,60,96,108])for(let phase=0;phase<16;phase++){
 const a=Float32Array.from({length:rate>=85000?16384:8192},(_,i)=>{
  const x=2*Math.PI*440*2**((midi-69)/12)*i/rate+phase*Math.PI/8;
  return .15*(.2*Math.sin(x)+Math.sin(2*x)+.35*Math.sin(3*x));
 });
 const r=ctx.PulsoAudio.detectRegisterPitch(a,rate);
 assert.equal(r.midi,midi,[rate,midi,phase].join('/'));
}
