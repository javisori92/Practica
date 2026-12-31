/* Playback-only phrase clock. A shared, strictly monotone clock changes
   the time-to-beat mapping, never score notes, meter, notation or audio
   hardware compensation. No additional dependencies. */
(function(root,factory){
 'use strict';const api=factory(root);
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.PracticaRubato=api;
})(typeof globalThis==='undefined'?this:globalThis,function(root){
 'use strict';
 const VERSION='rubato-2',EPS=1e-8,MAX_STRETCH=.034,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const finite=Number.isFinite;
 const measured=n=>!!(n.playback?.measuredVelocity||n.playback?.measuredTiming||n.playback?.humanTiming||n.measuredVelocity);
 function mechanical(rows){
  if(rows.length<8||!rows.every(n=>measured(n)&&finite(n.playback?.velocity)))return false;
  let lo=127,hi=0;for(const n of rows){lo=Math.min(lo,n.playback.velocity);hi=Math.max(hi,n.playback.velocity)}
  if(hi-lo>2)return false;
  return [1,.5,.25,.125,1/3,1/6,1/12].some(q=>rows.every(n=>Math.abs(n.beat/q-Math.round(n.beat/q))<.035&&Math.abs(n.duration/q-Math.round(n.duration/q))<.045));
 }
 const findFloor=(arr,x)=>{let l=0,r=arr.length;while(l+1<r){const i=(l+r)>>>1;if(arr[i]<=x)l=i;else r=i;}return l;};
 const noteDuration=n=>finite(n.writtenDuration)&&n.writtenDuration>0?n.writtenDuration:finite(n.duration)?n.duration:(n.writtenEnd??n.end)-n.beat;
 function lineFor(rows,lead){
  let selected;
  if(lead!==undefined&&lead!==null){const s=lead instanceof Set?lead:new Set(Array.isArray(lead)?lead:[]);selected=rows.filter(n=>s.has(n));}
  else{
   // Use the contextual classifier whenever available. This fallback is
   // intentionally limited to a clear written top/sole voice. Unlabelled
   // overlapping polyphony is not enough evidence for global rubato.
   const chosen=root.PracticaMelody?.analyze?.(rows);
   if(chosen?.lead instanceof Set)selected=rows.filter(n=>chosen.lead.has(n));
   else{
    const voices=new Map();
    for(const n of rows){const key=n.voiceKey??n.hand??n.expressionGroup??'unknown';if(!voices.has(key))voices.set(key,[]);voices.get(key).push(n);}
    if(voices.size===1){selected=rows;}
    else{
     const evidence=[...voices.values()].map(ns=>({ns,count:ns.length,pitch:ns.reduce((s,n)=>s+n.midi,0)/ns.length})).sort((a,b)=>b.pitch-a.pitch);
     if(evidence[0].count<6||evidence[0].pitch-evidence[1].pitch<3)return [];
     selected=evidence[0].ns;
    }
   }
  }
  selected=selected.filter(n=>finite(n.beat)&&finite(n.midi)&&noteDuration(n)>0&&!n.percussion).slice().sort((a,b)=>a.beat-b.beat||b.midi-a.midi);
  const line=[];
  for(const n of selected){const last=line.at(-1),d=noteDuration(n);if(last&&Math.abs(last.beat-n.beat)<EPS)continue;
   // A previous held melody note is not a new melody onset. Ignore short
   // competing attacks inside it unless the classifier explicitly changed
   // the line, in which case preserve the written new onset.
   line.push({beat:n.beat,duration:d,midi:n.midi,source:n});
  }
  return line;
 }
 function fallbackPhrases(line,start,end,clock){
  const phrases=[];let a=start;
  for(let i=1;i<line.length;i++){
   const prev=line[i-1],n=line[i],gap=n.beat-(prev.beat+prev.duration);
   const p=clock.pulseAt?.(n.beat),bar=p&&finite(p.count*p.unit)?Math.max(1,p.count*p.unit):4;
   if((gap>=.75&&n.beat-a>=Math.min(4,bar))||(n.beat-a>=bar*8-EPS&&(!p||p.index===0))){
    phrases.push({start:a,end:n.beat});a=n.beat;
   }
  }
  if(end-a>EPS)phrases.push({start:a,end});
  return phrases;
 }
 function preparePhrases(line,clock,start,end,phrases){
  let proposed=Array.isArray(phrases)?phrases:phrases?.phrases;
  if(!proposed?.length&&root.PracticaAccompaniment?.phraseAnalysis&&clock.pulseAt){
   proposed=root.PracticaAccompaniment.phraseAnalysis(line.map(n=>n.source),clock,end)?.phrases;
  }
  const spans=(proposed?.length?proposed:fallbackPhrases(line,start,end,clock)).map(p=>({a:Math.max(start,Number(p.start)),b:Math.min(end,Number(p.end))})).filter(p=>finite(p.a)&&finite(p.b)&&p.b-p.a>=1.5).sort((a,b)=>a.a-b.a);
  const result=[];let cursor=0,last=start;
  for(const p of spans){
   // Ambiguous overlapping declarations cannot introduce different clocks.
   if(p.a<last-EPS)continue;last=p.b;
   while(cursor<line.length&&line[cursor].beat<p.a-EPS)cursor++;
   let j=cursor;while(j<line.length&&line[j].beat<p.b-EPS)j++;
   const notes=line.slice(cursor,j);cursor=j;
   if(notes.length<3)continue;
   const soundStart=Math.max(p.a,notes[0].beat),soundEnd=Math.min(p.b,notes.at(-1).beat+notes.at(-1).duration);
   if(soundEnd-soundStart<1.5)continue;
   // Local triangular contour, weighted by duration. Fast ornaments and
   // an isolated upper/lower displacement must not drag the tempo around.
   const pitch=notes.map((n,k)=>{
    let w=0,sum=0;
    for(let i=Math.max(0,k-2);i<Math.min(notes.length,k+3);i++){
     const v=(3-Math.abs(i-k))*Math.min(2,Math.max(.15,notes[i].duration));w+=v;sum+=v*notes[i].midi;
    }
    return sum/w;
   });
   const first=pitch[0],lo=Math.min(...pitch),hi=Math.max(...pitch);
   // No detectable melodic motion: an ostinato/chant/pedal alone does
   // not warrant an invented phrase curve.
   if(hi-lo<1.5&&notes.every(n=>n.midi===notes[0].midi))continue;
   result.push({...p,soundStart,soundEnd,notes,pitch,beats:notes.map(n=>n.beat),lo,hi,first});
  }
  return result;
 }
 function samplePhrase(p,b){
  if(!p||b<p.soundStart-EPS||b>p.soundEnd+EPS)return {value:0,weight:0};
  const {notes,beats,pitch,soundStart:a,soundEnd:z,lo,hi}=p;
  const nearest=findFloor(beats,b),n=notes[nearest];
  // Silence within the phrase is left metrically stable, except a small
  // approach/departure window to represent real breath.
  const next=notes[nearest+1],since=Math.max(0,b-n.beat-n.duration),until=next?Math.max(0,next.beat-b):Infinity;
  let activity=since>0?clamp(1-Math.min(since,until)/.7,0,1):1;
  if(!activity)return {value:0,weight:0};
  const contour=x=>{
   if(x<=beats[0])return pitch[0];
   if(x>=beats.at(-1))return pitch.at(-1);
   const i=findFloor(beats,x),left=notes[i],right=notes[i+1];
   if(right.beat>left.beat+left.duration+1&&x>left.beat+left.duration)return pitch[i];
   const t=clamp((x-beats[i])/(beats[i+1]-beats[i]),0,1);
   return pitch[i]+(pitch[i+1]-pitch[i])*t;
  };
  const phase=clamp((b-a)/(z-a),0,1),tension=hi-lo>=2?(contour(b)-lo)/(hi-lo)*2-1:0;
  // A positive stretch means slower. Move into the rising contour and
  // relax into the lower/closing region. Phrase-scale arch, not jitter.
  const rise=clamp((contour(b+.8)-contour(b-.8))/4,-1,1);
  const arch=Math.cos(2*Math.PI*phase);
  const cadence=clamp((phase-.64)/.36,0,1);
  // Let a written breath settle. Scale back in fast runs to protect
  // subdivision, without moving any one voice against the shared clock.
  const gap=next?next.beat-n.beat-n.duration:0;
  const breath=gap>=.25?clamp(1-Math.abs(b-n.beat-n.duration)/.55,0,1)*Math.min(1,gap):0;
  const density=next?clamp((.55-(next.beat-n.beat))/.4,0,1):0;
  const signal=(.38*arch-.40*rise-.16*tension+.28*cadence*cadence+.15*breath)*(1-.32*density);
  // Smooth through phrase boundaries and do not alter silent spans.
  const edge=Math.min(.55,(z-a)/5),fade=x=>{const t=clamp(x/Math.max(.05,edge),0,1);return t*t*(3-2*t);};
  // Keep the cadence itself audible; gentle taper only over the final ~.2 beat.
  const weight=activity*fade(b-a)*fade(z-b);
  return {value:signal,weight};
 }
 function build(clock,rows,{endBeat,lead,phrases,intensityPoints=null,expressive=true,preserveTempo=false}={}){
  if(!expressive||preserveTempo||!clock?.secAt||!clock?.beatAt||!Array.isArray(rows)||rows.length<6||rows.length>50000||!finite(endBeat)||endBeat<=0)return clock;
  if(clock.rubato||clock.authoredTempo||clock.nativeOriginal)return clock;
  const start=finite(clock.startBeat)&&clock.startBeat>0?clock.startBeat:0;
  if(endBeat-start<3||endBeat-start>20000)return clock;
  const tonal=rows.filter(n=>!n.percussion&&finite(n.beat)&&finite(n.midi)&&noteDuration(n)>0);
  if(tonal.length<6||tonal.some(measured)&&!mechanical(tonal.map(n=>({...n,duration:noteDuration(n)}))))return clock;
  if(tonal.some(n=>n.expr?.fermata||n.expr?.ritardando||n.expr?.accelerando||n.playback?.rubato||n.playback?.tempoChange))return clock;
  // Preserve all explicit changing tempo maps. The interpolation test also
  // catches editor clocks that omit bpmAt or remove an internal pickup gap.
  const t0=clock.secAt(start),t1=clock.secAt(endBeat),duration=t1-t0,base=duration/(endBeat-start);
  if(!finite(t0)||!finite(base)||base<=0)return clock;
  const marks=clock.tempoMarkAt?.(Math.max(start,endBeat-EPS));
  if(finite(marks?.beat)&&marks.beat>start+EPS)return clock;
  const step=Math.max(.25,(endBeat-start)/80000),count=Math.ceil((endBeat-start)/step);
  for(let i=0;i<=count;i++){
   const b=start+(endBeat-start)*i/count,t=clock.secAt(b);
   if(!finite(t)||Math.abs(t-(t0+(b-start)*base))>Math.max(.00005,base*.0001))return clock;
   if(clock.bpmAt&&i>0&&i<count){const bpm=clock.bpmAt(b),initial=clock.bpmAt(start+EPS);if(finite(bpm)&&finite(initial)&&Math.abs(bpm-initial)>1e-5)return clock;}
  }
  const line=lineFor(tonal,lead).filter(n=>n.beat>=start-EPS&&n.beat<endBeat-EPS);
  if(line.length<6)return clock;
  const spans=preparePhrases(line,clock,start,endBeat,phrases);
  if(!spans.length)return clock;
  const beats=new Float64Array(count+1),values=new Float64Array(count+1),weights=new Float64Array(count+1),rates=new Float64Array(count+1),times=new Float64Array(count+1);
  // Couple the tempo gently to the same tonal/phrase intensity contour,
  // not directly to individual MIDI velocity. This retains cadence tension
  // and repose while preserving the original duration and tempo limits.
  const intensity=(Array.isArray(intensityPoints)?intensityPoints:[]).filter(p=>finite(p?.beat)&&finite(p?.value)).slice().sort((a,b)=>a.beat-b.beat);
  const pts=intensity.map(p=>p.beat),shapeAt=b=>{if(pts.length<2||b<pts[0]||b>pts.at(-1))return 0;const i=findFloor(pts,b),p=intensity[i],q=intensity[i+1];return clamp(q?p.value+(q.value-p.value)*clamp((b-p.beat)/Math.max(EPS,q.beat-p.beat),0,1):p.value,-1,1);};

  let pi=0,mean=0,den=0,max=0;
  for(let i=0;i<=count;i++){
   const b=start+(endBeat-start)*i/count;beats[i]=b;
   while(pi+1<spans.length&&b>spans[pi].b+EPS)pi++;
   const s=samplePhrase(spans[pi],b),w=s.weight;values[i]=(s.value-.16*shapeAt(b))*w;weights[i]=w;
   const q=i===0||i===count?.5:1;mean+=q*values[i];den+=q*w;
  }
  if(den<EPS)return clock;
  mean/=den;
  for(let i=0;i<=count;i++){values[i]-=mean*weights[i];max=Math.max(max,Math.abs(values[i]));}
  if(max<.08)return clock;
  // Scale rather than truncate, preserving the zero-weighted-mean integral:
  // acceleration borrows exactly the time returned by the surrounding ease.
  const power=clamp(globalThis.PracticaOutput?.get?.().rubatoAmount??1,0,1.5);
  if(power===0)return clock;
  const amount=MAX_STRETCH*power/Math.max(1,max*power);
  times[0]=t0;
  for(let i=0;i<=count;i++){
   rates[i]=base*(1+values[i]*amount);
   if(i)times[i]=times[i-1]+(beats[i]-beats[i-1])*(rates[i-1]+rates[i])/2;
  }
  // Float summation can differ by a few ULP, not musically perceptible.
  times[count]=t1;
  const rateAt=b=>{
   if(b<=start||b>=endBeat)return base;
   const i=Math.min(count-1,findFloor(beats,b)),t=(b-beats[i])/(beats[i+1]-beats[i]);
   return rates[i]+(rates[i+1]-rates[i])*t;
  };
  const secAt=b=>{
   if(b<=start||b>=endBeat)return clock.secAt(b);
   const i=Math.min(count-1,findFloor(beats,b)),x=b-beats[i],slope=(rates[i+1]-rates[i])/(beats[i+1]-beats[i]);
   return times[i]+x*(rates[i]+slope*x/2);
  };
  const beatAt=t=>{
   if(t<=t0||t>=t1)return clock.beatAt(t);
   const i=Math.min(count-1,findFloor(times,t)),dt=t-times[i],w=beats[i+1]-beats[i],slope=(rates[i+1]-rates[i])/w;
   const x=2*dt/(rates[i]+Math.sqrt(Math.max(0,rates[i]*rates[i]+2*slope*dt)));
   return beats[i]+clamp(x,0,w);
  };
  const bpmAt=b=>{
   if(b<=start||b>=endBeat)return clock.bpmAt?.(b)??60/base;
   return 60/rateAt(b);
  };
  return {...clock,secAt,beatAt,bpmAt,rubato:Object.freeze({version:VERSION,maximumStretch:MAX_STRETCH,start,end:endBeat,phraseCount:spans.length,duration})};
 }
 function authoredTempoText(xml){
  if(typeof xml!=='string')return false;
  if(/<(?:[\w-]+:)?fermata(?:[\s>/])/i.test(xml))return true;
  return [...xml.matchAll(/<(?:[\w-]+:)?words(?:\s[^>]*)?>([\s\S]*?)<\/(?:[\w-]+:)?words>/gi)].some(m=>/\b(?:rit(?:ardando|enuto)?|rall(?:entando)?|accel(?:erando)?|rubato|allargando|a\s+tempo|tempo\s+(?:primo|I|1o|giusto)|stringendo|calando|morendo)\b/i.test(m[1].replace(/<[^>]*>/g,' ')));
 }
 return Object.freeze({VERSION,build,authoredTempoText});
});
