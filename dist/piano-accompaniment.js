/* Playback-only companion, shared by separated piano hands and other score voices. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.PracticaAccompaniment=api;
})(typeof globalThis==='undefined'?this:globalThis,function(){
 'use strict';
 function prepare(tracks,start=0,end=Infinity){
  const events=new Map();
  for(const track of tracks||[]){
   const trans=Number.isInteger(track.transpose)?track.transpose:0;
   for(const n of track.notes||[]){
    const timbre=track.ensemble&&n.timbre||track.timbre||'piano';
    if(!Number.isFinite(n.beat)||!Number.isFinite(n.duration)||n.duration<=0||!Number.isInteger(n.midi))continue;
    const midi=n.midi+(track.percussion?0:trans);if(midi<0||midi>127)continue;
    const lo=Math.max(start,n.beat),hi=Math.min(end,track.ensemble&&!track.percussion?Math.max(n.beat+n.duration,Number(n.playback?.sustainUntil)||0):n.beat+n.duration);
    if(!(hi>lo))continue;
    const beat=lo-start,duration=hi-lo,key=JSON.stringify(track.ensemble?[track.trackId,n.sourceEventId||n.beat,midi,timbre]:[beat,midi,timbre]);
    const old=events.get(key);
    if(!old||old.duration<duration)events.set(key,{beat,duration,midi,timbre,...(n.playback?{playback:n.playback}:{}),...(n.expr?{expr:n.expr}:{}),...(n.voiceKey?{voiceKey:n.voiceKey}:{}),...(track.ensemble?{ensemble:true,trackId:track.trackId,volume:track.volume??100,writtenDuration:Math.max(0,Math.min(end,n.beat+n.duration)-lo),velocity:n.playback?.velocity??79,percussion:!!track.percussion,program:n.playback?.program??null}:{})});
   }
  }
  return [...events.values()].sort((a,b)=>a.beat-b.beat||a.midi-b.midi);
 }
 // Reduce only simultaneous written notes, independently in each hand.
 // A shared pitch still needs just one physical key. Unidentified parts
 // use their upper voice, never guess a left-hand role from a pitch split.
 function reduceChords(notes,handOf){
  const keep=new Set(),backing=[];
  for(let i=0;i<notes.length;){
   let j=i+1;while(j<notes.length&&Math.abs(notes[j].beat-notes[i].beat)<1e-5)j++;
   const chord=notes.slice(i,j),left=chord.filter(n=>['left','both'].includes(handOf(n))),right=chord.filter(n=>handOf(n)!=='left');
   if(left.length)keep.add(left.reduce((a,b)=>a.midi<=b.midi?a:b));
   if(right.length)keep.add(right.reduce((a,b)=>a.midi>=b.midi?a:b));
   for(const n of chord)if(!keep.has(n))backing.push(n);
   i=j;
  }
  return {notes:notes.filter(n=>keep.has(n)),backing};
 }
 // The virtual damper works on playback envelopes and actual score events
 // only. A conservative chord vocabulary, not a harmonizing/composing engine.
 const EPS=1e-6,maskFor=(root,shape)=>shape.reduce((m,x)=>m|(1<<((root+x)%12)),0);
 const shapes=[['major',[0,4,7]],['minor',[0,3,7]],['diminished',[0,3,6]],['augmented',[0,4,8]],['sus2',[0,2,7]],['sus4',[0,5,7]],['dominant7',[0,4,7,10]],['major7',[0,4,7,11]],['minor7',[0,3,7,10]],['halfDiminished7',[0,3,6,10]],['diminished7',[0,3,6,9]]];
 const CHORDS=Array.from({length:12},(_,root)=>shapes.map(([kind,shape])=>({root,kind,mask:maskFor(root,shape)}))).flat();
 const pc=n=>1<<(n%12),compatible=mask=>CHORDS.some(c=>(c.mask&mask)===mask);
 function chord(mask,bass){
  const c=CHORDS.filter(x=>x.mask===mask);if(c.length===1)return c[0];
  const rooted=c.filter(x=>x.root===bass%12);return rooted.length===1?rooted[0]:null;
 }
 function authoredExpression(note){
  const e=note?.expr||{},p=note?.playback||{};
  return !!(e.dyn||e.wedge||e.staccato||e.staccatissimo||e.tenuto||e.legato||e.slurStart||e.slurStop||e.accent||e.strongAccent||e.tied||Number.isFinite(p.velocity)||Number.isFinite(p.endVelocity)||p.accidentalDynamic||p.noteDynamic||p.legatoIn||p.legatoOut);
 }
 const marked=n=>authoredExpression(n)||!!n?.playback?.measuredVelocity||Number.isFinite(n?.playback?.sustainUntil);
 const measured=n=>!!n?.playback?.measuredVelocity,hasPedal=n=>Number.isFinite(n?.playback?.sustainUntil);
 const leftHand=n=>n?.hand==='left'||n?.hand==='both'||/^[^:]+:2:[^:]+$/.test(n?.voiceKey||'');
 function edgesFor(clock,end){
  const edges=[0];if(typeof clock?.pulseAt!=='function')return [0,end];
  let beat=0;for(let i=0;i<200000&&edges.at(-1)<end-EPS;i++){
   const p=clock.pulseAt(beat),next=p?.next;if(!Number.isFinite(next)||next<=beat+EPS)break;beat=next;
   if(clock.pulseAt(beat)?.index===0)edges.push(Math.min(end,beat));
  }
  if(edges.at(-1)<end-EPS)edges.push(end);
  return edges;
 }
 function pedalCoverage(notes,{clock,endBeat,offset=0,pedals=[],explicitPedal=false}={}){
  const edges=edgesFor(clock,endBeat),raw=[];
  // Actual nonzero damper state is a span; repeated marks are not separate
  // measures, and a written partial-pedal value is protected as well.
  const sorted=(pedals||[]).filter(d=>Number.isFinite(d.beat)&&Number.isFinite(d.value)).slice().sort((a,b)=>a.beat-b.beat);
  let on=null;
  for(const d of sorted){const at=d.beat-offset;if(d.value>0){if(on===null)on=at;}else if(on!==null){if(at>on+EPS)raw.push([on,at]);on=null;}}
  if(on!==null&&endBeat>on+EPS)raw.push([on,endBeat]);
  for(const n of notes||[]){const until=n.playback?.sustainUntil;if(Number.isFinite(until)){const from=n.beat+n.duration,to=until-offset;if(to>from+EPS)raw.push([from,to]);}}
  const clipped=raw.map(([a,b])=>[Math.max(0,a),Math.min(endBeat,b)]).filter(([a,b])=>b>a+EPS).sort((a,b)=>a[0]-b[0]),merged=[];
  for(const r of clipped){const old=merged.at(-1);if(old&&r[0]<=old[1]+EPS)old[1]=Math.max(old[1],r[1]);else merged.push(r);}
  const blocked=[];let k=0;
  for(let i=0;i<edges.length-1;i++){const a=edges[i],b=edges[i+1];while(k<merged.length&&merged[k][1]<=a+EPS)k++;if(k<merged.length&&merged[k][0]<b-EPS&&merged[k][1]>a+EPS)blocked.push([a,b]);}
  const total=Math.max(1,edges.length-1),fraction=blocked.length/total;
  const unknown=explicitPedal&&!sorted.length&&!merged.length;
  return {fraction,covered:blocked.length,total,blocked,blockedAll:unknown||fraction>=.60-EPS};
 }
 function subtractSpans(spans,blocked,clock){
  const ordered=blocked.filter(([a,b])=>b>a+EPS).slice().sort((a,b)=>a[0]-b[0]),merged=[];
  for(const r of ordered){const old=merged.at(-1);if(old&&r[0]<=old[1]+EPS)old[1]=Math.max(old[1],r[1]);else merged.push(r.slice());}
  const out=[];let i=0;
  for(const s of spans){let start=s.startBeat;while(i<merged.length&&merged[i][1]<=start+EPS)i++;
   let j=i;for(;j<merged.length&&merged[j][0]<s.endBeat-EPS;j++){
    const [a,b]=merged[j];if(a>start+EPS)out.push({...s,startBeat:start,endBeat:a,start:clock.secAt(start),end:clock.secAt(a)});
    start=Math.max(start,b);
   }
   if(s.endBeat>start+EPS)out.push({...s,startBeat:start,start:clock.secAt(start)});
  }return out;
 }
 function strongAttack(clock,beat){
  const p=clock?.pulseAt?.(beat);if(!p||Math.abs(beat-(p.next-p.unit))>EPS)return false;
  return p.index===0||p.count===4&&p.index===2||p.count===2&&p.index===1||p.count>=6&&p.count%3===0&&p.index%3===0;
 }
 function windowChord(rows,from,to,clock){
  const evidence=new Map();let attack=Infinity,bass=Infinity;
  for(const e of rows){const n=e.note,on=Math.max(from,n.beat),off=Math.min(to,n.beat+n.duration);if(off<=on+EPS)continue;
   if(on<attack-EPS){attack=on;bass=n.midi;}else if(Math.abs(on-attack)<=EPS)bass=Math.min(bass,n.midi);
   const p=n.midi%12,data=evidence.get(p)||{count:0,duration:0,strong:false};
   data.count++;data.duration+=off-on;data.strong||=strongAttack(clock,on);evidence.set(p,data);
  }
  let mask=0;for(const p of evidence.keys())mask|=1<<p;
  const exact=chord(mask,bass),total=[...evidence.values()].reduce((s,e)=>s+e.duration,0);
  // One brief, unaccented passing pitch is weaker evidence than three
  // established chord tones. Do not reinterpret a sustained/repeated tone.
  if(evidence.size===4){
   const alternatives=[];
   for(const [pitch,e] of evidence){if(e.count!==1||e.strong||e.duration>Math.min(.5,total*.16))continue;
    const c=chord(mask&~(1<<pitch),bass);
    if(c&&[...evidence].filter(([p])=>p!==pitch).every(([,v])=>v.count>1||v.duration>=e.duration*1.6))alternatives.push(c);
   }
   if(alternatives.length===1)return alternatives[0];
  }
  return exact;
 }
 function accentEdges(source,measureEdges,clock){
  const result=[0];let cursor=0,active=[];
  for(let m=0;m<measureEdges.length-1;m++){
   const begin=measureEdges[m],end=measureEdges[m+1],pulse=clock?.pulseAt?.(begin),found=new Set();
   while(cursor<source.length&&source[cursor].note.beat<end-EPS)active.push(source[cursor++]);
   active=active.filter(e=>e.note.beat+e.note.duration>begin+EPS);
   if(pulse){
    const c=pulse.count,u=pulse.unit,secondary=c===4?2:c===2?1:c>=6&&c%3===0?3:0;
    for(const step of [...new Set([1,secondary].filter(Boolean))]){
     const cuts=[begin];let first=(step-(pulse.index%step))*u;
     for(let beat=begin+first;beat<end-EPS;beat+=step*u)cuts.push(beat);
     cuts.push(end);const chords=cuts.slice(0,-1).map((from,j)=>windowChord(active,from,cuts[j+1],clock));
     for(let j=1;j<chords.length;j++)if(chords[j-1]&&chords[j]&&chords[j-1].mask!==chords[j].mask)found.add(cuts[j]);
    }
   }
   result.push(...[...found].sort((a,b)=>a-b),end);
   active=active.filter(e=>e.note.beat+e.note.duration>end+EPS);
  }
  return result;
 }
 function harmonicSegments(events,{clock,endBeat,bass,allowSingleVoice=true}={}){
  if(!clock?.secAt||!(endBeat>0)||!events.length)return [];
  const sorted=events.filter(e=>Number.isFinite(e.note?.beat)&&Number.isFinite(e.note?.duration)&&e.note.duration>0&&Number.isInteger(e.note?.midi)).slice().sort((a,b)=>a.note.beat-b.note.beat||a.note.midi-b.note.midi);
  // Real hand metadata is authoritative. Otherwise a single accompaniment
  // voice may outline a chord, but an isolated treble melody is not evidence.
  const bassTest=e=>typeof bass==='function'?bass(e.note):leftHand(e.note),actualBass=sorted.filter(bassTest);
  let source=actualBass.length?actualBass:sorted;
  if(actualBass.length){
   const supported=new Set(actualBass);
   let bi=0,heldBass=[];
   for(let i=0;i<sorted.length;){
    let j=i+1;while(j<sorted.length&&Math.abs(sorted[j].note.beat-sorted[i].note.beat)<=EPS)j++;
    const beat=sorted[i].note.beat;
    while(bi<actualBass.length&&actualBass[bi].note.beat<=beat+EPS)heldBass.push(actualBass[bi++]);
    heldBass=heldBass.filter(e=>e.note.beat+e.note.duration>beat+EPS);
    if(heldBass.length&&strongAttack(clock,beat)){
     const right=sorted.slice(i,j).filter(e=>!bassTest(e)),bassMask=heldBass.reduce((m,e)=>m|pc(e.note.midi),0),rightMask=right.reduce((m,e)=>m|pc(e.note.midi),0);
     const lowest=Math.min(...heldBass.map(e=>e.note.midi));
     if(!chord(bassMask,lowest)&&(rightMask&(rightMask-1))!==0&&chord(bassMask|rightMask,lowest))right.forEach(e=>supported.add(e));
    }
    i=j;
   }
   source=sorted.filter(e=>supported.has(e));
  }
  const groups=[];
  for(const e of source){
   const n=e.note;if(n.beat>=endBeat-EPS)break;
   let g=groups.at(-1);if(!g||Math.abs(n.beat-g.beat)>EPS){g={beat:n.beat,end:n.beat+n.duration,mask:0,bass:n.midi,rows:[]};groups.push(g)}
   g.mask|=pc(n.midi);g.bass=Math.min(g.bass,n.midi);g.end=Math.max(g.end,n.beat+n.duration);g.rows.push(e);
  }
  const heldUntil=new Float64Array(128);
  for(const g of groups){let mask=0,bass=Infinity;for(let m=0;m<128;m++)if(heldUntil[m]>g.beat+EPS){mask|=pc(m);bass=Math.min(bass,m);}g.carryMask=mask;g.carryBass=bass;for(const e of g.rows)heldUntil[e.note.midi]=Math.max(heldUntil[e.note.midi],e.note.beat+e.note.duration);}
  const edges=accentEdges(source,edgesFor(clock,endBeat),clock),segments=[];let edge=1;
  for(let i=0;i<groups.length;){
   const first=groups[i];while(edge<edges.length-1&&edges[edge]<=first.beat+EPS)edge++;
   const limit=Math.min(endBeat,edges[edge]??endBeat);
   let mask=first.mask,coverage=first.end,low=first.bass,simultaneous=first.rows.length>=2,j=i+1;
   if(Math.abs(first.beat-edges[edge-1])<=EPS){mask|=first.carryMask;low=Math.min(low,first.carryBass);}
   let resolved=chord(mask,low);
   for(;j<groups.length;j++){
    const g=groups[j],merged=mask|g.mask,complete=chord(g.mask,g.bass);
    // Written silence, a new full chord, a new low bass outside the known
    // harmony, and incompatible collections are deliberate pedal changes.
    if(g.beat>=limit-EPS||g.beat>coverage+EPS||resolved&&complete&&complete.mask!==resolved.mask||
       resolved&&(g.bass<low-3)&&!(mask&pc(g.bass)))break;
    const after=groups[j+1],passing=resolved&&(g.mask&~resolved.mask)!==0&&g.rows.length===1&&g.end-g.beat<=.25+EPS&&!strongAttack(clock,g.beat)&&after&&after.beat<limit-EPS&&after.beat<=g.end+EPS&&(after.mask&~resolved.mask)===0;
    if(passing){coverage=Math.max(coverage,g.end);continue;}
    if(!compatible(merged))break;
    mask=merged;coverage=Math.max(coverage,g.end);low=Math.min(low,g.bass);simultaneous||=g.rows.length>=2;resolved=chord(mask,first.bass);
   }
   if(resolved&&(actualBass.length||allowSingleVoice||simultaneous)){
    const end=Math.min(limit,coverage,groups[j]?.beat??endBeat,endBeat);
    if(end>first.beat+EPS){
     const prev=segments.at(-1);
     if(prev&&prev.mask===mask&&Math.abs(prev.endBeat-first.beat)<=EPS)prev.endBeat=end;
     else segments.push({startBeat:first.beat,endBeat:end,mask,root:resolved.root,kind:resolved.kind});
    }
   }
   i=j;
  }
  // MIDI's global damper cannot selectively suppress a passing tone.
  // Digital piano output therefore uses only spans safe for every released
  // note, while internal samples can keep consonant chord tones alone.
  let cursor=0,active=[];
  for(const seg of segments){
   const start=clock.secAt(seg.startBeat),end=clock.secAt(seg.endBeat);seg.start=start;seg.end=end;
   while(cursor<sorted.length&&sorted[cursor].on<start-EPS)active.push(sorted[cursor++]);
   active=active.filter(e=>e.keyEnd>start+EPS);
   const incompatible=e=>e.keyEnd<end-EPS&&(!(seg.mask&pc(e.note.midi))||e.note.expr?.staccato||e.note.expr?.staccatissimo||actualBass.length&&!(typeof bass==='function'?bass(e.note):leftHand(e.note))&&e.note.duration<1-EPS);
   let midiSafe=!active.some(incompatible);
   for(let j=cursor;j<sorted.length&&sorted[j].on<end-EPS;j++)if(incompatible(sorted[j]))midiSafe=false;
   seg.midiSafe=midiSafe;
  }
  return segments;
 }
 function harmonicPlan(events,{clock,endBeat,coverageEndBeat=endBeat,sourceNotes=events.map(e=>e.note),coverageOverride=null,offset=0,pedals=[],explicitPedal=false,bass,allowSingleVoice=true,backing=false,enabled=true,shapeDynamics=false}={}){
  if(!enabled)return {events,spans:[]};
  const recorded=events.some(e=>measured(e.note)),authored=events.some(e=>authoredExpression(e.note));
  const out=backing&&!recorded&&!authored?events.map(e=>({...e,gain:Number.isFinite(e.gain)?e.gain*.80:e.gain,endGain:Number.isFinite(e.endGain)?e.endGain*.80:e.endGain})):events.map(e=>({...e}));
  // A real recorded performance or explicitly written pedal is never
  // reinterpreted. Relative written dynamics are retained.
  if(recorded||!clock?.secAt)return {events:out,spans:[]};
  const coverage=coverageOverride||pedalCoverage(sourceNotes,{clock,endBeat:coverageEndBeat,offset,pedals,explicitPedal});if(coverage.blockedAll)return {events:out,spans:[],coverage};
  const bassTest=n=>typeof bass==='function'?bass(n):leftHand(n),hasBass=out.some(e=>bassTest(e.note));
  const articulation=out.filter(e=>(e.note.expr?.staccato||e.note.expr?.staccatissimo)&&(!hasBass||bassTest(e.note))).map(e=>[e.note.beat,e.note.beat+e.note.duration]);
  const spans=subtractSpans(harmonicSegments(out,{clock,endBeat,bass,allowSingleVoice}),[...coverage.blocked,...articulation],clock);
  if(!spans.length)return {events:out,spans,coverage};
  const order=out.slice().sort((a,b)=>a.on-b.on||a.note.midi-b.note.midi),nextSame=new Map(),nextByEvent=new Map();
  for(let i=order.length-1;i>=0;i--){const e=order[i];nextByEvent.set(e,nextSame.get(e.note.midi)??Infinity);nextSame.set(e.note.midi,e.on);}
  let i=0;
  for(const e of order){
   const n=e.note,ex=n.expr||{};while(i<spans.length&&e.on>=spans[i].end-EPS)i++;const span=spans[i];
   if(!span||e.on<span.start-EPS||!(span.mask&pc(n.midi))||ex.staccato||ex.staccatissimo||hasPedal(n))continue;
   // Do not lift the entire damper on repeated pitches. Crossfade this
   // individual sample into its exact re-attack, keeping the other tones.
   // At a harmony boundary the outgoing sound fades to silence just at
   // the incoming attack; a few milliseconds prevent incompatible overlap.
   const clear=span.end-.004,tail=Math.min(clear,e.on+8,nextByEvent.get(e)-.025);
   if((!hasBass||bassTest(n)||n.duration>=1-EPS)&&tail>e.end+.012){e.end=tail;e.release=Math.max(e.release??.045,.055);}
   if(shapeDynamics&&!marked(n)&&Number.isFinite(e.gain)){
    const x=Math.max(0,Math.min(1,(e.on-span.start)/Math.max(.05,span.end-span.start)));
    const strong=strongAttack(clock,n.beat)||x<.02,low=bassTest(n);
    const scale=low?(strong?1.015:.935+.045*Math.sin(Math.PI*x)):(strong?1.045:.99+.035*Math.sin(Math.PI*x));
    e.velocityScale=scale;e.gain*=Math.pow(scale,1.45);
   }
  }
  return {events:out,spans,coverage};
 }
 function pedalControllers(spans,from,to){
  const out=[];for(const span of spans||[]){if(!span.midiSafe||span.end<=from+EPS||span.start>=to-EPS)continue;
   // Same timestamp, ordered off then on at a change: the piano's key
   // attacks are preserved, and no arbitrary silent gap is inserted.
   out.push({at:Math.max(from,span.start),value:127},{at:Math.min(to,span.end),value:0});
  }return out;
 }
 // Use the same conservative harmonic processing as Arcade on piano
 // accompaniment only. Map the resulting envelopes back to score beats;
 // neither written practice targets nor the metric clock are changed.
 function express(events,{clock,offset=0,explicitPedal=false,pedals=[],coverageEndBeat,coverageOverride,plan,enhance,enabled=true,ensembleOptions=new Map()}={}){
  if(!clock?.secAt||!clock?.beatAt||!plan)return events;
  const piano=events.filter(n=>!n.percussion&&!n.ensemble&&n.timbre==='piano');
  const endBeat=events.reduce((max,n)=>Math.max(max,n.beat+n.duration,Number.isFinite(n.playback?.sustainUntil)?n.playback.sustainUntil-offset:0),0);
  const mapped=new Map();
  function apply(rows,local,ensemble=false){
   if(!rows.length)return;
   // Ensemble tracks have already had explicit pedal tails folded into the
   // audible duration. Restore the written key duration for the planner,
   // so sustainUntil is not interpreted as another long note.
   const inputs=ensemble?rows.map(n=>({...n,duration:n.writtenDuration})):rows;
   const originals=new Map(inputs.map((n,i)=>[n,rows[i]]));
   const planned=plan(inputs,b=>clock.secAt(b),endBeat,offset),done=!enabled?planned:!ensemble&&enhance?enhance({clock,endBeat,explicitPedal},planned,true):harmonicPlan(planned,{clock,endBeat,coverageEndBeat:coverageEndBeat??endBeat,offset,...local,backing:!ensemble}).events;
   for(const e of done){const n=originals.get(e.note);if(!n)continue;mapped.set(n,{...n,duration:Math.max(.001,clock.beatAt(e.end)-n.beat),expression:{gain:e.gain,endGain:e.endGain,release:e.release,legatoIn:e.legatoIn,legatoOut:e.legatoOut,quickDecay:e.quickDecay}});}
  }
  apply(piano,{coverageOverride,pedals,explicitPedal});
  // Do not mix unrelated piano parts into a single inferred harmony.
  // Caller must positively identify a genuine acoustic piano-only track.
  // Keep MIDI recordings and unknown/mixed timbres exactly as before.
  for(const [id,local] of ensembleOptions){
   const rows=events.filter(n=>n.ensemble&&n.trackId===id);
   if(rows.some(n=>n.percussion||n.timbre!=='piano'||measured(n)||!(n.writtenDuration>0)))continue;
   apply(rows,local,true);
  }
  return events.map(n=>mapped.get(n)||n);
 }
 function create(events,{play,stop}){
  let pending=[],pendingIndex=0,live=[],until=0,soundUntil=0,cursor=0,previousEnd=null;
  const EPS=1e-8;
  const score=[...events].sort((a,b)=>a.beat-b.beat||a.midi-b.midi);
  const end=score.reduce((max,n)=>Math.max(max,n.beat+n.duration),0);
  function halt(){
   for(const item of live)try{stop(item.node)}catch{}
   live=[];pending=[];pendingIndex=0;cursor=0;until=0;soundUntil=0;previousEnd=null;
  }
  function arm(from,to,start,seconds){
   // Adjacent guided slices share the same playback state. Only a genuine
   // seek/restart cancels voices; an accepted student note is NOT a note-off.
   const contiguous=previousEnd!==null&&Math.abs(from-previousEnd)<EPS;
   if(!contiguous)halt();
   const origin=seconds(from);
   until=start+Math.max(0,seconds(to)-origin);
   if(to<=from+EPS){previousEnd=to;return until;}
   if(pendingIndex){pending=pending.slice(pendingIndex);pendingIndex=0;}
   for(;cursor<score.length;cursor++){
    const note=score[cursor],noteEnd=note.beat+note.duration;
    if(note.beat>=to-EPS)break;
    if(noteEnd<=from+EPS)continue;
    // On a fresh range/seek, a note crossing its start may be heard from
    // that boundary. In adjacent slices it has already been dispatched.
    const onset=Math.max(from,note.beat);
    const at=start+seconds(onset)-origin;
    // Schedule its full written duration, NEVER clip at the next learner
    // attack. It can decay naturally even if the learner pauses there.
    const endAt=start+seconds(noteEnd)-origin;
    if(endAt>at){pending.push({...note,at,endAt});soundUntil=Math.max(soundUntil,endAt);}
   }
   pending.sort((a,b)=>a.at-b.at||a.midi-b.midi);
   previousEnd=to;
   return until;
  }
  function tick(now){
   live=live.filter(n=>n.expiry>now);
   while(pendingIndex<pending.length&&pending[pendingIndex].at<now+.15){
    const n=pending[pendingIndex++];
    if(n.endAt<=now)continue;
    const at=Math.max(now,n.at);
    const node=play(n.midi,at,n.endAt-at,n.timbre,n);
    if(node)live.push({node,expiry:n.endAt+.2});
   }
  }
  function startContinuous(start,seconds){halt();return arm(0,end,start,seconds);}
  return Object.freeze({end,stop:halt,tick,playSlice:arm,startContinuous,get until(){return Math.max(until,soundUntil)}});
 }
 return Object.freeze({prepare,create,reduceChords,express,harmonicSegments,harmonicPlan,pedalCoverage,pedalControllers,marked,authoredExpression,leftHand});
});
