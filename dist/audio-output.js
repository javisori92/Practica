/* Device-wide playback volume. No changes to microphone, scoring or export audio. */
(function(root){
'use strict';
const KEY='practica.device.audio.v1',DEFAULT=150,MAX=200;
const normalize=v=>{
 const n=typeof v?.volume==='number'&&Number.isFinite(v.volume)?Math.round(v.volume):DEFAULT;
 return {volume:Math.min(MAX,Math.max(0,n)),ignoreSilent:v?.ignoreSilent===true};
};
// A continuous soft ceiling: unchanged below 0.8 full scale, gently curves
// towards 0.90 above it, leaving about 1 dB of digital headroom. Unlike a look-ahead compressor, this does not put
// a delayed buffer between the metronome and the performance clock.
function limiterCurve(){
 const curve=new Float32Array(8193);
 for(let i=0;i<curve.length;i++){
  const x=4*(2*i/(curve.length-1)-1),a=Math.abs(x);
  curve[i]=Math.sign(x)*(a<=.8?a:.8+.10*Math.tanh((a-.8)/.10));
 }
 return curve;
}
function create({storage,navigator:nav}={}){
 let saved=normalize(null);
 try{saved=normalize(JSON.parse(storage?.getItem(KEY)||'null'))}catch{}
 let active={...saved},captureCount=0;
 const buses=new Map();
 function audioSession(){try{return nav?.audioSession||null}catch{return null}}
 function supportsSilent(){return !!audioSession()}
 function applySession(){
  const session=audioSession();if(!session)return false;
  try{
   const type=active.ignoreSilent?(captureCount?'play-and-record':'playback'):'auto';
   if(session.type!==type)session.type=type;
   return session.type===type;
  }catch{return false}
 }
 function beginCapture(){
  captureCount++;applySession();let released=false;
  return ()=>{if(released)return;released=true;captureCount=Math.max(0,captureCount-1);applySession()};
 }
 function gainFor(bus){return active.volume/100/(bus.limited?4:1)}
 function refresh(){
  for(const [ctx,bus] of buses){
   if(ctx.state==='closed'){buses.delete(ctx);continue}
   try{const t=ctx.currentTime,param=bus.gain.gain;param.cancelScheduledValues(t);param.setTargetAtTime(gainFor(bus),t,.012)}
   catch{try{bus.gain.gain.value=gainFor(bus)}catch{}}
  }
 }
 function output(ctx){
  if(!ctx)return null;
  if(buses.has(ctx))return buses.get(ctx).gain;
  let gain,limiter;
  try{
   gain=ctx.createGain();
   if(typeof ctx.createWaveShaper==='function'){
    limiter=ctx.createWaveShaper();limiter.curve=limiterCurve();limiter.oversample='none';
    gain.connect(limiter);limiter.connect(ctx.destination);
   }else gain.connect(ctx.destination);
   const bus={gain,limited:!!limiter,limiter};gain.gain.value=gainFor(bus);buses.set(ctx,bus);return gain;
  }catch{try{gain?.disconnect();limiter?.disconnect()}catch{}return ctx.destination}
 }
 function preview(value){active=normalize(value);refresh();applySession();return {...active}}
 function commit(value){
  const next=normalize(value);
  try{if(!storage)return false;storage.setItem(KEY,JSON.stringify(next));}catch{return false}
  saved=next;preview(next);return true;
 }
 function restore(){preview(saved)}
 if(saved.ignoreSilent)applySession();
 return Object.freeze({get:()=>({...saved}),preview,commit,restore,output,beginCapture,applySession,supportsSilent});
}
let storage;try{storage=root.localStorage}catch{}
const device=create({storage,navigator:root.navigator});
root.PracticaOutput=Object.freeze({...device,create,normalize,limiterCurve,DEFAULT,MAX,KEY});
})(typeof window==='object'?window:globalThis);
