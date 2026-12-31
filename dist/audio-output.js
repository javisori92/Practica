/* Playback-only digital volume. No microphone, physical output or export control. */
(function(root){
'use strict';
const LEGACY_KEY='practica.device.audio.v1',KEY='practica.device.audio.v2',ANALYSIS_KEY='practica.audio.analysis.v1',DEFAULT=75,MAX=100,TARGET=Math.pow(10,-16/20),TRUE_PEAK=Math.pow(10,-1/20),CEILING=Math.pow(10,-1.5/20),KNEE=.60,EMERGENCY=.62,PCM_CEILING=TRUE_PEAK*Math.pow(10,-.1/20),MAX_BOOST=Math.pow(10,12/20);
const TARGETS=Object.freeze({soft:-18,balanced:-16,high:-14}),targetFor=intensity=>TARGETS[intensity]??TARGETS.balanced;
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
function profileDefaults(profile,nav=root.navigator){
 const compact=nav?.deviceMemory<=2||nav?.hardwareConcurrency<=2||nav?.connection?.saveData===true;
 if(profile==='concert')return compact?{phraseAmount:1.15,resonanceAmount:1,rubatoAmount:1.1}:
  {phraseAmount:1.3,resonanceAmount:1.4,rubatoAmount:1.2};
 return {phraseAmount:1,resonanceAmount:1,rubatoAmount:1};
}
const normalize=v=>{
 const profile=v?.expressive===false||v?.expressionProfile==='faithful'?'faithful':v?.expressionProfile==='concert'?'concert':'natural';
 const defaults=profileDefaults(profile);
 const amount=k=>Number.isFinite(v?.[k])?clamp(v[k],0,1.5):defaults[k];
 const n=typeof v?.volume==='number'&&Number.isFinite(v.volume)?Math.round(v.volume):DEFAULT;
 return {volume:clamp(n,0,MAX),automatic:v?.automatic!==false,ignoreSilent:v?.ignoreSilent===true,intensity:Object.prototype.hasOwnProperty.call(TARGETS,v?.intensity)?v.intensity:'balanced',rememberAnalysis:v?.rememberAnalysis!==false,expressive:profile!=='faithful',
  expressionProfile:profile,lastExpression:profile==='concert'||profile==='faithful'&&(v?.lastExpression==='concert'||v?.expressionProfile==='concert')?'concert':'natural',
  phraseAmount:amount('phraseAmount'),resonanceAmount:amount('resonanceAmount'),rubatoAmount:amount('rubatoAmount'),
  pedalMode:['automatic','written','off'].includes(v?.pedalMode)?v.pedalMode:'automatic'};
};
function migrate(v){return normalize({...v,volume:typeof v?.volume==='number'&&Number.isFinite(v.volume)?v.volume/2:DEFAULT})}
const baseGain=v=>2*v.volume/MAX; // preserves previous acoustic level on migration
// No look-ahead: oversampled soft ceiling with a further 1 dB safety
// margin. The live meter is a sample-peak meter, not a dBTP meter.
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
function estimateMetrics(events=[],reserve=0){
 const edges=[];let count=0,last=0;
 for(const e of events||[]){
  if(!Number.isFinite(e.on)||!Number.isFinite(e.end)||e.end<=e.on)continue;
  const segments=Array.isArray(e.segments)&&e.segments.length?e.segments:[{from:0,to:e.end-e.on,peak:e.peak,rms:e.rms}];
  for(const x of segments){const p=clamp(Number(x.peak)||0,0,8),r=clamp(Number.isFinite(x.rms)?x.rms:p*.42,0,p),a=e.on+Math.max(0,Number(x.from)||0),b=Math.min(e.end,e.on+(Number(x.to)||0));
   if(!(p>0)||!(b>a))continue;
   edges.push([a,p,p*p,r*r],[b,-p,-p*p,-r*r]);last=Math.max(last,b);
  }count++;
 }
 edges.sort((a,b)=>a[0]-b[0]);let sum=0,squares=0,peak=0,power=0,energy=0,active=0;
 for(let i=0;i<edges.length;){const t=edges[i][0];let j=i;while(j<edges.length&&Math.abs(edges[j][0]-t)<1e-8){sum+=edges[j][1];squares+=edges[j][2];power+=edges[j][3];j++;}
  sum=Math.max(0,sum);squares=Math.max(0,squares);power=Math.max(0,power);const envelope=Math.min(sum,Math.sqrt(squares)*1.45+sum*.10);
  peak=Math.max(peak,envelope);
  const dt=(edges[j]?.[0]??t)-t;if(envelope>1e-5){energy+=dt*power;active+=dt;}i=j;
 }
 const margin=clamp(Number(reserve)||0,0,4);
 return {peak:peak+margin,typical:Math.sqrt((active?energy/active:0)+(margin*.42)**2),notes:count,duration:last};
}
function planEstimate(metrics,{allowBoost=false,intensity='balanced'}={}){
 const {peak,typical,notes}=metrics,target=Math.pow(10,targetFor(intensity)/20);
 // The measured RMS of samples, without K weighting or phase summation, is
 // only an estimate. Use a single static gain and reserve live key/click headroom.
 const factor=notes&&peak?clamp(Math.min(KNEE/Math.max(peak,1e-6)/baseGain({volume:MAX}),target/Math.max(typical,1e-6)/baseGain({volume:DEFAULT})),.001,allowBoost?MAX_BOOST:1):1;
 return Object.freeze({...metrics,factor,allowBoost,method:'estimated',targetLufs:targetFor(intensity)});
}
function estimatePerformance(events=[],{reserve=0,allowBoost=false,intensity='balanced'}={}){return planEstimate(estimateMetrics(events,reserve),{allowBoost,intensity});}
// Filter constants follow the two cascaded BS.1770 K-weighting biquads.
// Derive coefficients at the actual sample rate (simple player uses 16/24 kHz).
function kWeight(rate){
 const K=Math.tan(Math.PI*1681.974450955533/rate),Q=.7071752369554196,Vh=10**(3.999843853973347/20),Vb=Vh**.4996667741545416,D=1+K/Q+K*K;
 const shelf=[(Vh+Vb*K/Q+K*K)/D,2*(K*K-Vh)/D,(Vh-Vb*K/Q+K*K)/D,2*(K*K-1)/D,(1-K/Q+K*K)/D];
 const k=Math.tan(Math.PI*38.13547087602444/rate),q=.5003270373238773,d=1+k/q+k*k;
 return [shelf,[1,-2,1,2*(k*k-1)/d,(1-k/q+k*k)/d]];
}
// Four-times band-limited interpolation with a symmetric windowed-sinc
// FIR. This estimates intersample peaks (not a certified hardware dBTP meter).
const peakPhases=[.25,.5,.75].map(phase=>{const taps=[];for(let j=-5;j<=6;j++){const x=j-phase,w=.42+.5*Math.cos(Math.PI*x/6)+.08*Math.cos(2*Math.PI*x/6);taps.push(Math.abs(x)<6?Math.sin(Math.PI*x)/(Math.PI*x)*w:0);}const gain=taps.reduce((a,b)=>a+b,0);return taps.map(x=>x/gain);});
const peakL1=Math.max(...peakPhases.map(a=>a.reduce((s,x)=>s+Math.abs(x),0)));
function interpolatedPeak(data,peak){
 // A block whose sample-domain peak times the FIR L1 bound is smaller
 // than our best peak cannot contain a larger intersample peak.
 for(let start=0;start<data.length;start+=256){const stop=Math.min(data.length,start+256);let local=0;for(let i=Math.max(0,start-5);i<Math.min(data.length,stop+6);i++)local=Math.max(local,Math.abs(data[i]||0));if(local*peakL1<=peak)continue;
  for(let i=start;i<stop;i++){for(const coeff of peakPhases){let v=0;for(let k=0;k<12;k++)v+=(data[i+k-5]||0)*coeff[k];if(Math.abs(v)>peak)peak=Math.abs(v);}}
 }
 return peak;
}
function analyzePCM(bufferOrArray,rate){
 const channels=bufferOrArray?.getChannelData?Array.from({length:bufferOrArray.numberOfChannels},(_,ch)=>bufferOrArray.getChannelData(ch)):[bufferOrArray];
 rate=bufferOrArray?.sampleRate||rate;if(!(rate>=8000)||!channels[0]?.length)throw Error('Audio sin muestras válidas.');
 const length=channels[0].length,hop=Math.round(rate*.1),blocks=new Float64Array(Math.max(4,Math.ceil(length/hop))),[pre,hp]=kWeight(rate);let peak=0;
 for(let c=0;c<channels.length;c++){
  const data=channels[c];let x1=0,x2=0,y1=0,y2=0,z1=0,z2=0,w1=0,w2=0;const weight=channels.length===6&&c===3?0:channels.length===6&&c>=4||channels.length===5&&c>=3?1.41:1;
  for(let i=0;i<length;i++){const x=Number(data[i])||0;peak=Math.max(peak,Math.abs(x));const y=pre[0]*x+pre[1]*x1+pre[2]*x2-pre[3]*y1-pre[4]*y2;x2=x1;x1=x;y2=y1;y1=y;const w=hp[0]*y+hp[1]*z1+hp[2]*z2-hp[3]*w1-hp[4]*w2;z2=z1;z1=y;w2=w1;w1=w;blocks[Math.floor(i/hop)]+=w*w*weight;}
 }
 let truePeak=peak;for(const data of channels)truePeak=interpolatedPeak(data,truePeak);
 // 400 ms windows, 75% overlap. Include the last window only when it is
 // complete (short inputs are zero-padded to the minimum measurement block).
 const values=[],last=Math.max(1,Math.floor(length/hop)-3);let total=0;
 for(let i=0;i<last;i++){const power=(blocks[i]+blocks[i+1]+blocks[i+2]+blocks[i+3])/(4*hop);const lu=power>0?-.691+10*Math.log10(power):-Infinity;if(lu>=-70){values.push(power);total+=power;}}
 const absolute=values.length?-.691+10*Math.log10(total/values.length):-Infinity,threshold=10**((Math.max(-70,absolute-10)+.691)/10);let gated=0,n=0;
 for(const power of values)if(power>=threshold){gated+=power;n++;}
 return Object.freeze({method:'measured',loudness:n?-.691+10*Math.log10(gated/n):null,peak,truePeak,truePeakDb:truePeak>0?20*Math.log10(truePeak):null,duration:length/rate});
}
function pcmPlan(analysis,{intensity='balanced'}={}){
 const targetLufs=targetFor(intensity),peak=Number(analysis?.truePeak)||0,lufs=analysis?.loudness;
 // A 0.1 dB margin covers FIR approximation and PCM encoding; the final
 // live path has a separate oversampled protection stage. No track remix.
 const peakGain=peak?PCM_CEILING/peak:1,desired=Number.isFinite(lufs)?Math.pow(10,(targetLufs-lufs)/20):1,gain=Math.min(MAX_BOOST,peakGain,desired);
 return Object.freeze({...analysis,method:'measured',targetLufs,gain,factor:gain/baseGain({volume:DEFAULT})});
}
function pcmScale(analysis,prefs={}){
 const v=normalize(prefs),plan=pcmPlan(analysis,v),gain=(v.automatic?plan.gain:baseGain({volume:DEFAULT}))*(v.volume/DEFAULT);
 return Math.min(gain,analysis?.truePeak?PCM_CEILING/analysis.truePeak:1);
}
// Bounded key fingerprint, using two independent 32-bit accumulators.
function fingerprint(value){const s=typeof value==='string'?value:JSON.stringify(value)||'';let a=2166136261,b=0x9e3779b9;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b^c,0x85ebca6b);b=(b<<13)|(b>>>19);}return s.length.toString(36)+':'+(a>>>0).toString(36)+':'+(b>>>0).toString(36);}
const db=peak=>peak>0?20*Math.log10(peak):null;
function create({storage,navigator:nav,schedule=root.setInterval?.bind(root),unschedule=root.clearInterval?.bind(root)}={}){
 let saved=normalize(null);
 try{
  const fresh=storage?.getItem(KEY),legacy=fresh?null:storage?.getItem(LEGACY_KEY);
  if(fresh)saved=normalize(JSON.parse(fresh));
  else if(legacy){saved=migrate(JSON.parse(legacy));try{storage.setItem(KEY,JSON.stringify(saved))}catch{}}
 }catch{}
 let active={...saved},captureCount=0,timer=null;
 // Keep measured song analyses only; live sample envelopes may differ after
 // browser restart or when a decoded bank is unavailable and are session-local.
 const measured=new Map();try{const old=JSON.parse(storage?.getItem(ANALYSIS_KEY)||'[]');if(Array.isArray(old))for(const item of old.slice(-32))if(Array.isArray(item)&&typeof item[0]==='string'&&Number.isFinite(item[1]?.truePeak)&&item[1].method==='measured')measured.set(...item);}catch{}
 function recallPreflight(key){const id='preflight-v2:'+soundKey()+':'+key;if(!active.rememberAnalysis||!key||!measured.has(id))return null;const result=measured.get(id);measured.delete(id);measured.set(id,result);return result;}
 function rememberPreflight(key,analysis){if(active.rememberAnalysis&&key&&analysis?.method==='measured'){const id='preflight-v2:'+soundKey()+':'+key;measured.set(id,analysis);while(measured.size>32)measured.delete(measured.keys().next().value);try{storage?.setItem(ANALYSIS_KEY,JSON.stringify([...measured]))}catch{}}return analysis;}
 function cachePCM(buffer,rate,key=null){const data=buffer?.getChannelData?Array.from({length:buffer.numberOfChannels},(_,ch)=>buffer.getChannelData(ch)):[buffer];const sig=data.map(x=>{const step=Math.max(1,Math.floor(x.length/256)),v=[];for(let i=0;i<x.length;i+=step){for(let j=0;j<4&&i+j<x.length;j++)v.push(Math.round(x[i+j]*32768));}return [x.length,v];});const id=key==null?null:'pcm-v1:'+key+'|'+(buffer?.sampleRate||rate)+'|'+fingerprint(sig);if(active.rememberAnalysis&&id&&measured.has(id)){const result=measured.get(id);measured.delete(id);measured.set(id,result);return result;}const result=analyzePCM(buffer,rate);if(active.rememberAnalysis&&id){measured.set(id,result);while(measured.size>32)measured.delete(measured.keys().next().value);try{storage?.setItem(ANALYSIS_KEY,JSON.stringify([...measured]))}catch{}}return result;}
 function clearAnalysis(){measured.clear();try{if(storage?.removeItem)storage.removeItem(ANALYSIS_KEY);else storage?.setItem(ANALYSIS_KEY,'[]')}catch{}for(const bus of buses.values())bus.plans.clear();}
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
 function gainFor(bus){let gain=baseGain(active)*(active.automatic?bus.factor:1);if(bus.plan?.method==='measured'&&bus.plan.truePeak>0)gain=Math.min(gain,PCM_CEILING/bus.plan.truePeak);return gain/(bus.limited&&!bus.measuredRoute?4:1)}
 function changeGain(ctx,bus,tc=.015){
  // Measured PCM can be given a provably fixed linear gain, rather than
  // passing it through the nonlinear oversampled live protection. The last
  // safety shaper is still present, above every measured sample peak.
  const measured=bus.plan?.method==='measured';if(bus.guard&&measured!==bus.measuredRoute){
   try{bus.gain.disconnect(bus.measuredRoute?bus.guard:bus.limiter);bus.guard.curve=measured?bus.pcmGuard:bus.liveGuard;bus.gain.connect(measured?bus.guard:bus.limiter);bus.measuredRoute=measured;}catch{}
  }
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
  let peak=0,rms=0,raw=0,reduction=0,staticGainDb=0,available=false,limiting=false,plan=null;
  for(const [ctx,bus] of buses){if(ctx.state!=='running'||!bus.post.length)continue;
   available=true;peak=Math.max(peak,bus.peak);rms=Math.max(rms,bus.rms);raw=Math.max(raw,bus.raw*baseGain(active));reduction=Math.max(reduction,active.automatic?-20*Math.log10(bus.factor):0);if(active.automatic)staticGainDb=20*Math.log10(bus.factor);limiting||=bus.raw*gainFor(bus)*(bus.limited&&!bus.measuredRoute?4:1)>(bus.measuredRoute?PCM_CEILING:KNEE);if(bus.plan)plan=bus.plan;}
  return {available,peak,db:db(peak),rms,rmsDb:db(rms),preDb:db(raw),reducing:active.automatic&&reduction>.15,reduction,staticGainDb,limiting,targetDb:targetFor(active.intensity),targetLufs:targetFor(active.intensity),ceilingDb:db(plan?.method==='measured'?PCM_CEILING:EMERGENCY),method:plan?.method||null,loudness:['measured','preflight'].includes(plan?.method)?plan.loudness:null,truePeakDb:['measured','preflight'].includes(plan?.method)?plan.truePeakDb:null};
 }
 function output(ctx){
  if(!ctx)return null;
  if(buses.has(ctx))return buses.get(ctx).input;
  let input,gain,limiter,guard;
  try{
   input=ctx.createGain();gain=ctx.createGain();input.connect(gain);
   const apple=/iPhone|iPad|iPod/i.test(nav?.userAgent||'')||nav?.platform==='MacIntel'&&nav?.maxTouchPoints>1;
   if(apple&&typeof ctx.startRendering!=='function'&&typeof ctx.createDynamicsCompressor==='function'){
    limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-2;limiter.knee.value=0;limiter.ratio.value=20;limiter.attack.value=.003;limiter.release.value=.12;gain.connect(limiter);limiter.connect(ctx.destination);
   }else if(typeof ctx.createWaveShaper==='function'){
    limiter=ctx.createWaveShaper();limiter.curve=limiterCurve();limiter.oversample='4x';
    gain.connect(limiter);
    // Oversampling filters can themselves ring above the shaping threshold.
    // Catch those sample-domain excursions after the oversampling stage.
    guard=ctx.createWaveShaper();guard.curve=Float32Array.from({length:4097},(_,i)=>clamp(2*i/4096-1,-EMERGENCY,EMERGENCY));guard.oversample='none';limiter.connect(guard);guard.connect(ctx.destination);
   }else gain.connect(ctx.destination);
   const bus={input,gain,limited:!!guard,limiter,guard,measuredRoute:false,liveGuard:guard?.curve,pcmGuard:guard?Float32Array.from({length:4097},(_,i)=>clamp(2*i/4096-1,-PCM_CEILING,PCM_CEILING)):null,factor:LIVE_FACTOR,plans:new Map(),plan:null,revision:0,pre:[],post:[],raw:0,rawRms:0,peak:0,rms:0,last:ctx.currentTime};
   try{bus.pre=taps(ctx,input);bus.post=taps(ctx,guard||limiter||gain)}catch{}
   gain.gain.value=gainFor(bus);buses.set(ctx,bus);startMeter(ctx);return input;
  }catch{try{input?.disconnect();gain?.disconnect();limiter?.disconnect();guard?.disconnect()}catch{}return ctx.destination}
 }
 function planKey(key){return key==null?null:key+'|'+active.intensity+'|'+soundKey();}
 function planPreflight(analysis,intensity){const plan=pcmPlan(analysis,{intensity}),safe=Math.min(plan.gain,analysis.truePeak?KNEE/analysis.truePeak:1);return Object.freeze({...plan,method:'preflight',gain:safe,factor:safe/baseGain({volume:DEFAULT})});}
 function preparePerformance(ctx,events,{key=null,reserve=0,allowBoost=false,replace=false}={}){
  if(!ctx)return null;output(ctx);const bus=buses.get(ctx);if(!bus)return null;const id=planKey(key);
  let plan=!replace&&active.rememberAnalysis&&id!=null?bus.plans.get(id):null;
  if(!plan){plan=estimatePerformance(events,{reserve,allowBoost,intensity:active.intensity});if(active.rememberAnalysis&&id!=null){bus.plans.set(id,plan);while(bus.plans.size>8)bus.plans.delete(bus.plans.keys().next().value);}}
  bus.revision++;bus.plan=plan;bus.factor=plan.factor;changeGain(ctx,bus);
  return plan;
 }
 function prepareMeasuredPerformance(ctx,analysis,{key=null}={}){if(!ctx)return null;output(ctx);const bus=buses.get(ctx);if(!bus)return null;const plan=planPreflight(analysis,active.intensity),id=planKey(key);if(active.rememberAnalysis&&id!=null){bus.plans.set(id,plan);while(bus.plans.size>8)bus.plans.delete(bus.plans.keys().next().value);}bus.revision++;bus.plan=plan;bus.factor=plan.factor;changeGain(ctx,bus);return plan;}
 function preparePCM(ctx,analysis){if(!ctx)return null;output(ctx);const bus=buses.get(ctx);if(!bus)return null;const plan=pcmPlan(analysis,active);bus.revision++;bus.plan=plan;bus.factor=plan.factor;changeGain(ctx,bus);return plan;}
 function livePerformance(ctx,delay=0){const bus=buses.get(ctx);if(!bus||bus.plan===null)return;
  const revision=++bus.revision,reset=()=>{if(bus.revision!==revision)return;bus.plan=null;bus.factor=LIVE_FACTOR;changeGain(ctx,bus);};
  if(delay>0&&root.setTimeout)root.setTimeout(reset,delay);else reset();
 }
 function performancePlan(ctx,key){return active.rememberAnalysis?buses.get(ctx)?.plans.get(planKey(key))||null:null;}
 function merge(base,value){
  const next={...base,...value};
  if(value?.expressive===true&&next.expressionProfile==='faithful')next.expressionProfile=base.lastExpression||'natural';
  return normalize(next);
 }
 function soundKey(){return [active.expressionProfile,active.phraseAmount,active.resonanceAmount,active.rubatoAmount,active.pedalMode].join('/');}
 function preview(value){const next=merge(active,value),changed=next.volume!==active.volume||next.automatic!==active.automatic||next.intensity!==active.intensity;const intensityChanged=next.intensity!==active.intensity;active=next;if(intensityChanged)for(const bus of buses.values()){const plan=bus.plan;if(plan?.method==='measured')bus.plan=pcmPlan(plan,active);else if(plan?.method==='preflight')bus.plan=planPreflight(plan,active.intensity);else if(plan?.method==='estimated')bus.plan=planEstimate(plan,{intensity:active.intensity,allowBoost:plan.allowBoost===true});if(bus.plan)bus.factor=bus.plan.factor;}if(changed)refresh();applySession();return {...active}}
 function commit(value){
  const next=merge(saved,value);
  try{if(!storage)return false;storage.setItem(KEY,JSON.stringify(next));}catch{return false}
  saved=next;preview(next);if(!next.rememberAnalysis)clearAnalysis();return true;
 }
 function restore(){preview(saved)}
 if(saved.ignoreSilent)applySession();
 return Object.freeze({get:()=>({...saved}),profileDefaults:p=>profileDefaults(p,nav),preview,commit,restore,output,meter,sample,beginCapture,applySession,supportsSilent,preparePerformance,livePerformance,performancePlan,preparePCM,prepareMeasuredPerformance,cachePCM,recallPreflight,rememberPreflight,clearAnalysis});
}
let storage;try{storage=root.localStorage}catch{}
const device=create({storage,navigator:root.navigator});
root.PracticaOutput=Object.freeze({...device,create,normalize,migrate,limiterCurve,estimatePerformance,analyzePCM,pcmPlan,pcmScale,fingerprint,targetFor,LIVE_FACTOR,DEFAULT,MAX,KEY,LEGACY_KEY,TARGET,CEILING,TRUE_PEAK,MAX_BOOST,ANALYSIS_KEY});
})(typeof window==='object'?window:globalThis);
