/* True SF3 synthesis using FluidSynth C API, scheduled in AudioContext frames.
   No samples of any musical work, no oscillator replacement. */
const scope=typeof AudioWorkletGlobalScope!=="undefined"?AudioWorkletGlobalScope:globalThis,M=scope.wasmModule,CHANNELS=128,RESERVED=32,MIDI_BASE=160,MIDI_COUNT=16,MAX_QUEUE=4096,MAX_RELEASING_SECONDS=1.5;
class PracticaFluidProcessor extends AudioWorkletProcessor{
 constructor(){super();this.ready=false;this.events=[];this.voices=new Map();this.channels=new Array(CHANNELS).fill(null);this.stopped=new Set();this.presets=new Set();this.port.onmessage=e=>this.message(e.data);this.stamp=0;this.raw=null;}
 async init(data){
  if(this.initializing)return;this.initializing=true;
  try{
   if(!M)throw Error('FluidSynth no disponible');
   if(!M.calledRun)await new Promise(resolve=>scope.addOnPostRun(resolve));
   const int=M.cwrap('fluid_settings_setint','number',['number','string','number']),num=M.cwrap('fluid_settings_setnum','number',['number','string','number']);
   this.settings=M._new_fluid_settings();
   int(this.settings,'synth.midi-channels',CHANNELS+RESERVED+MIDI_COUNT);int(this.settings,'synth.polyphony',256);int(this.settings,'synth.dynamic-sample-loading',1);num(this.settings,'synth.sample-rate',sampleRate);num(this.settings,'synth.gain',0.65);int(this.settings,'synth.reverb.active',1);int(this.settings,'synth.chorus.active',1);
   this.synth=M._new_fluid_synth(this.settings);
   if(!this.synth)throw Error('No se pudo iniciar FluidSynth');
   // Lazy decoding needs access to the file for the lifetime of the synth.
   this.file='/practica-ms-basic.sf3';
   M.FS.writeFile(this.file,new Uint8Array(data),{canOwn:true});
   this.font=M.cwrap('fluid_synth_sfload','number',['number','string','number'])(this.synth,this.file,1);
   if(this.font<0)throw Error('MS Basic no se pudo abrir');
   const font=M._fluid_synth_get_sfont_by_id(this.synth,this.font);
   if(!font)throw Error('No se pudo verificar el banco');
   for(const bank of [0,128])for(let program=0;program<128;program++)if(M._fluid_sfont_get_preset(font,bank,program))this.presets.add(bank+':'+program);
   // Read all actual bank/preset pairs from the SF3 metadata (supplied by main).
   for(const key of this.requestedPresets||[]){const [bank,program]=key.split(':').map(Number);if(M._fluid_sfont_get_preset(font,bank,program))this.presets.add(key);}
   if(!this.presets.has('0:0')||!this.presets.has('128:0'))throw Error('MS Basic incompleto');
   this.left=M._malloc(128*4);this.right=M._malloc(128*4);
   // Warm the actual synth path before signalling play-ready. An isolated
   // reference tone is rendered only into the silent preparation connection.
   M._fluid_synth_program_select(this.synth,0,this.font,0,0);M._fluid_synth_cc(this.synth,0,7,100);M._fluid_synth_noteon(this.synth,0,60,64);
   this.ready=true;this.warmFrames=Math.ceil(sampleRate*.24/128);this.peak=0;
  }catch(e){this.port.postMessage({type:'error',message:String(e.message||e)});}
 }
 message(x){
  if(!x||typeof x.type!=='string')return;
  if(x.type==='init'){this.requestedPresets=x.presets;this.init(x.bytes);return;}
  if(x.type==='close'){if(this.closed)return;this.closed=true;this.events=[];this.ready=false;try{M._delete_fluid_synth(this.synth);M._delete_fluid_settings(this.settings);M._free(this.left);M._free(this.right)}catch{}if(this.file)try{M.FS.unlink(this.file)}catch{}return;}
  if(!this.ready)return;
  if(x.type==='midiPrepare'){
   try{this.stopMidi();this.resetMidi();this.midiPrepared=true;this.port.postMessage({type:'midiPrepared',token:x.token});}
   catch(e){this.port.postMessage({type:'midiPrepareFailed',token:x.token});}return;
  }
  if(x.type==='midiStart'){
   if(!this.midiPrepared){this.stopMidi();this.resetMidi();}this.midiPrepared=false;
   if(!Array.isArray(x.events)||x.events.length>300000||!Number.isFinite(x.start))return;
   const frames=x.events.map(e=>({frame:Math.max(currentFrame,Math.round((x.start+e[0])*sampleRate)),status:e[1],a:e[2],b:e[3]}));
   this.raw={token:x.token,events:frames,index:0,banks:Array.from({length:16},()=>[0,0])};return;
  }
  if(x.type==='midiStop'){if(this.raw?.token===x.token)this.stopMidi();return;}
  if(x.type==='prime'){
   try{
    // Keep the score's instruments resident on silent channels during playback.
    let index=0;
    for(const {bank,program} of x.presets.slice(0,RESERVED)){
     const channel=CHANNELS+index++;
     if(M._fluid_synth_program_select(this.synth,channel,this.font,bank,program)!==0)throw Error('Programa no disponible.');
    }
    this.port.postMessage({type:'primed',token:x.token});
   }catch(error){this.port.postMessage({type:'primeFailed',token:x.token});}
   return;
  }
  if(x.type==='play'&&this.events.length<MAX_QUEUE){const on=Math.max(currentFrame,Math.round(x.time*sampleRate));this.events.push({...x,frame:on,order:++this.stamp});if(!x.hold)this.events.push({type:'off',id:x.id,frame:on+Math.max(1,Math.round(x.duration*sampleRate)),order:++this.stamp});for(const v of x.gainCurve||[]){if(this.events.length>=MAX_QUEUE-CHANNELS*2)break;this.events.push({type:'gain',id:x.id,gain:v.gain,frame:on+Math.max(1,Math.round(v.at*sampleRate)),order:++this.stamp});}}
  else if(x.type==='stop'||x.type==='release'){const frame=Math.max(currentFrame,Math.round(x.time*sampleRate));
   const pending=this.events.find(e=>e.id===x.id&&e.type==='play');
   this.events=this.events.filter(e=>e.id!==x.id||e.frame<frame);
   if(pending&&pending.frame<frame){this.events.push({type:x.type==='release'?'off':'stop',id:x.id,frame,order:++this.stamp});}
   const v=this.voices.get(x.id)||this.channels.find(v=>v?.id===x.id);if(v)this.events.push({type:x.type==='release'?'off':'stop',id:x.id,frame:Math.max(currentFrame,Math.round(x.time*sampleRate)),order:++this.stamp});}
  this.pendingSort=true;
 }
 stopMidi(){
  this.raw=null;this.midiPrepared=false;
  for(let i=0;i<MIDI_COUNT;i++)M._fluid_synth_all_sounds_off(this.synth,MIDI_BASE+i);
 }
 resetMidi(){
  for(let i=0;i<MIDI_COUNT;i++){const ch=MIDI_BASE+i;
   M._fluid_synth_cc(this.synth,ch,121,0);
   M._fluid_synth_cc(this.synth,ch,0,0);M._fluid_synth_cc(this.synth,ch,32,0);
   M._fluid_synth_cc(this.synth,ch,7,100);M._fluid_synth_cc(this.synth,ch,10,64);M._fluid_synth_cc(this.synth,ch,11,127);
   for(const cc of [1,64,65,66,67,93])M._fluid_synth_cc(this.synth,ch,cc,0);
   M._fluid_synth_cc(this.synth,ch,91,40);for(const cc of [71,72,73,74])M._fluid_synth_cc(this.synth,ch,cc,64);
   M._fluid_synth_pitch_bend(this.synth,ch,8192);M._fluid_synth_pitch_wheel_sens(this.synth,ch,2);M._fluid_synth_channel_pressure(this.synth,ch,0);
   M._fluid_synth_set_channel_type(this.synth,ch,i===9?1:0);M._fluid_synth_program_select(this.synth,ch,this.font,i===9?128:0,0);
  }
 }
 midi(e){
  const c=e.status&15,ch=MIDI_BASE+c,ty=e.status&240,a=e.a,b=e.b,s=this.synth,bank=this.raw.banks[c];
  switch(ty){
   case 128:M._fluid_synth_noteoff(s,ch,a);break;
   case 144:if(b)M._fluid_synth_noteon(s,ch,a,b);else M._fluid_synth_noteoff(s,ch,a);break;
   case 160:M._fluid_synth_key_pressure(s,ch,a,b);break;
   case 176:if(a===0)bank[0]=b;if(a===32)bank[1]=b;M._fluid_synth_cc(s,ch,a,b);break;
   case 192:if(M._fluid_synth_program_select(s,ch,this.font,c===9?128:bank[0]*128+bank[1],a)!==0)throw Error('Banco o programa MIDI no disponible.');break;
   case 208:M._fluid_synth_channel_pressure(s,ch,a);break;
   case 224:M._fluid_synth_pitch_bend(s,ch,a+(b<<7));break;
  }
 }
 dispose(v,hard=false){if(!v)return;const fn=hard?M._fluid_synth_all_sounds_off:M._fluid_synth_noteoff;hard?fn(this.synth,v.channel):fn(this.synth,v.channel,v.note);this.voices.delete(v.id);if(hard)this.channels[v.channel]=null;else{v.release=currentFrame+Math.round(MAX_RELEASING_SECONDS*sampleRate);this.channels[v.channel]=v;}}
 execute(e){
  if(e.type==='gain'){const v=this.voices.get(e.id);if(v)M._fluid_synth_cc(this.synth,v.channel,7,Math.max(0,Math.min(127,Math.round(100*Math.sqrt(e.gain)))));return;}
  if(e.type==='stop'||e.type==='off'){this.dispose(this.voices.get(e.id)||(e.type==='stop'?this.channels.find(v=>v?.id===e.id):null),e.type==='stop');return;}
  if(!this.presets.has(e.bank+':'+e.program))return;
  let channel=this.channels.findIndex(v=>!v||v.release&&v.release<=currentFrame);
  if(channel<0){let age=Infinity;for(let i=0;i<CHANNELS;i++){const v=this.channels[i];if(v.release&&v.release<age){channel=i;age=v.release;}}}
  if(channel<0){let age=Infinity;for(let i=0;i<CHANNELS;i++){const v=this.channels[i];if(v.started<age){channel=i;age=v.started;}}}
  const prior=this.channels[channel];if(prior)this.dispose(prior,true);
  try{M._fluid_synth_set_channel_type(this.synth,channel,e.bank===128?1:0);}catch{}
  if(M._fluid_synth_program_select(this.synth,channel,this.font,e.bank,e.program)!==0)return;
  M._fluid_synth_cc(this.synth,channel,7,Math.max(1,Math.min(127,Math.round(100*Math.sqrt(e.gain)))));M._fluid_synth_cc(this.synth,channel,10,64);M._fluid_synth_cc(this.synth,channel,11,127);M._fluid_synth_pitch_bend(this.synth,channel,Math.max(0,Math.min(16383,Math.round(8192+(e.cents||0)*8192/200))));
  if(M._fluid_synth_noteon(this.synth,channel,e.note,e.velocity)!==0)return;
  const v={id:e.id,channel,note:e.note,started:e.frame};this.channels[channel]=v;this.voices.set(e.id,v);
 }
 render(left,right,from,count){if(count<=0)return;M._fluid_synth_write_float(this.synth,count,this.left,0,1,this.right,0,1);const heap=M.HEAPF32;left.set(heap.subarray(this.left/4,this.left/4+count),from);right.set(heap.subarray(this.right/4,this.right/4+count),from);}
 process(_input,outputs){const [left,right]=outputs[0]||[];if(!this.ready||!left||!right)return true;
  // Sort a chord or batch once per audio quantum, preserving message order.
  if(this.pendingSort){this.events.sort((a,b)=>a.frame-b.frame||a.order-b.order);this.pendingSort=false;}
  let pos=0;try{const end=currentFrame+left.length;while(true){const live=this.events[0],raw=this.raw?.events[this.raw.index],isRaw=!!raw&&(!live||raw.frame<=live.frame),e=isRaw?raw:live;if(!e||e.frame>=end)break;const next=Math.max(pos,e.frame-currentFrame);this.render(left,right,pos,next-pos);pos=next;if(isRaw){this.raw.index++;this.midi(e);}else{this.events.shift();this.execute(e);}}this.render(left,right,pos,left.length-pos);if(this.warmFrames>0){
   // Test the real output before declaring readiness. Never route the probe to the speakers.
   for(let i=0;i<left.length;i++)this.peak=Math.max(this.peak,Math.abs(left[i]),Math.abs(right[i]));
   left.fill(0);right.fill(0);
   if(!--this.warmFrames){
    M._fluid_synth_all_sounds_off(this.synth,0);
    // Let the muted probe channel settle before reusing its controllers.
    this.channels[0]={id:-1,release:currentFrame+sampleRate};
    if(!(this.peak>.0001))throw Error('MS Basic no produce señal de audio.');
    this.port.postMessage({type:'ready',presets:[...this.presets],peak:this.peak});
   }
  }}catch(e){this.ready=false;this.port.postMessage({type:'error',message:String(e.message||e)});}return true;
 }
}
registerProcessor('practica-fluid',PracticaFluidProcessor);
