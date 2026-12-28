/* Práctica: isolated vocal melody, octave-relative pitch and horizontal singing view.
   No audio is stored; the displayed trace consists only of transient pitch readings. */
(function(root){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const pc=m=>((m%12)+12)%12;
const noteNames=['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'];
const valid=n=>Number.isInteger(n?.midi)&&n.midi>=0&&n.midi<=127&&Number.isFinite(n.beat)&&Number.isFinite(n.duration)&&n.duration>0;
const key=n=>n.sourceEventId||[n.voiceKey||'',n.beat,n.midi,n.duration].join('|');
const name=n=>n.writtenLabel||noteNames[pc(n.midi)];
const syllables=n=>Array.isArray(n.lyrics)?n.lyrics.filter(l=>l&&typeof l.text==='string'&&l.text.trim()):[];
const verses=tracks=>[...new Set(tracks.flatMap(t=>t.notes.flatMap(n=>syllables(n).map(l=>l.verse||'1'))))];
const tolerance=d=>({easy:50,medium:35,advanced:20})[d]||35;
function lyric(n,verse){return syllables(n).find(l=>(l.verse||'1')===verse)||null;}
function upper(notes){
 const sorted=notes.filter(valid).sort((a,b)=>a.beat-b.beat||b.midi-a.midi||b.duration-a.duration),out=[];
 for(const raw of sorted){
   const prev=out.at(-1),start=raw.beat;
   if(prev&&Math.abs(prev.beat-start)<1e-5)continue;
   if(prev&&prev.beat+prev.duration>start+1e-5){
     if(prev.midi>=raw.midi&&!syllables(raw).length)continue;
     prev.duration=start-prev.beat;
   }
   out.push({...raw,sourceKey:raw.sourceKey||key(raw)});
 }
 return out;
}
function sungLine(track){
 // Text-bearing notes are authoritative. Untagged intro/outro and
 // instrumental measures stay in accompaniment; only explicitly extended
 // syllables/legato melismas continue onto textless notes.
 const groups=[];
 for(const raw of track.notes.filter(valid).sort((a,b)=>a.beat-b.beat||b.midi-a.midi)){
   const last=groups.at(-1);if(last&&Math.abs(last.beat-raw.beat)<1e-5)last.notes.push(raw);else groups.push({beat:raw.beat,notes:[raw]});
 }
 let carry=false,last=null;const out=[],future=new Array(groups.length);let next=null;
 for(let i=groups.length-1;i>=0;i--){future[i]=next;if(groups[i].notes.some(n=>syllables(n).length))next=groups[i];}
 for(let i=0;i<groups.length;i++){
   const group=groups[i],explicit=group.notes.find(n=>syllables(n).length);
   const marker=group.notes.find(n=>Array.isArray(n.lyrics)&&n.lyrics.some(l=>l.extend));
   const markers=(explicit||marker)?.lyrics||[];
   const kind=markers.find(l=>l.extend)?.extend||'';
   const contiguous=last&&group.beat<=last.beat+last.duration+1e-5;
   if(!contiguous)carry=false;
   const nextText=future[i];
   // An untyped MusicXML extend is a start. Only carry it over contiguous
   // attacks before the next written syllable, never guess an instrumental outro.
   if(explicit){
      out.push(explicit);last=explicit;
      carry=kind==='start'||kind==='continue';
      if(carry&&!nextText&&!explicit.expr?.legato)carry=false;
      continue;
   }
   if(marker&&(kind==='continue'||kind==='stop')&&contiguous){
      out.push(marker);last=marker;carry=kind!=='stop';continue;
   }
   if(carry&&contiguous&&nextText){
      const chosen=group.notes[0];out.push(chosen);last=chosen;continue;
   }
   // Explicit slur on the preceding sung note can indicate a melisma.
   if(contiguous&&last.expr?.legato&&nextText){
      const chosen=group.notes[0];out.push(chosen);last=chosen;continue;
   }
   carry=false;last=null;
 }
 return upper(out);
}
function sourceChoices(piece){return (piece?.tracks||[]).map((t,index)=>({t,index})).filter(({t,index})=>!t.compositeTrack&&!t.pianoHand&&!t.reduction&&!t.playbackOnly&&t.notes?.some(valid)&&(piece.id!=='chords'||index===0)).map(x=>x.index)}
function melody(piece,selectedIndex){
 const indexed=sourceChoices(piece).map(index=>({index,t:{...piece.tracks[index],notes:piece.tracks[index].notes.map((n,j)=>({...n,sourceEventId:n.sourceEventId||JSON.stringify(['legacy',index,j])}))}}));
 if(!indexed.length)return null;
 const counts=indexed.map(({t,index})=>({t,index,count:t.notes.filter(n=>syllables(n).length).length})).sort((a,b)=>b.count-a.count);
 const explicit=Number.isInteger(selectedIndex)?indexed.find(x=>x.index===selectedIndex):null;
 if(Number.isInteger(selectedIndex)&&!explicit)return null;
 const lyricTrack=counts[0].count>0?counts[0]:null;
 // New imports select an independent source. Old archives retain their former
 // automatic melody as a separate variant so recorded scores do not change.
 const chosenTrack=explicit||lyricTrack||(piece.playbackRevision>=2&&!piece.legacySourceSelection?indexed.find(x=>x.t.soundInstrument==='voice')||indexed[0]:piece.midiFormat===2||indexed.length===1?indexed[0]:null);
 const sung=chosenTrack?.t.notes.some(n=>syllables(n).length)?chosenTrack:null;
 const pool=chosenTrack?[chosenTrack.t]:piece.id==='chords'?[indexed[0].t]:indexed.map(x=>x.t);
 const chosen=sung?sungLine(sung.t):upper(pool.flatMap(t=>t.notes));
 if(!chosen.length)return null;
 const selected=new Map(chosen.map(n=>[n.sourceKey||key(n),n]));
 const remaining=indexed.filter(x=>piece.midiFormat!==2||x.index===(chosenTrack?.index??indexed[0].index)).map(({t})=>({...t,notes:t.notes.flatMap(n=>{const sung=selected.get(key(n));if(!sung)return [n];const end=sung.beat+sung.duration,originalEnd=n.beat+n.duration;return originalEnd>end+1e-5?[{...n,beat:end,duration:originalEnd-end}]:[];})})).filter(t=>t.notes.length);
 return {notes:chosen,remaining,verses:verses(sung?[sung.t]:pool),hasLyrics:!!sung,source:chosenTrack?.t.name||'Voz superior',sourceIndex:chosenTrack?.index};
}
function pitchRange(notes,height,zoom=100){
 const scale=clamp((Number(zoom)||100)/100,.7,1.5);
 let lo=Infinity,hi=-Infinity;for(const n of notes){if(Number.isFinite(n.midi)){lo=Math.min(lo,n.midi);hi=Math.max(hi,n.midi)}}
 if(!Number.isFinite(lo)){lo=hi=60;}
 // Stable for the entire piece/view. Zoom cannot push a written pitch
 // out of the visible register. No frame-by-frame recentring.
 const padding=height<300?3:4,span=Math.max(8,hi-lo+padding*2,(height<300?12:18)/scale);
 return {center:(lo+hi)/2,span,lo,hi};
}
function activeWindow(notes,beat,margin=.2){
 if(!notes.length||!Number.isFinite(beat))return false;
 let l=0,r=notes.length;while(l<r){const i=(l+r)>>>1;if(notes[i].beat<=beat+margin)l=i+1;else r=i}
 const n=notes[l-1];return !!n&&beat>=n.beat-margin&&beat<n.beat+n.duration+margin;
}
function nextVocal(notes,beat){let l=0,r=notes.length;while(l<r){const i=(l+r)>>>1;if(notes[i].beat<=beat)l=i+1;else r=i}return notes[l]||null;}
function projectPitch(raw,target,exact=false){
 if(!Number.isFinite(raw)||!Number.isFinite(target))return raw;
 return exact?raw:raw+12*Math.round((target-raw)/12);
}

// Keep the visual octave consistent across targets. Only rebase after an
// actual sung octave change onto the correct pitch class, not when the
// target moves away from an unchanged wrong note.
function displayPitch(raw,target,offset=null,exact=false){
 if(!Number.isFinite(raw))return {pitch:null,offset};
 if(exact||!Number.isFinite(target))return {pitch:raw,offset:exact?0:offset};
 const aligned=projectPitch(raw,target,false),candidate=aligned-raw;
 if(!Number.isFinite(offset))return {pitch:aligned,offset:Math.abs(aligned-target)<=1?candidate:null};
 const actual=raw+offset;
 if(Math.abs(actual-target)>9&&Math.abs(aligned-target)<=.8)return {pitch:aligned,offset:candidate};
 return {pitch:actual,offset};
}
// A display-only tracker. Never modify the detector, gate or event times
// used for evaluation. Distant clusters need independent measurements;
// on confirmation, retain the original timestamps and the genuine pitch.
// Only bridge detector dropouts between two measured pitches. Acoustic silence
// and extended gaps always break the trace; never extrapolate a pitch.
const TRACE_GAP_SECONDS=.18;
function canJoinTrace(previous,current){
 const dt=current.time-previous.time;
 return !current.breakLine&&dt>=0&&dt<=TRACE_GAP_SECONDS+1e-8;
}
function createVisualPitchFilter(){
 let history=[],candidate=[],lastAt=null,lastGoodAt=null,lastPitch=null,offset=null;
 const median=values=>{const x=values.slice().sort((a,b)=>a-b),i=x.length>>1;return x.length%2?x[i]:(x[i-1]+x[i])/2};
 function reset(){history=[];candidate=[];lastAt=lastGoodAt=lastPitch=offset=null;}
 function point(frame,breakLine=false){
  const mapped=displayPitch(frame.raw,frame.target,offset,frame.exact);
  offset=mapped.offset;lastPitch=mapped.pitch;lastGoodAt=frame.time;
  history.push(frame.raw);if(history.length>3)history.shift();
  const narrow=history.length===3&&Math.max(...history)-Math.min(...history)<1.1;
  // Smooth only local sub-semitone jitter; never average two actual notes.
  const pitch=narrow?mapped.pitch+median(history)-frame.raw:mapped.pitch;
  lastPitch=pitch;
  return {beat:frame.beat,time:frame.time,midi:pitch,mapped:true,breakLine};
 }
 function push(frame){
  const t=Number(frame?.time),beat=frame?.beat;
  if(!Number.isFinite(t)||!Number.isFinite(beat))return {frames:[],pitch:lastPitch,pending:false};
  if(lastAt!==null&&t<lastAt-.06){history=[];candidate=[];lastGoodAt=null;lastPitch=null;}
  const gap=lastAt===null?Infinity:t-lastAt;
  if(gap>.20){history=[];candidate=[];lastGoodAt=null;lastPitch=null;}
  lastAt=t;
  if(!Number.isFinite(frame.raw)){
   candidate=[];
   if(lastGoodAt===null||t-lastGoodAt>.14){history=[];lastGoodAt=null;}
   lastPitch=null;
   return {frames:[{beat,time:t,midi:null,bridgeable:frame.bridgeable===true}],pitch:null,pending:false};
  }
  const center=history.length?median(history):null;
  // Across a written leap, accept the correct new pitch class immediately
  // only if the physical pitch follows the existing register. A different
  // octave always needs confirmation, so a harmonic spike cannot rebase it.
  const intended=Number.isFinite(frame.target)&&Number.isFinite(offset)&&Math.abs(frame.raw+(frame.exact?0:offset)-frame.target)<=.8;
  const delta=center===null?Infinity:Math.abs(frame.raw-center),large=delta>=4&&!intended||delta>=9;
  if(center===null||large){
   const last=candidate.at(-1);
   if(!last||t-last.time>.11||Math.abs(frame.raw-median(candidate.map(f=>f.raw)))>1.3||t<=last.time)candidate=[frame];
   else candidate.push(frame);
   const elapsed=t-candidate[0].time,required=center===null?.032:.055;
   if(candidate.length<2||elapsed<required)return {frames:[],pitch:lastPitch,pending:true};
   // The new pitch is sustained. Preserve the observed attack, then
   // separate a leap from the previous trace rather than drawing a spike.
   const accepted=candidate.slice();candidate=[];history=[];
   const frames=accepted.map((f,i)=>point(f,i===0));
   return {frames,pitch:lastPitch,pending:false};
  }
  candidate=[];
  return {frames:[point(frame,delta>=7)],pitch:lastPitch,pending:false};
 }
 return {push,reset};
}
function referenceAt(notes,beat){
 if(!notes.length)return null;
 let l=0,r=notes.length;while(l<r){const i=(l+r)>>>1;if(notes[i].beat<=beat)l=i+1;else r=i}
 const prev=notes[l-1],next=notes[l];
 if(prev&&beat<prev.beat+prev.duration)return prev;
 if(!prev)return next;if(!next)return prev;
 return Math.abs(beat-prev.beat-prev.duration)<Math.abs(next.beat-beat)?prev:next;
}
function attackTarget(m,notes,beat){
 const current=referenceAt(notes,beat);if(!current)return null;
 // Early/later attack within a short boundary window may belong to the
 // neighbouring note. Never convert a different pitch class into a hit.
 let lo=0,hi=notes.length;while(lo<hi){const j=(lo+hi)>>>1;if(notes[j].beat<beat-.22)lo=j+1;else hi=j}
 const candidates=[];for(let i=lo;i<notes.length&&notes[i].beat<=beat+.22;i++)if(pc(notes[i].midi)===pc(m))candidates.push(notes[i]);
 return candidates.sort((a,b)=>Math.abs(a.beat-beat)-Math.abs(b.beat-beat))[0]||current;
}
function attackPitch(m,notes,beat,exact=false){const t=attackTarget(m,notes,beat);return exact||!t?m:projectPitch(m,t.midi,false);
}
function phrases(notes,verse,hasLyrics){
 const out=[];let current=[],start=null,last=null;
 const flush=()=>{if(current.length)out.push({start,end:last.beat+last.duration,items:current});current=[];start=null;last=null;};
 for(const n of notes){
   const l=lyric(n,verse);
   if(last&&(n.beat-last.beat-last.duration>.49||n.beat-start>=8))flush();
   if(hasLyrics&&!l){
     // A melisma may have no text. Do not invent a note name or repeat a syllable.
     if(last&&n.beat-last.beat-last.duration>.02)flush();
     continue;
   }
   if(start===null)start=n.beat;
   current.push({beat:n.beat,end:n.beat+n.duration,text:hasLyrics?l.text:name(n),syllabic:l?.syllabic||'single'});
   last=n;if(l?.endLine)flush();
 }
 flush();return out;
}
function phraseAt(list,beat){return list.find(p=>beat>=p.start-0.18&&beat<p.end+1e-6)||null;}
// Preview the next actual words throughout instrumental waiting measures.
// A textless sounding melisma still has no lyric, and after the last sung
// phrase there is no invented next line.
function lyricPresentation(list,notes,beat,hasLyrics){
 const phrase=phraseAt(list,beat),idx=list.indexOf(phrase),active=phrase?.items.findIndex(i=>i.beat<=beat+1e-5&&beat<i.end-1e-5)??-1;
 if(phrase&&(!hasLyrics||active>=0))return {idx,active,start:0,waiting:false,next:idx+1<list.length?idx+1:-1};
 if(hasLyrics&&!activeWindow(notes,beat,0)){
  let i=Math.max(0,idx);if(idx<0){i=list.findIndex(p=>p.end>beat);if(i<0)return {idx:-1,active:-1,start:0,waiting:false,next:-1};}
  for(;i<list.length;i++){const start=list[i].items.findIndex(n=>n.beat>beat+1e-5);
   if(start>=0)return {idx:i,active:-1,start,waiting:true,next:-1};
  }
 }
 return {idx:-1,active:-1,start:0,waiting:false,next:-1};
}
function quality(cents,d){const t=tolerance(d);return clamp(1-Math.max(0,Math.abs(cents)-t)/(t*.75+15),0,1)}
// Score only measured, matched attacks. Confidence-weighted median of a held
// note is robust to isolated vocal vibrato and does not invent a duration.
function applyTuning(result,actual,difficulty,level,notes){
 const aligned=notes&&Array.isArray(result.details)?new Set(result.details.filter(d=>['hit','early','late'].includes(d.status)).map(d=>notes[d.index]?.beat)):null;
 const measured=actual.filter(a=>a.voiceMatched&&Number.isFinite(a.cents)&&(!aligned||aligned.has(a.voiceTarget)));
 const expected=(result.matched||0)+(result.details||[]).filter(d=>d.recovered).length,missing=Math.max(0,expected-measured.length);
 // Keep at most one measurement for each expected attack (the first hit).
 const unique=new Map();for(const a of measured){const k=a.voiceTarget??a.time;if(!unique.has(k))unique.set(k,a)}
 const rows=[...unique.values()].slice(0,expected),score=rows.length?Math.round(rows.reduce((sum,a)=>sum+quality(a.cents,difficulty),0)*100/rows.length):null;
 if(score!==null)result.total=Math.round(result.total*(.78+.22*score/100));
 result.voiceTuning={score,measured:rows.length,unavailable:Math.max(missing,expected-rows.length),difficulty};
 return result;
}

// A vocal exercise has two gates: sustained accurate pitch, then genuine
// acoustic silence. An unpitched but loud frame is not a release.
function createNoteGate({difficulty='medium',exact=false,holdMs=350,releaseMs=100}={}){
 const hold=clamp(Number(holdMs)||350,200,1000)/1000,release=clamp(Number(releaseMs)||100,60,350)/1000,tol=tolerance(difficulty);
 let phase='tune',since=null,quietSince=null,badSince=null,lastTime=null,missed=false,measured=[],badReported=false,locked=null,stable=0,drop=0;
 function snapshot(extra={}){return {phase,progress:phase==='release'||phase==='done'?1:clamp(stable/hold,0,1),missed,...extra};}
 function reset({requireSilence=false,keepMiss=false}={}){
  phase=requireSilence?'reference-silence':'tune';since=quietSince=badSince=lastTime=null;stable=drop=0;measured=[];locked=null;
  if(!keepMiss){missed=false;badReported=false;}return snapshot();
 }
 function tick(frame,target){
  const t=Number(frame?.t),rms=Number(frame?.rms),floor=Math.max(.00005,Number(frame?.quietThreshold)||.002);
  if(!Number.isFinite(t)||!Number.isFinite(rms)||!Number.isInteger(target)||target<0||target>127||lastTime!==null&&t<=lastTime)return snapshot();
  const elapsed=lastTime===null?0:t-lastTime;lastTime=t;
  const gap=elapsed>.085,dt=gap?0:elapsed;
  const pitched=Number.isFinite(frame.midi)&&Number.isFinite(frame.cents)&&frame.confidence>=.78;
  const quiet=!pitched&&rms<=floor;
  const raw=pitched?frame.midi+frame.cents/100:null,drift=pitched?(projectPitch(raw,target,exact)-target)*100:null;
  if(phase==='done')return snapshot();
  if(phase==='release'||phase==='reference-silence'){
    if(gap||!quiet)quietSince=null;
    if(quiet&&quietSince===null)quietSince=t;
    if(quiet&&t-quietSince>=release){
      if(phase==='reference-silence'){phase='tune';quietSince=null;return snapshot({ready:true});}
      phase='done';return snapshot({advance:true,cents:locked.cents,heldSeconds:locked.seconds,rawMidi:locked.rawMidi});
    }
    return snapshot({drift});
  }
  if(gap){stable=drop=0;measured=[];badSince=null;since=null;}
  const good=pitched&&Math.abs(drift)<=tol+1e-6;
  if(good){
    if(since===null){since=t;stable=0;drop=0;measured=[];}
    else stable+=dt;
    drop=0;badSince=null;measured.push(Math.abs(drift));
    if(measured.length>90)measured.shift();
    if(stable>=hold){
      const sorted=measured.slice().sort((a,b)=>a-b);
      locked={cents:sorted[Math.floor(sorted.length/2)]||0,seconds:stable,rawMidi:frame.midi};
      phase='release';quietSince=null;return snapshot({locked:true,drift});
    }
  }else if(pitched){
    // Brief slides/vibrato do not spoil the attempt or count towards the dwell.
    if(since!==null){drop+=dt;if(drop>.055){since=null;stable=drop=0;measured=[];}}
    if(badSince===null)badSince=t;
    if(t-badSince>=.14&&!badReported){badReported=missed=true;return snapshot({missedNow:true,rawMidi:frame.midi,drift});}
  }else{
    badSince=null;
    if(since!==null){drop+=dt;if(drop>.055||quiet){since=null;stable=drop=0;measured=[];}}
  }
  phase=stable>0?'hold':'tune';return snapshot({drift});
 }
 return {tick,reset,get state(){return snapshot();}};
}
// Original renderer: a second, measured-duration layer above the written
// bars. Only snap pitches within the selected tuning tolerance; misses retain
// their sung pitch lane. Short audible dropouts follow the shared trace rule.
function sungBars(trace,notes,difficulty,exact=false,minimum=-Infinity,maximum=Infinity){
 const bars=[];let previous=null;
 const classify=(f,beat)=>{
  const t=referenceAt(notes,beat),target=t&&beat>=t.beat-1e-8&&beat<t.beat+t.duration?t:null;
  if(!target)return null;
  const m=f.mapped?f.midi:projectPitch(f.midi,target.midi,exact),cents=Math.abs((m-target.midi)*100);
  return {pitch:cents<=tolerance(difficulty)+1e-6?target.midi:Math.round(m),hit:cents<=tolerance(difficulty)+1e-6,quality:cents<=tolerance(difficulty)+1e-6?'good':cents<=100?'near':'far',target:target.beat};
 };
 function piece(start,end,f){
  if(!(end>start)||end<minimum||start>maximum)return;
  // Split precisely at note/rest boundaries; an early/late reading must
  // never fill the adjacent written bar as if that note were correct.
  let lo=0,hi=notes.length;while(lo<hi){const j=(lo+hi)>>>1;if(notes[j].beat+notes[j].duration<=start)lo=j+1;else hi=j}
  for(let i=lo;i<notes.length&&notes[i].beat<end;i++){
   const n=notes[i],a=Math.max(start,n.beat,minimum),b=Math.min(end,n.beat+n.duration,maximum);
   if(b<=a)continue;const q=classify(f,(a+b)/2);if(!q)continue;
   const last=bars.at(-1);
   if(last&&Math.abs(last.end-a)<1e-6&&last.pitch===q.pitch&&last.quality===q.quality&&last.target===q.target)last.end=b;
   else bars.push({start:a,end:b,...q});
  }
 }
 for(const f of trace||[]){
  if(!Number.isFinite(f.midi)){if(!f.bridgeable)previous=null;continue;}
  if(previous&&canJoinTrace(previous,f)&&f.beat>=previous.beat&&f.beat-previous.beat<=1&&Math.abs(f.midi-previous.midi)<7){
   const mid=(previous.beat+f.beat)/2;piece(previous.beat,mid,previous);piece(mid,f.beat,f);
  }
  previous=f;
 }
 return bars;
}
function glassBar(ctx,x,y,w,h,topColor,bottomColor,edge,glow=false){
 if(w<=0||h<=0)return;
 const r=Math.min(w/2,h*.45,7);ctx.save();
 ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);
 if(glow){ctx.shadowColor=edge;ctx.shadowBlur=6;}
 const grad=ctx.createLinearGradient?.(0,y,0,y+h);
 if(grad?.addColorStop){grad.addColorStop(0,topColor);grad.addColorStop(.46,topColor);grad.addColorStop(1,bottomColor);}
 ctx.fillStyle=grad?.addColorStop?grad:bottomColor;ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle=edge;ctx.lineWidth=.85;ctx.stroke();
 if(w>5&&h>5){ctx.clip();ctx.fillStyle='rgba(255,255,255,.18)';ctx.fillRect(x+1,y+1,w-2,Math.max(1,h*.22));}
 ctx.restore();
}
function vocalGlint(ctx,x,y,h,time,reduced,burst=false){
 const radius=Math.max(3,Math.min(10,h*.5)),pulse=reduced?1:.75+.25*Math.sin(time*8);
 ctx.save();ctx.globalAlpha=pulse;ctx.shadowColor='#9dffe0';ctx.shadowBlur=reduced?0:10;
 ctx.fillStyle='#ddfff3';ctx.beginPath();ctx.arc(x,y,radius*.3,0,Math.PI*2);ctx.fill();
 if(!reduced){for(let i=0;i<5;i++){const phase=(time*1.6+i*.21)%1,angle=i*2.399,dist=(burst?1.8:1)*radius*(.6+phase);ctx.globalAlpha=(1-phase)*.75;ctx.beginPath();ctx.arc(x+Math.cos(angle)*dist,y+Math.sin(angle)*dist,1.15*(1-phase)+.4,0,Math.PI*2);ctx.fill();}}
 ctx.restore();
}
function draw(ctx,w,h,state){
 const {notes,beat,zoom,labels,verse,hasLyrics,trace,marks,difficulty,exact,gate,targetIndex,livePitch,guided}=state;
 const barMode=state.display==='bars',labelRows=[];
 const left=Math.max(64,w*.28),right=12,top=16,bottom=Math.max(top+40,h-18);
 const center=(top+bottom)/2,ref=referenceAt(notes,beat),at=ref?.midi??60;
 const scale=Math.max(0.5,Math.min(1.7,(Number(zoom)||100)/100));
 const range=state.range||pitchRange(notes,h,zoom),span=range.span,unit=(bottom-top)/span;
 const px=Math.max(23,(w-left-right)/(5.5/scale)),xAt=b=>left+(b-beat)*px;
 // Center on a smoothed visual range. The target always stays in the chart.
 const origin=range.center,yAt=m=>center-(m-origin)*unit;
 ctx.fillStyle='#111f32';ctx.fillRect(0,0,w,h);
 ctx.save();ctx.beginPath();ctx.rect(0,top,w,bottom-top);ctx.clip();
 for(let m=Math.floor(origin-span/2);m<=Math.ceil(origin+span/2);m++){
   const y=yAt(m);ctx.strokeStyle=pc(m)===0?'#344d65':'#23364b';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();
 }
 if(guided&&notes[targetIndex]){
   const target=notes[targetIndex],height=Math.max(4,unit*tolerance(difficulty)/50),y=yAt(target.midi)-height/2;
   ctx.fillStyle='rgba(87,214,165,.13)';ctx.fillRect(0,y,w,height);
   ctx.strokeStyle='rgba(126,234,200,.42)';ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.moveTo(0,y+height);ctx.lineTo(w,y+height);ctx.stroke();
 }
 for(let b=Math.floor(beat-left/px);b<beat+(w-left)/px;b++){
   ctx.strokeStyle='#25394f';ctx.beginPath();ctx.moveTo(xAt(b),top);ctx.lineTo(xAt(b),bottom);ctx.stroke();
 }
 let lo=0,hi=notes.length;const firstBeat=beat-left/px;while(lo<hi){const j=(lo+hi)>>>1;if(notes[j].beat+notes[j].duration<firstBeat)lo=j+1;else hi=j}
 for(let i=lo;i<notes.length&&notes[i].beat<=beat+(w-left)/px;i++){
   const n=notes[i],x=xAt(n.beat),end=xAt(n.beat+n.duration),height=Math.max(6,unit*.74),y=yAt(n.midi)-height/2;
   if(end<0||x>w||y>bottom||y+height<top)continue;
   const cw=Math.max(3,end-x-2),mark=marks?.get(i);
   const active=n.beat<=beat+.001&&beat<n.beat+n.duration;
   ctx.fillStyle=mark==='miss'||mark==='wrong'?'#d85c71':mark==='corrected'||mark==='early'||mark==='late'?'#e7a14f':mark==='hit'?'#57d6a5':active?'#8be2f0':'#577fbd';
   if(barMode)glassBar(ctx,x+1,y,cw,height,active?'#467e98':'#344e75',mark==='miss'||mark==='wrong'?'#6c2b43':mark==='corrected'||mark==='early'||mark==='late'?'#725335':mark==='hit'?'#245e54':'#24394f',active?'#a1e2ed':'#6386b1');else{ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x+1,y,cw,height,Math.min(6,height*.32));else ctx.rect(x+1,y,cw,height);ctx.fill();}
   if(gate&&i===targetIndex){
     const fill=Math.max(0,cw*gate.progress);
     if(fill>0){ctx.save();ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x+1,y,cw,height,Math.min(6,height*.32));else ctx.rect(x+1,y,cw,height);ctx.clip();ctx.fillStyle=gate.missed?'#e7a14f':'#57d6a5';ctx.fillRect(x+1,y,fill,height);ctx.restore();}
     if(gate.phase==='release'){ctx.font='700 '+Math.max(14,Math.min(24,height+3))+'px system-ui';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='#b1ffe4';ctx.fillText('✓',x+cw+5,y+height/2);}
   }
   const label=labels?(hasLyrics?lyric(n,verse)?.text||'':name(n)):'';
   if(label&&height>=9){ctx.font='600 '+Math.min(15,Math.max(9,height*.69))+'px system-ui';if(ctx.measureText(label).width+8<cw){if(barMode)labelRows.push({label,x:x+cw/2,y:y+height/2,font:ctx.font});else{ctx.fillStyle='#102035';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,x+cw/2,y+height/2);}}}
 }
 if(barMode){
  const bars=sungBars(trace,notes,difficulty,exact,beat-left/px,beat+(w-left)/px),time=Number(state.animationTime)||0;
  let front=null;
  for(const b of bars){
   const x=xAt(b.start),end=xAt(b.end),height=Math.max(6,unit*.74)*(b.hit?1:.65),y=yAt(b.pitch)-height/2;
   if(y>bottom||y+height<top||end<=x)continue;
   const tone=b.quality==='good'?['#c3fff1','#209e81','#b7ffe7']:b.quality==='near'?['#ffdcaa','#a96b2d','#ffe0b0']:['#ffb8bf','#a64459','#ffc3c9'];
   glassBar(ctx,x,y,Math.max(.5,end-x),height,...tone,b.hit);
   if(b.hit)front={b,x:end,y:y+height/2,height};
  }
  if(front&&state.effects!==false){
   const last=trace?.at(-1),recent=last&&Number.isFinite(last.midi)&&Number.isFinite(livePitch)&&Math.abs(front.b.end-last.beat)<.035;
   const target=notes.find(n=>n.beat===front.b.target),i=target?notes.indexOf(target):-1;
   const finished=target&&marks?.get(i)==='hit'&&front.b.end>=target.beat+target.duration-.08&&beat>=target.beat+target.duration&&beat-target.beat-target.duration<.45;
   const coverage=target?bars.filter(b=>b.hit&&b.target===target.beat).reduce((s,b)=>s+b.end-b.start,0)/target.duration:0;
   if(recent||finished&&coverage>=.9)vocalGlint(ctx,front.x,front.y,front.height,time,state.reducedMotion,!!finished);
  }
  for(const l of labelRows){ctx.font=l.font;ctx.textAlign='center';ctx.textBaseline='middle';ctx.strokeStyle='#132b41';ctx.lineWidth=2.4;ctx.strokeText?.(l.label,l.x,l.y);ctx.fillStyle='#f9ffff';ctx.fillText(l.label,l.x,l.y);}
 }else{
 let prev=null;ctx.lineWidth=2.7;ctx.lineCap='round';
 for(const f of trace||[]){
   if(!Number.isFinite(f.midi)){if(!f.bridgeable)prev=null;continue}
   const x=xAt(f.beat),target=referenceAt(notes,f.beat),m=f.mapped?f.midi:projectPitch(f.midi,target?.midi,exact),rawY=yAt(m),y=clamp(rawY,top+2,bottom-2);
   if(x<0||x>w){prev=null;continue}
   const cents=target?(m-target.midi)*100:Infinity,good=Math.abs(cents)<=tolerance(difficulty);
   ctx.strokeStyle=good?'#afffe5':'#ffd18d';ctx.fillStyle=ctx.strokeStyle;
   if(prev&&canJoinTrace(prev,f)&&rawY>=top&&rawY<=bottom&&prev.inRange&&Math.abs(m-prev.m)<7&&f.beat>=prev.beat-.001&&f.beat-prev.beat<=1){ctx.beginPath();ctx.moveTo(prev.x,prev.y);ctx.lineTo(x,y);ctx.stroke();}
   else {ctx.beginPath();ctx.arc(x,y,2,0,Math.PI*2);ctx.fill();}
   prev={x,y,m,inRange:rawY>=top&&rawY<=bottom,time:f.time,beat:f.beat};
 }
 }
 ctx.restore();ctx.strokeStyle='#edf7fd';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(left,top);ctx.lineTo(left,bottom);ctx.stroke();
 ctx.fillStyle='#edf7fd';ctx.beginPath();ctx.moveTo(left-5,top);ctx.lineTo(left+5,top);ctx.lineTo(left,top+7);ctx.fill();
 if(Number.isFinite(livePitch)&&(guided?notes[targetIndex]:ref)){
   const target=guided?notes[targetIndex]:ref,mapped=state.livePitchMapped?livePitch:displayPitch(livePitch,target.midi,state.visualOffset,exact).pitch,cents=(mapped-target.midi)*100;
   const radius=clamp(Math.round(Math.min(w,h)*.029),9,15),rawY=yAt(mapped),y=clamp(rawY,top+radius+2,bottom-radius-2),x=left-2;
   const good=Math.abs(cents)<=tolerance(difficulty);
   if(barMode){
    const cy=clamp(yAt(good?target.midi:Math.round(mapped)),top+5,bottom-5),hh=Math.max(6,unit*.74)*(good?1:.65),ww=Math.max(10,Math.min(18,hh*1.6));
    const tone=good?['#c3fff1','#209e81','#b7ffe7']:Math.abs(cents)<=100?['#ffdcaa','#a96b2d','#ffe0b0']:['#ffb8bf','#a64459','#ffc3c9'];
    glassBar(ctx,x-ww/2,cy-hh/2,ww,hh,...tone,good);
   }else{
    ctx.save();ctx.shadowBlur=14;ctx.shadowColor=good?'#6df6c9':'#ffd18d';ctx.fillStyle=good?'#70efc5':'#ffd18d';ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle='#ffffff';ctx.lineWidth=2;ctx.stroke();
    if(rawY<top||rawY>bottom){ctx.fillStyle='#111f32';ctx.font='700 '+Math.round(radius*1.3)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(rawY<top?'↑':'↓',x,y);}
    ctx.restore();
   }
 }
 ctx.font='600 10px system-ui';ctx.textAlign='left';ctx.textBaseline='top';ctx.fillStyle='#98b0c9';
 const target=ref&&!hasLyrics?name(ref)+(exact?' '+(root.PracticaPitchLabels?.octave(ref.midi)??Math.floor(ref.midi/12)-2):''):'';
 ctx.fillText(target,8,2);
 return {reference:ref,line:left};
}
const api={melody,sourceChoices,sungLine,pitchRange,activeWindow,nextVocal,upper,lyric,verses,phrases,phraseAt,lyricPresentation,name,pc,projectPitch,referenceAt,displayPitch,attackTarget,attackPitch,tolerance,quality,applyTuning,createNoteGate,createVisualPitchFilter,canJoinTrace,sungBars,draw};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PracticaVoice=api;
})(typeof globalThis==='object'?globalThis:this);
