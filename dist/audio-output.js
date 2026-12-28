/* Playback-only digital volume. No microphone, physical output or export control. */
(function(root){
'use strict';
const LEGACY_KEY='practica.device.audio.v1',KEY='practica.device.audio.v2',DEFAULT=75,MAX=100,TARGET=Math.pow(10,-5/20),CEILING=.94,KNEE=.74;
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
// A single static attenuation chosen before playback. The estimator
// works on decoded-sample peak envelopes and actual scheduled note intervals.
// Muted/unknown microphone input is never part of this signal path.
const LIVE_FACTOR=.85;
// Prefer a conservative crest estimate over worst-case coherent summation
// of many unrelated piano/wind waveforms. The final limiter remains a hard
// sample ceiling even when actual phase alignment exceeds this estimate.
function estimatePerformance(events=[],{reserve=0,allowBoost=false}={}){
 const edges=[];let count=0,last=0;
 for(const e of events||[]){
  if(!Number.isFinite(e.on)||!Number.isFinite(e.end)||e.end<=e.on)continue;
  const segments=Array.isArray(e.segments)&&e.segments.length?e.segments:[{from:0,to:e.end-e.on,peak:e.peak}];
  for(const x of segments){const p=clamp(Number(x.peak)||0,0,8),a=e.on+Math.max(0,Number(x.from)||0),b=Math.min(e.end,e.on+(Number(x.to)||0));
   if(!(p>0)||!(b>a))continue;
   edges.push([a,p,p*p],[b,-p,-p*p]);last=Math.max(last,b);
  }count++;
 }
 edges.sort((a,b)=>a[0]-b[0]);let sum=0,squares=0,peak=0,energy=0,active=0;
 for(let i=0;i<edges.length;){const t=edges[i][0];let j=i;while(j<edges.length&&Math.abs(edges[j][0]-t)<1e-8){sum+=edges[j][1];squares+=edges[j][2];j++;}
  sum=Math.max(0,sum);squares=Math.max(0,squares);const envelope=Math.min(sum,Math.sqrt(squares)*1.45+sum*.10);
  peak=Math.max(peak,envelope);
  const dt=(edges[j]?.[0]??t)-t;if(envelope>1e-5){energy+=dt*envelope*envelope;active+=dt;}i=j;
 }
 // Static envelope estimate, not LUFS. Allow short peaks up to the
 // soft knee while keeping sustained passages at the original target.
 const margin=clamp(Number(reserve)||0,0,4),expected=peak+margin;
 const typical=(active?Math.sqrt(energy/active):0)+margin;
 const factor=expected?clamp(Math.min(KNEE/expected,TARGET/Math.max(typical,1e-6))/baseGain({volume:100}),.001,allowBoost?Math.pow(10,3/20):1):1;
 return Object.freeze({factor,peak:expected,typical,notes:count,duration:last});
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
 function gainFor(bus){return baseGain(active)*(active.automatic?bus.factor:1)/(bus.limited?4:1)}
 function changeGain(ctx,bus,tc=.015){
  try{const t=ctx.currentTime,param=bus.gain.gain;param.cancelScheduledValues(t);if(typeof ctx.startRendering==='function'){param.setValueAtTime(gainFor(bus),t);}else param.setTargetAtTime(gainFor(bus),t,tc)}
  catch{try{bus.gain.gain.value=gainFor(bus)}catch{}}
 }
 function refresh(){
  for(const [ctx,bus] of buses){
   if(ctx.state==='closed'){buses.delete(ctx);continue}
   changeGain(ctx,bus);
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
   // Meter is observation only: no envelope follower, no gain riding.
  }
  if(!buses.size&&timer!==null){unschedule?.(timer);timer=null}
  return count;
 }
 function startMeter(ctx){
  // Offline rendering cannot be driven by wall-clock timers.
  if(timer===null&&schedule&&typeof ctx.startRendering!=='function')timer=schedule(sample,40);
 }
 function meter(){
  let peak=0,rms=0,raw=0,reduction=0,staticGainDb=0,available=false;
  for(const [ctx,bus] of buses){if(ctx.state!=='running'||!bus.post.length)continue;
   available=true;peak=Math.max(peak,bus.peak);rms=Math.max(rms,bus.rms);raw=Math.max(raw,bus.raw*baseGain(active));reduction=Math.max(reduction,active.automatic?-20*Math.log10(bus.factor):0);if(active.automatic)staticGainDb=20*Math.log10(bus.factor)}
  return {available,peak,db:db(peak),rms,rmsDb:db(rms),preDb:db(raw),reducing:active.automatic&&reduction>.15,reduction,staticGainDb,targetDb:-5,ceilingDb:db(CEILING)};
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
   const bus={input,gain,limited:!!limiter,limiter,factor:LIVE_FACTOR,plans:new Map(),plan:null,revision:0,pre:[],post:[],raw:0,rawRms:0,peak:0,rms:0,last:ctx.currentTime};
   try{bus.pre=taps(ctx,input);bus.post=taps(ctx,limiter||gain)}catch{}
   gain.gain.value=gainFor(bus);buses.set(ctx,bus);startMeter(ctx);return input;
  }catch{try{input?.disconnect();gain?.disconnect();limiter?.disconnect()}catch{}return ctx.destination}
 }
 function preparePerformance(ctx,events,{key=null,reserve=0,allowBoost=false}={}){
  if(!ctx)return null;output(ctx);const bus=buses.get(ctx);if(!bus)return null;
  let plan=key!=null?bus.plans.get(key):null;
  if(!plan){plan=estimatePerformance(events,{reserve,allowBoost});if(key!=null){bus.plans.set(key,plan);while(bus.plans.size>8)bus.plans.delete(bus.plans.keys().next().value);}}
  bus.revision++;bus.plan=plan;bus.factor=plan.factor;changeGain(ctx,bus);
  return plan;
 }
 function livePerformance(ctx,delay=0){const bus=buses.get(ctx);if(!bus||bus.plan===null)return;
  const revision=++bus.revision,reset=()=>{if(bus.revision!==revision)return;bus.plan=null;bus.factor=LIVE_FACTOR;changeGain(ctx,bus);};
  if(delay>0&&root.setTimeout)root.setTimeout(reset,delay);else reset();
 }
 function performancePlan(ctx,key){return buses.get(ctx)?.plans.get(key)||null;}
 function preview(value){const next=normalize(value),changed=next.volume!==active.volume||next.automatic!==active.automatic;active=next;if(changed)refresh();applySession();return {...active}}
 function commit(value){
  const next=normalize(value);
  try{if(!storage)return false;storage.setItem(KEY,JSON.stringify(next));}catch{return false}
  saved=next;preview(next);return true;
 }
 function restore(){preview(saved)}
 if(saved.ignoreSilent)applySession();
 return Object.freeze({get:()=>({...saved}),preview,commit,restore,output,meter,sample,beginCapture,applySession,supportsSilent,preparePerformance,livePerformance,performancePlan});
}
let storage;try{storage=root.localStorage}catch{}
const device=create({storage,navigator:root.navigator});
root.PracticaOutput=Object.freeze({...device,create,normalize,migrate,limiterCurve,estimatePerformance,LIVE_FACTOR,DEFAULT,MAX,KEY,LEGACY_KEY,TARGET,CEILING});
})(typeof window==='object'?window:globalThis);
