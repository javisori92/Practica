/* A common audio-output clock and local tactile calibration. */
(function(root,factory){const v=factory();if(typeof module==='object'&&module.exports)module.exports=v;else root.PracticaTiming=v})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const finite=Number.isFinite,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 function eventPerformanceTime(stamp,perfNow,origin){
  let t=Number(stamp);
  if(!finite(t)||stamp==null||t<=0)return perfNow;
  if(t>1e12&&finite(origin))t-=origin;
  return t>=perfNow-1000&&t<=perfNow+5?t:perfNow;
 }
 function renderTime(audio,stamp,perfNow,origin){
  const at=eventPerformanceTime(stamp,perfNow,origin);
  return audio&&finite(audio.currentTime)?Math.max(0,audio.currentTime+(at-perfNow)/1000):at/1000;
 }
 function outputTime(audio,stamp,perfNow,origin){
  const at=eventPerformanceTime(stamp,perfNow,origin),render=renderTime(audio,stamp,perfNow,origin);
  if(!audio||!finite(audio.currentTime))return render;
  try{
   const s=audio.getOutputTimestamp?.();
   if(s&&finite(s.contextTime)&&finite(s.performanceTime)&&s.performanceTime>0&&Math.abs(perfNow-s.performanceTime)<1000){
    const t=s.contextTime+(at-s.performanceTime)/1000;
    if(t>=0&&t<=render+.035&&t>=render-.8)return t;
   }
  }catch{}
  const latency=clamp((finite(audio.baseLatency)?audio.baseLatency:0)+(finite(audio.outputLatency)?audio.outputLatency:0),0,.8);
  return Math.max(0,render-latency);
 }
 // Arcade only. The ordinary output clock remains the authority in its
 // original operating range. Exceptional timestamps must agree in both
 // clocks across independent observations; a frozen timestamp cannot keep
 // extrapolating indefinitely. No extra offset or latency is added.
 function createArcadeOutputClock(){
  const MAX_LAG=2,MAX_AGE=120,MIN_STEP=18,MAX_STEP=300,MAX_DRIFT=.035,GRACE=80;
  let previous=null,context=null,verified=false,locked=false,exceptional=false,uncertain=false,lastLag=0,invalidSince=null;
  function resetEvidence(){previous=null;context=null;verified=false;}
  function reset(){resetEvidence();locked=false;exceptional=false;uncertain=false;lastLag=0;invalidSince=null;}
  function inspect(audio,now,enabled){
   if(!enabled||!audio||audio.state&&audio.state!=='running'||!finite(audio.currentTime)){resetEvidence();return null;}
   if(audio!==context){resetEvidence();context=audio;}
   let sample;try{sample=audio.getOutputTimestamp?.();}catch{}
   if(!sample||!finite(sample.contextTime)||!finite(sample.performanceTime)||sample.contextTime<0||sample.performanceTime<=0||
       sample.performanceTime>now+5||now-sample.performanceTime>MAX_AGE){resetEvidence();return null;}
   const lag=audio.currentTime-(sample.contextTime+(now-sample.performanceTime)/1000);
   if(lag<=.8||lag>MAX_LAG){resetEvidence();return null;}
   const next={c:sample.contextTime,p:sample.performanceTime,render:audio.currentTime,now,lag};
   if(!previous){previous=next;return {next,verified:false};}
   const dp=next.p-previous.p,dc=next.c-previous.c,dr=next.render-previous.render;
   if(now<previous.now||now-previous.now>MAX_STEP||dp<0||dc<0||dr<0||Math.abs(lag-previous.lag)>MAX_DRIFT||
      Math.abs(dc-dp/1000)>MAX_DRIFT||Math.abs(dr-(now-previous.now)/1000)>MAX_DRIFT){
    verified=false;previous=next;return {next,verified:false};
   }
   if(dp>=MIN_STEP&&dc>0){verified=true;previous=next;}
   // Repeated samples are valid only briefly, while the last actual
   // advancement remains fresh. Keep the prior anchor until it advances.
   if(now-previous.p>MAX_AGE){verified=false;previous=next;}
   return {next,verified};
  }
  function time(audio,stamp,now,origin,enabled=false){
   // Once a run is primed, do not switch its clock halfway through a
   // performance. Unreliable exceptional clocks invalidate the attempt
   // rather than jumping forward and recording erroneous misses.
   if(locked&&!exceptional)return outputTime(audio,stamp,now,origin);
   const evidence=inspect(audio,now,enabled);
   if(evidence?.verified&&(!locked||Math.abs(evidence.next.lag-lastLag)<=MAX_DRIFT)&&!uncertain){
    invalidSince=null;lastLag=evidence.next.lag;const t=evidence.next.c+(eventPerformanceTime(stamp,now,origin)-evidence.next.p)/1000;if(t>=0)return t;
   }
   if(locked&&exceptional){
    // One invalid read does not destroy a run. Keep the last confirmed lag
    // for at most 80ms while the timestamp recovers; then stop the attempt.
    invalidSince??=now;if(now-invalidSince>=GRACE)uncertain=true;
    return Math.max(0,renderTime(audio,stamp,now,origin)-lastLag);
   }
   return outputTime(audio,stamp,now,origin);
  }
  async function prime(audio,enabled,now,wait,resume=false){
   if(resume&&locked&&!exceptional)return true;
   const prior=lastLag;resetEvidence();
   const evidence=inspect(audio,now(),enabled);
   let confirmed=evidence;
   if(evidence&&!evidence.verified){await wait(45);confirmed=inspect(audio,now(),enabled);}
   if(resume&&exceptional&&(!confirmed?.verified||Math.abs(confirmed.next.lag-prior)>MAX_DRIFT)){uncertain=true;return false;}
   locked=true;exceptional=!!confirmed?.verified;uncertain=false;invalidSince=null;lastLag=exceptional?confirmed.next.lag:0;return true;
  }
  return {time,prime,reset,healthy:()=>!uncertain};
 }
 const median=a=>{const s=[...a].sort((a,b)=>a-b),i=s.length>>1;return s.length%2?s[i]:(s[i-1]+s[i])/2};
 function calibrationResult(errors){
  const a=errors.filter(x=>finite(x)&&Math.abs(x)<=280);
  if(a.length<6)return {ok:false,reason:'Toca al menos seis de los ocho pulsos de medición.'};
  const m=median(a),mad=median(a.map(x=>Math.abs(x-m)));
  if(mad>40||Math.abs(m)>250)return{ok:false,reason:'Los toques no han sido suficientemente regulares. Repite la prueba siguiendo el clic.'};
  return {ok:true,ms:clamp(Math.round(m/5)*5,-250,250),mad:Math.round(mad),count:a.length};
 }
 return {eventPerformanceTime,renderTime,outputTime,createArcadeOutputClock,calibrationResult}
});
