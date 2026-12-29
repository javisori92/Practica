/* Render the original MIDI stream using the same FluidSynth processor and
   official SF3 as live playback. No musical material is shipped with this worker. */
'use strict';
let Processor,active=false;
self.AudioWorkletGlobalScope=self;
self.AudioWorkletProcessor=class{constructor(){this.port={postMessage:m=>{if(m.type==='error')throw Error(m.message);}};}};
self.registerProcessor=(_name,p)=>Processor=p;
self.currentFrame=0;
self.sampleRate=32000;
self.onmessage=async e=>{
 if(active)return;active=true;
 try{
  const {bank,events,duration,presets,tail=.30}=e.data||{};
  if(!(bank instanceof ArrayBuffer)||!Array.isArray(events)||events.length>300000||!(duration>0)||duration>600||!Number.isFinite(tail)||tail<.30||tail>3)throw Error('MIDI demasiado extenso para preparar en el móvil (máximo 10 minutos).');
  // Same verified synthesizer, not the browser audio-worklet thread.
  importScripts('./sounds/msbasic-engine/fluidsynth-2.4.6.js','./sounds/msbasic-engine/processor.js?v=1.1.209');
  const p=new Processor();await p.init(bank);
  if(!p.ready)throw Error('No se pudo cargar MS Basic.');
  const L=new Float32Array(128),R=new Float32Array(128);
  const block=()=>{L.fill(0);R.fill(0);p.process([],[[L,R]]);self.currentFrame+=128;};
  while(p.warmFrames>0)block();
  for(const s of presets||[])if(!p.presets.has(s.bank+':'+s.program))throw Error('Un programa del MIDI no está disponible en MS Basic.');
  p.message({type:'midiPrepare',token:1});
  if(!p.midiPrepared)throw Error('No se pudieron preparar los canales originales.');
  p.message({type:'midiStart',token:2,start:self.currentFrame/self.sampleRate,events});
  const total=Math.ceil((duration+tail)*self.sampleRate),chunkFrames=128*3000,fade=tail>.30?Math.round(.25*self.sampleRate):0;
  let frames=0,peak=0;
  while(frames<total){
   const length=Math.min(chunkFrames,total-frames),left=new Float32Array(length),right=new Float32Array(length);
   for(let i=0;i<length;i+=128){block();const count=Math.min(128,length-i);for(let n=0;n<count;n++){const scale=fade?Math.min(1,Math.max(0,(total-1-(frames+i+n))/fade)):1,l=L[n]*scale,r=R[n]*scale;if(!Number.isFinite(l)||!Number.isFinite(r))throw Error('El sintetizador devolvió datos de audio no válidos.');peak=Math.max(peak,Math.abs(l),Math.abs(r));left[i+n]=l;right[i+n]=r;}}
   postMessage({type:'chunk',offset:frames,sampleRate:self.sampleRate,total,left,right},[left.buffer,right.buffer]);frames+=length;
  }
  if(p.raw?.index!==events.length)throw Error('No se pudieron interpretar todos los mensajes MIDI.');
  if(events.some(ev=>(ev[1]&240)===144&&ev[3]>0)&&peak<1e-6)throw Error('MS Basic ha devuelto audio silencioso.');
  p.message({type:'midiStop',token:2});p.message({type:'close'});
  postMessage({type:'done',peak,total});
 }catch(error){postMessage({type:'error',message:error?.message||String(error)});}
};
