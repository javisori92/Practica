/* Playback-only digital volume. No microphone, physical output or export control. */
(function(root){
'use strict';
const LEGACY_KEY='practica.device.audio.v1',KEY='practica.device.audio.v2',DEFAULT=75,MAX=100,TARGET=Math.pow(10,-5/20),CEILING=.999,KNEE=.80;
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const normalize=v=>{
 const n=typeof v?.volume==='number'&&Number.isFinite(v.volume)?Math.round(v.volume):DEFAULT;
 return {volume:clamp(n,0,MAX),automatic:v?.automatic!==false,ignoreSilent:v?.ignoreSilent===true};
};
function migrate(v){return normalize({...v,volume:typeof v?.volume==='number'&&Number.isFinite(v.volume)?v.volume/2:DEFAULT})}
const baseGain=v=>2*v.volume/MAX; // preserves previous acoustic level on migration
// No look-ahead: headroom is a hard sample-peak bound on all channels.
function limiterCurve(){
 const curve=new Float32Array(8193);
 for(let i=0;i<curve.length;i++){
  const x=4*(2*i/(curve.length-1)-1),a=Math.abs(x);
  curve[i]=Math.sign(x)*(a<=KNEE?a:KNEE+(CEILING-KNEE)*Math.tanh((a-KNEE)/(CEILING-KNEE)));
 }
 return curve;
}
// Only attenuate against a fixed user reference. Hold the reduction after
// loud peaks and recover slowly on audible material, never on silence.
function stepControl(previous,peak,base,dt,automatic=true,audibleRms=peak){
 const factor=clamp(Number(previous?.factor)||1,.001,1),hold=Math.max(0,Number(previous?.hold)||0);
 if(!automatic)return {factor:1,hold:0};
 if(!(peak>=.004)||!(base>0))return {factor,hold};
 dt=clamp(Number(dt)||0,.005,.25);
 const goal=clamp(TARGET/(peak*base),.001,1);
 if(goal<factor-.002)return {factor:goal+(factor-goal)*Math.exp(-dt/.045),hold:1.2};
 // Do not recover gain for an isolated transient or near-silent frame.
 if(!(audibleRms>=.001))return {factor,hold};
 if(hold>0)return {factor,hold:Math.max(0,hold-dt)};
 return {factor:Math.min(goal,factor+(1-factor)*(1-Math.exp(-dt/5))),hold:0};
}
const db=peak=>peak>0?20*Math.log10(peak):null;
function create({storage,navigator:nav,schedule=root.setInterval?.bind(root),unschedule=root.clearInterval?.bind(root)}={}){
 let saved=normalize(null);
 try{
  const fresh=storage?.getItem(KEY),legacy=fresh?null:storage?.getItem(LEGACY_KEY);
  if(fresh)saved=normalize(JSON.parse(fresh));
  else if(legacy){saved=migrate(JSON.parse(legacy));try{storage.setItem(KEY,JSON.stringify(saved))}catch{}}
 }catch{}
 let active={...saved},captureCount=0,timer=null;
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
 function gainFor(bus){return baseGain(active)*(active.automatic?bus.control.factor:1)/(bus.limited?4:1)}
 function changeGain(ctx,bus,tc=.015){
  try{const t=ctx.currentTime,param=bus.gain.gain;param.cancelScheduledValues(t);param.setTargetAtTime(gainFor(bus),t,tc)}
  catch{try{bus.gain.gain.value=gainFor(bus)}catch{}}
 }
 function refresh(){
  for(const [ctx,bus] of buses){
   if(ctx.state==='closed'){buses.delete(ctx);continue}
   bus.control={factor:1,hold:0};changeGain(ctx,bus);
  }
 }
 function taps(ctx,source){
  if(typeof ctx.createAnalyser!=='function')return [];
  // Measure each output channel independently; a stereo mono-sum can hide
  // peaks in opposite phase. The tap is not part of the audible chain.
  const split=typeof ctx.createChannelSplitter==='function'?ctx.createChannelSplitter(2):null;
  if(split)source.connect(split);
  const items=[];
  for(let i=0;i<(split?2:1);i++){
   const analyser=ctx.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=0;
   if(split)split.connect(analyser,i);else source.connect(analyser);
   items.push({analyser,data:new Float32Array(analyser.fftSize)});
  }
  return items;
 }
 function levelsOf(tap){
  let peak=0,rms=0;
  for(const {analyser,data} of tap){
   if(typeof analyser.getFloatTimeDomainData!=='function')continue;
   analyser.getFloatTimeDomainData(data);
   let squared=0,n=0;
   for(const v of data)if(Number.isFinite(v)){peak=Math.max(peak,Math.abs(v));squared+=v*v;n++}
   if(n)rms=Math.max(rms,Math.sqrt(squared/n));
  }
  return {peak,rms};
 }
 function sample(){
  let count=0;
  for(const [ctx,bus] of buses){
   if(ctx.state==='closed'){buses.delete(ctx);continue}
   if(ctx.state!=='running'){bus.raw=bus.peak=bus.rms=bus.rawRms=0;continue}
   if(!bus.pre.length)continue;
   count++;
   const t=ctx.currentTime,dt=t-bus.last;
   if(dt<=0)continue;bus.last=t;
   const pre=levelsOf(bus.pre),post=levelsOf(bus.post);bus.raw=pre.peak;bus.rawRms=pre.rms;bus.peak=post.peak;bus.rms=post.rms;
   const before=bus.control.factor,base=baseGain(active);
   bus.control=stepControl(bus.control,bus.raw,base,dt,active.automatic,bus.rawRms);
   if(Math.abs(before-bus.control.factor)>.0005)changeGain(ctx,bus);
  }
  if(!buses.size&&timer!==null){unschedule?.(timer);timer=null}
  return count;
 }
 function startMeter(ctx){
  // Offline rendering cannot be driven by wall-clock timers.
  if(timer===null&&schedule&&typeof ctx.startRendering!=='function')timer=schedule(sample,40);
 }
 function meter(){
  let peak=0,rms=0,raw=0,reduction=0,available=false;
  for(const [ctx,bus] of buses){if(ctx.state!=='running'||!bus.post.length)continue;
   available=true;peak=Math.max(peak,bus.peak);rms=Math.max(rms,bus.rms);raw=Math.max(raw,bus.raw*baseGain(active));reduction=Math.max(reduction,-20*Math.log10(bus.control.factor))}
  return {available,peak,db:db(peak),rms,rmsDb:db(rms),preDb:db(raw),reducing:active.automatic&&reduction>.15,reduction,targetDb:-5,ceilingDb:0};
 }
 function output(ctx){
  if(!ctx)return null;
  if(buses.has(ctx))return buses.get(ctx).input;
  let input,gain,limiter;
  try{
   input=ctx.createGain();gain=ctx.createGain();input.connect(gain);
   if(typeof ctx.createWaveShaper==='function'){
    limiter=ctx.createWaveShaper();limiter.curve=limiterCurve();limiter.oversample='none';
    gain.connect(limiter);limiter.connect(ctx.destination);
   }else gain.connect(ctx.destination);
   const bus={input,gain,limited:!!limiter,limiter,control:{factor:1,hold:0},pre:[],post:[],raw:0,rawRms:0,peak:0,rms:0,last:ctx.currentTime};
   try{bus.pre=taps(ctx,input);bus.post=taps(ctx,limiter||gain)}catch{}
   gain.gain.value=gainFor(bus);buses.set(ctx,bus);startMeter(ctx);return input;
  }catch{try{input?.disconnect();gain?.disconnect();limiter?.disconnect()}catch{}return ctx.destination}
 }
 function preview(value){const next=normalize(value),changed=next.volume!==active.volume||next.automatic!==active.automatic;active=next;if(changed)refresh();applySession();return {...active}}
 function commit(value){
  const next=normalize(value);
  try{if(!storage)return false;storage.setItem(KEY,JSON.stringify(next));}catch{return false}
  saved=next;preview(next);return true;
 }
 function restore(){preview(saved)}
 if(saved.ignoreSilent)applySession();
 return Object.freeze({get:()=>({...saved}),preview,commit,restore,output,meter,sample,beginCapture,applySession,supportsSilent});
}
let storage;try{storage=root.localStorage}catch{}
const device=create({storage,navigator:root.navigator});
root.PracticaOutput=Object.freeze({...device,create,normalize,migrate,limiterCurve,stepControl,DEFAULT,MAX,KEY,LEGACY_KEY,TARGET,CEILING});
})(typeof window==='object'?window:globalThis);
