/* Playback-only companion, shared by separated piano hands and other score voices. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.PracticaAccompaniment=api;
})(typeof globalThis==='undefined'?this:globalThis,function(){
 'use strict';
 // Read one device-wide policy. Local legacy callers can disable inference;
 // authored articulation and dynamics remain in the base playback plan.
 function policy(enabled=true){
  const p=globalThis.PracticaOutput?.get?.()||{};
  return {expressive:enabled!==false&&p.expressive!==false,pedalMode:p.expressionProfile==='faithful'&&p.pedalMode!=='off'?'written':['automatic','written','off'].includes(p.pedalMode)?p.pedalMode:'automatic',infer:enabled!==false};
 }
 const pianoTimbre=id=>/^(?:piano|(?:bank-\d+-)?gm-[0-5])$/.test(String(id||''));
 function prepare(tracks,start=0,end=Infinity){
  const events=new Map();
  for(const track of tracks||[]){
   const trans=Number.isInteger(track.transpose)?track.transpose:0;
   for(const n of track.notes||[]){
    const timbre=track.ensemble&&n.timbre||track.timbre||'piano';
    if(!Number.isFinite(n.beat)||!Number.isFinite(n.duration)||n.duration<=0||!Number.isInteger(n.midi))continue;
    const midi=n.midi+(track.percussion?0:trans);if(midi<0||midi>127)continue;
    const lo=Math.max(start,n.beat),hi=Math.min(end,track.ensemble&&!track.percussion&&policy().pedalMode!=='off'?Math.max(n.beat+n.duration,Number(n.playback?.sustainUntil)||0):n.beat+n.duration);
    if(!(hi>lo))continue;
    const beat=lo-start,duration=hi-lo,key=JSON.stringify(track.ensemble?[track.trackId,n.sourceEventId||n.beat,midi,timbre]:[beat,midi,timbre]);
    const old=events.get(key);
    if(!old||old.duration<duration)events.set(key,{beat,duration,midi,timbre,...(n.playback?{playback:n.playback}:{}),...(n.expr?{expr:n.expr}:{}),...(n.voiceKey?{voiceKey:n.voiceKey}:{}),...(Number.isFinite(n.voiceRank)?{voiceRank:n.voiceRank}:{}),...(n.hand?{hand:n.hand}:{}),...(track.ensemble?{ensemble:true,trackId:track.trackId,volume:track.volume??100,writtenDuration:Math.max(0,Math.min(end,n.beat+n.duration)-lo),velocity:n.playback?.velocity??79,percussion:!!track.percussion,program:n.playback?.program??null}:{})});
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
 // All chord masks fit in twelve bits. Index the vocabulary once and
 // mark its subsets instead of scanning every chord for every attack.
 const byMask=new Map(),subsets=new Uint8Array(4096);
 for(const c of CHORDS){
  const bucket=byMask.get(c.mask);if(bucket)bucket.push(c);else byMask.set(c.mask,[c]);
  for(let m=c.mask;m;m=(m-1)&c.mask)subsets[m]=1;
 }
 subsets[0]=1;
 const pc=n=>1<<(n%12),compatible=mask=>!!subsets[mask];
 function chord(mask,bass){
  const entries=byMask.get(mask);if(!entries)return null;
  if(entries.length===1)return entries[0];
  let hit=null;for(const c of entries)if(c.root===bass%12){if(hit)return null;hit=c;}
  return hit;
 }
 function authoredExpression(note){
  const e=note?.expr||{},p=note?.playback||{};
  return !!(e.dyn||e.wedge||e.writtenArticulation||e.staccato||e.staccatissimo||e.tenuto||e.legato||e.slurStart||e.slurStop||e.accent||e.strongAccent||e.tied||Number.isFinite(p.velocity)||Number.isFinite(p.endVelocity)||p.accidentalDynamic||p.noteDynamic||p.legatoIn||p.legatoOut);
 }
 const marked=n=>authoredExpression(n)||!!n?.playback?.measuredVelocity||Number.isFinite(n?.playback?.sustainUntil);
 const measured=n=>!!n?.playback?.measuredVelocity,hasPedal=n=>Number.isFinite(n?.playback?.sustainUntil);
 const pedalDetached=n=>{const x=n.expr||{};return x.staccato||x.staccatissimo||x.writtenArticulation&&!x.accent&&!x.tenuto;};
 const leftHand=n=>n?.hand==='left'||n?.hand==='both'||/:2:[^:]+$/.test(n?.voiceKey||'');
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
  return {fraction,covered:blocked.length,total,blocked,blockedAll:unknown};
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
 // The denominator unit is the written pulse (eighths in 6/8), not
 // a rounded quarter beat. Preserve the pickup and time-signature phase.
 function metricAccent(clock,beat){
  const p=clock?.pulseAt?.(beat);if(!p||!(p.unit>0)||!Number.isFinite(p.index))return 1;
  const start=Number.isFinite(p.start)?p.start:p.next-p.unit;
  if(!Number.isFinite(start)||Math.abs(beat-start)>1e-5)return .98;
  if(p.index===0)return 1.075;
  if(p.count>=6&&p.count%3===0&&p.index%3===0)return 1.04;
  if(p.count===4&&p.index===2||p.count===8&&p.index===4)return 1.04;
  return 1;
 }
 function strongAttack(clock,beat){return metricAccent(clock,beat)>1;}
 // XML voice numbers can restart on each staff or use MuseScore's 1–4,
 // 5–8 numbering. Rank within the staff, never by global pitch or hand.
 function voiceRanks(events){
  const groups=new Map(),result=new Map();
  for(const e of events){const n=e.note||{},key=String(n.voiceKey||''),split=key.lastIndexOf(':'),v=Number(key.slice(split+1));if(split<0||!Number.isInteger(v)||v<1)continue;
   const staff=key.slice(0,split),set=groups.get(staff)||new Set();set.add(v);groups.set(staff,set);}
  for(const [staff,voices] of groups){
   const ordered=[...voices].sort((a,b)=>a-b),staffNumber=Number(staff.slice(staff.lastIndexOf(':')+1)),base=(staffNumber-1)*4+1;
   // Legacy MuseScore excerpts may contain only voice 2 or 6. Preserve
   // their rank when numbering falls inside that staff's native bank;
   // a local staff 2 numbered 1/2 is ambiguous, so use observed order.
   const nativeBank=Number.isInteger(staffNumber)&&staffNumber>=1&&ordered.every(v=>v>=base&&v<base+4);
   for(let i=0;i<ordered.length;i++)result.set(staff+':'+ordered[i],nativeBank?ordered[i]-base+1:i+1);
  }
  return result;
 }
 const voiceRank=(n,ranks)=>Number.isFinite(n.voiceRank)?n.voiceRank:ranks.get(n.voiceKey)||1;
 function metricAndVoices(events,{clock,shapeDynamics=true}={}){
  const out=events.map(e=>({...e}));if(!shapeDynamics)return out;
  const ranks=voiceRanks(out),power=globalThis.PracticaOutput?.get?.().phraseAmount??1;
  for(const e of out){const n=e.note||{},x=n.expr||{},p=n.playback||{};
   // Explicit local accents/velocity instructions and MIDI performances
   // are authoritative. Ordinary dynamics/hairpins remain the base level.
   if(measured(n)||x.accent||x.strongAccent||p.accidentalDynamic||p.noteDynamic||p.quickDecay)continue;
   const rank=voiceRank(n,ranks);
   const voiceScale=rank>1?.87:1,scale=1+(voiceScale*metricAccent(clock,n.beat)-1)*power;
   e.velocityScale=(e.velocityScale??1)*scale;const gain=Math.pow(scale,1.45);
   if(Number.isFinite(e.gain))e.gain*=gain;
   if(Number.isFinite(e.endGain))e.endGain*=gain;
  }
  return out;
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
  const result=[measureEdges[0]??0];let cursor=0,active=[];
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
 // Long bass anchors under a recurring right-hand figure give stronger
 // evidence than transient treble attacks. Analyze whole metric windows or
 // real long bass changes, not each fast treble note as a new harmony.
 function anchoredPatterns(sorted,actualBass,bassTest,clock,endBeat){
  if(!actualBass.length)return [];
  const edges=edgesFor(clock,endBeat),windows=[],right=sorted.filter(e=>!bassTest(e));
  let li=0,ri=0,lh=[],rh=[];
  const shape=(rows,a,b)=>{
   const groups=new Map();
   for(const e of rows){const n=e.note;if(n.beat<a-EPS||n.beat>=b-EPS)continue;const k=Math.round((n.beat-a)/(b-a)*96);groups.set(k,(groups.get(k)||0)+1);}
   return [...groups].map(([k,v])=>k+':'+Math.min(v,4)).join('|');
  };
  for(let i=0;i<edges.length-1;i++){
   const a=edges[i],b=edges[i+1];
   while(li<actualBass.length&&actualBass[li].note.beat<b-EPS)lh.push(actualBass[li++]);
   while(ri<right.length&&right[ri].note.beat<b-EPS)rh.push(right[ri++]);
   lh=lh.filter(e=>e.note.beat+e.note.duration>a+EPS);rh=rh.filter(e=>e.note.beat+e.note.duration>a+EPS);
   const length=b-a,anchors=lh.filter(e=>e.note.duration>=Math.min(2,length/2)-EPS);
   windows.push({a,b,lh:[...lh],rh:[...rh],anchors,rhythm:shape(rh,a,b)});
  }
  const spans=[];
  for(let i=0;i<windows.length;i++){
   const {a,b,lh,rh,anchors,rhythm}=windows[i];if(!anchors.length||!rh.length)continue;
   const near=windows.slice(Math.max(0,i-2),i+3).some((w,j)=>w!==windows[i]&&rhythm&&w.rhythm===rhythm);
   // A clearly repeated figure inside the measure also works, without
   // requiring an identical neighbouring measure or exact transposition.
   const byPitch=new Map();for(const e of rh)byPitch.set(e.note.midi%12,(byPitch.get(e.note.midi%12)||0)+1);
   const repeats=rh.length>=4&&[...byPitch.values()].some(x=>x>=2),stableFigure=rh.length>=6&&[...byPitch.values()].filter(x=>x>=2).length>=2;
   if(!near&&!repeats)continue;
   const cuts=[a];let low=null,until=a;
   for(const e of anchors){const n=e.note,on=Math.max(a,n.beat);if(n.beat<a-EPS&&n.beat+n.duration<=a+EPS)continue;
    if(low===null||on>=until-EPS||n.midi<low){if(on>a+EPS&&on<b-EPS&&(low===null||n.midi%12!==low%12)&&n.beat>=a-EPS)cuts.push(on);low=n.midi;until=n.beat+n.duration;}
   }
   // Even over a tied/whole bass, two substantial adjacent harmonies
   // may differ. Test pulse and half-measure windows, requiring both to
   // contain a resolved actual chord before accepting an interior lift.
   const pulse=clock.pulseAt?.(a);
   if(pulse&&pulse.unit>EPS){
    const steps=[1,pulse.count===4?2:pulse.count>=6&&pulse.count%3===0?3:0].filter(Boolean);
    for(const step of [...new Set(steps)]){
     const boundaries=[a];for(let q=a+(step-pulse.index%step)*pulse.unit;q<b-EPS;q+=step*pulse.unit)boundaries.push(q);boundaries.push(b);
     const recognized=boundaries.slice(0,-1).map((lo,k)=>{
      const hi=boundaries[k+1],trs=rh.filter(e=>e.note.beat<hi-EPS&&e.note.beat+e.note.duration>lo+EPS);
      const classes=new Set(trs.map(e=>e.note.midi%12));
      return classes.size>=2?windowChord([...lh,...trs],lo,hi,clock):null;
     });
     for(let k=1;k<recognized.length;k++)if(recognized[k-1]&&recognized[k]&&recognized[k-1].mask!==recognized[k].mask)cuts.push(boundaries[k]);
    }
   }
   cuts.push(b);const split=[...new Set(cuts)].sort((x,y)=>x-y);
   for(let j=0;j<split.length-1;j++){
    const from=split[j],to=split[j+1],overlap=e=>Math.max(0,Math.min(to,e.note.beat+e.note.duration)-Math.max(from,e.note.beat));
    const active=anchors.filter(e=>overlap(e)>=Math.min(1,(to-from)*.55)-EPS);
    if(!active.length)continue;
    const bassRows=lh.filter(e=>overlap(e)>EPS),treble=rh.filter(e=>overlap(e)>EPS);
    if(!treble.length)continue;
    const anchor=Math.min(...active.map(e=>e.note.midi)),weight=new Map(),add=(e,w)=>{const p=e.note.midi%12;weight.set(p,(weight.get(p)||0)+overlap(e)*w);};
    for(const e of bassRows)add(e,2.4);for(const e of treble)add(e,1);
    const total=[...weight.values()].reduce((x,y)=>x+y,0),observed=[...weight.keys()].reduce((x,p)=>x|1<<p,0),bassMask=active.reduce((m,e)=>m|pc(e.note.midi),0);
    // Require at least 3 observed chord tones, including all held bass
    // anchors. A weak passing note may be dry; a substantial new LH
    // harmony is never hidden by a guessed treble chord.
    const options=CHORDS.filter(c=>(c.mask&bassMask)===bassMask&&(c.mask&observed)===c.mask).map(c=>({...c,score:[...weight].reduce((z,[p,w])=>z+(c.mask&(1<<p)?w:0),0)/Math.max(EPS,total)})).sort((x,y)=>y.score-x.score);
    const c=options[0],stableAnchor=active.some(e=>overlap(e)>=(to-from)*.75-EPS);
    let mask=0,root=null,kind=null;
    if(c&&c.score>=(stableAnchor&&stableFigure?.72:.84)){
     const competing=options.filter(x=>c.score-x.score<.035);
     // Shared observed tones survive an ambiguous chord reading.
     mask=competing.reduce((m,x)=>m&x.mask,c.mask);
     if(competing.length===1){root=c.root;kind=c.kind;}
    }else if(stableAnchor&&stableFigure){
     // A stable written bass + cyclic figure can justify one measure of
     // damper even if its exact chord is not identifiable. Support only
     // recurrent actual pitch classes; isolated/dense chromatic excursions
     // stay dry. Never invent a chord label or substitute notes.
     const repeated=new Map();for(const e of treble){const p=e.note.midi%12,v=repeated.get(p)||{count:0,d:0};v.count++;v.d+=overlap(e);repeated.set(p,v);}
     mask=bassMask;
     for(const [p,v] of repeated){const interval=(p-anchor%12+12)%12;if(v.count>=2&&![1,6].includes(interval))mask|=1<<p;}
     const trebleWeight=[...repeated].reduce((z,[p,v])=>z+v.d,0),supported=[...repeated].reduce((z,[p,v])=>z+(mask&(1<<p)?v.d:0),0);
     if(supported<trebleWeight*.8-EPS||repeated.size>6)mask=0;
    }
    if(!mask||(mask&bassMask)!==bassMask||!(mask&~bassMask))continue;
    // Chord mask guides harmonic changes; the damper can also retain
    // recurrent tones of the same stable figure, rather than clipping
    // every suspension/extension simply because it is not in the triad.
    let resonanceMask=mask;
    if(stableAnchor&&stableFigure){const counts=new Map();
     for(const e of treble){const p=e.note.midi%12;counts.set(p,(counts.get(p)||0)+1);}
     for(const [p,count] of counts){const interval=(p-anchor%12+12)%12;if(count>=2&&![1,6].includes(interval))resonanceMask|=1<<p;}
    }
    spans.push({startBeat:from,endBeat:to,mask,resonanceMask,root,kind,jointPattern:true});
   }
  }
  return spans;
 }
 // A repeated arpeggio or a held bass supplies evidence even if it
 // omits the third and the complete chord cannot be named. Measure starts
 // are authoritative; keep the two hands together and refresh the damper
 // on a new bar rather than letting an identical mask merge across it.
 function fallbackBassWindows(sorted,actualBass,bassTest,clock,endBeat,established){
  if(!actualBass.length)return [];
  const edges=edgesFor(clock,endBeat),out=[];let cursor=0,active=[],leftCur=0,left=[],confirmed=0;
  const maskOf=rows=>rows.reduce((m,e)=>m|pc(e.note.midi),0),classes=mask=>mask.toString(2).replace(/0/g,'').length;
  for(let i=0;i<edges.length-1;i++){
   const a=edges[i],b=edges[i+1],length=b-a;
   while(cursor<sorted.length&&sorted[cursor].note.beat<b-EPS)active.push(sorted[cursor++]);
   while(leftCur<actualBass.length&&actualBass[leftCur].note.beat<b-EPS)left.push(actualBass[leftCur++]);
   active=active.filter(e=>e.note.beat+e.note.duration>a+EPS);left=left.filter(e=>e.note.beat+e.note.duration>a+EPS);
   while(confirmed<established.length&&established[confirmed].endBeat<=a+EPS)confirmed++;
   if(!left.length||!active.some(e=>!bassTest(e))||established[confirmed]?.startBeat<=a+EPS)continue;
   const overlap=(e,lo,hi)=>Math.max(0,Math.min(hi,e.note.beat+e.note.duration)-Math.max(lo,e.note.beat));
   const tryWindow=(lo,hi)=>{
    if(hi-lo<EPS)return;
    const lh=left.filter(e=>overlap(e,lo,hi)>EPS),rows=active.filter(e=>overlap(e,lo,hi)>EPS),treble=rows.filter(e=>!bassTest(e));
    if(!lh.length||!treble.length||classes(maskOf(treble))>7)return; // Avoid sustaining a chromatic run over a held bass.
    const lm=maskOf(lh),n=classes(lm),held=lh.some(e=>overlap(e,lo,hi)>=(hi-lo)*.72-EPS),repeat=lh.length>=4&&lh.length>=n*1.5;
    const chordal=n<=4&&compatible(lm),stable=n<=2&&(held||repeat),consistent=chordal&&(held||repeat||lh.length>=3);
    if(!stable&&!consistent)return;
    const changes=accentEdges(lh,[lo,hi],clock).filter(x=>x>lo+EPS&&x<hi-EPS);
    if(changes.length)return; // A resolved new bass chord takes precedence.
    const startBeat=Math.max(lo,Math.min(...rows.map(e=>e.note.beat))),mask=maskOf(rows);
    if(startBeat>=hi-EPS)return;
    out.push({startBeat,endBeat:hi,mask:lm,resonanceMask:mask,root:null,kind:null,jointPattern:true,measureFallback:true});
   };
   const lm=maskOf(left),held=left.filter(e=>overlap(e,a,b)>=length*.35-EPS);
   if(classes(lm)<=4)tryWindow(a,b);
   else if(held.length){ // A held bass can support just its own window, not a later chromatic run.
    const first=held.filter(e=>e.note.beat<=a+EPS).sort((x,y)=>x.note.midi-y.note.midi)[0];
    if(first)tryWindow(a,Math.min(b,first.note.beat+first.note.duration));
   }
  }
  return out;
 }
 // Release at the midpoint of a silence shared by every voice. Extend a
 // chord ending into a short rest, but never bridge a new harmonic span.
 function restBoundedSpans(spans,sorted,clock,endBeat){
  const union=[];for(const e of sorted){const a=Math.max(0,e.note.beat),b=Math.min(endBeat,e.note.beat+e.note.duration),last=union.at(-1);if(last&&a<=last[1]+EPS)last[1]=Math.max(last[1],b);else if(b>a+EPS)union.push([a,b]);}
  const out=[];let cursor=0;
  for(let i=0;i<spans.length;i++){
   const s=spans[i];while(cursor<union.length&&union[cursor][1]<=s.startBeat+EPS)cursor++;
   const limit=Math.min(endBeat,spans[i+1]?.startBeat??endBeat);
   for(let j=cursor;j<union.length&&union[j][0]<s.endBeat-EPS;j++){
    const [a,b]=union[j];if(b<=s.startBeat+EPS)continue;
    const startBeat=Math.max(a,s.startBeat),tail=b+(Math.max(0,(union[j+1]?.[0]??endBeat)-b))/2;
    const end=Math.min(limit,b<=s.endBeat+EPS?tail:s.endBeat);
    if(end>startBeat+EPS)out.push({...s,startBeat,endBeat:end});
   }
  }
  return out;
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
  const patterns=anchoredPatterns(sorted,actualBass,bassTest,clock,endBeat);
  // Preserve genuine LH chord changes already established by the original
  // detector. Pattern windows only fill missing or compatible regions.
  const combined=subtractSpans(segments,patterns.map(s=>[s.startBeat,s.endBeat]),clock);
  let firstPossible=0;
  for(const p of patterns){
   while(firstPossible<segments.length&&segments[firstPossible].endBeat<=p.startBeat+EPS)firstPossible++;
   let last=firstPossible;
   while(last<segments.length&&segments[last].startBeat<p.endBeat-EPS)last++;
   const nearby=segments.slice(firstPossible,last);
   const conflicting=nearby.some(s=>s.startBeat<p.endBeat-EPS&&s.endBeat>p.startBeat+EPS&&s.mask!==p.mask);
   if(conflicting){combined.push(...subtractSpans([p],nearby.map(s=>[s.startBeat,s.endBeat]),clock));combined.push(...nearby.filter(s=>s.startBeat<p.endBeat-EPS&&s.endBeat>p.startBeat+EPS).map(s=>({...s,startBeat:Math.max(s.startBeat,p.startBeat),endBeat:Math.min(s.endBeat,p.endBeat)})));}
   else combined.push(p);
  }
  const orderedSpans=combined.sort((a,b)=>a.startBeat-b.startBeat),resolvedSpans=[];
  for(const s of orderedSpans){const prev=resolvedSpans.at(-1);if(prev&&prev.mask===s.mask&&!!prev.jointPattern===!!s.jointPattern&&Math.abs(prev.endBeat-s.startBeat)<=EPS&&!s.jointPattern)prev.endBeat=s.endBeat;else resolvedSpans.push(s);}
  const fallback=fallbackBassWindows(sorted,actualBass,bassTest,clock,endBeat,resolvedSpans);
  const all=[...subtractSpans(resolvedSpans,fallback.map(s=>[s.startBeat,s.endBeat]),clock),...fallback].sort((a,b)=>a.startBeat-b.startBeat),metricEdges=edgesFor(clock,endBeat),splitSpans=[];
  let edgeIndex=0;
  for(const s of all){
   while(edgeIndex<metricEdges.length&&metricEdges[edgeIndex]<=s.startBeat+EPS)edgeIndex++;
   let startBeat=s.startBeat;
   for(let j=edgeIndex;j<metricEdges.length&&metricEdges[j]<s.endBeat-EPS;j++){
    splitSpans.push({...s,startBeat,endBeat:metricEdges[j]});startBeat=metricEdges[j];
   }
   splitSpans.push({...s,startBeat});
  }
  const metricSpans=restBoundedSpans(splitSpans,sorted,clock,endBeat);
  let cursor=0,active=[];
  for(const seg of metricSpans){
   const start=clock.secAt(seg.startBeat),end=clock.secAt(seg.endBeat);seg.start=start;seg.end=end;
   while(cursor<sorted.length&&sorted[cursor].on<start-EPS)active.push(sorted[cursor++]);
   active=active.filter(e=>e.keyEnd>start+EPS);
   const affected=[...active];
   for(let j=cursor;j<sorted.length&&sorted[j].on<end-EPS;j++)affected.push(sorted[j]);
   const fastTreble=affected.filter(e=>!bassTest(e)&&e.note.duration<1-EPS),ornamentalCount=fastTreble.filter(e=>!((seg.resonanceMask??seg.mask)&pc(e.note.midi))||e.note.expr?.staccato||e.note.expr?.staccatissimo).length,ornamental=fastTreble.length>0&&ornamentalCount/fastTreble.length>.25;
   // Piano normally shares one damper. Only a demonstrably ornamental,
   // detached fast voice may stay selectively dry in the virtual piano.
   seg.joint=!!seg.jointPattern||!ornamental;
   const incompatible=e=>e.keyEnd<end-EPS&&(pedalDetached(e.note)||!seg.joint&&(!((seg.resonanceMask??seg.mask)&pc(e.note.midi))||actualBass.length&&!bassTest(e)&&e.note.duration<1-EPS));
   let midiSafe=!active.some(incompatible);
   for(let j=cursor;j<sorted.length&&sorted[j].on<end-EPS;j++)if(incompatible(sorted[j]))midiSafe=false;
   seg.midiSafe=midiSafe;
  }
  return metricSpans;
 }
 // Explicit chord symbols override the heuristic only where their written
 // timeline can be verified. A joint written rest has no new attacks: retain
 // resonance until exactly its midpoint, then lift. Never bridge the next attack.
 function writtenPedalSegments(spec,clock,endBeat,offset=0,events=[]){
  if(!spec?.chords?.some(c=>Number.isInteger(c.root))||!Array.isArray(spec.starts)||!Array.isArray(spec.sounding)||!Number.isFinite(spec.end))return null;
  const end=Math.min(spec.end,offset+endBeat),chords=spec.chords,notes=spec.sounding.filter(n=>Number.isFinite(n.beat)&&Number.isFinite(n.duration)&&n.duration>EPS),union=[];
  for(const n of notes.sort((a,b)=>a.beat-b.beat)){const a=n.beat,b=Math.min(spec.end,n.beat+n.duration),last=union.at(-1);if(last&&a<=last[1]+EPS)last[1]=Math.max(last[1],b);else if(b>a+EPS)union.push([a,b]);}
  const bounds=[...new Set([offset,end,...spec.starts.filter(a=>a>offset+EPS&&a<end-EPS),...chords.map(c=>c.beat).filter(a=>a>offset+EPS&&a<end-EPS)])].sort((a,b)=>a-b),out=[];
  for(let i=0;i<bounds.length-1;i++){const a=bounds[i],b=bounds[i+1],c=chords.findLast(c=>c.beat<=a+EPS);if(!Number.isInteger(c?.root))continue;
   const mask=c.pcs.reduce((m,p)=>m|pc((c.root+p)%12),0);
   for(let j=0;j<union.length;j++){const [x,y]=union[j];if(y<=a+EPS||x>=b-EPS)continue;const startBeat=Math.max(a,x)-offset,restEnd=union[j+1]?.[0]??spec.end,tail=y+Math.max(0,restEnd-y)/2,nextChord=chords.find(c=>c.beat>y+EPS)?.beat??spec.end,endBeat=Math.min(end,y<=b+EPS?Math.min(tail,nextChord):b)-offset;if(endBeat<=startBeat+EPS)continue;
    const start=clock.secAt(startBeat),endSec=clock.secAt(endBeat);const midiSafe=!events.some(e=>e.on<endSec-EPS&&e.keyEnd>start+EPS&&e.keyEnd<endSec-EPS&&pedalDetached(e.note));
    out.push({startBeat,endBeat,start,end:endSec,mask,root:c.root,kind:c.kind,joint:true,midiSafe,writtenHarmony:true});
   }
  }return out;
 }
 // The damper plan owns timing. Tone shaping only annotates playback
 // envelopes, never the source notes, their attacks, or the end of a pedal.
 function harmonicPlan(events,options={}){
  const done=damperPlan(events,options),prefs=globalThis.PracticaOutput?.get?.()||{};
  if(options.autoPedal===false||!policy(options.enabled).expressive||prefs.expressionProfile==='faithful')return done;
  // A written change may be two consecutive CC64 marks at the same
  // beat. Keep recorded attacks, key-offs and the stored marks intact.
  if(options.pedals?.length&&options.clock?.secAt&&prefs.pedalMode!=='off'){
   const changes=new Set(),downs=new Set();
   for(const c of options.pedals)if(c.value>=64)downs.add(c.beat);
   for(const c of options.pedals)if(c.value<64&&downs.has(c.beat))changes.add(Math.round(options.clock.secAt(c.beat-(options.offset||0))*1e5));
   for(const e of done.events)if(!measured(e.note)&&!pedalDetached(e.note)&&changes.has(Math.round(e.end*1e5))&&e.end+.046<options.clock.secAt(options.endBeat))e.damperBridge=.045;
  }
  const amount=prefs.resonanceAmount??1;
  if(!amount||!done.events.length)return done;
  const held=new Float64Array(128);
  let rows=done.events;
  for(let i=1;i<rows.length;i++){
   const a=rows[i-1],b=rows[i];
   if(a.on>b.on||a.on===b.on&&a.note.midi>b.note.midi){rows=rows.slice().sort((x,y)=>x.on-y.on||x.note.midi-y.note.midi);break;}
  }
  let filters=0,at=-1,lastBass=-1,pressure=0;
  for(const e of rows){
   const n=e.note,m=n.midi;
   if(e.on!==at){at=e.on;filters=0;}
   // Recorded timing stays dry unless a continuous damper was captured.
   const value=prefs.pedalMode==='off'?0:n.playback?.pedalDepth;
   if(measured(n)&&!value||pedalDetached(n)||!Number.isFinite(e.keyEnd))continue;
   const sustained=e.end>e.keyEnd+.001,auto=sustained&&!hasPedal(n);
   const depth=value?value/127:sustained?1:0;
   const register=Math.max(0,Math.min(1,(80-m)/48));
   const partner=held[m-12]>at||held[m+12]>at||held[m-7]>at||held[m+7]>at;
   held[m]=Math.max(held[m],e.end);
   if(m<51&&auto){
    pressure=lastBass<0?0:pressure*Math.exp(-(at-lastBass)/.65)+1;
    lastBass=at;
   }
   if(!depth&&!partner)continue;
   const damp=auto&&m<51?Math.min(.52,pressure*.12):0;
   const tail=Math.max(0,e.end-e.keyEnd);
   // Limit sympathetic filtering to two notes per attack, sharing the
   // original sample, voice gain, pan and stop time.
   const ring=filters<2&&e.end-at>.14&&m<93?
    Math.min(1.6,amount*(depth*.62+(partner?.38:0))*(1-damp)):0;
   if(ring>0)filters++;
   e.pianoTone={ring,depth,keyTime:e.keyEnd-at,
    decay:Math.exp(-tail*(.055+(1-register)*.14+2.4*(1-depth)+damp*1.6)),
    release:.026+register*.033+depth*.049};
  }
  return done;
 }
 function damperPlan(events,{clock,endBeat,coverageEndBeat=endBeat,sourceNotes=events.map(e=>e.note),coverageOverride=null,offset=0,pedals=[],explicitPedal=false,bass,allowSingleVoice=true,backing=false,enabled=true,shapeDynamics=true,writtenHarmony=null,autoPedal=true}={}){
  const settings=policy(enabled);
  if(!enabled)return {events,spans:[]};
  const recorded=events.some(e=>measured(e.note)),authored=events.some(e=>authoredExpression(e.note));
  const scaled=backing&&settings.expressive&&!recorded&&!authored?events.map(e=>({...e,gain:Number.isFinite(e.gain)?e.gain*.80:e.gain,endGain:Number.isFinite(e.endGain)?e.endGain*.80:e.endGain})):events;
  // Pedal coverage only disables inferred damper; metric expression and
  // non-written legato remain available under written dynamics/pedal.
  const out=recorded||!settings.expressive?scaled.map(e=>({...e})):expressivePass(scaled,{clock,bass,shapeDynamics});
  if(recorded||!clock?.secAt||!autoPedal||settings.pedalMode!=='automatic')return {events:out,spans:[]};
  const coverage=coverageOverride||pedalCoverage(sourceNotes,{clock,endBeat:writtenHarmony?Math.min(writtenHarmony.end-offset,Math.max(endBeat,coverageEndBeat)):coverageEndBeat,offset,pedals,explicitPedal});if(coverage.blockedAll)return {events:out,spans:[],coverage};
  const bassTest=n=>typeof bass==='function'?bass(n):leftHand(n),hasBass=out.some(e=>bassTest(e.note));
  const articulation=out.filter(e=>(e.note.expr?.staccato||e.note.expr?.staccatissimo)&&(!hasBass||bassTest(e.note))).map(e=>[e.note.beat,e.note.beat+e.note.duration]);
  const spans=subtractSpans(writtenPedalSegments(writtenHarmony,clock,endBeat,offset,out)??harmonicSegments(out,{clock,endBeat,bass,allowSingleVoice}),[...coverage.blocked,...articulation,...(writtenHarmony?.suppressed||[]).map(([a,b])=>[a-offset,b-offset])],clock);
  if(!spans.length)return {events:out,spans,coverage};
  const order=out.slice().sort((a,b)=>a.on-b.on||a.note.midi-b.note.midi),nextSame=new Map(),nextByEvent=new Map();
  for(let i=order.length-1;i>=0;i--){const e=order[i];nextByEvent.set(e,nextSame.get(e.note.midi)??Infinity);nextSame.set(e.note.midi,e.on);}
  let i=0;
  for(const e of order){
   const n=e.note;while(i<spans.length&&e.on>=spans[i].end-EPS)i++;const span=spans[i];
   if(!span||e.on<span.start-EPS||!span.joint&&!((span.resonanceMask??span.mask)&pc(n.midi))||pedalDetached(n)||hasPedal(n))continue;
   // Do not lift the entire damper on repeated pitches. Crossfade this
   // individual sample into its exact re-attack, keeping the other tones.
   // Where the pedal renews, let the old harmony ring through the
   // attack. Apply the release on the audio envelope only.
   const clear=span.end-.004,tail=Math.min(clear,e.on+8,nextByEvent.get(e)-.025);
   if((!hasBass||span.joint||bassTest(n)||n.duration>=1-EPS)&&tail>e.end+.012){e.end=tail;e.release=Math.max(e.release??.045,.055);}
   const next=spans[i+1];
   if(next&&Math.abs(next.start-span.end)<EPS&&e.end>=span.end-.026&&e.end<=span.end+EPS&&next.end-next.start>.05)e.damperBridge=span.end-e.end+.045;

  }
  return {events:out,spans,coverage};
 }
 // Automatic legato in each actual voice (right or left hand), changing
 // audio envelopes only, not the written score, or recorded MIDI velocity.
 // Kept under its original exported name for callers and saved tests.
 function smoothRightHand(events,{clock,bass=leftHand,shapeDynamics=false}={}){
  if(!clock?.secAt||events.some(e=>measured(e.note)))return events;
  const byVoice=new Map(),out=events.map(e=>({...e}));
  for(const e of out){const n=e.note;if(measured(n))continue;const key=n.voiceKey||n.hand||'right';if(!byVoice.has(key))byVoice.set(key,[]);byVoice.get(key).push(e);}
  const detached=n=>{const x=n.expr||{},p=n.playback||{};return hasPedal(n)||x.writtenArticulation||x.staccato||x.staccatissimo||x.tenuto||x.accent||x.strongAccent||x.tied||x.legato||x.slurStart||x.slurStop||p.legatoIn||p.legatoOut||p.accidentalDynamic||p.noteDynamic;};
  for(const row of byVoice.values()){
   row.sort((a,b)=>a.on-b.on||a.note.midi-b.note.midi);const groups=[];
   for(const e of row){let g=groups.at(-1);if(!g||Math.abs(e.on-g[0].on)>EPS){g=[];groups.push(g);}g.push(e);}
   for(let i=1;i<groups.length;i++){
    const prev=groups[i-1],next=groups[i],on=next[0].on;
    const source=prev.filter(e=>!detached(e.note)&&Math.abs(clock.secAt(e.note.beat+e.note.duration)-on)<.002&&!next.some(x=>x.note.midi===e.note.midi));
    const target=next.filter(e=>!detached(e.note)&&!prev.some(x=>x.note.midi===e.note.midi));
    if(!source.length||!target.length)continue;
    for(const e of source){if(!hasPedal(e.note)){e.end=Math.max(e.end,on);e.keyEnd=Math.max(e.keyEnd??e.end,on);}e.legatoOut=true;e.autoLegato=true;}
    for(const e of target){e.legatoIn=true;e.autoLegato=true;}
   }
  }
  return out;
 }
 function expressivePass(events,{clock,bass=leftHand,shapeDynamics=true}={}){
  if(!policy().expressive||events.some(e=>measured(e.note)))return events.map(e=>({...e}));
  return smoothRightHand(metricAndVoices(events,{clock,shapeDynamics}),{clock,bass});
 }
 // Phase 1: a deterministic, playback-only phrasing layer. No score note,
 // attack, key-off, pedal, tempo, or scoring clock is edited here.
 const PHRASE_VERSION='phrase-4';
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),mod12=n=>(n%12+12)%12;
 const dynamicLevels=[19,25,35,49,63,79,96,111,120,126];
 const dynamicNames=['pppp','ppp','pp','p','mp','mf','f','ff','fff','ffff'];
 function mechanicalMidi(notes){
  if(notes.length<8||notes.length>50000||!notes.every(n=>measured(n)&&Number.isFinite(n.playback?.velocity)))return false;
  const v=notes.map(n=>n.playback.velocity);if(v.reduce((m,x)=>Math.max(m,x),0)-v.reduce((m,x)=>Math.min(m,x),127)>2)return false;
  // Do not mistake a quiet but freely timed recorded performance for an
  // unexpressive sequencer export. Only accept tightly quantized onsets.
  const grid=[1,.5,.25,.125,1/3,1/6,1/12];
  return grid.some(q=>notes.every(n=>Math.abs(n.beat/q-Math.round(n.beat/q))<.035&&Math.abs(n.duration/q-Math.round(n.duration/q))<.045));
 }
 const protectedPhrase=n=>{const x=n.expr||{},p=n.playback||{};return !!(x.wedge||x.accent||x.strongAccent||p.noteDynamic||p.accidentalDynamic||p.quickDecay||Number.isFinite(p.endVelocity)||x.dyn&&!dynamicNames.includes(x.dyn));};
 function keyEstimate(hist,fifths){
  // Correlate weighted pitch classes with major/minor tonal profiles.
  const profiles=[[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],[6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17]];
  const avg=hist.reduce((a,b)=>a+b,0)/12,norm=Math.sqrt(hist.reduce((a,b)=>a+(b-avg)**2,0));if(norm<.001)return null;
  let candidates=[];
  for(let mode=0;mode<2;mode++)for(let tonic=0;tonic<12;tonic++){
   const pr=profiles[mode],m=pr.reduce((a,b)=>a+b,0)/12,den=Math.sqrt(pr.reduce((a,b)=>a+(b-m)**2,0))*norm;
   let score=hist.reduce((a,b,i)=>a+(b-avg)*(pr[mod12(i-tonic)]-m),0)/den;
   if(Number.isInteger(fifths)&&mod12(7*fifths+(mode?9:0))===tonic)score+=.16;
   candidates.push({tonic,minor:!!mode,score});
  }
  candidates.sort((a,b)=>b.score-a.score);return candidates[0].score>=.32&&candidates[0].score-candidates[1].score>=.045?candidates[0]:null;
 }
 function phraseAnalysis(notes,clock,endBeat,{bass=leftHand,harmonyNotes=notes,leadNotes=null}={}){
  if(!clock?.pulseAt||!Number.isFinite(endBeat)||endBeat<=0||notes.length<6||notes.length>50000)return {phrases:[],points:[],shape:new Map()};
  const ordered=notes.filter(n=>Number.isFinite(n.beat)&&Number.isFinite(n.midi)&&n.duration>0&&n.beat<endBeat).slice().sort((a,b)=>a.beat-b.beat||a.midi-b.midi);
  // Choose a connected melodic voice, not individual highest chord tones
  // across unrelated voices. Keep a bass melody when it is the active voice.
  const voices=new Map();
  for(const n of ordered){const k=n.voiceKey||n.hand||'default';let a=voices.get(k);if(!a){a=[];voices.set(k,a);}const last=a.at(-1);if(last&&Math.abs(last.beat-n.beat)<EPS){if(n.midi>last.midi)a[a.length-1]=n;}else a.push(n);}
  const voiceScore=ns=>{let motion=0,connected=0;for(let i=1;i<ns.length;i++){if(ns[i].midi!==ns[i-1].midi)motion++;if(ns[i].beat-ns[i-1].beat<=ns[i-1].duration+1)connected++;}return Math.sqrt(ns.length)*(.35+.4*motion/Math.max(1,ns.length-1)+.25*connected/Math.max(1,ns.length-1))*(bass(ns[0])?.93:1)*(ns[0]?.voiceRank>1?.85:1);};
  const selectedLead=Array.isArray(leadNotes)&&leadNotes.length>=6?leadNotes.filter(n=>Number.isFinite(n.beat)&&Number.isFinite(n.midi)&&n.duration>0&&n.beat<endBeat).slice().sort((a,b)=>a.beat-b.beat):null;
  const lead=selectedLead?.length>=6?selectedLead:[...voices.values()].sort((a,b)=>voiceScore(b)-voiceScore(a))[0]||[];
  if(lead.length<6)return {phrases:[],points:[],shape:new Map()};
  const edges=edgesFor(clock,endBeat),bars=edges.slice(0,-1).map((a,i)=>({a,b:edges[i+1],lead:[],hist:Array(12).fill(0),bass:null,key:null,motif:[]}));
  if(!bars.length||bars.length>12000)return {phrases:[],points:[],shape:new Map()};
  let i=0;for(const n of lead){while(i+1<bars.length&&n.beat>=bars[i].b-EPS)i++;bars[i].lead.push(n);}
  const harmony=(harmonyNotes.length>50000?notes:harmonyNotes).filter(n=>Number.isFinite(n.beat)&&Number.isFinite(n.midi)&&n.duration>0&&!n.percussion).slice().sort((a,b)=>a.beat-b.beat);
  let cursor=0,active=[];
  for(const bar of bars){
   while(cursor<harmony.length&&harmony[cursor].beat<bar.b-EPS)active.push(harmony[cursor++]);
   active=active.filter(n=>n.beat+n.duration>bar.a+EPS);
   const at=active.filter(n=>n.beat<=bar.a+EPS),bassRows=at.length?at:active;
   if(bassRows.length)bar.bass=bassRows.reduce((a,n)=>n.midi<a.midi?n:a).midi;
   for(const n of active){const overlap=Math.min(bar.b,n.beat+n.duration)-Math.max(bar.a,n.beat);bar.hist[mod12(n.midi)]+=Math.min(overlap,bar.b-bar.a)*(n.midi===bar.bass?1.4:1);}
   const p=clock.pulseAt(bar.a);bar.pickup=bar.a===0&&p?.index>0;
  }
  // Estimate locally, respecting written key signatures as a prior, and
  // avoid tonic claims in tonally ambiguous windows.
  for(let j=0;j<bars.length;j++){
   const h=Array(12).fill(0);for(let k=Math.max(0,j-3);k<=Math.min(bars.length-1,j+3);k++)for(let p=0;p<12;p++)h[p]+=bars[k].hist[p]*(k===j?1.4:1);
   bars[j].key=keyEstimate(h,bars[j].lead[0]?.keyFifths);
  }
  const boundary=(j)=>{
   if(j===bars.length)return 3;const prev=bars[j-1],next=bars[j];if(!prev||!next)return 0;
   const last=prev.lead.at(-1),first=next.lead[0];if(!last||!first)return 1.6;
   const gap=first.beat-last.beat-last.duration,p=clock.pulseAt(last.beat),unit=p?.unit||1;
   let s=gap>=unit*.45?1.8:gap>=unit*.12?.8:0;
   if(last.duration>=unit*1.5)s+=.45;
   if(last.expr?.slurStop)s+=.4;
   if(prev.key&&prev.bass!=null&&mod12(prev.bass)===prev.key.tonic&&mod12(last.midi)===prev.key.tonic){
    const pre=bars[j-2];if(pre?.bass!=null&&mod12(pre.bass)===mod12(prev.key.tonic+7))s+=1.4;else s+=.55;
   }
   if(prev.key&&next.key&&prev.key.tonic!==next.key.tonic)s+=.35;
   return s;
  };
  // Phrase candidates 2/4/8/16/32 bars. A pickup is attached to the following
  // phrase and not counted as a complete bar. Strong internal punctuation
  // outweighs the conventional 4+4 prior. Finish arbitrary odd tails too.
  let start=0;const phrases=[],points=[],shape=new Map();
  while(start<bars.length){
   const pickup=bars[start].pickup?1:0,remaining=bars.length-start-pickup;
   let choices=[2,4,8,16,32].filter(n=>n<=remaining);if(remaining<=16&&!choices.includes(remaining))choices.push(remaining);
   if(!choices.length)choices=[Math.max(1,remaining)];
   const score=n=>{const j=Math.min(bars.length,start+n+pickup);let s=boundary(j)+(n===8?.7:n===4?.65:n===2?.05:n===16?-.2:-.8);for(let k=start+2+pickup;k<j;k++){const cut=boundary(k);if(cut>2.2)s-=(cut-2.2)*.9;}if(j<bars.length&&bars.length-j===1)s-=.8;return s;};
   const length=choices.sort((a,b)=>score(b)-score(a)||b-a)[0],stop=Math.min(bars.length,start+length+pickup),part=bars.slice(start,stop),line=part.flatMap(b=>b.lead);
   if(!line.length){start=stop;continue;}
   const a=part[0].a,b=part.at(-1).b;let min=Infinity,max=-Infinity;
   // Locally smoothed pitch contour suppresses ornaments and individual
   // leaps rather than creating a zigzag loud/soft pattern every note.
   const contour=line.map((n,k)=>{let sum=0,w=0;for(let z=Math.max(0,k-2);z<=Math.min(line.length-1,k+2);z++){const weight=(3-Math.abs(z-k))*Math.min(2,Math.max(.15,line[z].duration));sum+=line[z].midi*weight;w+=weight;}const x=sum/w;min=Math.min(min,x);max=Math.max(max,x);return x;});
   const motifBonus=new Map(),motifs=[];
   // Compare within-bar and adjacent half-bar gestures by rhythm and
   // interval sequence. Transposed copies are recognized without pitch
   // equality; no accumulating gain beyond three consecutive repetitions.
   for(const bar of part){const middle=(bar.a+bar.b)/2,halves=[bar.lead.filter(n=>n.beat<middle-EPS),bar.lead.filter(n=>n.beat>=middle-EPS)];const chunks=halves.every(h=>h.length>=3)?halves:[bar.lead];for(const chunk of chunks){if(chunk.length<3||chunk.length>64)continue;const first=chunk[0],signature=chunk.map(n=>[n.midi-first.midi,Math.round((n.beat-first.beat)*96),Math.round(n.duration*96)].join(':')).join('|');motifs.push({chunk,signature,first});}}
   let repeats=0;for(let k=1;k<motifs.length;k++){const p=motifs[k-1],m=motifs[k];if(p.signature===m.signature&&m.first.beat-p.chunk.at(-1).beat<=p.chunk.at(-1).duration+1){repeats=Math.min(3,repeats+1);const dir=Math.sign(m.first.midi-p.first.midi),boost=dir<0?-.12*repeats:.12*repeats;for(const n of m.chunk)motifBonus.set(n,boost);}else repeats=0;}
   const values=[];let barIndex=0;
   for(let k=0;k<line.length;k++){
    const n=line[k];while(barIndex+1<part.length&&n.beat>=part[barIndex].b-EPS)barIndex++;const bar=part[barIndex],position=clamp((n.beat-a)/Math.max(EPS,b-a),0,1);
    const arch=Math.sin(Math.PI*position),pitch=max-min>=2?(contour[k]-min)/(max-min)*2-1:0;
    const subdivision=length>=8?Math.sin(Math.PI*((position*Math.max(2,Math.floor(length/4)))%1)):arch;
    let v=.28*(arch*2-1)+.15*(subdivision*2-1)+.48*pitch+(motifBonus.get(n)||0);
    // A tonic is relaxed only at a phrase/cadential anchor, not whenever
    // the same pitch class occurs over a non-tonic harmony.
    if(bar.key&&mod12(n.midi)===bar.key.tonic&&bar.bass!=null&&mod12(bar.bass)===bar.key.tonic&&(position<.15||position>.78))v-=.22;
    if(k===line.length-1&&boundary(stop)>=1.2)v=Math.min(v,-.55);
    values.push(clamp(v,-1,1));
   }
   // Neighbouring notes matter after smoothing. A leap resolving by step
   // gets a small lean, while a weak passing note stays behind its arrival.
   const inflection=new Float32Array(line.length);
   for(let j=1;j+1<line.length;j++){
    const prev=line[j-1],n=line[j],next=line[j+1];
    if(n.beat-prev.beat>prev.duration+.06||next.beat-n.beat>n.duration+.06||protectedPhrase(n))continue;
    const into=n.midi-prev.midi,away=next.midi-n.midi;
    if(!into||!away||Math.abs(away)>2)continue;
    if(Math.abs(into)>=3&&into*away<0){inflection[j]+=.16;inflection[j+1]-=.12;}
    else if(Math.abs(into)<=2&&into*away>0&&n.duration<=.5&&n.duration<=next.duration)inflection[j]-=.115;
   }
   // One gently smoothed curve controls melody and a smaller accompanying
   // response. Keep simultaneous chord notes coherent.
   for(let k=0;k<line.length;k++){const n=line[k],response=length>=4?.07*Math.sin(2*Math.PI*(n.beat-a)/(b-a)):0;
    const value=clamp((values[k]*3+(values[k-1]??values[k])+(values[k+1]??values[k]))/5+inflection[k]+response,-1,1);points.push({beat:n.beat,value});shape.set(n,value);}
   phrases.push({start:a,end:b,bars:length,pickup:!!pickup});start=stop;
  }
  if(!points.length)return {phrases,points,shape};
  let pos=0;
  for(const n of ordered){while(pos+1<points.length&&points[pos+1].beat<=n.beat+EPS)pos++;if(shape.has(n))continue;const p=points[pos],q=points[pos+1],t=q?clamp((n.beat-p.beat)/Math.max(EPS,q.beat-p.beat),0,1):0;shape.set(n,(p.value+((q?.value??p.value)-p.value)*t)*.48);}
  return {phrases,points,shape};
 }
 // A rhythmic motive is an onset/duration pattern, independent of pitch.
 // Detect repeated short cells in each written voice, rather than putting
 // one invented slur across the entire piece. Audio-only; score stays intact.
 function rhythmicMotifLegato(events,{clock}={}){
  if(!clock?.secAt||!clock.pulseAt||events.length>50000||events.some(e=>measured(e.note)))return events;
  const voices=new Map(),out=events.map(e=>({...e}));
  for(const e of out){const n=e.note;if(n.percussion)continue;const key=n.voiceKey||n.hand||'default';if(!voices.has(key))voices.set(key,[]);voices.get(key).push(e);}
  const explicit=n=>{const x=n.expr||{},p=n.playback||{};return x.writtenArticulation||x.staccato||x.staccatissimo||x.tenuto||x.legato||x.slurStart||x.slurStop||x.accent||x.strongAccent||x.tied||p.legatoIn||p.legatoOut||p.accidentalDynamic||p.noteDynamic||Number.isFinite(p.endVelocity);};
  const q=n=>Math.round(n*384),beatOf=g=>g[0].note.beat;
  const sig=(gs,i,n)=>{const a=beatOf(gs[i]);return gs.slice(i,i+n).map(g=>q(beatOf(g)-a)+':'+[...new Set(g.map(e=>q(e.note.duration)))].sort((a,b)=>a-b).join(',')).join('|');};
  const lengthOf=(gs,i,n)=>{const last=gs[i+n-1];return beatOf(last)-beatOf(gs[i])+Math.max(...last.map(e=>e.note.duration));};
  const strength=b=>{const p=clock.pulseAt(b);if(!p||Math.abs(b-p.start)>EPS)return 0;return p.index===0?2:p.index===Math.floor(p.count/2)&&p.count%2===0?1:0;};
  for(const row of voices.values()){
   row.sort((a,b)=>a.note.beat-b.note.beat||a.note.midi-b.note.midi);const gs=[];
   for(const e of row){const last=gs.at(-1);if(last&&Math.abs(beatOf(last)-e.note.beat)<EPS)last.push(e);else gs.push([e]);}
   const boundary=new Set(),inside=new Set();
   for(let i=0;i+3<gs.length;){
    let best=null;
    for(let n=2;n<=8&&i+2*n<=gs.length;n++){
     const a=sig(gs,i,n),b=sig(gs,i+n,n);if(a!==b)continue;
     const length=lengthOf(gs,i,n),offset=beatOf(gs[i+n])-beatOf(gs[i]),gap=offset-length;
     if(gap<-.02||gap>.5)continue;
     const rhythm=new Set(gs.slice(i,i+n).flatMap(g=>g.map(e=>q(e.note.duration))));
     // Equal pulses alone do not prove a motive: require a metric anchor.
     const metric=strength(beatOf(gs[i]))+strength(beatOf(gs[i+n])),varied=rhythm.size>1;
     if(!varied&&metric<2)continue;
     const value=(varied?4:0)+metric-(n-2)*(varied?.55:.12);
     if(!best||value>best.value){best={n,a,offset,value};}
    }
    if(!best){i++;continue;}
    const {n,a,offset}=best;let end=i+n;
    while(end+n<=gs.length&&sig(gs,end,n)===a&&Math.abs(beatOf(gs[end])-beatOf(gs[end-n])-offset)<.015)end+=n;
    for(let j=i;j<end;j+=n){for(let k=j+1;k<j+n;k++)inside.add(k);boundary.add(j+n);}
    i=end;
   }
   for(let j=1;j<gs.length;j++){
    if(!inside.has(j)&&!boundary.has(j))continue;const prev=gs[j-1],next=gs[j],on=next[0].on;
    if(prev.some(e=>explicit(e.note))||next.some(e=>explicit(e.note)))continue;
    const source=prev.filter(e=>Math.abs(clock.secAt(e.note.beat+e.note.duration)-on)<.002&&!next.some(x=>x.note.midi===e.note.midi));
    const target=next.filter(e=>!prev.some(x=>x.note.midi===e.note.midi));
    if(!source.length||!target.length)continue;
    if(boundary.has(j)){
     // Do not break an actual written/virtual pedal span. Only take a tiny
     // breath in the key envelope; preserve attacks and all notation.
     for(const e of source){if(!e.autoLegato||!e.legatoOut)continue;const keyEnd=e.keyEnd??e.end,breath=Math.min(.024,Math.max(.006,(on-e.on)*.07)),newEnd=Math.max(e.on+.005,Math.min(keyEnd,on-breath));const pedal=e.end>keyEnd+.004||hasPedal(e.note);e.keyEnd=newEnd;if(!pedal)e.end=newEnd;e.legatoOut=false;e.release=Math.min(e.release??.045,.019);e.motifBoundary=true;if(!e.legatoIn)e.autoLegato=false;}
     for(const e of target){if(e.autoLegato&&e.legatoIn){e.legatoIn=false;if(!e.legatoOut)e.autoLegato=false;e.motifStart=true;}}
    }else{
     for(const e of source){if(!hasPedal(e.note)){e.end=Math.max(e.end,on);e.keyEnd=Math.max(e.keyEnd??e.end,on);}e.legatoOut=true;e.autoLegato=true;e.motifLegato=true;}
     for(const e of target){e.legatoIn=true;e.autoLegato=true;e.motifLegato=true;}
    }
   }
  }
  return out;
 }

 // Redistribute a small velocity margin within a chord. The selected
 // melody can sit in the middle, so never assume that the top note wins.
 function chordBalance(events,leadNotes){
  const out=new Map(),groups=new Map(),lead=new Set(leadNotes||[]);
  for(const e of events){
   const n=e.note;if(n.percussion||measured(n))continue;
   let g=groups.get(n.beat);if(!g)groups.set(n.beat,g=[]);
   g.push(n);
  }
  for(const g of groups.values()){
   if(g.length<3)continue;
   let top=g[0],low=top;
   for(const n of g){if(n.midi>top.midi)top=n;if(n.midi<low.midi)low=n;}
   const solo=g.find(n=>lead.has(n))||(!lead.size?top:null);
   const inner=solo&&solo!==low?g.length-2:g.length-1;
   for(const n of g){
    if(protectedPhrase(n)||n.expr?.staccato||n.expr?.staccatissimo)continue;
    out.set(n,n===solo?.32:n===low?.09:-(solo?.41:.09)/inner);
   }
  }
  return out;
 }
 function phrasePass(events,{clock,endBeat,sourceNotes=events.map(e=>e.note),bass=leftHand,harmonyNotes=sourceNotes,leadNotes=null,enabled=true}={}){
  if(!policy(enabled).expressive||!events.length)return events;
  const recorded=sourceNotes.some(measured);
  if(recorded&&!mechanicalMidi(sourceNotes))return events;
  if(!recorded)events=rhythmicMotifLegato(events,{clock});
  const analysis=phraseAnalysis(sourceNotes,clock,endBeat,{bass,harmonyNotes,leadNotes});
  const balance=recorded?new Map():chordBalance(events,leadNotes);
  if(!analysis.shape.size&&!balance.size)return events;
  const amount=globalThis.PracticaOutput?.get?.().phraseAmount??1;
  return events.map(e=>{
   const n=e.note,p=n.playback||{},x=n.expr||{},shape=analysis.shape.get(n),weight=balance.get(n);
   if(!Number.isFinite(shape)&&!Number.isFinite(weight))return e;
   const v=clamp(((shape??0)+(weight??0))*amount,-1.25,1.25);
   if(!Number.isFinite(v)||protectedPhrase(n)||n.percussion)return e;
   const base=globalThis.PulsoPlayback?.velocity?.(n)??p.velocity??dynamicLevels[dynamicNames.indexOf(x.dyn)]??88;
   // Existing MIDI velocity or dynamic center is authoritative; only a
   // small fraction of its adjacent dynamic space may be used for phrasing.
   let lo=base-8,hi=base+8;
   if(dynamicNames.includes(x.dyn)){const i=dynamicNames.indexOf(x.dyn),center=dynamicLevels[i];lo=Math.max(lo,i?Math.ceil((dynamicLevels[i-1]+center)/2):1);hi=Math.min(hi,i<dynamicLevels.length-1?Math.floor((center+dynamicLevels[i+1])/2):127);}
   if(lo>hi)return e;
   const current=base*(e.velocityScale??1),delta=v*Math.min(6,base*.09);
   const desired=clamp(current+delta,Math.min(current,lo),Math.max(current,hi)),scale=desired/Math.max(1,current);
   // Do not undo existing emphasis simply because the base metric/voice
   // scaling already lies outside a written dynamic band.
   if((current<lo&&desired>current&&v<=0)||(current>hi&&desired<current&&v>=0))return e;
   const factor=scale**1.45;return {...e,velocityScale:(e.velocityScale??1)*scale,gain:Number.isFinite(e.gain)?e.gain*factor:e.gain,endGain:Number.isFinite(e.endGain)?e.endGain*factor:e.endGain,phraseIntensity:v};
  });
 }

 function pedalControllers(spans,from,to,repedal=false){
  const out=[];for(const span of spans||[]){if(!span.midiSafe||span.end<=from+EPS||span.start>=to-EPS)continue;
   const last=out.at(-1);
   if(repedal&&last?.value===0&&Math.abs(last.at-span.start)<EPS&&Math.min(to,span.end)-last.at>.025){
    last.at+=.012;
    out.push({at:last.at+.006,value:127},{at:Math.min(to,span.end),value:0});continue;
   }
   out.push({at:Math.max(from,span.start),value:127},{at:Math.min(to,span.end),value:0});
  }return out;
 }
 // Independent instrument groups share this exact planner. A MusicXML part can
 // contain several voices/staves; a MIDI channel is not another piano hand.
 // Group identity and written pedal metadata stay outside the musical events.
 function interpret(rows,{clock,endBeat,plan,offset=0,groupOf,enabled=true,phrasing=false,harmonyNotes=rows,leadNotes=null}={}){
  if(!clock?.secAt||!plan||!Number.isFinite(endBeat))return {events:[],spans:[]};
  const groups=new Map(),output=[],spans=[];
  for(const n of rows||[]){
   const meta=groupOf?.(n)||{},key=meta.id??'default';
   let group=groups.get(key);if(!group){group={meta,notes:[]};groups.set(key,group);}group.notes.push(n);
  }
  for(const {meta,notes} of groups.values()){
   const written=plan(notes,b=>clock.secAt(b),endBeat,offset),done=meta.percussion?{events:written,spans:[]}:harmonicPlan(written,{clock,endBeat,offset,enabled,...meta,sourceNotes:meta.sourceNotes||notes,autoPedal:meta.piano===true});
   output.push(...(phrasing&&!meta.percussion?phrasePass(done.events,{clock,endBeat,sourceNotes:notes,bass:meta.bass||leftHand,harmonyNotes,leadNotes,enabled}):done.events));spans.push(...done.spans);
  }
  return {events:output.sort((a,b)=>a.on-b.on||a.note.midi-b.note.midi),spans};
 }
 // Use the same conservative harmonic processing as Arcade on piano
 // accompaniment only. Map the resulting envelopes back to score beats;
 // neither written practice targets nor the metric clock are changed.
 function express(events,{clock,offset=0,explicitPedal=false,pedals=[],coverageEndBeat,coverageOverride,plan,enhance,enabled=true,ensembleOptions=new Map(),writtenHarmony=null,phrasing=false,melodyAnalysis=null}={}){
  if(!clock?.secAt||!clock?.beatAt||!plan)return events;
  phrasing=phrasing&&policy(enabled).expressive;
  const piano=events.filter(n=>!n.percussion&&!n.ensemble&&pianoTimbre(n.timbre));
  const endBeat=Math.max(events.reduce((max,n)=>Math.max(max,n.beat+n.duration,Number.isFinite(n.playback?.sustainUntil)?n.playback.sustainUntil-offset:0),0),writtenHarmony?Math.min(writtenHarmony.end-offset,writtenHarmony.limit??Infinity):0);
  const mapped=new Map();
  function apply(rows,local,ensemble=false,autoPedal=true){
   if(!rows.length)return;
   // Ensemble tracks have already had explicit pedal tails folded into the
   // audible duration. Restore the written key duration for the planner,
   // so sustainUntil is not interpreted as another long note.
   const inputs=ensemble?rows.map(n=>({...n,duration:Number.isFinite(n.writtenDuration)&&n.writtenDuration>0?n.writtenDuration:n.duration})):rows;
   const originals=new Map(inputs.map((n,i)=>[n,rows[i]]));
   const mappedLead=phrasing&&melodyAnalysis?.melody?.length?(()=>{const byOriginal=new Map(rows.map((n,i)=>[n,inputs[i]]));return melodyAnalysis.melody.map(n=>byOriginal.get(n)||n)})():null;
   // Flat MIDI ensemble tracks previously used the direct recorded-velocity
   // path. Apply only the new multiplier to that exact baseline, without
   // replacing its chord gain, release or sustained recorded duration.
   if(ensemble&&inputs.some(measured)){
    if(!phrasing||!mechanicalMidi(inputs))return;
    const base=inputs.map(n=>({note:n,on:clock.secAt(n.beat),end:clock.secAt(n.beat+n.duration),gain:(n.velocity??n.playback?.velocity??79)/79,release:.045,legatoIn:false,legatoOut:false,endGain:null}));
    const realized=phrasePass(base,{clock,endBeat,sourceNotes:inputs,harmonyNotes:events,leadNotes:mappedLead,enabled});
    for(let i=0;i<realized.length;i++){const e=realized[i],n=rows[i];if(e===base[i])continue;mapped.set(n,{...n,expression:{gain:e.gain,endGain:null,sampleVelocity:Math.max(1,Math.min(127,(n.velocity??n.playback.velocity)*(e.velocityScale??1))),velocityScale:e.velocityScale,release:.045,legatoIn:false,legatoOut:false}});}
    return;
   }
   const done=!ensemble&&enhance?enhance({clock,endBeat,explicitPedal},plan(inputs,b=>clock.secAt(b),endBeat,offset),enabled):interpret(inputs,{clock,endBeat,offset,plan,enabled,phrasing,harmonyNotes:events,leadNotes:mappedLead,groupOf:()=>({...local,piano:autoPedal,coverageEndBeat:coverageEndBeat??endBeat,writtenHarmony:autoPedal?(ensemble?local.writtenHarmony:writtenHarmony):null,backing:!ensemble,shapeDynamics:true})}).events;
   for(const e of done){const n=originals.get(e.note);if(!n)continue;mapped.set(n,{...n,duration:Math.max(.001,clock.beatAt(e.end)-n.beat),expression:{gain:e.gain,endGain:e.endGain,sampleVelocity:Number.isFinite(e.note.playback?.velocity)||Number.isFinite(n.velocity)?Math.max(1,Math.min(127,(e.note.playback?.velocity??n.velocity)*(e.velocityScale??1))):undefined,velocityScale:e.velocityScale,release:e.release,legatoIn:e.legatoIn,legatoOut:e.legatoOut,autoLegato:e.autoLegato,quickDecay:e.quickDecay,...(e.damperBridge?{damperBridge:e.damperBridge}:{}),...(e.pianoTone?{pianoTone:e.pianoTone}:!autoPedal?{scoredTone:e.note.expr||{}}:{})}});}
  }
  apply(piano,{coverageOverride,pedals,explicitPedal});
  // Do not mix unrelated piano parts into a single inferred harmony.
  // Caller must positively identify a genuine acoustic piano-only track.
  // Keep MIDI recordings and unknown/mixed timbres exactly as before.
  const processed=new Set();
  for(const [id,local] of ensembleOptions){
   const trackIds=new Set(local.trackIds||[id]),rows=events.filter(n=>n.ensemble&&trackIds.has(n.trackId)&&!processed.has(n.trackId));
   if(!rows.length||rows.some(n=>n.percussion)||(rows.some(measured)&&(!phrasing||!mechanicalMidi(rows.map(n=>({...n,duration:n.writtenDuration??n.duration}))))))continue;
   const piano=local.piano!==false&&rows.every(n=>pianoTimbre(n.timbre));
   apply(rows,local,true,piano);for(const n of rows)processed.add(n.trackId);
  }
  // Keep the whole recorded take intact, including notes without an individual velocity flag.
  const recordedTracks=new Set(events.filter(n=>n.ensemble&&measured(n)).map(n=>n.trackId));
  const other=new Map();for(const n of events){if(n.percussion||measured(n)||mapped.has(n)||(n.ensemble&&recordedTracks.has(n.trackId)))continue;if(!n.ensemble&&pianoTimbre(n.timbre))continue;
   const id=n.ensemble?n.trackId:n.timbre;const rows=other.get(id)||[];rows.push(n);other.set(id,rows);}
  for(const rows of other.values())apply(rows,{},!!rows[0].ensemble,false);
  return events.map(n=>{const e=mapped.get(n)||n,gain=phrasing?melodyAnalysis?.gainFor?.(n)??1:1;
    return gain===1||n.percussion?e:{...e,playback:{...e.playback,songGain:(e.playback?.songGain??1)*gain}};
  });
 }
 // Musical mix follows the written melody, never mic level or scoring.
 const MIX_DUCK=Math.pow(10,-3.5/20),MIX_GAP=.88,MIX_GAP_MIN=.85,MIX_RAMP=.28;
 const noteTime=(n,seconds)=>{
  if(Number.isFinite(n.beat)&&Number.isFinite(n.duration))return [seconds(n.beat),seconds(n.beat+n.duration)];
  return [Number.isFinite(n.on)?n.on:n.at,n.end];
 };
 function melodyTimeline(melody,seconds=b=>b,backingEnd=Infinity,{duck=MIX_DUCK,gap=MIX_GAP}={}){
  const intervals=(melody||[]).map(n=>noteTime(n,seconds)).filter(([a,b])=>Number.isFinite(a)&&Number.isFinite(b)&&b>a).sort((a,b)=>a[0]-b[0]),phrases=[];
  if(!intervals.length)return [];
  for(const [a,b] of intervals){const last=phrases.at(-1);if(last&&a-last[1]<MIX_GAP_MIN)last[1]=Math.max(last[1],b);else phrases.push([a,b]);}
  const out=[],add=(at,gain)=>{if(out.at(-1)?.at===at)out.at(-1).gain=gain;else if(!out.length||at>out.at(-1).at)out.push({at,gain});};
  add(0,phrases[0][0]<MIX_GAP_MIN?duck:gap);
  for(let i=0;i<phrases.length;i++){
   const [a,b]=phrases[i];
   if(i||a>=MIX_GAP_MIN){add(Math.max(0,a-MIX_RAMP),gap);add(a,duck);}
   add(b,duck);if(i+1<phrases.length||backingEnd-b>=MIX_GAP_MIN)add(b+MIX_RAMP,gap);
  }
  return out;
 }
 function pointAfter(points,t){let lo=0,hi=points.length;while(lo<hi){const m=(lo+hi)>>1;if(points[m].at<=t)lo=m+1;else hi=m;}return lo;}
 function mixValue(points,t){
  if(!points?.length)return 1;
  const i=pointAfter(points,t),a=points[i-1]||points[0],b=points[i];
  if(!b||a===b)return a.gain;
  return a.gain+(b.gain-a.gain)*Math.max(0,Math.min(1,(t-a.at)/Math.max(EPS,b.at-a.at)));
 }
 function mixPeak(points,a,b){
  if(!points?.length)return 1;
  let peak=Math.max(mixValue(points,a),mixValue(points,b));
  for(let i=pointAfter(points,a);i<points.length&&points[i].at<b;i++)peak=Math.max(peak,points[i].gain);
  return peak;
 }
 function noteMix(timeline,on,end){
  if(!timeline.length||!(end>on))return null;
  const out=[{at:0,gain:mixValue(timeline,on)}];
  for(let i=pointAfter(timeline,on);i<timeline.length&&timeline[i].at<end-EPS;i++)out.push({at:timeline[i].at-on,gain:timeline[i].gain});
  const final=mixValue(timeline,end);
  if(out.length>1||Math.abs(out[0].gain-final)>EPS)out.push({at:end-on,gain:final});
  return out;
 }
 function mixBacking(events,melody,seconds=b=>b){
  const end=events.reduce((m,n)=>Math.max(m,noteTime(n,seconds)[1]||0),0),timeline=melodyTimeline(melody,seconds,end);if(!timeline.length)return events;
  return events.map(n=>{const [on,end]=noteTime(n,seconds),mixEnvelope=noteMix(timeline,on,end);return mixEnvelope?{...n,mixEnvelope}:n;});
 }
 function mixPlayback(events,melody,seconds=b=>b,predicate=()=>true,profile){
  const end=events.reduce((m,e)=>predicate(e)?Math.max(m,e.end||0):m,0),timeline=melodyTimeline(melody,seconds,end,profile);if(!timeline.length)return events;
  return events.map(e=>{if(!predicate(e))return e;const mixEnvelope=noteMix(timeline,e.on,e.end);return mixEnvelope?{...e,mixEnvelope}:e;});
 }
 function connectMix(context,src,output,expression,time,duration){
  const points=expression?.mixEnvelope;if(!points?.length)return null;
  const offset=Math.max(0,Number(expression.mixOffset)||0),end=offset+Math.max(0,duration),node=context.createGain();
  node.gain.setValueAtTime(mixValue(points,offset),time);
  for(let i=pointAfter(points,offset);i<points.length&&points[i].at<end-EPS;i++)node.gain.linearRampToValueAtTime(points[i].gain,time+points[i].at-offset);
  node.gain.linearRampToValueAtTime(mixValue(points,end),time+end-offset);
  src.connect(node);node.connect(output);return node;
 }
 // Only presume a clear right-hand melody, not a rapid ostinato with
 // held bass or inseparable chordal texture.
 function pianoMelody(notes,bass=leftHand){
  if(notes.some(measured))return null;
  const left=notes.filter(bass),right=notes.filter(n=>!bass(n)),ranks=voiceRanks(notes.map(note=>({note})));
  // An authored independent voice is not an upper-pitch guess: voice 1
  // stays the lead even when voice 2 crosses above it or plays alone.
  if(right.some(n=>voiceRank(n,ranks)>1)){
   const melody=right.filter(n=>voiceRank(n,ranks)===1);if(!melody.length)return null;
   const lead=new Set(melody),localMark=n=>n.expr?.accent||n.expr?.strongAccent||n.playback?.noteDynamic||n.playback?.accidentalDynamic;
   return {melody,isBacking:n=>!lead.has(n)&&!localMark(n)};
  }
  if(left.length<2||right.length<2)return null;
  const groups=rows=>{const a=[];for(const n of [...rows].sort((x,y)=>x.beat-y.beat||y.midi-x.midi)){const g=a.at(-1);if(g&&Math.abs(g[0].beat-n.beat)<EPS)g.push(n);else a.push([n]);}return a;};
  const lg=groups(left),rg=groups(right),single=rg.filter(g=>g.length===1).length/rg.length;
  const mean=rows=>rows.reduce((v,n)=>v+n.duration,0)/rows.length;
  if(rg.length<2||single<.72||rg.length>lg.length*1.7&&mean(right)<mean(left)*.68)return null;
  const melody=rg.map(g=>g.reduce((a,b)=>a.midi>b.midi?a:b)),set=new Set(melody);
  return {melody,isBacking:n=>!set.has(n)};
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
    if(endAt>at){pending.push({...note,at,endAt,mixOffset:Math.max(0,seconds(onset)-seconds(note.beat))});soundUntil=Math.max(soundUntil,endAt);}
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
    const node=play(n.midi,at,n.endAt-at,n.timbre,n.mixEnvelope?{...n,mixOffset:(n.mixOffset||0)+Math.max(0,at-n.at)}:n);
    if(node)live.push({node,expiry:n.endAt+.2});
   }
  }
  function startContinuous(start,seconds){halt();return arm(0,end,start,seconds);}
  return Object.freeze({end,stop:halt,tick,playSlice:arm,startContinuous,get until(){return Math.max(until,soundUntil)}});
 }
 return Object.freeze({policy,pianoTimbre,interpret,phrasePass,phraseAnalysis,rhythmicMotifLegato,mechanicalMidi,PHRASE_VERSION,prepare,create,reduceChords,express,harmonicSegments,harmonicPlan,writtenPedalSegments,pedalCoverage,pedalControllers,marked,authoredExpression,leftHand,metricAccent,metricAndVoices,expressivePass,smoothRightHand,melodyTimeline,mixValue,mixPeak,mixBacking,mixPlayback,connectMix,pianoMelody,MIX_DUCK,MIX_GAP});
});
