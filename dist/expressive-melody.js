/* Playback-only melodic-role analysis. Independent of notation, tempo,
   scoring, stored track levels, MIDI velocities and automatic pedal. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.PracticaMelody=api})(typeof globalThis==='undefined'?this:globalThis,function(){
'use strict';
const EPS=1e-6,clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),finite=Number.isFinite,avg=a=>a.length?a.reduce((s,n)=>s+n,0)/a.length:0;
const noteOf=n=>n?.note&&finite(n.note.beat)?n.note:n;
const duration=n=>finite(n.writtenDuration)&&n.writtenDuration>0?n.writtenDuration:finite(n.duration)&&n.duration>0?n.duration:finite(n.writtenEnd)&&n.writtenEnd>n.beat?n.writtenEnd-n.beat:finite(n.end)&&n.end>n.beat?n.end-n.beat:0;
const physical=n=>String(n.xmlPart??n.partId??n.trackId??(n.midiTrack!=null?'midi:'+n.midiTrack+':'+(n.midiChannel??''):n.expressionGroup??n.timbre??'default'));
const voice=n=>String(n.voiceKey??(n.voice!=null||n.staff!=null?'staff:'+String(n.staff??'')+':voice:'+String(n.voice??''):n.hand??'unwritten'));
const muted=n=>n.percussion||n.mixMuted||n.mute||n.muted||n.volume===0||n.level===0||n.playback?.songGain===0;
const writtenAccent=n=>{const x=n.expr||{},p=n.playback||{};return !!(x.accent||x.strongAccent||x.wedge||p.noteDynamic||p.accidentalDynamic||p.quickDecay||finite(p.endVelocity)||(['fp','sf','sfp','sfz','rfz'].includes(x.dyn)));};
function mechanical(ns){
 if(ns.length<8||!ns.every(n=>n.playback?.measuredVelocity&&finite(n.playback.velocity)))return false;
 let lo=127,hi=0;for(const n of ns){lo=Math.min(lo,n.playback.velocity);hi=Math.max(hi,n.playback.velocity);}
 if(hi-lo>2)return false;
 return [1,.5,.25,.125,1/3,1/6,1/12].some(q=>ns.every(n=>Math.abs(n.beat/q-Math.round(n.beat/q))<.035&&Math.abs(duration(n)/q-Math.round(duration(n)/q))<.045));
}
function lower(arr,x){let l=0,r=arr.length;while(l<r){const m=(l+r)>>>1;if(arr[m].beat<x)l=m+1;else r=m;}return l;}
function median(xs){if(!xs.length)return 0;const a=xs.slice().sort((x,y)=>x-y),i=(a.length-1)/2;return (a[Math.floor(i)]+a[Math.ceil(i)])/2;}
function repeatedPattern(ns){
 if(ns.length<6)return 0;
 // Repeated pitch-interval AND rhythmic cells, independent of transposition.
 // Normal rhythmic repetition without pitch repetition is not enough.
 const transitions=ns.slice(1).map((n,i)=>[Math.round(n.midi-ns[i].midi),Math.round((n.beat-ns[i].beat)*24),Math.round(duration(ns[i])*24)].join(':'));
 let best=0;
 for(let p=2;p<=Math.min(8,Math.floor(transitions.length/2));p++){
  let same=0,count=0;for(let i=p;i<transitions.length;i++){count++;if(transitions[i]===transitions[i-p])same++;}
  if(count>=3)best=Math.max(best,same/count);
 }
 return best;
}
function makeStreams(notes,bass){
 const groups=new Map();
 for(const n of notes){const id=physical(n)+'|'+voice(n);if(!groups.has(id))groups.set(id,[]);groups.get(id).push(n);}
 const streams=[];
 for(const [id,group] of groups){
  group.sort((a,b)=>a.beat-b.beat||b.midi-a.midi);
  const measured=group.some(n=>n.playback?.measuredVelocity)&&!mechanical(group);
  const onsets=[];for(const n of group){const last=onsets.at(-1);if(last&&Math.abs(last[0].beat-n.beat)<EPS)last.push(n);else onsets.push([n]);}
  const known=group.some(n=>n.voiceKey||n.voice!=null||n.hand);
  const lanes=[];
  if(known){
   // A written voice is authoritative even when two staves cross.
   // Within a chord the highest sounding member carries its top contour.
   lanes.push(onsets.map(g=>g[0]));
  }else{
   // Polyphonic MIDI without explicit voices: a long sounding upper pedal
   // remains its own lane, not the next attack in a rapidly moving bass.
   // Greedy time/pitch continuity, bounded to eight simultaneous strands.
   for(const g of onsets){const used=new Set();
    for(const n of g){
     let best=-1,cost=Infinity;
     for(let i=0;i<lanes.length;i++){if(used.has(i))continue;const p=lanes[i].at(-1),gap=n.beat-(p.beat+duration(p));if(gap<-.02)continue;
      const d=Math.abs(n.midi-p.midi)+Math.min(12,gap*1.6)+Math.min(3,Math.abs(Math.log2(Math.max(.0625,duration(n))/Math.max(.0625,duration(p)))));
      if(d<cost){best=i;cost=d;}
     }
     if((best<0||cost>15)&&lanes.length<8){best=lanes.length;lanes.push([]);}
     if(best>=0){lanes[best].push(n);used.add(best);}
    }
   }
  }
  for(const [j,lane] of lanes.entries()){
   if(!lane.length)continue;
   const rank=median(lane.map(n=>finite(n.voiceRank)?n.voiceRank:null).filter(finite))||Number(String(lane[0].voiceKey||'').split(':').at(-1))||1;
   const name=String(lane[0].sourceName??lane[0].trackName??lane[0].name??'').toLowerCase();
   streams.push({id:id+'|'+j,notes:lane,group,measured,known,rank,bass:bass?bass(lane[0]):lane[0].hand==='left'||/:2:[^:]+$/.test(lane[0].voiceKey||''),explicit:/\b(solo|melod[ií]a|melody|soprano|cantus)\b/i.test(name),chords:onsets.filter(g=>g.length>1).length/Math.max(1,onsets.length)});
  }
 }
 return streams;
}
function rangeNotes(ns,a,b){
 let i=Math.max(0,lower(ns,a)-1);while(i>0&&ns[i-1].beat+duration(ns[i-1])>a+EPS)i--;
 const out=[];for(;i<ns.length&&ns[i].beat<b-EPS;i++)if(ns[i].beat+duration(ns[i])>a+EPS)out.push(ns[i]);return out;
}
function features(s,a,b){
 const ns=rangeNotes(s.notes,a,b),span=Math.max(1,b-a);
 if(!ns.length)return null;
 const attacks=ns.filter(n=>n.beat>=a-EPS),steps=[],motions=[],gaps=[];
 for(let i=1;i<ns.length;i++){const p=ns[i-1],n=ns[i],delta=Math.abs(n.midi-p.midi);motions.push(delta>0?1:0);if(delta>0)steps.push(delta);gaps.push(Math.max(0,n.beat-p.beat-duration(p)));}
 const cover=Math.min(1,ns.reduce((sum,n)=>sum+Math.max(0,Math.min(b,n.beat+duration(n))-Math.max(a,n.beat)),0)/span);
 const movement=avg(motions),stepwise=steps.length?steps.filter(d=>d<=5).length/steps.length:0;
 const connected=gaps.length?gaps.filter(g=>g<.8).length/gaps.length:0;
 const rate=attacks.length/span,pitch=median(ns.map(n=>n.midi)),pitches=new Set(ns.map(n=>n.midi));
 const dur=median(ns.map(duration)),varied=new Set(ns.map(n=>Math.round(duration(n)*24))).size>1?1:0;
 const motion=clamp(steps.length/3,0,1)*(.55+.45*movement),pat=repeatedPattern(ns);
 // A high long pad containing almost no attacks is distinct from a
 // sustained endpoint of a locally moving melodic line.
 const pad=(pitches.size<=2&&rate<.45&&dur>=1.8)?1:0;
 const pulsePenalty=rate>2.65?Math.min(.6,(rate-2.65)*.22):0;
 const ostinato=pat>.7&&rate>=1.25&&varied===0?Math.min(.80,(pat-.55)*1.8):0;
 const base=.38*cover+.62*motion+.34*stepwise+.22*connected+.16*clamp(rate/.85,0,1)+.14*varied-.72*pad-pulsePenalty-ostinato-.12*s.chords+(s.explicit?.32:0)+(s.rank===1?.12:-.12)-(s.bass?.10:0);
 return {pitch,base,cover,motion,pad,pat,rate,attacks};
}
function windowsFor(end,clock){
 // Half-measure windows keep the choice locally meaningful, but are never
 // a notation edit. Fallback is two quarter-note beats.
 const out=[];let a=0;
 for(let i=0;a<end-EPS&&i<25000;i++){
  const p=clock?.pulseAt?.(a),meter=p?.unit*p?.count;
  let step=finite(meter)&&meter>0?clamp(meter/2,1.5,3):2;
  if(finite(p?.start)&&p.start<a-EPS&&finite(p?.next)&&p.next>a+EPS&&p.next<a+step)step=p.next-a;
  const b=Math.min(end,a+Math.max(.25,step));out.push({a,b});a=b;
 }
 return out;
}
function analyze(rows,{clock,endBeat,bass}={}){
 const flat=[];for(const r of rows||[]){if(Array.isArray(r?.notes)){for(const n of r.notes)flat.push(n);}else flat.push(noteOf(r));}
 const ordered=flat.filter(n=>n&&finite(n.beat)&&finite(n.midi)&&duration(n)>0&&!muted(n)).slice().sort((a,b)=>a.beat-b.beat||a.midi-b.midi);
 const lead=new Set(),roles=new Map(),gains=new Map(),confidenceByNote=new Map(),locked=new Set(),melody=[],segments=[];
 const result={lead,melody,roles,gains,segments,confidence:0,gainFor:n=>gains.get(noteOf(n))??1,isBacking:n=>roles.get(noteOf(n))==='backing'};
 if(ordered.length<5||ordered.length>50000)return result;
 const end=finite(endBeat)&&endBeat>0?endBeat:ordered.reduce((m,n)=>Math.max(m,n.beat+duration(n)),0);
 const streams=makeStreams(ordered,bass),windows=windowsFor(end,clock);
 if(!streams.length||streams.length>256||!windows.length||windows.length*streams.length>500000)return result;
 const byPhysical=new Map();for(const n of ordered){const k=physical(n);if(!byPhysical.has(k))byPhysical.set(k,[]);byPhysical.get(k).push(n);}
 for(const ns of byPhysical.values())if(ns.some(n=>n.playback?.measuredVelocity)&&!mechanical(ns))for(const n of ns)locked.add(n);
 // Viterbi-style local continuity. At each window candidate pitch is
 // evaluated relative to other sounding lines, not absolute instrument range.
 // The return of a lower octave transposed or crossing voice is not an
 // automatic reason to abandon its melodic trajectory.
 const frames=[];let previous=-1,previousScore=0;
 for(const w of windows){
  const center=(w.a+w.b)/2,wide=Math.max(3.5,(w.b-w.a)*2),local=streams.map(s=>features(s,Math.max(0,center-wide),Math.min(end,center+wide)));
  const active=streams.map(s=>rangeNotes(s.notes,w.a,w.b).length>0);
  const sounding=local.map((f,i)=>f&&active[i]?f.pitch:null).filter(finite),lo=Math.min(...sounding),hi=Math.max(...sounding);
  const scores=local.map((f,i)=>{
   if(!f||!active[i])return -Infinity;
   const prior=hi>lo?.47*clamp((f.pitch-lo)/(hi-lo),0,1):.22;
   return f.base+prior+(i===previous?.30:0);
  });
  const ranked=scores.map((s,i)=>({s,i})).filter(v=>finite(v.s)).sort((a,b)=>b.s-a.s);
  const top=ranked[0],margin=top?top.s-(ranked[1]?.s??top.s-.7):0;
  let chosen=top&&top.s>=.94&&(!ranked[1]||margin>=.09||top.i===previous&&previousScore>=.90)?top.i:-1;
  // Do not jump voices merely because an already-connected main voice is
  // holding its cadential note. A clearly stronger alternative wins after
  // enough movement, rather than at a single chord crossing.
  if(previous>=0&&active[previous]&&local[previous]&&top&&top.i!==previous&&scores[previous]>=.83&&top.s-scores[previous]<.50)chosen=previous;
  const winner=chosen>=0?local[chosen]:null;
  if(winner&&winner.pad&&winner.motion<.2&&chosen!==previous)chosen=-1;
  const score=chosen>=0?scores[chosen]:0,certainty=chosen>=0?clamp(.65+Math.max(0,score-(ranked.find(r=>r.i!==chosen)?.s??score-.7))*.55,.60,1):0;
  frames.push({...w,chosen,certainty});previous=chosen;previousScore=score;
 }
 // Resolve isolated one-window octave crossings/gaps between the same
 // audible trajectory without crossing genuine silence.
 for(let i=1;i<frames.length-1;i++){const a=frames[i-1],b=frames[i],c=frames[i+1];if(a.chosen>=0&&a.chosen===c.chosen&&b.chosen!==a.chosen&&rangeNotes(streams[a.chosen].notes,b.a,b.b).length){b.chosen=a.chosen;b.certainty=Math.min(a.certainty,c.certainty)*.95;}}
 const selected=new Map();for(const f of frames){if(f.chosen<0)continue;const s=streams[f.chosen];for(const n of rangeNotes(s.notes,f.a,f.b)){const d=Math.max(0,Math.min(f.b,n.beat+duration(n))-Math.max(f.a,n.beat));let e=selected.get(n)||{overlap:0,certainty:0};e.overlap+=d;e.certainty=Math.max(e.certainty,f.certainty);selected.set(n,e);}segments.push({start:f.a,end:f.b,voice:s.id,confidence:f.certainty});}
 // The full held note stays lead if supported by a meaningful part of its
 // duration. Duplicated or simultaneous chord members are not classified
 // independently as melody.
 for(const [n,e] of selected){if(e.overlap+EPS>=Math.min(duration(n)*.35,1)){lead.add(n);confidenceByNote.set(n,e.certainty);}}
 melody.push(...[...lead].sort((a,b)=>a.beat-b.beat||b.midi-a.midi));
 if(melody.length<3){lead.clear();melody.length=0;segments.length=0;return result;}
 result.confidence=avg([...confidenceByNote.values()]);
 // Integrate note-overlap and concurrent backing density in a linear
 // sweep. Never apply per-track normalization or boost during solo/rest.
 const changes=[];for(const n of ordered){const l=lead.has(n);const c=l?(confidenceByNote.get(n)??result.confidence):0;changes.push({at:n.beat,l:l?1:0,b:l?0:1,c},{at:n.beat+duration(n),l:l?-1:0,b:l?0:-1,c:-c});}
 changes.sort((a,b)=>a.at-b.at);let l=0,b=0,c=0,t=changes[0]?.at??0,back=0,confidence=0,density=0;const ints=[{t,back,confidence,density,l,b,c}];
 for(let i=0;i<changes.length;){const at=changes[i].at,dt=Math.max(0,at-t);if(l>0&&b>0){back+=dt;confidence+=dt*clamp(c/l,0,1);density+=dt*Math.min(4,Math.log2(b+1));}while(i<changes.length&&Math.abs(changes[i].at-at)<EPS){l+=changes[i].l;b+=changes[i].b;c+=changes[i].c;i++;}t=at;ints.push({t,back,confidence,density,l,b,c});}
 const integrals=x=>{let lo=0,hi=ints.length;while(lo<hi){const m=(lo+hi)>>>1;if(ints[m].t<=x)lo=m+1;else hi=m;}const p=ints[Math.max(0,lo-1)],dt=Math.max(0,x-p.t),both=p.l>0&&p.b>0;return {overlap:p.back+(both?dt:0),density:p.density+(both?dt*Math.min(4,Math.log2(p.b+1)):0),confidence:p.confidence+(both?dt*clamp(p.c/p.l,0,1):0)};};
 for(const n of ordered){const a=integrals(n.beat),z=integrals(n.beat+duration(n)),overlap=clamp((z.overlap-a.overlap)/duration(n),0,1),density=(z.density-a.density)/Math.max(EPS,z.overlap-a.overlap),isLead=lead.has(n);
  roles.set(n,isLead?'lead':overlap>.05?'backing':'neutral');
  if(overlap<=.05||locked.has(n)||writtenAccent(n))continue;
  const certainty=isLead?confidenceByNote.get(n)??result.confidence:clamp((z.confidence-a.confidence)/Math.max(EPS,z.overlap-a.overlap),0,1);
  const db=(isLead?Math.min(1.7,.8+.22*density):-Math.min(5.2,2.25+.75*density))*overlap*clamp(certainty,.60,1);
  gains.set(n,Math.pow(10,db/20));
 }
 return result;
}
function applyExpression(expression,n,analysis){
 const g=analysis?.gainFor?.(n)??1;if(Math.abs(g-1)<1e-8)return expression;
 if(!expression)return {mixOnly:true,gain:g,nativeVolume:g};
 return {...expression,gain:(finite(expression.gain)?expression.gain:1)*g,endGain:finite(expression.endGain)?expression.endGain*g:expression.endGain,nativeVolume:(finite(expression.nativeVolume)?expression.nativeVolume:1)*g,melodyBalanceGain:g};
}
function applyEvents(events,analysis){return (events||[]).map(e=>applyExpression(e,e.note??e,analysis));}
return Object.freeze({analyze,applyExpression,applyEvents,VERSION:'melody-1'});
});
