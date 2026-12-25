/* Práctica: isolated vocal melody, octave-relative pitch and horizontal singing view.
   No audio is stored; the displayed trace consists only of transient pitch readings. */
(function(root){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const pc=m=>((m%12)+12)%12;
const noteNames=['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'];
const valid=n=>Number.isInteger(n?.midi)&&n.midi>=0&&n.midi<=127&&Number.isFinite(n.beat)&&Number.isFinite(n.duration)&&n.duration>0;
const key=n=>[n.voiceKey||'',n.beat,n.midi,n.duration].join('|');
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
function melody(piece){
 const indexed=(piece?.tracks||[]).map((t,index)=>({t,index})).filter(({t,index})=>!t.compositeTrack&&!t.pianoHand&&!t.reduction&&t.notes?.some(valid)&&(piece.id!=='chords'||index===0));
 if(!indexed.length)return null;
 const counts=indexed.map(({t,index})=>({t,index,count:t.notes.filter(n=>syllables(n).length).length}));
 counts.sort((a,b)=>b.count-a.count);
 const sung=counts[0].count>0?counts[0]:null;
 // A lyric-bearing part is the melody source, even if a different piano
 // voice lies higher. Follow that voice through instrumental gaps and melismas.
 const pool=sung?[sung.t]:piece.midiFormat===2?[indexed[0].t]:
   piece.id==='chords'?[piece.tracks[0]]:indexed.map(x=>x.t);
 let chosen=upper(pool.flatMap(t=>t.notes));
 if(sung){
   const explicit=upper(sung.t.notes.filter(n=>syllables(n).length));
   // In chords, the note carrying text is authoritative rather than the top note.
   const byBeat=new Map(explicit.map(n=>[n.beat,n]));
   chosen=upper([...sung.t.notes.filter(n=>!byBeat.has(n.beat)),...explicit]);
 }
 if(!chosen.length)return null;
 // upper() copies working notes. Preserve identity of the original event
 // even when an overlap is trimmed or the lyric-bearing chord note chosen.
 const selected=new Map(chosen.map(n=>[n.sourceKey||key(n),n]));
 const remaining=indexed.filter(x=>piece.midiFormat!==2||x.index===indexed[0].index).map(({t})=>({...t,notes:t.notes.flatMap(n=>{const sung=selected.get(key(n));if(!sung)return [n];const end=sung.beat+sung.duration,originalEnd=n.beat+n.duration;return originalEnd>end+1e-5?[{...n,beat:end,duration:originalEnd-end}]:[];})})).filter(t=>t.notes.length);
 return {notes:chosen,remaining,verses:verses(sung?[sung.t]:pool),hasLyrics:!!sung,source:sung?.t.name||'Voz superior'};
}
function projectPitch(raw,target,exact=false){
 if(!Number.isFinite(raw)||!Number.isFinite(target))return raw;
 return exact?raw:raw+12*Math.round((target-raw)/12);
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
function quality(cents,d){const t=tolerance(d);return clamp(1-Math.max(0,Math.abs(cents)-t)/(t*.75+15),0,1)}
// Score only measured, matched attacks. Confidence-weighted median of a held
// note is robust to isolated vocal vibrato and does not invent a duration.
function applyTuning(result,actual,difficulty,level,notes){
 const aligned=notes&&Array.isArray(result.details)?new Set(result.details.filter(d=>['hit','early','late'].includes(d.status)).map(d=>notes[d.index]?.beat)):null;
 const measured=actual.filter(a=>a.voiceMatched&&Number.isFinite(a.cents)&&(!aligned||aligned.has(a.voiceTarget)));
 const expected=result.matched||0,missing=Math.max(0,expected-measured.length);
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
function draw(ctx,w,h,state){
 const {notes,beat,zoom,labels,verse,hasLyrics,trace,marks,difficulty,exact,gate,targetIndex}=state;
 const left=Math.max(64,w*.28),right=12,top=16,bottom=Math.max(top+40,h-18);
 const center=(top+bottom)/2,ref=referenceAt(notes,beat),at=ref?.midi??60;
 const scale=Math.max(0.5,Math.min(1.7,(Number(zoom)||100)/100));
 const span=Math.max(8,Math.min(30,(h<300?12:18)/scale)),unit=(bottom-top)/span;
 const px=Math.max(23,(w-left-right)/(5.5/scale)),xAt=b=>left+(b-beat)*px;
 // Center on a smoothed visual range. The target always stays in the chart.
 const origin=Number.isFinite(state.center)?state.center:at,yAt=m=>center-(m-origin)*unit;
 ctx.fillStyle='#111f32';ctx.fillRect(0,0,w,h);
 ctx.save();ctx.beginPath();ctx.rect(0,top,w,bottom-top);ctx.clip();
 for(let m=Math.floor(origin-span/2);m<=Math.ceil(origin+span/2);m++){
   const y=yAt(m);ctx.strokeStyle=pc(m)===0?'#344d65':'#23364b';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();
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
   ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x+1,y,cw,height,Math.min(6,height*.32));else ctx.rect(x+1,y,cw,height);ctx.fill();
   if(gate&&i===targetIndex){
     const fill=Math.max(0,cw*gate.progress);
     if(fill>0){ctx.save();ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x+1,y,cw,height,Math.min(6,height*.32));else ctx.rect(x+1,y,cw,height);ctx.clip();ctx.fillStyle=gate.missed?'#e7a14f':'#57d6a5';ctx.fillRect(x+1,y,fill,height);ctx.restore();}
     if(gate.phase==='release'){ctx.font='700 '+Math.max(14,Math.min(24,height+3))+'px system-ui';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='#b1ffe4';ctx.fillText('✓',x+cw+5,y+height/2);}
   }
   const label=labels?(hasLyrics?lyric(n,verse)?.text||'':name(n)):'';
   if(label&&height>=9){ctx.font='600 '+Math.min(15,Math.max(9,height*.69))+'px system-ui';if(ctx.measureText(label).width+8<cw){ctx.fillStyle='#102035';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,x+cw/2,y+height/2);}}
 }
 let prev=null;ctx.lineWidth=2.7;ctx.lineCap='round';
 for(const f of trace||[]){
   if(!Number.isFinite(f.midi)){prev=null;continue}
   const x=xAt(f.beat),target=referenceAt(notes,f.beat),m=projectPitch(f.midi,target?.midi,exact),y=yAt(m);
   if(x<0||x>w){prev=null;continue}
   const cents=target?(m-target.midi)*100:Infinity,good=Math.abs(cents)<=tolerance(difficulty);
   ctx.strokeStyle=good?'#afffe5':'#ffd18d';ctx.fillStyle=ctx.strokeStyle;
   if(prev&&f.time-prev.time<=.13&&Math.abs(f.beat-prev.beat)<.55){ctx.beginPath();ctx.moveTo(prev.x,prev.y);ctx.lineTo(x,y);ctx.stroke();}
   else {ctx.beginPath();ctx.arc(x,y,2,0,Math.PI*2);ctx.fill();}
   prev={x,y,time:f.time,beat:f.beat};
 }
 ctx.restore();ctx.strokeStyle='#edf7fd';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(left,top);ctx.lineTo(left,bottom);ctx.stroke();
 ctx.fillStyle='#edf7fd';ctx.beginPath();ctx.moveTo(left-5,top);ctx.lineTo(left+5,top);ctx.lineTo(left,top+7);ctx.fill();
 ctx.font='600 10px system-ui';ctx.textAlign='left';ctx.textBaseline='top';ctx.fillStyle='#98b0c9';
 const target=ref&&!hasLyrics?name(ref)+(exact?' '+(Math.floor(ref.midi/12)-1):''):'';
 ctx.fillText(target,8,2);
 return {reference:ref,line:left};
}
const api={melody,upper,lyric,verses,phrases,phraseAt,name,pc,projectPitch,referenceAt,attackTarget,attackPitch,tolerance,quality,applyTuning,createNoteGate,draw};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PracticaVoice=api;
})(typeof globalThis==='object'?globalThis:this);
