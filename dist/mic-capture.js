// Capture mono PCM on the audio clock. Keep at most eight transfers in flight.
class PracticeMicCapture extends AudioWorkletProcessor{
 constructor(){
  super();
  this.frames=Math.max(128,Math.round(sampleRate/60/128)*128);
  this.free=Array.from({length:8},()=>new Float32Array(this.frames));
  this.offset=0;
  this.port.onmessage=({data})=>{
   if(data==='stop')this.stopped=true;
   else if(data?.length===this.frames)this.free.push(data);
  };
 }
 process(inputs){
  if(this.stopped)return false;
  const input=inputs[0]?.[0];
  if(!input)return true;
  for(let i=0;i<input.length;i++){
   const block=this.block||(this.block=this.free.pop());
   if(!block)return true;
   block[this.offset++]=input[i];
   if(this.offset===block.length){
    this.port.postMessage({block,t:(currentFrame+i+1)/sampleRate},[block.buffer]);
    this.block=null;this.offset=0;
   }
  }
  return true;
 }
}
registerProcessor('practica-mic',PracticeMicCapture);
