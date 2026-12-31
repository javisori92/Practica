/* Arcade: deterministic, score-derived melody. No account/server or mutable game settings. */
(function(root,factory){const v=factory(root);if(typeof module==='object'&&module.exports)module.exports=v;else root.PracticaArcade=v})(typeof globalThis==='object'?globalThis:this,function(root){
'use strict';
const RULES='AR11',PREVIOUS_MONO_RULES='AR10',PREVIOUS_LOCK_RULES='AR9',PREVIOUS_GRACE_RULES='AR8',PREVIOUS_TOUCH_RULES='AR7',PREVIOUS_GOLD_RULES='AR6',PREVIOUS_RECOVERY_RULES='AR5',PREVIOUS_NO_PENALTY_RULES='AR4',PREVIOUS_RULES='AR1',PREVIOUS_PROGRESS_RULES='AR2',PREVIOUS_HOLD_RULES='AR3',MAX_POINTS=10000,PRECISION_POINTS=8500,ATTACK_POINTS=5100,DURATION_POINTS=3400,STREAK_POINTS=1500,LOOK=2.8,EPS=1e-5,MIN_WHITE=27;
const black=m=>[1,3,6,8,10].includes(m%12),clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),name=m=>['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'][m%12]+(root.PracticaPitchLabels?.octave(m)??Math.floor(m/12)-2);
const valid=n=>n&&Number.isInteger(n.midi)&&n.midi>=0&&n.midi<=127&&Number.isFinite(n.beat)&&n.beat>=0&&Number.isFinite(n.duration)&&n.duration>0;
const sorted=a=>(a||[]).filter(valid).slice().sort((x,y)=>x.beat-y.beat||y.midi-x.midi||y.duration-x.duration);
function melody(right,left=[]){
 const r=sorted(right),backing=sorted(left),targets=[],sustained=[];
 for(let i=0;i<r.length;){
  let j=i+1;while(j<r.length&&r[j].beat-r[i].beat<EPS)j++;
  const group=r.slice(i,j).sort((a,b)=>b.midi-a.midi||b.duration-a.duration),top=group[0],at=top.beat;
  for(let k=sustained.length-1;k>=0;k--)if(sustained[k].beat+sustained[k].duration<=at+EPS)sustained.splice(k,1);
  // A lower attack under an already sustaining higher voice is accompaniment.
  const highestHeld=sustained.reduce((m,n)=>Math.max(m,n.midi),-1);
  if(top.midi>=highestHeld){targets.push(top);backing.push(...group.slice(1));}
  else backing.push(...group);
  sustained.push(...group);i=j;
 }
 return {targets,backing:sorted(backing)};
}
// Arcade is a single playable melodic line, even when the score's upper
// voices overlap. Keep the written duration for the automatic sound tail;
// only the player's target is clipped at the next required attack.
function monophonicTargets(targets){
 const continuations=[],nextPitch=new Map(),rows=targets.slice();
 for(let i=targets.length-1;i>=0;i--){
  const n=targets[i],next=targets[i+1],end=n.beat+n.duration;
  if(next&&end>next.beat+EPS){
   const boundary=next.beat,same=nextPitch.get(n.midi),tailEnd=Math.min(end,same??Infinity);
   rows[i]={...n,duration:boundary-n.beat};
   if(tailEnd>boundary+EPS)continuations.push({source:n,beat:boundary,end:tailEnd});
  }
  nextPitch.set(n.midi,n.beat);
 }
 return {targets:rows,continuations:continuations.reverse()};
}
// Plan the original articulation first, then play only the unwritten-in-the-
// challenge continuation, not a second full attack. Explicit rests,
// staccato and repeated pitches must not be extended by this handoff.
function continuationEvents(chart,plan){
 if(chart.principalOnlySound)return [];
 const out=[],secAt=chart.clock.secAt;
 for(const tail of chart.continuations||[]){
  const n=tail.source,original=plan([n],secAt,chart.endBeat)[0];
  if(!original)continue;
  const on=secAt(tail.beat),end=Math.min(original.end,secAt(tail.end));
  if(end<=on+EPS)continue;
  const ratio=clamp((on-original.on)/Math.max(EPS,original.keyEnd-original.on),0,1);
  const gain=Number.isFinite(original.endGain)?original.gain+(original.endGain-original.gain)*ratio:original.gain;
  const note={...n,beat:tail.beat,duration:tail.end-tail.beat,arcadeContinuation:true};
  out.push({...original,note,on,end,keyEnd:Math.max(on,Math.min(end,original.keyEnd)),gain,legatoIn:false,legatoOut:false,arcadeContinuationAge:on-original.on});
 }
 return out;
}
function countIn(clock,legacy=false){
 const full=clock.leadMeterCount*clock.leadUnit,remaining=clock.leadDuration;
 const extra=(remaining<full/2-EPS||!legacy&&clock.pickup>EPS&&clock.leadCount<=1)?clock.leadMeterCount:0;
 return {duration:remaining+extra*clock.leadUnit,count:clock.leadCount+extra,unit:clock.leadUnit,meterCount:clock.leadMeterCount};
}
function register(targets){
 let lo=Math.min(...targets.map(n=>n.midi)),hi=Math.max(...targets.map(n=>n.midi));
 while(black(lo)&&lo>0)lo--;while(black(hi)&&hi<127)hi++;
 // Include neighbours for single-pitch pieces, not an arbitrary octave.
 while(Array.from({length:hi-lo+1},(_,i)=>lo+i).filter(m=>!black(m)).length<3){if(lo>0){lo--;while(black(lo)&&lo>0)lo--}if(hi<127){hi++;while(black(hi)&&hi<127)hi++}}
 return registerBounds(lo,hi);
}
function registerBounds(lo,hi){
 const midis=Array.from({length:hi-lo+1},(_,i)=>lo+i),whites=midis.filter(m=>!black(m)).length;
 let wi=0;
 const keys=midis.map(m=>{const dark=black(m),w=(dark?.62:1)/whites,x=dark?wi/whites-w/2:wi++/whites;return {m,dark,x,w,c:x+w/2}});
 return {lo,hi,whites,keys};
}
// A fixed window of 12 contiguous white keys; choose by attack count,
// then nearest to the median pitch, then lowest bound. No user or device
// data participates, so the exact compact challenge is shared by all phones.
// Very fast upper/lower neighbour returning to a held principal note.
// Two attacks must be <=120 ms, both contiguous, and resolve to at least
// twice that duration. Ordinary runs, repeated notes, turns with no held
// resolution, articulation breaks and already-transferred notes are left alone.
function fastFloreos(notes){
 const groups=[];
 for(let i=0;i+2<notes.length;){
  const [a,b,c]=notes.slice(i,i+3),d1=b.at-a.at,d2=c.at-b.at,resolution=c.end-c.at;
  const eligible=a.midi===c.midi&&Math.abs(a.midi-b.midi)>=1&&Math.abs(a.midi-b.midi)<=2&&d1>EPS&&d2>EPS&&Math.max(d1,d2)<=.12+EPS&&
   Math.abs(a.end-b.at)<=.016&&Math.abs(b.end-c.at)<=.016&&resolution>=2*Math.max(d1,d2)-EPS&&
   [a,b,c].every(n=>!n.staccato&&!Number.isFinite(n.handoffAt)&&!n.ornament)&&
   (i+3>=notes.length||c.end<=notes[i+3].at+EPS);
  if(eligible){groups.push(i);i+=3;}else i++;
 }
 return groups;
}
function ornamentChart(full){
 const found=new Set(fastFloreos(full.notes));if(!found.size)return full;
 const notes=[],targets=[],clock=full.clock;
 for(let i=0;i<full.notes.length;){
  const a=full.notes[i],source=full.sourceTargets[i];
  if(!found.has(i)){notes.push({...a,i:notes.length});targets.push(source);i++;continue;}
  const c=full.notes[i+2],parts=full.sourceTargets.slice(i,i+3),end=c.end,length=end-a.at;
  const combined={...source,duration:clock.beatAt(end)-source.beat,ornamentSources:parts};
  notes.push({...a,i:notes.length,end,length,long:combined.duration>=2-EPS,minimum:0,ornament:true,ornamentSources:parts});
  targets.push(combined);i+=3;
 }
 const goldMeasures=arcadeDifficulty(notes,targets.map(n=>n.beat),clock,full.endBeat);
 for(let i=0;i<notes.length;i++){
  const n=notes[i];n.long=clock.beatAt(n.end)-clock.beatAt(n.at)>=2-EPS||i===notes.length-1;n.jumpAllowance=jumpRelease(n,notes[i+1]);n.targetDuration=Math.max(.001,n.length-n.jumpAllowance);n.displayEnd=n.at+n.targetDuration;
  const f=holdFractions(n.length,n.long);n.minimum=n.targetDuration*f.minimum;n.fullRatio=f.full;
 }
 // Only altered charts get a new competitive identity. Unaffected full
 // and compact challenges preserve the exact existing AR11 code.
 const code=codeFor({title:'floreo-v1|'+full.code},[],[],full.lead,full.clock);
 return {...full,code,previousOrnamentCode:full.code,notes,sourceTargets:targets,goldMeasures,ornamentCount:found.size};
}
// Only notes from an actually held, matched ornament are scheduled. This
// is not a backing track: missed/expired notes never start automatically.
function ornamentEvents(chart,n,plan,at){
 if(!n?.ornament||!Array.isArray(n.ornamentSources)||!Number.isFinite(at))return [];
 const events=plan(n.ornamentSources,chart.clock.secAt,chart.endBeat);
 return events.flatMap((e,i)=>{
  const next=events[i+1]?.on,joined=Number.isFinite(next),on=i===0&&at<e.on?at:Math.max(at,e.on);
  // A held ornament is one legato gesture. Keep the written attacks, bridge
  // the normal articulation gap, and overlap the next attack only slightly.
  // Never run beyond the group or a contact release.
  if(joined&&at>=next)return [];
  const overlap=joined?Math.min(.012,(next-e.on)*.12):0;
  const end=joined?Math.min(n.end,next+overlap):n.end;
  return end>on+EPS?[{...e,on,end,keyEnd:joined?Math.max(on,next):end,legatoIn:i>0,legatoOut:joined,autoLegato:true}]:[];
 });
}
// A linked bar is a control gesture, not a sounding score event. Playback
// consists only of the authentic attacks reserved for that bar, on the
// original clock. This planner never adds them to the accompaniment queue.
// The linked source identity and timbre are kept for portable score identity,
// but the player always hears a piano, including linked and compact notes.
function linkedPlaybackPlan(chart,plan){
 const sources=(chart.notes||[]).flatMap(n=>n.linkedSources||[]);
 if(!sources.length)return [];
 const base=plan(sources.slice().sort((a,b)=>a.beat-b.beat||a.midi-b.midi),chart.clock.secAt,chart.endBeat);if(chart.nativeMidi)return base;
 // Analyze the actual original piano voices together, but retain only the
 // envelopes for the linked attacks. The judge still owns whether they sound.
 const unique=[...new Set([...(chart.backing||[]),...sources])],combined=plan(unique.sort((a,b)=>a.beat-b.beat||a.midi-b.midi),chart.clock.secAt,chart.endBeat),realized=expressiveBacking(chart,combined),byNote=new Map(realized.map(e=>[e.note,e]));
 return base.map(e=>{const x=byNote.get(e.note);return x?{...e,end:x.end>x.keyEnd+.001?Math.max(e.end,x.end):e.end,...(x.damperBridge?{damperBridge:x.damperBridge}:{}),...(x.pianoTone?{pianoTone:x.pianoTone}:{})}:e;});
}
const linkedPlanCache=new WeakMap();
const ARCADE_MIX=Object.freeze({duck:.90,gap:1});
function audioRole(kind,n){
 // The source instrument remains in the score and its unrelated notes
 // remain audible in the backing; the player's assigned events use piano.
 return {kind:kind==='guide'?'arcade-backing':kind,timbre:kind==='key'?'piano':n?.timbre||(n?.percussion?'drums':'piano'),percussion:kind!=='key'&&!!n?.percussion};
}
function mixArcadeBacking(queue,notes,engine=root.PracticaAccompaniment){return engine.mixPlayback(queue,notes,b=>b,()=>true,ARCADE_MIX);}

function linkedEvents(chart,n,plan,at,prepared=null){
 if(!Array.isArray(n?.linkedSources)||!Number.isFinite(at)||n.recovered)return [];
 let events;if(prepared){let index=linkedPlanCache.get(prepared);if(!index){index=new Map(prepared.map(e=>[e.note,e]));linkedPlanCache.set(prepared,index);}events=n.linkedSources.map(x=>index.get(x)).filter(Boolean);}else events=plan(n.linkedSources,chart.clock.secAt,chart.endBeat);
 return events.flatMap(e=>{const on=Math.max(at,e.on);return e.end>on+EPS?[{...e,on,keyEnd:Math.max(on,Number.isFinite(e.keyEnd)?e.keyEnd:e.end)}]:[];});
}
// An early release removes only source attacks that have not yet started.
// Actual ongoing instruments retain the original written release.
function pendingLinkedNodes(rows,at){return (rows||[]).filter(n=>n.at>at+EPS).map(n=>n.node);}

function compactRange(full,maxWhites=12){
 if(!full?.register||full.register.whites<=maxWhites||!full.notes?.length)return null;
 if(!Number.isInteger(maxWhites)||maxWhites<12||maxWhites>75)return null;
 const whites=full.register.keys.filter(k=>!k.dark).map(k=>k.m),freq=Array(128).fill(0);
 for(const n of full.notes)freq[n.midi]++;
 const prefix=[0];for(const count of freq)prefix.push(prefix.at(-1)+count);
 const medianAt=i=>freq.findIndex((_,m)=>prefix[m+1]>i),len=full.notes.length;
 const median=(medianAt(Math.floor((len-1)/2))+medianAt(Math.floor(len/2)))/2;
 let best=null;
 for(let i=0;i+maxWhites<=whites.length;i++){
  const lo=whites[i],hi=whites[i+maxWhites-1],kept=prefix[hi+1]-prefix[lo],distance=Math.abs((lo+hi)/2-median);
  if(!best||kept>best.kept||kept===best.kept&&(distance<best.distance||distance===best.distance&&lo<best.lo))best={lo,hi,whites:maxWhites,kept,distance};
 }
 return best&&best.kept>0?best:null;
}
// Fold only the input/display pitch by octaves. The authored sound never
// moves. A 12-white-key range covers every pitch class at least once.
function foldPitch(midi,lo,hi){
 let key=midi;
 while(key<lo)key+=12;
 while(key>hi)key-=12;
 return key>=lo&&key<=hi?key:null;
}
function soundingPitch(matched,key){return Number.isInteger(matched?.soundingMidi)?matched.soundingMidi:key;}
// The compact register is fixed, but a pitch class can have two positions
// inside it. Optimize the whole melodic line: keep a common octave through
// connected phrases wherever possible, favour written pitches, and prefer
// octave changes at rests, barlines or pre-existing leaps. No new notes,
// timing changes, or user-dependent decisions enter the challenge.
function legacyPhraseOctaves(notes,lo,hi){
 if(!notes.length)return [];
 const rows=[],octaveCost=.45;
 const outside=n=>n.midi<lo||n.midi>hi;
 const isolated=notes.map((n,i)=>{
  const left=notes[i-1],right=notes[i+1];
  if(!outside(n)||left&&outside(left)||right&&outside(right))return false;
  // A single excursion at a phrase edge (or between separated events)
  // needs only its own octave adjustment. A stepwise summit inside a
  // connected phrase instead participates in the full optimization.
  return !left||!right||Math.abs(n.midi-left.midi)>=7||Math.abs(right.midi-n.midi)>=7||n.at-left.end>=.12||right.at-n.end>=.12;
 });
 for(let i=0;i<notes.length;i++){
  const n=notes[i],prev=notes[i-1],choices=[];
  for(let k=Math.ceil((lo-n.midi)/12);k<=Math.floor((hi-n.midi)/12);k++)choices.push(k);
  choices.sort((a,b)=>Math.abs(a)-Math.abs(b)||a-b);
  const gap=prev?Math.max(0,n.at-prev.end):0,interval=prev?Math.abs(n.midi-prev.midi):0;
  const barline=prev&&Number.isFinite(n.measure)&&n.measure!==prev.measure;
  // Repeated notes should stay on one key even across a short rest.
  // An isolated written octave leap is a natural boundary; it need not
  // force a nearby phrase to change register as well.
  const transition=(isolated[i]||isolated[i-1]) ? .2 : interval===0&&gap<.5?6:gap>=.12?.35:interval>=12?.8:interval>=7?1.4:barline?1.35:4.5;
  rows.push(choices.map(k=>{
   const midi=n.midi+k*12,base=octaveCost*Math.abs(k);
   if(!i)return {k,midi,cost:base,from:-1};
   let best=null;for(let j=0;j<rows[i-1].length;j++){
    const p=rows[i-1][j],change=Math.abs(k-p.k);
    // Avoid two different consecutive notes becoming the same key if
    // another in-range option exists; repeated authored notes stay repeated.
    const collision=interval>0&&midi===p.midi?3:0;
    const cost=p.cost+base+change*transition+collision;
    if(!best||cost<best.cost-EPS)best={k,midi,cost,from:j};
   }
   return best;
  }));
 }
 const last=rows.at(-1);let j=0;
 for(let k=1;k<last.length;k++)if(last[k].cost<last[j].cost-EPS)j=k;
 const out=Array(notes.length);
 for(let i=rows.length-1;i>=0;i--){const cell=rows[i][j];out[i]=cell.midi;j=cell.from;}
 return out;
}
// Metric phrase candidates are positions, not forced cuts. The opening
// pickup belongs to the first phrase but does not count as a full bar.
// Subsequent groups prefer the next pickup's position, not the downbeat:
// 4/4 with a one-quarter pickup → 16, 32, 48... quarter-note beats.
// Count actual written full bars, including meter changes, and don't
// invent an extra bar at a shortened ending or repeated pickup.
function phraseMetricBoundaries(clock,endBeat){
 if(!clock?.pulseAt||!Number.isFinite(endBeat)||endBeat<=EPS)return [];
 const edges=arcadeMeasures(clock,endBeat),pickup=Number.isFinite(clock.pickup)&&clock.pickup>EPS?clock.pickup:0;
 // Arcade scoring's common measure grid deliberately extends a short
 // ending to its normal length. Phrase analysis uses the actual ending.
 if(edges.at(-1)>endBeat)edges[edges.length-1]=endBeat;
 const candidates=[];let bars=0;
 const nominal=b=>{const p=clock.pulseAt(b);return p.count*p.unit;};
 for(let i=0;i<edges.length-1;i++){
  const start=edges[i],end=edges[i+1],length=end-start,meter=nominal(start);
  if(!Number.isFinite(meter)||meter<=EPS)continue;
  if(i===0&&pickup&&Math.abs(length-pickup)<=EPS)continue;
  const full=Math.abs(length-meter)<=EPS;
  const next=edges[i+2],following=edges[i+3],separatePickup=pickup>EPS&&Number.isFinite(next)&&Number.isFinite(following)&&Math.abs(next-end-pickup)<=EPS&&pickup<nominal(end)-EPS&&Math.abs(following-next-nominal(next))<=EPS;
  // A complementary short bar at a repeat/ending is the written last
  // part of a complete phrase. Its next pickup is already separate.
  const complement=pickup>EPS&&!full&&Math.abs(length+pickup-meter)<=EPS&&(separatePickup||i===edges.length-2);
  if(!full&&!complement)continue;
  bars++;
  if(bars%2!==0)continue;
  const offset=full&&!separatePickup&&pickup<length-EPS?pickup:0;
  let beat=end-offset;
  // Do not propose a phantom next pickup in the final bar unless
  // there is a following performed bar/visit.
  if(i===edges.length-2)beat=end;
  if(beat<=EPS||beat>=endBeat-EPS)continue;
  const level=bars%32===0?32:bars%16===0?16:bars%8===0?8:bars%4===0?4:2;
  candidates.push({beat,bars,level,downbeat:end,measure:i,offset:beat===end?0:offset,cost:level===32?1.8:level===16?2:level===8?2.4:level===4?2.7:3});
 }
 return candidates;
}
// Plan octave changes for the whole melody. Musical boundaries are soft
// preferences: a rest, sustained phrase ending, key change or pickup-aware
// 2/4/8/16/32-bar period permits a change, never requires one.
function phraseOctaves(notes,lo,hi,context={}){
 if(!notes.length)return [];
 const source=context.sourceTargets||[],clock=context.clock,beat=i=>source[i]?.beat??(clock?.beatAt?clock.beatAt(notes[i].at):notes[i].at);
 const duration=i=>source[i]?.duration??(clock?.beatAt?clock.beatAt(notes[i].end)-beat(i):notes[i].end-notes[i].at);
 const gap=i=>i?Math.max(0,notes[i].at-notes[i-1].end):0;
 const metric=clock?.pulseAt&&Number.isFinite(context.endBeat)?phraseMetricBoundaries(clock,context.endBeat):null;
 let candidateIndex=0;
 const boundary=notes.map((n,i)=>{
  if(!i)return 0;
  const p=notes[i-1],bar=Number.isFinite(n.measure)&&n.measure!==p.measure;
  const measure=n.measure-(clock?.pickup>EPS?1:0);
  const keyChange=Number.isInteger(source[i]?.keyFifths)&&Number.isInteger(source[i-1]?.keyFifths)&&source[i].keyFifths!==source[i-1].keyFifths;
  const pulse=clock?.pulseAt?.(beat(i)),unit=pulse?.unit||1;
  const cadential=duration(i-1)>=Math.max(1.5,2*unit)-EPS;
  if(gap(i)>=.12||keyChange)return 1;
  if(cadential)return 1.3;
  if(metric){
   const attack=beat(i);
   while(candidateIndex<metric.length&&metric[candidateIndex].beat<attack-EPS)candidateIndex++;
   const candidate=metric[candidateIndex];
   // A predicted pickup is a soft preference, not a split inside a
   // held note. Only an attack at this position receives the incentive.
   if(candidate&&Math.abs(candidate.beat-attack)<=EPS)return candidate.cost;
  }else if(bar&&measure>0&&measure%2===0)return measure%32===0?1.8:measure%16===0?2:measure%8===0?2.4:measure%4===0?2.7:3;
  if(bar)return 5;
  return 11;
 });
 const outside=n=>n.midi<lo||n.midi>hi;
 const isolated=notes.map((n,i)=>{
  const left=notes[i-1],right=notes[i+1];
  return outside(n)&&!(left&&outside(left))&&!(right&&outside(right))&&(!left||!right||Math.abs(n.midi-left.midi)>=7||Math.abs(right.midi-n.midi)>=7||gap(i)>=.12||gap(i+1)>=.12);
 });
 const choices=notes.map(n=>{
  const out=[];for(let k=Math.ceil((lo-n.midi)/12);k<=Math.floor((hi-n.midi)/12);k++)out.push(n.midi+12*k);
  return out.sort((a,b)=>Math.abs(a-n.midi)-Math.abs(b-n.midi)||a-b);
 });
 function localCost(i,m,p){
  const n=notes[i],base=.3*Math.abs((m-n.midi)/12);
  if(!i)return base;
  const prev=notes[i-1],original=n.midi-prev.midi,interval=m-p;
  const offset=Math.abs((interval-original)/12);
  let cost=base+offset*((isolated[i]||isolated[i-1])?.2:boundary[i]);
  cost+=.7*Math.max(0,Math.abs(interval)-Math.abs(original));
  if(original&&interval&&Math.sign(original)!==Math.sign(interval))cost+=(Math.abs(original)<7?6:1.5);
  if(original&&interval===0)cost+=10;
  if(!original&&interval!==0)cost+=12;
  return cost;
 }
 function solve(locks){
  const rows=[];
  for(let i=0;i<notes.length;i++){
   const available=locks.has(i)?[locks.get(i)]:choices[i];
   rows.push(available.map(m=>{
    if(!i)return {m,cost:localCost(i,m,0),from:-1};
    let best=null;for(let j=0;j<rows[i-1].length;j++){
     const p=rows[i-1][j],cost=p.cost+localCost(i,m,p.m);
     if(!best||cost<best.cost-EPS)best={m,cost,from:j};
    }return best;
   }));
  }
  let j=0;const last=rows.at(-1);for(let k=1;k<last.length;k++)if(last[k].cost<last[j].cost-EPS)j=k;
  const cost=last[j].cost,out=Array(notes.length);
  for(let i=rows.length-1;i>=0;i--){const cell=rows[i][j];out[i]=cell.m;j=cell.from;}
  return {out,cost};
 }
 // Detect recognisable returns in ANY imported melody, not title-specific
 // exceptions. Matching uses pitch classes and rhythmic agreement in beats
 // (independent of tempo), allowing octave-displaced reprises. Require
 // substantial non-overlapping runs and avoid repeated single-note patterns.
 const pc=i=>notes[i].midi%12,min=6,seen=new Map(),matches=[];
 const pitchKey=i=>Array.from({length:min},(_,j)=>pc(i+j)).join(',');
 const delta=i=>Math.max(EPS,beat(i+1)-beat(i));
 for(let i=0;i+min<=notes.length;i++){
  const key=pitchKey(i);if(new Set(key.split(',')).size<3)continue;
  const prior=seen.get(key)||[];
  // Keep the search and extension bounded for very large/ostinato scores.
  for(const a of prior){
   if(i-a<min)continue;
   if(a>0&&i>0&&pc(a-1)===pc(i-1)&&Math.abs(delta(a-1)-delta(i-1))<.05)continue;
   let len=min;while(len<512&&a+len<i&&i+len<notes.length&&pc(a+len)===pc(i+len))len++;
   if(len<min)continue;
   let agreement=0;for(let j=0;j<len-1;j++){
    const x=delta(a+j),y=delta(i+j);
    if(Math.abs(x-y)<=Math.max(.06,.12*Math.max(x,y)))agreement++;
   }
   if(agreement/(len-1)<.70)continue;
   matches.push({a,b:i,len});
  }
  if(prior.length<8){prior.push(i);seen.set(key,prior);}
 }
 matches.sort((x,y)=>y.len-x.len||x.a-y.a||x.b-y.b);
 let locks=new Map(),best=solve(locks);
 // A motif reward makes repeated phrases physically reusable, but never
 // forces a severely worse contour or impossible note. Accepted locks are
 // retained, so further reprises can reuse them without oscillation.
  const mismatch=(out,m)=>{let n=0;for(let j=0;j<m.len;j++)if(out[m.a+j]!==out[m.b+j])n++;return n;};
 for(const m of matches.slice(0,Math.min(64,Math.max(4,Math.floor(250000/notes.length))))){
  const oldMismatch=mismatch(best.out,m);if(!oldMismatch)continue;
  let selected=best,selectedLocks=locks,objective=best.cost+oldMismatch*5;
  for(const from of [m.a,m.b]){
   const candidateLocks=new Map(locks);let ok=true;
   for(let j=0;j<m.len;j++){
    const key=best.out[from+j];
    for(const i of [m.a+j,m.b+j]){if(!choices[i].includes(key)||candidateLocks.has(i)&&candidateLocks.get(i)!==key){ok=false;break;}candidateLocks.set(i,key);}
    if(!ok)break;
   }
   if(!ok)continue;
   const candidate=solve(candidateLocks),score=candidate.cost+mismatch(candidate.out,m)*5;
   if(score<objective-EPS){selected=candidate;selectedLocks=candidateLocks;objective=score;}
  }
  if(selected!==best){best=selected;locks=selectedLocks;}
 }
 return best.out;
}

// A manual layout is a separate, validated edition of the same audible
// melody. Never trust a saved key mapping for a changed/reordered melody.
function compactSignature(full){
 const text=JSON.stringify(full.notes.map((n,i)=>[n.midi,Math.round(n.at*1e5),Math.round(n.end*1e5),Math.round((full.sourceTargets[i]?.beat??0)*1e5),!!n.ornament]));
 let a=2166136261,b=2246822519;
 for(let i=0;i<text.length;i++){a=Math.imul(a^text.charCodeAt(i),16777619)>>>0;b=Math.imul(b^text.charCodeAt(i),3266489917)>>>0;}
 return a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0');
}
function compactWindows(capacity=12){
 const whites=Array.from({length:128},(_,i)=>i).filter(m=>!black(m));
 if(!Number.isInteger(capacity)||capacity<12||capacity>whites.length)return [];
 return whites.slice(0,whites.length-capacity+1).map((lo,i)=>({lo,hi:whites[i+capacity-1],whites:capacity}));
}
function compactWindowFor(keys,preferred,capacity=12){
 if(!keys.length)return null;
 let lo=127,hi=0;for(const m of keys){if(!Number.isInteger(m)||m<0||m>127)return null;lo=Math.min(lo,m);hi=Math.max(hi,m);}
 const centre=preferred?(preferred.lo+preferred.hi)/2:(lo+hi)/2;
 return compactWindows(capacity).filter(r=>lo>=r.lo&&hi<=r.hi).sort((a,b)=>Math.abs((a.lo+a.hi)/2-centre)-Math.abs((b.lo+b.hi)/2-centre)||a.lo-b.lo)[0]||null;
}
function compactAutomatic(full,capacity=12){
 if(!Array.isArray(full?.notes)||!full.notes.length||!Array.isArray(full.sourceTargets)||full.sourceTargets.length!==full.notes.length)return null;
 if(!compactWindows(capacity).length)return null;
 const range=compactRange(full,capacity),chosen=range||compactWindowFor(full.notes.map(n=>n.midi),full.register,capacity);
 if(!chosen)return null;
 return {version:1,...(capacity===12?{}:{capacity}),signature:compactSignature(full),lo:chosen.lo,hi:chosen.hi,keys:range?phraseOctaves(full.notes,chosen.lo,chosen.hi,full):full.notes.map(n=>n.midi)};
}
function validCompactMap(full,map,automatic,capacity=map?.capacity??automatic?.capacity??12){
 if(!compactWindows(capacity).length)return false;
 automatic??=compactAutomatic(full,capacity);
 return !!automatic&&map?.version===1&&(map.capacity??12)===capacity&&(automatic.capacity??12)===capacity&&map.signature===automatic.signature&&compactWindows(capacity).some(r=>r.lo===map.lo&&r.hi===map.hi)&&Array.isArray(map.keys)&&map.keys.length===full.notes.length&&map.keys.every((m,i)=>Number.isInteger(m)&&m>=map.lo&&m<=map.hi&&(m-full.notes[i].midi)%12===0);
}
function sameCompactMap(a,b){return !!a&&!!b&&a.signature===b.signature&&(a.capacity??12)===(b.capacity??12)&&a.lo===b.lo&&a.hi===b.hi&&a.keys.length===b.keys.length&&a.keys.every((m,i)=>m===b.keys[i]);}
function compactChart(full,capacity=12){
 const automatic=compactAutomatic(full,capacity);if(!automatic)return null;
 // A map explicitly saved in a previous version retains its manual
 // challenge identity even if a newer automatic algorithm converges on
 // precisely those pitches. Reset is the user's choice, never migration.
 const stored=full.arcadeCompactMaps?.[String(capacity)]??(capacity===12?full.arcadeCompact:null),saved=validCompactMap(full,stored,automatic,capacity)?stored:null,manual=!!saved;
 const regular=compactRange(full,capacity);if(!regular&&!manual)return null;
 const map=manual?saved:automatic,range=map,pitches=map.keys;
 const previousPitches=capacity===12?legacyPhraseOctaves(full.notes,automatic.lo,automatic.hi):automatic.keys;
 const notes=full.notes.map((n,i)=>{
  const key=pitches[i];
  if(!Number.isInteger(key))throw Error('No se puede adaptar esta nota al registro compacto.');
  return {...n,i,midi:key,...(key!==n.midi?{soundingMidi:n.midi}:{})};
 });
 const targets=full.sourceTargets.slice(),foldedCount=notes.filter(n=>Number.isInteger(n.soundingMidi)).length;
 const goldMeasures=arcadeDifficulty(notes,targets.map(n=>n.beat),full.clock,full.endBeat);
 for(let i=0;i<notes.length;i++){
  const n=notes[i];n.long=full.clock.beatAt(n.end)-full.clock.beatAt(n.at)>=2-EPS||i===notes.length-1;
  n.jumpAllowance=jumpRelease(n,notes[i+1]);n.targetDuration=Math.max(.001,n.length-n.jumpAllowance);n.displayEnd=n.at+n.targetDuration;
  const fractions=holdFractions(n.length,n.long);n.minimum=n.targetDuration*fractions.minimum;n.fullRatio=fractions.full;
 }
 // Only compact layouts that actually change receive a new identity. Full
 // records, timing, backing and original pitches remain untouched.
 const oldCode=codeFor({title:'compact-v1|'+full.code+'|'+automatic.lo+'-'+automatic.hi},[],[],full.lead,full.clock);
 const v2Code=codeFor({title:'compact-v2-octave|'+full.code+'|'+automatic.lo+'-'+automatic.hi},[],[],full.lead,full.clock);
 const changed=previousPitches.some((m,i)=>m!==foldPitch(full.notes[i].midi,automatic.lo,automatic.hi));
 const previousCode=changed?codeFor({title:'compact-v3-phrases|'+v2Code},[],[],full.lead,full.clock):v2Code;
 const remapped=automatic.keys.some((m,i)=>m!==previousPitches[i]);
 const automaticCode=remapped?codeFor({title:'compact-v4-musical-phrases|'+previousCode+'|'+automatic.keys.join(',')},[],[],full.lead,full.clock):previousCode;
 const code=capacity===12?(manual?codeFor({title:'compact-v5-manual|'+full.code+'|'+range.lo+'-'+range.hi+'|'+pitches.join(',')},[],[],full.lead,full.clock):automaticCode):codeFor({title:'compact-v6-capacity|'+capacity+'|'+(manual?'manual':'automatic')+'|'+full.code+'|'+range.lo+'-'+range.hi+'|'+pitches.join(',')},[],[],full.lead,full.clock);
 return {...full,code,previousCompactCode:capacity===12?(manual?(regular?automaticCode:full.code):remapped?previousCode:changed?v2Code:oldCode):null,manualCompact:manual,...(capacity===12?{}:{compactCapacity:capacity}),variant:'compact',fullCode:full.code,fullCount:full.notes.length,fullWhites:full.register.whites,register:registerBounds(range.lo,range.hi),notes,sourceTargets:targets,autoMelody:[],autoTargetCount:0,foldedCount,ornamentCount:notes.filter(n=>n.ornament).length,goldMeasures};
}
function codeFor(p,targets,backing,lead,clock,rules=RULES,scoring=null){
 // Hash the playable edition, not the device's import ID. Rules version keeps future ranks separate.
 const row=n=>[n.midi,Math.round(clock.secAt(n.beat)*100000),Math.round(clock.secAt(n.beat+n.duration)*100000),!!n.expr?.staccato,!!n.expr?.tied];
 const identity=p.arcadeCodeIdentity;
 const payload=[rules,identity?.title??(p.title||''),identity?.composer??(p.composer||p.author||''),lead.duration.toFixed(5),targets.map(row),backing.map(row)];if(targets.some(n=>n.linkedSources))payload.push(['linked-source-v1',targets.map(n=>(n.linkedSources||[]).map(x=>[row(x),x.timbre||'piano',x.sourceEventId||null,x.expr||null,x.playback||null]))]);if(scoring)payload.push(scoring);if(p.arcadeSource)payload.push(p.arcadeSource);if(p.arcadeMidiNative)payload.push(['midi-native-v1',p.midiNative.sourceId,...(p.midiNative.revision?[p.midiNative.revision]:[])]);const edition=identity?identity.edition:p.arcadeEdition;if(edition)payload.push(edition);const s=JSON.stringify(payload);
 let a=2166136261,b=2246822519;for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619)>>>0;b=Math.imul(b^s.charCodeAt(i),3266489917)>>>0}
 return rules+'-'+a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0');
}
// Written metric boundaries are inherited from the same clock that drives
// playback. Extend through the final full measure so a long silence does
// not accidentally increase density. A short pickup remains a short measure.
function arcadeMeasures(clock,endBeat){
 const edges=[0];let beat=0;
 for(let i=0;i<200000&&edges[edges.length-1]<endBeat-EPS;i++){
  const p=clock.pulseAt(beat),next=p.next;
  if(!Number.isFinite(next)||next<=beat+1e-8)break;
  beat=next;if(clock.pulseAt(beat).index===0)edges.push(beat);
 }
 if(edges[edges.length-1]<endBeat-EPS)edges.push(endBeat);
 return edges;
}
function legacyArcadeDifficulty(notes,beats,clock,endBeat){
 const edges=arcadeMeasures(clock,endBeat),groups=edges.slice(0,-1).map((b,i)=>({i,beat:b,endBeat:edges[i+1],start:clock.secAt(b),end:clock.secAt(edges[i+1]),count:0}));
 let mi=0;
 for(let i=0;i<notes.length;i++){while(mi<groups.length-1&&beats[i]>=groups[mi].endBeat-EPS)mi++;notes[i].measure=mi;groups[mi].count++}
 for(const g of groups)g.density=g.count/Math.max(.05,g.end-g.start);
 const difficulty=g=>g.density*Math.min(1,g.count/4);const candidates=groups.filter(g=>g.count>0).sort((a,b)=>difficulty(b)-difficulty(a)||b.count-a.count||a.i-b.i);
 // Keep these sections special; short pieces never have every measure gold.
 const number=Math.min(Math.max(0,candidates.length-1),candidates.length>=8?3:2);
 const gold=new Set(candidates.slice(0,number).map(g=>g.i));
 for(let i=notes.length-1;i>=0;i--){
  const n=notes[i],g=groups[n.measure],before=i?Math.max(.001,n.at-notes[i-1].at):Infinity,after=i+1<notes.length?Math.max(.001,notes[i+1].at-n.at):Infinity;
  const density=clamp((g.density-2)/6,0,1),local=clamp((1/Math.min(before,after)-2)/6,0,1);
  n.gold=gold.has(g.i);n.weight=1+.18*density+.07*local+(n.gold?.25:0);
  n.nextSameAt=notes[i+1]?.midi===n.midi?notes[i+1].at:null;
 }
 return groups.filter(g=>gold.has(g.i));
}
// AR6 gold is exceptional within the player's own melody. A uniform fast
// piece does not get arbitrary bonuses. Whole bars may stand out by density;
// isolated fast attacks or demanding leaps mark only the challenging notes.
function arcadeDifficulty(notes,beats,clock,endBeat){
 const edges=arcadeMeasures(clock,endBeat),groups=edges.slice(0,-1).map((b,i)=>({i,beat:b,endBeat:edges[i+1],start:clock.secAt(b),end:clock.secAt(edges[i+1]),count:0,indices:[],special:[]}));
 let mi=0;for(let i=0;i<notes.length;i++){while(mi<groups.length-1&&beats[i]>=groups[mi].endBeat-EPS)mi++;notes[i].measure=mi;groups[mi].count++;groups[mi].indices.push(i);}
 const nonempty=groups.filter(g=>g.count>0),median=a=>{const b=a.slice().sort((x,y)=>x-y),i=b.length>>1;return b.length?(b.length%2?b[i]:(b[i-1]+b[i])/2):0};
 for(const g of groups)g.density=g.count/Math.max(.05,g.end-g.start);
 const densityBase=median(nonempty.map(g=>g.density)),densityMean=nonempty.reduce((v,g)=>v+g.density,0)/Math.max(1,nonempty.length);
 const gaps=[],leaps=[];for(let i=1;i<notes.length;i++){gaps.push(Math.max(.001,notes[i].at-notes[i-1].at));leaps.push(Math.abs(notes[i].midi-notes[i-1].midi));}
 const gapBase=median(gaps),leapBase=median(leaps);
 for(let i=1;i<notes.length;i++){
  const n=notes[i],prev=notes[i-1],gap=gaps[i-1],leap=leaps[i-1],rest=Math.max(0,n.at-prev.end),g=groups[n.measure];
  const quick=gapBase>0&&gap<=.25&&gap<gapBase*.70-EPS;
  const jump=leap>=Math.max(7,leapBase+5,leapBase*1.5)&&rest<=.15&&gap<=Math.max(.25,Math.min(.70,gapBase*1.3));
  if(quick||jump)g.special.push({i,score:(quick?Math.min(3,gapBase/gap):0)+(jump?Math.min(3,leap/Math.max(7,leapBase+5)):0)});
 }
 for(const g of nonempty){g.dense=nonempty.length>1&&g.count>=4&&g.density>densityBase*1.25+EPS&&g.density>densityMean*1.08+EPS;g.rank=(g.dense?2*Math.min(3,g.density/Math.max(.1,densityBase)):0)+g.special.reduce((v,n)=>v+n.score,0)/Math.max(1,Math.sqrt(g.count));}
 const candidates=nonempty.filter(g=>g.dense||g.special.length).sort((a,b)=>b.rank-a.rank||b.density-a.density||a.i-b.i);
 const number=Math.min(nonempty.length===1?1:Math.max(0,nonempty.length-1),nonempty.length>=8?3:2),selected=candidates.slice(0,number),gold=new Set();
 for(const g of selected){if(g.dense)g.indices.forEach(i=>gold.add(i));else g.special.sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,Math.max(1,Math.floor(g.count*.6))).forEach(n=>gold.add(n.i));}
 // Always leave a non-golden note so the special marking is meaningful.
 if(gold.size===notes.length&&notes.length)gold.delete(0);
 for(let i=0;i<notes.length;i++){const n=notes[i],g=groups[n.measure],before=i?gaps[i-1]:Infinity,after=i+1<notes.length?gaps[i]:Infinity;const density=clamp((g.density-2)/6,0,1),local=clamp((1/Math.min(before,after)-2)/6,0,1);n.gold=gold.has(i);n.weight=1+.18*density+.07*local+(n.gold?.25:0);n.nextSameAt=notes[i+1]?.midi===n.midi?notes[i+1].at:null;}
 return selected.filter(g=>g.indices.some(i=>gold.has(i))).map(({indices,special,rank,dense,...g})=>({...g,dense,reason:dense?'densidad':'ataques o saltos'}));
}
function jumpRelease(note,next){
 if(!next||note.staccato)return 0;
 const leap=Math.abs(next.midi-note.midi);
 if(leap<7)return 0;
 // Same rule on every device. A rest already providing the travel time
 // needs no extra shortening. A rapid leap retains at least 75% of the
 // written duration; the accompaniment/metric timeline is never changed.
 const desired=clamp(.065+(leap-7)*.010,.065,.185),existing=next.at-note.end;
 return Math.min(note.length*.25,.185,Math.max(0,desired-existing));
}
// A fast touch needs a physical release/travel margin. Use seconds,
 // not just notated figure value, so the same rule applies at every tempo.
 function holdFractions(length,long){
  if(long)return {minimum:.75,full:.75};
  if(length>=.4)return {minimum:.5,full:.75};
  const blend=clamp((length-.18)/.22,0,1);
  return {minimum:.35+.15*blend,full:.65+.10*blend};
 }
function repeatGeometry(n,px){
 const next=n.nextSameAt,displayEnd=Number.isFinite(n.displayEnd)?n.displayEnd:n.end;
 if(!Number.isFinite(next)||next<=n.at||!Number.isFinite(px)||px<=0)return {end:displayEnd,separator:null};
 // Trim only the painted tail, never the attack or evaluated duration.
 // Do not paint a repeated note shorter than the full-credit threshold.
 const margin=Math.max(0,(displayEnd-n.at)*(1-(n.fullRatio??.75)));
 const gap=Math.min(5,px*.04,margin*px,(next-n.at)*px*.28,(displayEnd-n.at)*px*.28);
 if(gap<=0||displayEnd<=next-gap/px+1e-8)return {end:displayEnd,separator:null};
 const end=Math.min(displayEnd,next-gap/px);
 return {end,separator:{from:end,to:next}};
}
// Use the shared conservative piano playback planner. This affects the
// existing accompaniment envelopes only; chart and judge stay intact.
function expressiveBacking(chart,events,enabled=true){
 if(!enabled)return events;
 const engine=root.PracticaAccompaniment||(typeof module==='object'&&module.exports?require('./piano-accompaniment.js'):null);
 if(!engine)return events;
 if(!chart.ensemble)return engine.harmonicPlan(events,{clock:chart.clock,endBeat:chart.endBeat,explicitPedal:chart.explicitPedal,pedals:chart.playbackPedals||[],writtenHarmony:chart.writtenHarmony,backing:true}).events;
 const groups=new Map(),out=[];
 for(const e of events){const n=e.note;if(n.percussion){out.push(e);continue;}const id=(n.expressionGroup||n.voiceKey?.split(':')[0]||n.timbre||'piano')+':'+(n.timbre||'piano');let g=groups.get(id);if(!g){g=[];groups.set(id,g);}g.push(e);}
 for(const group of groups.values()){
  const n=group[0].note,piano=engine.pianoTimbre(n.timbre||'piano'),pedals=n.expressionPedals||[];
  out.push(...engine.harmonicPlan(group,{clock:chart.clock,endBeat:chart.endBeat,autoPedal:piano,explicitPedal:pedals.length>0||group.some(e=>Number.isFinite(e.note.playback?.sustainUntil)),pedals,writtenHarmony:piano?chart.writtenHarmonies?.[n.expressionGroup||n.voiceKey?.split(':')[0]]||chart.writtenHarmony:null,backing:false}).events);
 }
 return out.sort((a,b)=>a.on-b.on||a.note.midi-b.note.midi);
}

// The original SMF event stream drives accompaniment on persistent MIDI
// channels. Pair original note-ons/offs, and remove only the attacks assigned
// to the player. All other messages, even while a note is held, retain order.
// An editable Arcade overlay owns complete attacks from the immutable SMF.
// Source-note edits are an overlay on the original SMF, not a notation
// conversion. IDs refer to the original paired channel events, which remain
// independently recoverable from the unchanged file in the source store.
function nativeNoteEditsShape(value){
 if(!value||value.version!==1||!Array.isArray(value.notes)||value.notes.length>50000)throw Error('Edición de notas MIDI no válida.');
 const seen=new Set(),notes=value.notes.map(n=>{
  if(!n||typeof n.id!=='string'||!/^\d+:\d+$/.test(n.id)||seen.has(n.id)||!Number.isInteger(n.midi)||n.midi<0||n.midi>127||!Number.isSafeInteger(n.start)||!Number.isSafeInteger(n.end)||n.start<0||n.end<=n.start)throw Error('Nota MIDI editada no válida.');
  seen.add(n.id);return {id:n.id,midi:n.midi,start:n.start,end:n.end};
 }).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 return {version:1,notes};
}
function nativeNoteRevision(value){if(!value?.notes?.length)return '';const s=JSON.stringify(nativeNoteEditsShape(value));let a=2166136261,b=2246822519;for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619)>>>0;b=Math.imul(b^s.charCodeAt(i),3266489917)>>>0;}return a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0');}
// Only complete, documented GM1/GS initial resets are supported. The
// dedicated MIDI channels are already initialized by the synth before the
// first event. A mid-song reset or arbitrary manufacturer data must not be
// silently discarded. Original message bytes remain in the stored SMF.
function nativeMidiCompatible(smf){
 if(!smf||![0,1].includes(smf.format)||!Number.isInteger(smf.division)||smf.division<1||!Array.isArray(smf.events))return false;
 if(!smf.sysex)return true;
 const messages=smf.sysexMessages,first=smf.events[0];if(!Array.isArray(messages)||messages.length!==smf.sysex||!first)return false;
 const before=(a,b)=>a[0]<b[0]||a[0]===b[0]&&(a[1]<b[1]||a[1]===b[1]&&a[2]<b[2]);
 return messages.every(r=>{const a=r[4];if(r[3]!==240||!before(r,first)||!Array.isArray(a))return false;
  const gm=a.length===5&&a[0]===0x7e&&a[1]===0x7f&&a[2]===0x09&&a[3]===0x01&&a[4]===0xf7;
  // Roland payload includes the final F7 as its tenth byte.
  const completeGs=a.length===10&&a[0]===0x41&&a[1]>=0x10&&a[1]<=0x1f&&a[2]===0x42&&a[3]===0x12&&a[4]===0x40&&a[5]===0&&a[6]===0x7f&&a[7]===0&&a[8]===0x41&&a[9]===0xf7;
  return gm||completeGs;
 });
}
function applyNativeNoteEdits(piece,value){
 const config=nativeNoteEditsShape(value),smf=piece.midiNative;if(!piece.arcadeMidiNative||!nativeMidiCompatible(smf)||piece.arcadeMidiEdits)throw Error('Se necesita el MIDI original sin modificar.');
 if(!config.notes.length)return piece;
 const div=smf.division,edits=new Map(config.notes.map(n=>[n.id,n])),pairs=new Map(),origins=new Map();
 const pitched=piece.tracks.filter(t=>!t.compositeTrack&&!t.pianoHand&&!t.reduction&&!t.playbackOnly&&!t.percussion);
 for(const t of pitched)for(const n of t.notes||[])if(n.midiEventId)origins.set(n.midiEventId,n);
 for(const r of smf.events){const id=r[6],ty=r[3]&240;if(!id||!edits.has(id))continue;const on=ty===144&&r[5]>0,off=ty===128||ty===144&&r[5]===0;if(!on&&!off)throw Error('Vínculo de nota MIDI no válido.');const q=pairs.get(id)||{};const k=on?'on':'off';if(q[k])throw Error('La nota MIDI tiene un vínculo ambiguo.');q[k]=r;pairs.set(id,q);}
 const ends=new Map((smf.meta||[]).filter(r=>r[3]===47).map(r=>[r[1],r[0]]));const changed=new Set();for(const n of config.notes){const q=pairs.get(n.id),o=origins.get(n.id);if(!q?.on||!q?.off||!o||q.on[3]%16===9||q.on[4]!==q.off[4]||q.on[3]%16!==q.off[3]%16||q.on[1]!==q.off[1]||n.end>(ends.get(q.on?.[1])??smf.endTick))throw Error('Esta nota no se puede editar sin alterar otros datos MIDI.');if(q.on[0]!==n.start||q.off[0]!==n.end||q.on[4]!==n.midi)changed.add(n.id);}
 if(!changed.size)return piece;
 const pressure=new Map();for(const r of smf.events)if((r[3]&240)===160){const k=(r[3]&15)*128+r[4],a=pressure.get(k)||[];a.push(r[0]);pressure.set(k,a);}
 const hasPressure=(ch,pitch,start,end)=>{const a=pressure.get(ch*128+pitch);if(!a)return false;let lo=0,hi=a.length;while(lo<hi){const m=(lo+hi)>>1;if(a[m]<start)lo=m+1;else hi=m;}return a[lo]<=end;};
 for(const id of changed){const q=pairs.get(id),n=edits.get(id),ch=q.on[3]&15;if(hasPressure(ch,q.on[4],q.on[0],q.off[0])||hasPressure(ch,n.midi,n.start,n.end))throw Error('Esta nota contiene presión polifónica específica: no se modifica para conservar sus datos expresivos.');}
 const effective={version:1,notes:config.notes.filter(n=>changed.has(n.id))};
 const events=smf.events.map(r=>{if(!changed.has(r[6]))return r;const n=edits.get(r[6]),q=pairs.get(r[6]);return [r===q.on?n.start:n.end,r[1],r[2],r[3],n.midi,r[5],r[6]];}).sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]);
 // An edited attack may not cross another attack of the same pitch/channel
 // in a way which would change ownership of a different note-off. Other
 // pitches and originally polyphonic passages are unrestricted.
 const affected=new Set(),key=r=>(r[3]&15)*128+r[4];for(const id of changed){const q=pairs.get(id);affected.add(key(q.on));affected.add((q.on[3]&15)*128+edits.get(id).midi);}
 const scan=rows=>{const held=new Map(),bad=new Set(),overlaps=new Set();for(const r of rows){const ty=r[3]&240,k=key(r);if(!affected.has(k)||(ty!==128&&ty!==144))continue;const q=held.get(k)||[];if(ty===144&&r[5]>0){for(const x of q)if(x[6]&&r[6]&&(changed.has(x[6])||changed.has(r[6]))){if(overlaps.size>=100000)throw Error('Demasiadas notas simultáneas del mismo canal para editar con seguridad.');overlaps.add([x[6],r[6]].sort().join('|'));}q.push(r);held.set(k,q);}else{const on=q.shift();if(!on||on[6]!==r[6]){if(on?.[6])bad.add(on[6]);if(r[6])bad.add(r[6]);}}}for(const q of held.values())for(const r of q)if(r[6])bad.add(r[6]);return {bad,overlaps};};
 if(!nativeMidiCompatible({...smf,events}))throw Error('La nota no puede desplazarse antes de la inicialización MIDI.');
 const before=scan(smf.events),after=scan(events);
 if([...after.bad].some(id=>changed.has(id)||!before.bad.has(id))||[...after.overlaps].some(k=>!before.overlaps.has(k)&&k.split('|').some(id=>changed.has(id))))throw Error('El cambio superpone ataques iguales del mismo canal. Acorta o desplaza la nota para conservar los finales de todas las notas.');
 // Keep attack/release velocity and all non-note messages. Derived playback
 // properties for moved attacks follow the unchanged controller timeline.
 const controls=Array.from({length:16},()=>[]),states=Array.from({length:16},()=>({program:0,volume:127,expression:127,pedal:false})),at=new Map(),release=new Map();
 for(const r of events){const [tick,,,status,a,b,id]=r,ch=status&15,ty=status&240,st=states[ch];if(ty===192)st.program=a;else if(ty===176){if(a===7)st.volume=b;else if(a===11)st.expression=b;else if(a===64){st.pedal=b>=64;controls[ch].push([tick,st.pedal]);}else if(a===121){st.expression=127;st.pedal=false;controls[ch].push([tick,false]);}}else if(changed.has(id)){if(ty===144&&b>0)at.set(id,{program:st.program,songGain:st.volume*st.expression/16129});else if(ty===128||ty===144&&b===0)release.set(id,{ch,tick,pedal:st.pedal});}}
 const updated=new Map();for(const id of changed){const o=origins.get(id),n=edits.get(id),q=pairs.get(id),attack=at.get(id),off=release.get(id),pb={...o.playback};if(n.start!==q.on[0]){pb.program=attack.program;if(pb.songGain!==undefined||attack.songGain!==1)pb.songGain=attack.songGain;}
  if(n.end!==q.off[0]){delete pb.sustainUntil;if(off?.pedal){const stop=controls[off.ch].find(e=>e[0]>off.tick&&!e[1]);if(stop)pb.sustainUntil=stop[0]/div;}}
  updated.set(id,{...o,midi:n.midi,beat:n.start/div,duration:(n.end-n.start)/div,playback:pb});}
 const tracks=piece.tracks.map(t=>t.notes.some(n=>updated.has(n.midiEventId))?{...t,notes:t.notes.map(n=>updated.get(n.midiEventId)||n).sort((a,b)=>a.beat-b.beat||a.midi-b.midi||a.duration-b.duration)}:t);
 return {...piece,tracks,midiNative:{...smf,events,revision:nativeNoteRevision(effective)},arcadeMidiEdits:effective};
}
function nativeCustomShape(value){
 if(!value||value.version!==1||!Array.isArray(value.notes)||!value.notes.length||value.notes.length>30000)throw Error('Melodía MIDI personalizada no válida.');
 const used=new Set();let end=0;
 const notes=value.notes.map(n=>{
  if(!n||!Number.isInteger(n.midi)||n.midi<0||n.midi>127||!Number.isFinite(n.beat)||n.beat<0||n.beat<end-EPS||!Number.isFinite(n.duration)||n.duration<=EPS||n.beat+n.duration>100000||!Array.isArray(n.links)||!n.links.length||n.links.length>50000)throw Error('Barra MIDI personalizada no válida.');
  end=n.beat+n.duration;const links=n.links.map(id=>{if(typeof id!=='string'||!/^\d+:\d+$/.test(id)||used.has(id))throw Error('Vínculo MIDI duplicado o no válido.');used.add(id);return id;});
  if(used.size>50000)throw Error('Demasiados vínculos MIDI.');
  return {beat:n.beat,duration:n.duration,midi:n.midi,links};
 });
 return {version:1,notes};
}
function nativeCustomTargets(piece,value){
 const config=nativeCustomShape(value),byId=new Map(),end=piece.midiNative?.endTick/piece.midiNative?.division;
 for(const t of piece.tracks||[])if(!t.compositeTrack&&!t.pianoHand&&!t.reduction&&!t.playbackOnly&&!t.percussion)for(const n of t.notes||[])if(n.midiEventId)byId.set(n.midiEventId,{n,t});
 return config.notes.map(n=>{
  if(!Number.isFinite(end)||n.beat+n.duration>end+EPS)throw Error('La melodía MIDI sale de la duración original.');
  const linked=n.links.map(id=>{const row=byId.get(id);if(!row||row.n.beat<n.beat-EPS||row.n.beat>=n.beat+n.duration-EPS)throw Error('No se encuentra el ataque MIDI original de una barra.');return row;});
  if(linked.some(x=>x.t!==linked[0].t))throw Error('Cada barra debe proceder de una pista MIDI.');
  if(new Set(linked.map(x=>Math.round(x.n.beat*1e7))).size!==linked.length)throw Error('Una barra no puede reservar dos notas del mismo ataque.');
  return {midi:n.midi,beat:n.beat,duration:n.duration,linkedSources:linked.map(({n,t})=>({...n,timbre:t.soundInstrument||'piano'})).sort((a,b)=>a.beat-b.beat||a.midi-b.midi)};
 });
}
// Preserve manually crafted bars and their original attack IDs while
// synchronizing direct edits of the underlying source. One-to-one derived
// bars follow the original rhythm and pitch, retaining any octave offset.
function syncNativeCustomNotes(previous,next,value){
 const config=nativeCustomShape(value),index=p=>new Map((p.tracks||[]).filter(t=>!t.compositeTrack&&!t.pianoHand&&!t.reduction&&!t.playbackOnly&&!t.percussion).flatMap(t=>(t.notes||[]).filter(n=>n.midiEventId).map(n=>[n.midiEventId,n]))),before=index(previous),after=index(next),division=next.midiNative.division,limit=next.midiNative.endTick/division;
 const rows=config.notes.map(bar=>{
  const old=bar.links.map(id=>before.get(id)),now=bar.links.map(id=>after.get(id));if(old.some(n=>!n)||now.some(n=>!n))throw Error('No se encuentra el origen de una barra Arcade.');
  if(old.every((n,i)=>n.midi===now[i].midi&&Math.abs(n.beat-now[i].beat)<EPS&&Math.abs(n.duration-now[i].duration)<EPS))return bar;
  let beat=bar.beat,duration=bar.duration,midi=bar.midi;
  const deltas=now.map((n,i)=>n.beat-old[i].beat),uniform=deltas.every(d=>Math.abs(d-deltas[0])<EPS);
  if(uniform)beat+=deltas[0];
  if(old.length===1){const a=old[0],b=now[0],offset=bar.midi-a.midi;if(offset%12===0){midi=b.midi+offset;while(midi<0)midi+=12;while(midi>127)midi-=12;}
   if(Math.abs(bar.beat-a.beat)<EPS&&Math.abs(bar.duration-a.duration)<EPS)duration=b.duration;
  }
  // Simplified groups retain their manually chosen shape whenever possible.
  const first=Math.min(...now.map(n=>n.beat)),last=Math.max(...now.map(n=>n.beat)),stop=Math.max(beat+duration,last+1/division);beat=Math.min(beat,first);duration=stop-beat;
  if(beat<0||stop>limit+EPS)throw Error('La melodía Arcade personalizada sale de los límites del MIDI.');
  return {...bar,midi,beat,duration};
 }).sort((a,b)=>a.beat-b.beat||a.midi-b.midi);
 const synced=nativeCustomShape({version:1,notes:rows});nativeCustomTargets(next,synced);return synced;
}
function nativeMidiPlan(piece,targets,clock,all=false){
 if(!piece.arcadeMidiNative)return null;
 const smf=piece.midiNative;
 if(!nativeMidiCompatible(smf))throw Error('MIDI original no compatible.');
 const ids=n=>Array.isArray(n.linkedSources)&&n.linkedSources.length?n.linkedSources.map(x=>x.midiEventId):[n.midiEventId];
 const excluded=new Set(all?[]:targets.flatMap(ids).filter(Boolean));
 if(!all&&(!excluded.size||targets.some(n=>ids(n).some(id=>!id))))throw Error('No se pudieron vincular todas las notas de Arcade con el MIDI original.');
 const banks=Array.from({length:16},(_,i)=>({msb:0,lsb:0,bank:i===9?128:0})),presets=new Map([['0:0',{bank:0,program:0}]]);
 const events=[];
 for(const row of smf.events){
  const [tick,,,status,a,b,id]=row,ty=status&240,ch=status&15,state=banks[ch];
  if(id&&excluded.has(id)&&(ty===128||ty===144))continue;
  if(ty===176&&(a===0||a===32)){if(a===0)state.msb=b;else state.lsb=b;}
  if(ty===192){state.bank=ch===9?128:state.msb*128+state.lsb;presets.set(state.bank+':'+a,{bank:state.bank,program:a});}
  const when=clock.secAt(tick/smf.division);if(!Number.isFinite(when)||when<0)throw Error('Tiempo MIDI no válido.');
  events.push([when,status,a,b]);
 }
 if(smf.events.some(r=>(r[3]&15)===9))presets.set('128:0',{bank:128,program:0});
 return {events,presets:[...presets.values()],excluded:excluded.size,endBeat:smf.endTick/smf.division,lyrics:(smf.lyrics||[]).map(r=>[clock.secAt(r[0]/smf.division),r[3]]),sourceId:smf.sourceId+(smf.revision?':'+smf.revision:''),...(smf.revision?{edited:true}:{})};
}
function challenge(piece,right,left,clock){
 const parts=melody(right,left);
 if(!parts.targets.length)throw Error('Esta partitura no contiene una melodía utilizable en Arcade.');
 if(parts.targets.length>30000||parts.backing.length>90000)throw Error('La partitura es demasiado extensa para Arcade.');
 const lead=countIn(clock);
 const last=[parts.targets,parts.backing].reduce((end,rows)=>rows.reduce((e,n)=>Math.max(e,n.beat+n.duration),end),0),nativeMidi=nativeMidiPlan(piece,parts.targets,clock);
 const linked=parts.targets.some(n=>Array.isArray(n.linkedSources));const sourceEnd=linked?parts.targets.reduce((z,n)=>Math.max(z,...(n.linkedSources||[]).map(x=>Math.max(x.beat+x.duration,x.playback?.sustainUntil||0))),0):0;
 const written=piece.notation?.measureStarts?.at(-1);const endBeat=Math.max(last,nativeMidi?.endBeat||0,Number.isFinite(written)?written:0,sourceEnd,linked&&Number.isFinite(piece.notation?.end)?piece.notation.end:0),duration=clock.secAt(endBeat);
 if(!Number.isFinite(duration)||duration<=0)throw Error('No se puede calcular la duración de esta partitura.');
 function createNotes(targets){return targets.map((n,i)=>{const at=clock.secAt(n.beat),end=clock.secAt(n.beat+n.duration),length=end-at;
  const long=n.duration>=2-EPS||i===targets.length-1,minimum=long?length*.75:length*.5;
  return {i,midi:n.midi,at,end,length,long,minimum,staccato:!n.linkedSources&&!!(n.expr?.staccato&&!n.expr?.tied),window:clamp(length*.33,.085,.18),...(n.linkedSources?{linkedSources:n.linkedSources}:{})};});}
 function prepareNotes(notes,targets){
  const gold=arcadeDifficulty(notes,targets.map(n=>n.beat),clock,endBeat);
  for(let i=0;i<notes.length;i++){const n=notes[i];n.jumpAllowance=jumpRelease(n,notes[i+1]);n.targetDuration=Math.max(.001,n.length-n.jumpAllowance);n.displayEnd=n.at+n.targetDuration;const fractions=holdFractions(n.length,n.long);n.minimum=n.targetDuration*fractions.minimum;n.fullRatio=fractions.full;}
  return gold;
 }
 const previousNotes=createNotes(parts.targets),legacyNotes=previousNotes.map(n=>({...n}));
 legacyArcadeDifficulty(legacyNotes,parts.targets.map(n=>n.beat),clock,endBeat);
 const oldScoring=legacyNotes.map(n=>[n.measure,Math.round(n.weight*1000000),n.gold]),oldLead=countIn(clock,true);
 const previousGoldMeasures=prepareNotes(previousNotes,parts.targets);
 const scoreRows=notes=>notes.map(n=>[n.measure,Math.round(n.weight*1000000),n.gold,Math.round(n.targetDuration*1000000)]);
 const historicalScoring=scoreRows(previousNotes),legacyScoring=legacyNotes.map((n,i)=>[n.measure,Math.round(n.weight*1000000),n.gold,Math.round(previousNotes[i].targetDuration*1000000)]);
 const mono=monophonicTargets(parts.targets),notes=mono.continuations.length||mono.targets.some((n,i)=>n!==parts.targets[i])?createNotes(mono.targets):previousNotes;
 const goldMeasures=notes===previousNotes?previousGoldMeasures:prepareNotes(notes,mono.targets),scoring=scoreRows(notes);
 for(let i=0;i<notes.length;i++)if(mono.targets[i]!==parts.targets[i])notes[i].handoffAt=notes[i].end;
 const previousCode=codeFor(piece,parts.targets,parts.backing,oldLead,clock,PREVIOUS_RULES),previousProgressCode=codeFor(piece,parts.targets,parts.backing,oldLead,clock,PREVIOUS_PROGRESS_RULES,oldScoring);
 const previousHoldCode=codeFor(piece,parts.targets,parts.backing,lead,clock,PREVIOUS_HOLD_RULES,legacyScoring);
 const previousRecoveryCode=codeFor(piece,parts.targets,parts.backing,lead,clock,PREVIOUS_RECOVERY_RULES,legacyScoring);
 const previousNoPenaltyCode=codeFor(piece,parts.targets,parts.backing,lead,clock,PREVIOUS_NO_PENALTY_RULES,legacyScoring);
 const previousGoldCode=codeFor(piece,parts.targets,parts.backing,lead,clock,PREVIOUS_GOLD_RULES,historicalScoring);
 const previousTouchCode=codeFor(piece,parts.targets,parts.backing,lead,clock,PREVIOUS_TOUCH_RULES,historicalScoring),previousGraceCode=codeFor(piece,parts.targets,parts.backing,lead,clock,PREVIOUS_GRACE_RULES,historicalScoring),previousLockCode=codeFor(piece,parts.targets,parts.backing,lead,clock,PREVIOUS_LOCK_RULES,historicalScoring),previousMonoCode=codeFor(piece,parts.targets,parts.backing,lead,clock,PREVIOUS_MONO_RULES,historicalScoring);
 const explicitPedal=!!piece.tracks?.some(t=>t.playbackPedals?.length)||[right,left].some(rows=>rows?.some(n=>Number.isFinite(n.playback?.sustainUntil)));
 // Data-only damper metadata for playback; chart code, target notes, and
 // judging are unchanged. Identical staff markers are deduplicated.
 const playbackPedals=[],pedalKeys=new Set();
 for(const t of piece.tracks||[])if(!t.percussion&&(t.soundInstrument===undefined||t.soundInstrument==='piano'))for(const d of t.playbackPedals||[]){const k=[d.beat,d.value].join('|');if(!pedalKeys.has(k)){pedalKeys.add(k);playbackPedals.push(d);}}

 const chart={...(nativeMidi?{nativeMidi}:{}),...(piece.arcadeCompact?{arcadeCompact:piece.arcadeCompact}:{}),...(piece.arcadeCompactMaps?{arcadeCompactMaps:piece.arcadeCompactMaps}:{}),arcadeLockedParc:!!piece.arcadeParcSpec,...(piece.arcadeSource?{ensemble:true}:{}),...(piece.principalOnlySound?{principalOnlySound:true}:{}),explicitPedal,playbackPedals,code:codeFor(piece,parts.targets,parts.backing,lead,clock,RULES,scoring),previousCode,previousProgressCode,previousHoldCode,previousNoPenaltyCode,previousRecoveryCode,previousGoldCode,previousTouchCode,previousGraceCode,previousLockCode,previousMonoCode,sourceTargets:parts.targets,continuations:mono.continuations,goldMeasures,title:piece.title||'Partitura',notes,backing:parts.backing,lead,register:register(parts.targets),duration,endBeat,bpm:clock.bpm,clock};return linked?chart:ornamentChart(chart);
}
// Only presentation/playback continues during the ending; the scoring
// deadline and challenge identity stay exactly as before.
const ARCADE_TAIL_SECONDS=2.30;
function arcadeTailEnd(duration,queue=[],linked=[]){return Math.max(duration,...[queue,linked].map(rows=>rows.reduce((end,e)=>Number.isFinite(e.end)?Math.max(end,e.end):end,0)))+ARCADE_TAIL_SECONDS;}
function arcadeTailMidiEvents(plan,duration){
 // The imported MIDI is immutable. If a file ends with pedals depressed or
 // dangling notes, release them at its musical end, never all-sounds-off.
 const original=plan.events,held=Array.from({length:16},()=>new Map()),pedals=Array.from({length:16},()=>new Set());
 for(const row of original){const [,status,a,b]=row,ch=status&15,kind=status&240,h=held[ch],p=pedals[ch];
  if(kind===144&&b>0)h.set(a,(h.get(a)||0)+1);
  else if(kind===128||kind===144&&b===0){const count=h.get(a)||0;if(count<=1)h.delete(a);else h.set(a,count-1);}
  else if(kind===176){if([64,66,69].includes(a)){if(b>=64)p.add(a);else p.delete(a);}else if(a===121)p.clear();else if(a===120||a===123)h.clear();}
 }
 const end=Math.max(duration,original.at(-1)?.[0]||0),release=[];
 for(let ch=0;ch<16;ch++){for(const cc of pedals[ch])release.push([end,176+ch,cc,0]);if(held[ch].size)release.push([end,176+ch,123,0]);}
 return release.length&&original.length+release.length<=300000?[...original,...release]:original;
}
// Starts are ordered, ends need not be (overlapping sustained notes).
function visibleStart(notes){
 const ends=new Float64Array(notes.length);
 let end=-Infinity;
 for(let i=0;i<notes.length;i++)ends[i]=end=Math.max(end,notes[i].end);
 return cutoff=>{
  let lo=0,hi=ends.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(ends[mid]<cutoff)lo=mid+1;else hi=mid;}
  return lo;
 };
}
function judge(chart){
 const states=chart.notes.map(n=>({...n,status:'waiting',attack:null,quality:0,durationCredit:0})),by=new Map(),held=new Map(),extras=[];
 const weightTotal=states.reduce((sum,n)=>sum+(n.weight||1),0)||1;
 for(const n of states){if(!by.has(n.midi))by.set(n.midi,[]);by.get(n.midi).push(n);}
 let extra=0,attackTotal=0,durationTotal=0,correct=0,streak=0,best=0,missed=0,settled=0,front=0,extraCursor=0;
 function advanceStreak(){
  while(settled<states.length&&['good','miss'].includes(states[settled].status)){
   const n=states[settled++],attack=n.attack??n.at;
   while(extraCursor<extras.length&&extras[extraCursor]<=attack+EPS){streak=0;extraCursor++}
   if(n.status==='good'){streak++;best=Math.max(best,streak)}else streak=0;
  }
 }
 // Timely attacks and hold precision are separate. A valid late attack
 // has less time available before the same target end; don't charge twice.
 function available(n){const target=Math.max(.001,n.targetDuration??n.length);return Math.max(0,target-Math.max(0,n.attack-n.at));}
 function minimumHold(n){const target=Math.max(.001,n.targetDuration??n.length);return available(n)>EPS?Math.max(0,n.minimum/target*available(n)):Infinity;}
 // The release margin is for long, timely-attacked notes only. Preserve
 // the written 75% target; tolerate up to 40 ms (and no more than 10% of
 // the available duration) on actual release, not on late recovery.
 function releaseMargin(n){return n.long&&!n.recovered&&!n.staccato?Math.min(.04,.10*available(n)):0;}
 function validRelease(n,elapsed){return elapsed+1e-8>=minimumHold(n)-releaseMargin(n)||n.staccato;}
 function durationCredit(n,elapsed,onRelease=false){
  const target=Math.max(.001,n.targetDuration??n.length),remaining=available(n),full=n.fullRatio??.75;
  const ratio=remaining>EPS?clamp(Math.min(elapsed,remaining)/remaining,0,1):0;
  // A missed attack recovers only the original remaining proportion.
  // The release deadline is anchored to the written start, not the late
  // press: a player arriving halfway can earn at most half the hold points.
  const recoveryWindow=n.at+target*full-n.attack;
  const recovered=recoveryWindow>EPS?clamp(elapsed/recoveryWindow,0,1)*remaining/target:0;
  // Half a note still earns half of its hold points. From 50% to
  // the full-credit threshold, advance smoothly to full credit.
  const earned=n.staccato||onRelease&&n.long&&!n.recovered&&validRelease(n,elapsed)?1:n.recovered?recovered:ratio<=.5?ratio:clamp(.5+(ratio-.5)*(.5/(full-.5)),0,1);
  durationTotal+=(earned-n.durationCredit)*(n.weight||1);n.durationCredit=earned;
 }
 function finalize(n,good){if(n.status==='good'||n.status==='miss')return;if(good)correct++;else missed++;n.status=good?'good':'miss';advanceStreak();}
 function tick(t){
  for(const n of held.values())if(n.status==='held'||n.status==='good'||n.recovered&&n.status==='miss'){
   // Score the attack immediately; add sustained points as the real hold elapses.
   // Reserve 45 ms for pending release events so visual progress remains honest.
   durationCredit(n,Math.max(0,t-n.attack-.045));if(n.status==='held'&&(n.staccato||t-n.attack+1e-8>=minimumHold(n)+.045))finalize(n,true);
  }
  while(front<states.length){const n=states[front];if(t<=n.at+n.window+.07+EPS)break;if(n.status==='waiting')finalize(n,false);front++}
 }
 function on(m,t,tag){
  if(held.has(tag))return null;
  tick(t);
  const a=by.get(m)||[];let lo=0,hi=a.length;while(lo<hi){const x=(lo+hi)>>1;if(a[x].at<t-.18-EPS)lo=x+1;else hi=x;}
  let n=null,err=Infinity;
  for(let j=lo;j<a.length&&a[j].at<=t+.18+EPS;j++){const v=a[j],d=Math.abs(v.at-t);if((v.status==='waiting'||v.status==='miss'&&v.attack===null)&&d<=v.window+EPS&&d<err){n=v;err=d}}
  if(!n){
   // AR6: a truly late attack may recover only the unelapsed sustain of
   // the latest matching note. Prefer a timely next attack above, never
   // award another attack, restore a streak, or re-use a recovered note.
   let l=0,h=a.length;while(l<h){const mid=(l+h)>>1;if(a[mid].at<=t)l=mid+1;else h=mid;}
   const v=a[l-1],target=v&&(v.targetDuration??v.length);
   if(v&&!v.staccato&&v.attack===null&&!v.recovered&&['waiting','miss'].includes(v.status)&&t>v.at+v.window+EPS&&t<v.at+target*(v.fullRatio??.75)-EPS){
    finalize(v,false);v.attack=t;v.recovered=true;held.set(tag,v);return v;
   }
   if(t>=0&&t<=chart.duration+.18){extra++;extras.push(t);}return null
  }
  // The event timestamp, not frame delivery time, is authoritative. A
  // physically timely touch queued behind a slow frame can recover an
  // unplayed note; a note actually played too briefly cannot be reused.
  if(n.status==='miss'&&n.attack===null){missed--;n.status='waiting';extras.sort((a,b)=>a-b);streak=best=settled=extraCursor=0;advanceStreak();}
  n.attack=t;n.quality=1-.4*clamp((err-.045)/Math.max(.001,n.window-.045),0,1);attackTotal+=n.quality*(n.weight||1);n.status='held';held.set(tag,n);
  if(n.staccato){durationCredit(n,n.targetDuration??n.length);finalize(n,true);}return n;
 }
 function off(tag,t){
  const n=held.get(tag);if(!n)return;held.delete(tag);const elapsed=Math.max(0,t-n.attack);
  if(n.recovered&&n.status==='miss'){durationCredit(n,elapsed);return;}
  if(n.status==='held'){durationCredit(n,elapsed,true);finalize(n,validRelease(n,elapsed));}
  else if(n.status==='good'&&!n.staccato){
   durationCredit(n,elapsed,true);if(validRelease(n,elapsed))return;
   // A delayed pointerup still carries its real timestamp. Do not retain
   // full-credit holds awarded by a rendering frame ahead of that release.
   n.status='miss';correct--;missed++;
   extras.sort((a,b)=>a-b);streak=best=settled=extraCursor=0;advanceStreak();
  }
 }
 function metrics(){
  const count=states.length,den=Math.max(1,count),attackPoints=Math.round(ATTACK_POINTS*clamp(attackTotal/weightTotal,0,1)),durationPoints=Math.round(DURATION_POINTS*clamp(durationTotal/weightTotal,0,1)),precisionPoints=attackPoints+durationPoints,streakPoints=Math.round(STREAK_POINTS*best/den),extraPoints=0;
  // Incorrect presses and misses earn nothing and interrupt the streak.
  // They never subtract accumulated precision or best-streak points.
  return {points:clamp(precisionPoints+streakPoints,0,MAX_POINTS),precisionPoints,attackPoints,durationPoints,streakPoints,extraPoints,correct,missed,extra,streak:extraCursor<extras.length?0:streak,best,count};
 }
 function finish(t){
  for(const tag of [...held.keys()])off(tag,t);for(const n of states)if(n.status==='waiting'||n.status==='held')finalize(n,false);
  // Re-evaluate the exact chronological streak from completed notes and
  // extra event timestamps, including delayed releases and repeat attacks.
  extras.sort((a,b)=>a-b);streak=best=settled=extraCursor=0;advanceStreak();
  const goldMeasures=chart.goldMeasures||[];
  const goldPerfect=goldMeasures.filter(g=>states.every(n=>n.measure!==g.i||!n.gold||n.status==='good')&&!extras.some(t=>t>=g.start&&t<g.end)).length;
  const recovered=states.filter(n=>n.recovered&&n.durationCredit>0);
  return {...metrics(),goldPerfect,goldCount:goldMeasures.length,...(recovered.length?{recoveredNotes:recovered.length,recoveredDurationPoints:Math.round(DURATION_POINTS*recovered.reduce((sum,n)=>sum+n.durationCredit*(n.weight||1),0)/weightTotal)}:{})};
 }
 return {states,firstVisible:visibleStart(states),on,off,tick,metrics,finish};
}
/* All effects are presentation only: time, scoring and hit regions are untouched.
   Use bounded particles and short local glows rather than large strobing flashes. */
const FX_LIMIT=220,FX_RINGS=18,FX_CELEBRATIONS=64;
const FX_PALETTES={miss:['#ff717e','#ffad8c'],combo:['#ffd674','#ffffff','#ffad49'],hit:['#a8fff1','#fff','#6df9de','#72c8ff','#b99cff'],foil:['#60eecf','#f4bd45','#d9a8ff','#60bef8','#ff92b0'],gold:['#ffe68a','#fff7c0','#ffc34b']};
function arcadeEffects(random=Math.random){
 const particles=[],rings=[],celebrations=[],awards=new Set();
 const spareParticles=[];
 let last=null,emission=0,streak=0,comboUntil=-Infinity,combo=0,goldActive=false,goldAt=-Infinity,recordSeen=false,quality=1;
 function burst(x,kind,count,force=1){
  const palette=FX_PALETTES[kind];
  const limit=Math.round(FX_LIMIT*(.55+.45*quality)),amount=Math.max(1,Math.round(count*quality));
  for(let i=0;i<amount&&particles.length<limit;i++){
   const life=(.38+random()*.62)*Math.sqrt(force),speed=(100+random()*260)*force,dot=random()<.70;
   const angle=(random()-.5)*Math.PI*.82;
   const particle=spareParticles.pop()||{};
   particle.x=x+(random()-.5)*.032;particle.y=-2-random()*9;
   particle.vx=Math.sin(angle)*speed;particle.vy=-Math.cos(angle)*speed;
   particle.life=particle.max=life;particle.size=dot?.85+random()*1.35:1.3+random()*2.2;
   particle.dot=dot;particle.color=palette[Math.floor(random()*palette.length)];
   particles.push(particle);
  }
 }
 function ring(x,kind,strength=1){if(rings.length>=FX_RINGS)rings.shift();rings.push({x,kind,age:0,life:kind==='combo'?.7:.45,strength})}
 function attack(x,correct,gold=false){const kind=correct?(gold?'combo':'hit'):'miss';burst(x,kind,correct?34:7,correct?1.15:.6);ring(x,kind,correct?1:.6)}
 function award(i,x,gold=false){if(awards.has(i))return false;awards.add(i);const kind=gold?'combo':'hit';burst(x,kind,42,1.4);ring(x,kind,1.45);return true;}
 function seed(states,comboCount=0,flags={}){for(const n of states||[])if(n.status==='good')awards.add(n.i);streak=comboCount;goldActive=!!flags.gold;recordSeen=!!flags.record;}
 // Opposed, upward-pointing launch cones, rather than floating horizontal
 // dots. Foil has angular velocity and flutter; golden sparks fall from above.
 function confetti(width,height,golden,count=golden?22:42){
  const palette=golden?FX_PALETTES.gold:FX_PALETTES.foil,amount=Math.max(1,Math.round(count*quality));
  if(celebrations.length+amount>FX_CELEBRATIONS)celebrations.splice(0,celebrations.length+amount-FX_CELEBRATIONS);
  for(let i=0;i<amount;i++){
   const left=i%2===0,life=golden?1.05+random()*.7:.94+random()*.74;
   const angle=.43+random()*.66,speed=Math.min(width*1.65,height*1.8)*( .58+random()*.52),sign=left?1:-1;
   celebrations.push({x:golden?.08+random()*.84:left?-.025:1.025,y:golden?-height-8+random()*12:-height*(.36+random()*.16),
    vx:golden?(random()-.5)*width*.20:sign*Math.cos(angle)*speed,
    vy:golden?height*(.13+random()*.25):-Math.sin(angle)*speed,
    gravity:golden?height*.32:Math.max(170,height*.74),drag:golden?.85:1.28,
    life,max:life,size:golden?1.8+random()*2.7:3.0+random()*3.8,color:palette[Math.floor(random()*palette.length)],golden,
    rotation:random()*Math.PI*2,spin:(random()-.5)*12,phase:random()*Math.PI*2,flutter:6+random()*8});
  }
 }
 function step(t,contacts=[],comboCount=0,width=400,height=600,flags={},fidelity=1){
  quality=clamp(Number(fidelity)||1,.5,1);
  // Expire against real elapsed time, not a frame count. On a render stall
  // cap physics integration, but never leave old particles hanging around.
  const elapsed=last===null?0:Math.max(0,t-last),dt=Math.min(.09,elapsed);last=t;
  let alive=0;const drag=Math.exp(-1.22*dt);
  for(const a of particles){
   a.life-=elapsed;
   if(a.life<=0){spareParticles.push(a);continue;}
   a.x+=a.vx*dt/Math.max(1,width);a.y+=a.vy*dt+.5*340*dt*dt;a.vy+=340*dt;a.vx*=drag;
   particles[alive++]=a;
  }
  particles.length=alive;
  for(let i=celebrations.length-1;i>=0;i--){const a=celebrations[i];a.life-=elapsed;if(a.life<=0||a.y>-height*.16){celebrations.splice(i,1);continue}
   a.phase+=a.flutter*dt;a.rotation+=a.spin*dt;
   a.x+=(a.vx+Math.sin(a.phase)*22)*dt/Math.max(1,width);a.y+=a.vy*dt+.5*a.gravity*dt*dt;a.vy+=a.gravity*dt;a.vx*=Math.exp(-a.drag*dt);}
  for(let i=rings.length-1;i>=0;i--){rings[i].age+=elapsed;if(rings[i].age>=rings[i].life)rings.splice(i,1);}
  // Fixed-frequency friction particles; no backlog after a delayed frame.
  if(contacts.length){emission=Math.min(12,emission+dt*155*quality);const n=Math.min(10,Math.floor(emission));emission-=n;for(let i=0;i<n;i++){const c=contacts[i%contacts.length];burst(c.x+(random()-.5)*c.width*.46,c.gold?'combo':'hit',1,.75)}}else emission=0;
  if(comboCount>streak&&Math.floor(comboCount/5)>Math.floor(streak/5)){
   combo=Math.floor(comboCount/5)*5;comboUntil=t+.96;
   for(const x of [.18,.5,.82]){burst(x,'combo',17,1.3);ring(x,'combo',1.8)}
   if(Math.floor(comboCount/10)>Math.floor(streak/10))confetti(width,height,false);
   if(Math.floor(comboCount/30)>Math.floor(streak/30))confetti(width,height,true);
  }
  streak=comboCount;
  if(flags.gold&&!goldActive)goldAt=t;
  goldActive=!!flags.gold;
  if(flags.record&&!recordSeen){recordSeen=true;confetti(width,height,true,14);}
  return {particles,rings,celebrations,combo:t<comboUntil?combo:0,gold:goldActive,goldGlow:goldActive?clamp(1-(t-goldAt)/.7,0,1):0,quality};
 }
 function reset(){particles.length=rings.length=celebrations.length=0;awards.clear();last=null;emission=0;streak=combo=0;comboUntil=goldAt=-Infinity;goldActive=recordSeen=false;quality=1;}
 return {attack,award,seed,step,reset,confetti,particles,rings,celebrations};
}
function roundedBar(ctx,x,y,w,h,r){r=Math.min(r,w/2,h/2);ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();}
function neonBar(ctx,x,y,w,h,status,near,gold=false){
 const colors=status==='miss'?['#a4356a','#ff9f91','#ff627c']:status==='good'?(gold?['#6a9c2c','#f6ffc6','#a8e55e']:['#1b9f82','#d6fff4','#4cf7be']):status==='held'?(gold?['#ca8d20','#fffbd0','#ffe070']:['#1e99b0','#e6fff7','#6cfaff']):gold?['#a96a16','#fff1a4','#f4bd45']:['#2264bc','#c0f7ff','#45baff'];
 const g=ctx.createLinearGradient(x,y,x+w,y);g.addColorStop(0,colors[0]);g.addColorStop(.16,colors[2]);g.addColorStop(.48,colors[1]);g.addColorStop(.68,colors[2]);g.addColorStop(1,colors[0]);
 ctx.save();roundedBar(ctx,x,y,w,h,Math.min(8,w*.17));
 if(near){ctx.lineJoin='round';ctx.lineWidth=status==='held'||status==='good'?12:6;ctx.strokeStyle=colors[2]+'26';ctx.stroke();ctx.lineWidth=4;ctx.strokeStyle=colors[2]+'69';ctx.stroke();}
 ctx.fillStyle=g;ctx.fill();ctx.lineWidth=1.2;ctx.strokeStyle=colors[1];ctx.stroke();
 // Bevel and narrow vertical highlight keep the bar visibly glass-like.
 if(h>5&&w>7){ctx.fillStyle='#ffffff4d';roundedBar(ctx,x+Math.min(4,w*.13),y+3,Math.max(1,w*.12),Math.max(1,h-6),3);ctx.fill();}
 ctx.restore();
}
// The visual pulse shares the exact count-in and score pulse clock used
// by Arcade. Build only eligible rest pulses once per selected chart.
// Spacing keeps the effect below 3 Hz even for very fast metrical units.
const WAIT_PULSE_GAP=.36,WAIT_PULSE_MAX=.29,WAIT_PULSE_MIN=.12;
function waitPulseTimes(chart){
 const {lead,clock,notes,endBeat,duration}=chart,pulses=[];
 function add(at,strong,until,barStart=null,barEnd=null){
  const length=Math.min(WAIT_PULSE_MAX,until-at);
  if(length<WAIT_PULSE_MIN-EPS||at-(pulses.at(-1)?.at??-Infinity)<WAIT_PULSE_GAP-EPS)return;
  pulses.push({at,length,strong,barStart,barEnd});
 }
 // Only complete count-in bars. A pickup's residual beats do not flash.
 const complete=Math.floor(lead.count/lead.meterCount)*lead.meterCount;
 for(let i=0;i<complete;i++)add(-lead.duration+i*lead.unit,i%lead.meterCount===0,-lead.duration+complete*lead.unit);
 if(typeof clock.pulseAt!=='function')return pulses;
 let b=clock.firstPulse??0,ni=0,heldUntil=-Infinity;
 for(let i=0;i<200000&&b<endBeat-EPS;i++){
  const p=clock.pulseAt(b);
  if(!Number.isFinite(p.next)||p.next<=b+EPS)break;
  // A full bar must start on its downbeat, contain all metric pulses
  // and end exactly on its written boundary. Reject pickups, truncated
  // endings and irregular lengths instead of flashing partial rests.
  if(p.index!==0||b<(clock.pickup||0)-EPS){b=p.next;continue;}
  const beats=[];let cursor=b,full=true;
  for(let j=0;j<p.count;j++){
   const tick=clock.pulseAt(cursor);
   if(tick.index!==j||tick.count!==p.count||Math.abs(tick.unit-p.unit)>EPS||Math.abs(tick.next-(cursor+p.unit))>EPS){full=false;break;}
   beats.push(cursor);cursor=tick.next;
  }
  if(full&&cursor<=endBeat+EPS){
   const from=clock.secAt(b),until=Math.min(clock.secAt(cursor),duration);
   while(ni<notes.length&&notes[ni].at<until-EPS){heldUntil=Math.max(heldUntil,notes[ni].end);ni++;}
   // Determine silence on the entire bar, not just at a particular pulse.
   // A previous held note or any attack within the bar excludes all flashes.
   if(heldUntil<=from+EPS)for(let j=0;j<beats.length;j++)add(clock.secAt(beats[j]),j===0,until,from,until);
   b=cursor;
  }else b=p.next;
 }
 return pulses;
}
function waitingPulse(pulses,t){
 let lo=0,hi=pulses.length;
 while(lo<hi){const m=(lo+hi)>>>1;if(pulses[m].at<=t)lo=m+1;else hi=m;}
 const pulse=pulses[lo-1];if(!pulse)return 0;
 const age=t-pulse.at;if(age<0||age>=pulse.length)return 0;
 const rise=Math.min(.065,pulse.length*.27),a=age<rise?age/rise:(pulse.length-age)/(pulse.length-rise);
 // Smoothstep envelope: zero at both ends, with no sudden transitions.
 return a*a*(3-2*a)*(pulse.strong?1:.73);
}
// Finale: sustain the same gentle light only when the last player
// note is at least a half note and follows a completely silent measure.
function waitingFinale(chart,pulses){
 const n=chart.notes.at(-1),clock=chart.clock;
 if(!n||typeof clock.beatAt!=='function'||clock.beatAt(n.end)-clock.beatAt(n.at)<2-EPS)return null;
 const prevEnd=chart.notes.slice(0,-1).reduce((max,p)=>Math.max(max,p.end),0);
 if(!pulses.some(p=>Number.isFinite(p.barStart)&&p.barStart>=prevEnd-EPS&&p.barEnd<=n.at+EPS))return null;
 return {at:n.at,end:n.end};
}
function finaleLight(finale,t){
 if(!finale||t<finale.at)return {alpha:0,dim:0};
 const ease=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
 const release=ease((t-finale.end)/.26),rise=ease((t-finale.at)/.065);
 return {alpha:.90*rise*(1-release),dim:release*.54};
}
function drawWaitPulse(ctx,w,h,pulses,t,sprite,economy,finale=null){
 const alpha=Math.max(waitingPulse(pulses,t),finaleLight(finale,t).alpha);if(!sprite||alpha<=0)return;
 ctx.save();ctx.globalCompositeOperation='destination-over';ctx.globalAlpha=alpha*(economy?.7:1);
 ctx.drawImage(sprite,0,0,w,h);ctx.restore();
}
function glowSprites(){
 const out={foil:{}};
 const make=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d')]};
 // Low-luminance blue ambient wash: one baked sprite, transparent
 // edges, no white or high contrast flash, no per-frame gradient.
 {const [c,gctx]=make(96,96);if(gctx){const g=gctx.createRadialGradient(48,48,0,48,48,48);
  for(const [stop,alpha] of [[0,.25],[.36,.18],[.73,.065],[1,0]])g.addColorStop(stop,'rgba(65,132,214,'+alpha+')');
  gctx.fillStyle=g;gctx.fillRect(0,0,96,96);
  // Two luminous edge bands in the same baked sprite: a soft heartbeat
  // rather than a full-screen white strobe, at no additional draw cost.
  const sides=gctx.createLinearGradient(0,0,96,0);
  for(const [x,alpha] of [[0,.43],[.025,.35],[.07,.20],[.16,.045],[.24,0],[.76,0],[.84,.045],[.93,.20],[.975,.35],[1,.43]])sides.addColorStop(x,'rgba(75,179,255,'+alpha+')');
  gctx.fillStyle=sides;gctx.fillRect(0,0,96,96);out.waitPulse=c;}}

 // Two small, pre-rendered wake textures. The horizontal soft falloff is
 // masked once by a vertical fade, not blurred or rebuilt on every frame.
 for(const [kind,color] of [['trail','75,184,255'],['trailGold','244,189,69'],['trailHeld','93,250,240'],['trailGood','76,247,190'],['trailMiss','255,100,132']]){
  const [c,gctx]=make(48,80);if(!gctx)continue;
  const beam=gctx.createLinearGradient(0,0,48,0);
  for(const [stop,alpha] of [[0,0],[.06,.22],[.17,.54],[.33,.75],[.5,.95],[.67,.75],[.83,.54],[.94,.22],[1,0]])beam.addColorStop(stop,'rgba('+color+','+alpha+')');
  gctx.fillStyle=beam;gctx.fillRect(0,0,48,80);
  const fade=gctx.createLinearGradient(0,0,0,80);
  for(const [stop,alpha] of [[0,0],[.08,.04],[.30,.26],[.55,.60],[.78,1],[.92,.88],[1,0]])fade.addColorStop(stop,'rgba(255,255,255,'+alpha+')');
  gctx.globalCompositeOperation='destination-in';gctx.fillStyle=fade;gctx.fillRect(0,0,48,80);out[kind]=c;
 }
 for(const [kind,color] of [['hit','79,249,230'],['miss','255,100,132'],['combo','255,203,89'],['core','102,245,219']]){
  const [c,gctx]=make(96,96);if(!gctx)continue;
  const g=gctx.createRadialGradient(48,48,0,48,48,48);
  g.addColorStop(0,'rgba(255,255,239,.99)');
  if(kind==='core'){g.addColorStop(.24,'rgba(255,250,184,.98)');g.addColorStop(.40,'rgba(255,234,120,.80)');g.addColorStop(.66,'rgba('+color+',.30)')}
  else{g.addColorStop(.12,'rgba('+color+',.82)');g.addColorStop(.42,'rgba('+color+',.26)')}
  g.addColorStop(1,'rgba('+color+',0)');gctx.fillStyle=g;gctx.fillRect(0,0,96,96);out[kind]=c;
 }
 for(const [kind,base] of [['starHit','#b8fff4'],['starGold','#ffe4a0']]){
  const [c,gctx]=make(96,96);if(!gctx)continue;
  gctx.drawImage(out[kind==='starGold'?'combo':'hit'],10,10,76,76);
  const blade=gctx.createRadialGradient(48,48,0,48,48,46);blade.addColorStop(0,'#ffffff');blade.addColorStop(.22,base);blade.addColorStop(1,base+'00');
  gctx.fillStyle=blade;gctx.beginPath();
  const rays=[[48,1],[52,42],[95,48],[52,54],[48,95],[44,54],[1,48],[44,42]];
  for(let i=0;i<rays.length;i++)gctx[i?'lineTo':'moveTo'](...rays[i]);gctx.closePath();gctx.fill();
  gctx.fillStyle='#fff';gctx.beginPath();gctx.arc(48,48,3.8,0,Math.PI*2);gctx.fill();out[kind]=c;
 }
 for(const color of [...FX_PALETTES.foil,...FX_PALETTES.gold]){
  const [c,gctx]=make(12,20);if(!gctx)continue;
  const gradient=gctx.createLinearGradient(0,1,12,19);gradient.addColorStop(0,color);gradient.addColorStop(.28,'#fff');gradient.addColorStop(.48,color);gradient.addColorStop(1,'#243154');
  gctx.fillStyle=gradient;gctx.fillRect(1,1,10,18);gctx.fillStyle='#ffffffa0';gctx.fillRect(1,1,10,2);out.foil[color]=c;
 }
 return out;
}
// The wake is exactly one bar wide. It follows the trailing edge through
// the entire note, even while the leading edge is resting at the rail.
// At its painted end the wake contracts into the strike line and burns out.
// Absolute score time gives the same short fade at 30 or 60 fps, with no
// retained particle objects, extra timers, or changes to the judge.
const FX_TRAIL_LIMIT=48,FX_TRAIL_ECONOMY=24,FX_BURN_TIME=.28;
function trailBounds(x,y,w,bottom,px,hit){
 const tail=clamp(px*.48,44,114),overlap=Math.min(Math.max(0,Math.min(hit,bottom)-y),clamp(w*.88,10,30));
 if(y>=hit||y+overlap<=0||overlap<=0)return null;
 return {x,y:y-tail,w,h:tail+overlap,alpha:1};
}
function arcadeTrail(n,visual,t,x,w,px,hit){
 const kind=n.status==='miss'?'trailMiss':n.gold?'trailGold':n.status==='held'?'trailHeld':n.status==='good'?'trailGood':'trail';
 const y=hit-(visual.end-t)*px,bottom=hit-(n.at-t)*px,age=t-visual.end;
 if(age<0){const b=trailBounds(x,y,w,bottom,px,hit);return b?{...b,kind}:null}
 if(age>=FX_BURN_TIME)return null;
 const p=clamp(age/FX_BURN_TIME,0,1),q=1-p,smooth=q*q*(3-2*q),tail=clamp(px*.48,44,114);
 const h=Math.max(2,tail*q);
 return {x,y:hit-h,w,h,alpha:smooth,kind,burn:p,seed:n.i??0,hit};
}
function drawArcadeTrails(ctx,trails,sprites,economy){
 if(!trails.length)return;
 ctx.save();ctx.globalCompositeOperation='destination-over';ctx.globalAlpha=1;
 // Bars are already painted. The wake and embers stay below every bar,
 // including the next note in the same lane. Repeated gaps are painted last.
 for(let i=0,limit=Math.min(trails.length,economy?FX_TRAIL_ECONOMY:FX_TRAIL_LIMIT);i<limit;i++){
  const b=trails[i],sprite=sprites[b.kind];
  if(sprite){ctx.globalAlpha=(economy?.63:.94)*b.alpha;ctx.drawImage(sprite,b.x,b.y,b.w,b.h);}
  if(b.burn!==undefined){
   const p=b.burn,count=economy?4:8,spread=Math.min(16,b.w*.30);
   ctx.fillStyle=b.kind==='trailGold'?'#ffde84':b.kind==='trailMiss'?'#ff9baf':b.kind==='trailGood'?'#a1ffe0':'#bdefff';
   // Analytic embers: a small rising fan close to the key edge, varied by
   // note index but stable across frames. No allocations or new randomness.
   ctx.globalAlpha=Math.min(1,p*8)*(1-p)**1.6*(economy?.67:.92);
   ctx.beginPath();
   for(let j=0;j<count;j++){
    const u=((j*7+b.seed*3)%17)/16,v=((j*11+b.seed*5)%19)/18;
    const cx=b.x+b.w*(.14+.72*u)+(u-.5)*spread*p;
    const cy=b.hit-2-p*(7+24*v),r=(.75+1.15*v)*(1-.72*p);
    ctx.moveTo(cx+r,cy);ctx.arc(cx,cy,r,0,Math.PI*2);
   }
   ctx.fill();
  }
 }
 ctx.restore();
}
// Shared foil rendering: Arcade uses destination-over, while the completed
// practice score has a transparent temporary overlay on top of its final view.
function drawCelebrationParticles(ctx,w,h,hit,celebrations,sprites){
 ctx.save();
 for(const p of celebrations){
  const x=p.x*w,y=hit-4+p.y,fade=Math.min(1,p.life/.22,Math.max(0,-p.y-h*.16)/Math.max(24,h*.065)),alpha=fade*(p.golden?.70:.86);
  if(y<-20||y>hit-20||x<-20||x>w+20||alpha<=0)continue;
  ctx.globalAlpha=alpha;
  if(p.golden){
   const sprite=sprites.starGold,sz=p.size*(3.3+Math.sin(p.phase)*.24);
   if(sprite)ctx.drawImage(sprite,x-sz,y-sz,sz*2,sz*2);
  }else{
   const foil=sprites.foil[p.color],face=.20+.80*Math.abs(Math.cos(p.phase)),sz=p.size;
   ctx.save();ctx.translate(x,y);ctx.rotate(p.rotation);ctx.scale(face,1);
   if(foil)ctx.drawImage(foil,-sz*.62,-sz,sz*1.24,sz*2);else{ctx.fillStyle=p.color;ctx.fillRect(-sz*.62,-sz,sz*1.24,sz*2)}
   ctx.restore();
  }
 }
 ctx.restore();
}
function celebrate(container,holdMs=2400){
 const reduced=()=>root.PracticaAppearance?.reduceMotion?.()??root.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
 if(!container||container.hidden||document.hidden||reduced())return ()=>{};
 const canvas=document.createElement('canvas');
 canvas.className='practice-finish-confetti';canvas.setAttribute('aria-hidden','true');
 Object.assign(canvas.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none',zIndex:'20'});
 const ctx=canvas.getContext('2d');if(!ctx)return ()=>{};
 const fx=arcadeEffects(),sprites=glowSprites();
 let raf=0,stopped=false,began=null;
 const stop=()=>{if(stopped)return;stopped=true;if(raf)cancelAnimationFrame(raf);raf=0;canvas.remove();document.removeEventListener('visibilitychange',onVisibility);root.removeEventListener('pagehide',stop)};
 const onVisibility=()=>{if(document.hidden)stop()};
 function frame(at){
  if(stopped)return;
  if(!container.isConnected||container.hidden||document.hidden||reduced()){stop();return;}
  const w=container.clientWidth,h=container.clientHeight;
  if(w<1||h<1){stop();return;}
  const dpr=Math.max(1,Math.min(2,root.devicePixelRatio||1)),pw=Math.round(w*dpr),ph=Math.round(h*dpr);
  if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph}
  if(began===null){began=at;fx.confetti(w,h,false);}
  const elapsed=(at-began)/1000,particles=fx.step(elapsed,[],0,w,h).celebrations;
  if(elapsed*1000>=holdMs||!particles.length){stop();return;}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  drawCelebrationParticles(ctx,w,h,h,particles,sprites);
  raf=requestAnimationFrame(frame);
 }
 container.append(canvas);document.addEventListener('visibilitychange',onVisibility);root.addEventListener('pagehide',stop);
 raf=requestAnimationFrame(frame);return stop;
}
function drawArcadeGlow(ctx,w,h,hit,contacts,fx,sprites,lane={left:0,width:w}){
 ctx.save();
 // The celebrations are drawn behind the bars: a burst never obscures an
 // upcoming attack. One composite pass, small reused textures, no blur filter.
 ctx.globalCompositeOperation='destination-over';
 drawCelebrationParticles(ctx,w,h,hit,fx.celebrations,sprites);
 if(fx.gold&&sprites.combo){
  // Low-opacity edge wash only. The golden bars keep their original colour,
  // position and contrast; no full-screen flash.
  const size=Math.min(w*.38,190),alpha=.09+fx.goldGlow*.12;ctx.globalAlpha=alpha;
  ctx.drawImage(sprites.combo,-size,0,size*2,size*2);
  ctx.drawImage(sprites.combo,w-size,0,size*2,size*2);
 }
 ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
 const rail=ctx.createLinearGradient(0,hit-14,0,hit+2);rail.addColorStop(0,'rgba(25,132,205,0)');rail.addColorStop(.75,'rgba(68,177,255,.18)');rail.addColorStop(1,'rgba(154,236,255,.62)');ctx.fillStyle=rail;ctx.fillRect(lane.left,hit-14,lane.width,16);
 for(const c of contacts){const x=c.x*w,r=clamp(c.width*w*.73,22,50),y=hit-2,kind=c.gold?'combo':'hit';
  if(sprites[kind]){ctx.globalAlpha=.76;ctx.drawImage(sprites[kind],x-r,y-r,r*2,r*2);ctx.globalAlpha=1;}
  if(sprites.core){const core=clamp(c.width*w*.24,11,19);ctx.globalAlpha=.85;ctx.drawImage(sprites.core,x-core,y-core*1.30,core*2,core*2);ctx.globalAlpha=1;}
  // Smooth friction line along the held bar's width.
  ctx.strokeStyle=c.gold?'#fff0ac':'#e7ffff';ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(x-c.width*w*.42,hit-1);ctx.lineTo(x+c.width*w*.42,hit-1);ctx.stroke();
 }
 for(const r of fx.rings){const p=r.age/r.life,alpha=(1-p)**1.55,x=r.x*w,y=hit-1,rad=(8+p*72)*r.strength;
  ctx.globalAlpha=alpha*.85;ctx.strokeStyle=r.kind==='combo'?'#ffcf70':r.kind==='miss'?'#ff7084':'#81ffe5';ctx.lineWidth=2.5*(1-p)+.5;ctx.beginPath();ctx.ellipse(x,y,rad,Math.max(1,rad*.48),0,Math.PI,Math.PI*2);ctx.stroke();
  // A second fine delayed ring preserves the effect Javi likes; both are
  // short local arcs, never a screen-wide flash.
  if(r.kind!=='miss'&&p>.12){const radius=rad*.67;ctx.globalAlpha=alpha*.45;ctx.lineWidth=.9;ctx.beginPath();ctx.ellipse(x,y,radius,Math.max(1,radius*.48),0,Math.PI,Math.PI*2);ctx.stroke();}
  if(p<.44&&sprites[r.kind]){const size=Math.min(54,rad*.7);ctx.globalAlpha=alpha*.58;ctx.drawImage(sprites[r.kind],x-size,y-size,size*2,size*2);}
  if(r.kind!=='miss'&&p<.30){const star=sprites[r.kind==='combo'?'starGold':'starHit'],size=(17+14*(1-p))*Math.min(1.25,r.strength);if(star){ctx.globalAlpha=alpha*.86;ctx.drawImage(star,x-size,y-size*1.23,size*2,size*2);}}
 }
 // Batch finite-width tapered streaks and dots by palette and opacity.
 const bands=new Map();let i=0;
 for(const p of fx.particles){if(fx.quality<.8&&i++%2)continue;const alpha=Math.max(0,p.life/p.max),x=p.x*w,y=hit-4+p.y;if(y>h||x<-20||x>w+20)continue;const bin=Math.max(1,Math.ceil(alpha*4)),key=p.color+'|'+bin;if(!bands.has(key))bands.set(key,{color:p.color,alpha:bin/4,rows:[]});bands.get(key).rows.push({p,x,y});}
 for(const b of bands.values()){
  ctx.globalAlpha=b.alpha*.86;ctx.strokeStyle=b.color;ctx.lineCap='round';ctx.lineWidth=1.6;
  ctx.beginPath();for(const {p,x,y} of b.rows)if(!p.dot){ctx.moveTo(x,y);ctx.lineTo(x-p.vx*.028,y-p.vy*.028);}ctx.stroke();
  ctx.fillStyle=b.color;ctx.beginPath();for(const {p,x,y} of b.rows){const r=Math.max(.6,p.size*.56);ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,Math.PI*2);}ctx.fill();
 }
 ctx.restore();ctx.fillStyle='#f2feff';ctx.fillRect(lane.left,hit,lane.width,2);
}

// Presentation only: rating tiers never participate in AR5 scoring or records.
function performanceRating(points){
 const p=clamp(Number(points)||0,0,MAX_POINTS);
 if(p===MAX_POINTS)return {label:'¡Interpretación perfecta!',tone:'gold',message:'Has conseguido todos los puntos.'};
 if(p>=9800)return {label:'¡Estrella del piano!',tone:'gold',message:'Una interpretación extraordinaria.'};
 if(p>=9000)return {label:'¡Excelente!',tone:'bright',message:'Tu precisión está a un gran nivel.'};
 if(p>=8000)return {label:'¡Gran trabajo!',tone:'bright',message:'Estás a punto de dominar la pieza.'};
 if(p>=6000)return {label:'¡Vas por buen camino!',tone:'steady',message:'Sigue practicando para mejorar tu marca.'};
 if(p>=4000)return {label:'¡Esto promete!',tone:'steady',message:'Cada intento te acerca a una mejor interpretación.'};
 if(p>=2000)return {label:'¡Sigue así!',tone:'steady',message:'La práctica te ayudará a ganar precisión.'};
 return {label:'¡A seguir practicando!',tone:'steady',message:'Prueba de nuevo; cada nota cuenta.'};
}

// A phone uses the portrait presentation even if it is held sideways.
 // Tablets with a desktop-style iPad UA are allowed; never classify a
 // mouse-only desktop as a phone just because its browser window is short.
function arcadePhone({ua='',mobile=false,touch=false,screenWidth=0,screenHeight=0}={}){
 const short=Math.min(screenWidth,screenHeight);
 if(/iPad|Tablet|Kindle|Silk/i.test(ua))return false;
 if(/iPhone|iPod|Windows Phone|Android.*Mobile|Mobile.*Android/i.test(ua)||mobile===true)return true;
 return !!touch&&short>0&&short<600;
}
// WebKit sometimes copies the first, still-held touch's timestamp onto a
// new contact or its release. Only repair an exact reuse on a live contact and
// a large age discrepancy; real delayed events keep their own timestamp.
// No melody-aware selection: the observed receipt clock alone is used.
function devicePhone(){return arcadePhone({ua:root.navigator?.userAgent||'',mobile:root.navigator?.userAgentData?.mobile===true,touch:(root.navigator?.maxTouchPoints||0)>0||root.matchMedia?.('(any-pointer: coarse)').matches===true,screenWidth:root.screen?.width||root.innerWidth,screenHeight:root.screen?.height||root.innerHeight});}
// A tablet may report a desktop user agent, but has touch input and a
// sufficiently large physical viewport. Desktop mice keep full-range play.
function deviceTablet(){return !devicePhone()&&(/iPad|Tablet|Kindle|Silk/i.test(root.navigator?.userAgent||'')||((root.navigator?.maxTouchPoints||0)>0||root.matchMedia?.('(any-pointer: coarse)').matches===true)&&Math.min(root.screen?.width||root.innerWidth,root.screen?.height||root.innerHeight)>=600);}
const TABLET_WHITE=56,DESKTOP_MIN_WHITES=12,DESKTOP_MAX_WHITE=56;
// Desktop sizing is presentation only: retain the exact challenge register,
// pitch keys and identity. Use at least twelve white-key widths when the
// available room permits; larger windows continue the chromatic pattern.
function desktopKeyboardWidth(room,whites){
 if(!Number.isFinite(room)||room<=0||!Number.isInteger(whites)||whites<=0)return 0;
 const white=Math.max(MIN_WHITE,Math.min(DESKTOP_MAX_WHITE,room/DESKTOP_MIN_WHITES));
 return Math.min(room,whites*white);
}
// Spanish ISO physical keyboard, independent of the language in which the
// browser reports KeyboardEvent.key. Black keys occupy the gaps between
// white keys; a register starting at Do uses W E T Y U O P + as expected.
const PC_WHITE=[['KeyA','A'],['KeyS','S'],['KeyD','D'],['KeyF','F'],['KeyG','G'],['KeyH','H'],['KeyJ','J'],['KeyK','K'],['KeyL','L'],['Semicolon','Ñ'],['Quote','´'],['Backslash','Ç']];
const PC_BLACK=[['KeyW','W'],['KeyE','E'],['KeyR','R'],['KeyT','T'],['KeyY','Y'],['KeyU','U'],['KeyI','I'],['KeyO','O'],['KeyP','P'],['BracketLeft','`'],['BracketRight','+']];
function keyboardRegister(r){
 if(!r||r.whites>12)return r;
 const window=compactWindowFor([r.lo,r.hi],r,12);
 return window?registerBounds(window.lo,window.hi):r;
}
function computerKeyMap(r){
 const result=new Map();let wi=0;
 for(const k of r?.keys||[]){const pair=k.dark?PC_BLACK[wi-1]:PC_WHITE[wi++];if(pair)result.set(pair[0],{m:k.m,label:pair[1]});}
 // The two lower-row punctuation keys are optional physical alternatives.
 if(result.has('Quote'))result.set('Comma',result.get('Quote'));
 if(result.has('Backslash'))result.set('Period',result.get('Backslash'));
 return result;
}
function defaultInput(){return devicePhone()||deviceTablet()?'touch':'pc';}
function recordInput(r){return ['pc','midi'].includes(r?.input)?r.input:'touch';}
function inputLabel(input){return input==='pc'?'Teclado del ordenador':input==='midi'?'Teclado MIDI':'Teclado táctil';}
function inputCapacity(input){return input==='pc'?12:input==='midi'?null:deviceCapacity();}
function capacityForViewport({phone=false,tablet=false,width=0}={}){return phone?12:tablet?clamp(Math.floor(width/TABLET_WHITE)||12,12,75):null;}
function deviceCapacity(width=root.innerWidth||root.screen?.width||0){return capacityForViewport({phone:devicePhone(),tablet:deviceTablet(),width});}

function repairTouchAttack(rawAt,receivedAt,stamp,heldStamps,latencies=[]){
 if(!Number.isFinite(rawAt)||!Number.isFinite(receivedAt)||!Number.isFinite(stamp)||stamp<=0)return rawAt;
 if(receivedAt-rawAt<=.10||!heldStamps.some(s=>s===stamp))return rawAt;
 const sample=latencies.filter(n=>Number.isFinite(n)&&n>=0&&n<=.06).sort((a,b)=>a-b);
 const lag=sample.length?sample[Math.floor(sample.length/2)]:.015;
 return receivedAt-clamp(lag,0,.035);
}
function deviceChart(full,capacity=deviceCapacity()){
 if(!capacity)return full;
 if(full.arcadeLockedParc)return capacity===12?compactChart(full,12)||full:full;
 return compactChart(full,capacity)||full;
}
function mount({profile,profiles,readRecords,writeRecord,getAudio,prepare,prepareVolume,cancelPreparation,endVolume,sound,release,stopSound,plan,outputTime,primeOutputClock,resetOutputClock,outputClockHealthy,notify,onClose,onPlay,readEffects,writeEffects,readDebug,readTouchLatency,onExport,timbreLabel,canEdit,onEdit,canChangeTrack,onChangeTrack,canEditMidi,onEditMidi,canEditMetadata,onEditMetadata}){
 if(!profile)return null;
 const d=document.createElement('dialog');d.id='arcadeDialog';d.setAttribute('aria-labelledby','arcadeTitle');
 d.innerHTML=`<header class="arcade-head"><div class="arcade-heading-group"><button id="arcadeLibraryBack" class="button secondary arcade-action-icon" type="button" aria-label="Volver a partituras" title="Volver a partituras" hidden><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M19 12H5m7-7-7 7 7 7"/></svg></button><div class="arcade-heading"><small>TECLADO TÁCTIL · MODO ARCADE</small><h2 id="arcadeTitle"></h2></div></div><div class="arcade-head-actions"><button id="arcadeEffects" class="button secondary arcade-fx-toggle" type="button" aria-pressed="false" aria-label="Efectos intensos" title="Activar o desactivar efectos intensos"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4zM19 3v4m-2-2h4"/></svg><span>FX</span></button><button id="arcadeExit" class="button secondary arcade-action-icon" type="button" aria-label="Salir de Arcade" title="Salir de Arcade"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M13 21H5V3h8v4m0 10v4m-3-9h11m-4-4 4 4-4 4"/></svg></button></div></header>
 <section id="arcadeRotate" class="arcade-rotate" hidden aria-labelledby="arcadeRotateTitle"><div class="arcade-rotate-card"><svg aria-hidden="true" width="56" height="56" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><rect x="22" y="12" width="24" height="40" rx="4"/><path d="M31 46h6M8 32a19 19 0 0 1 11-17M8 32l-4-7m4 7 7-4M56 32a19 19 0 0 1-7 15"/></svg><h3 id="arcadeRotateTitle">Gira el dispositivo para jugar</h3><p>En el móvil, Arcade se juega en vertical.</p><p id="arcadeRotateNotice" role="status" hidden>Partida en pausa. Vuelve a la posición vertical para continuar.</p></div></section>
 <section id="arcadeLobby" class="arcade-lobby"><div class="arcade-intro"><span class="arcade-tag">RETO DE PRECISIÓN</span><h3 id="arcadeIntroTitle"></h3><p id="arcadeDetails"></p><button id="arcadeStart" type="button" class="button primary">▶ Jugar</button><p class="arcade-warning" id="arcadeWarning" hidden></p><details id="arcadeLobbyOptions" class="arcade-disclosure arcade-lobby-options"><summary aria-label="Opciones de partida"><span>Opciones</span><small id="arcadeLobbyInputSummary"></small></summary><div class="arcade-lobby-options-body"><p id="arcadeTimbre"></p><div class="arcade-input-options"><label for="arcadeInput">Entrada</label><select id="arcadeInput"><option value="pc">Teclado del ordenador</option><option value="touch">Teclado táctil</option><option value="midi">Teclado MIDI</option></select><label id="arcadeMidiLabel" for="arcadeMidiDevice" hidden>Dispositivo MIDI</label><select id="arcadeMidiDevice" hidden></select><p id="arcadeInputHint" class="small" role="status" hidden></p></div><div id="arcadeCompactChoice" hidden role="status"><strong>Teclado compacto · 12 teclas blancas</strong><p id="arcadeCompactHint" class="small"></p></div><label class="arcade-backing-option" id="arcadeBackingOption"><input id="arcadeExpressiveBacking" type="checkbox" checked><span>Interpretación expresiva automática<small>Ajuste común a todos los modos. Puedes configurar el pedal en Ajustes → Sonido.</small></span></label><details class="arcade-disclosure" id="arcadeLobbyRules"><summary>Cómo se juega</summary><p>Solo toca la melodía superior, una nota a la vez. Un floreo muy rápido que vuelve a la nota principal se muestra como una sola barra (~). Mantén esa tecla para interpretarlo; no suena si no la pulsas. Si una nota larga coincide con la siguiente, el acompañamiento conserva su sonido restante. Cada dedo conserva su tecla hasta levantarlo; deslizar no genera ataques. El acompañamiento suena a tempo original, aunque falles una nota. Las notas rápidas tienen un margen táctil: entre el 35 y el 50 % para conservar la racha y entre el 65 y el 75 % para lograr todos los puntos de duración, según el tiempo real de la nota. En blancas, figuras más largas y nota final, exige el 75 % para ambas cosas, con hasta 40 ms de margen al soltar (como máximo un 10 % del tiempo disponible). Un ataque válido algo tardío se valora aparte y no reduce dos veces la duración. En staccato, basta tocar a tiempo. Los retos dorados destacan por densidad, velocidad o saltos respecto al resto de la melodía; los ataques rápidos también tienen más peso. Ataque y duración puntúan por separado; media duración da media puntuación de sostenimiento. Si fallas el ataque, puedes recuperar la parte proporcional de duración que aún quedaba, pulsando antes del límite de sostenimiento de la barra y manteniendo hasta ese límite. No recuperas el ataque ni la racha. El staccato sigue siendo solo un ataque. En saltos grandes las barras dejan espacio para mover el dedo. Los errores no descuentan puntos, solo rompen la racha.</p><div class="arcade-rules"><span>8.500 precisión</span><span>1.500 racha</span><span>Retos dorados</span><span>Rápidas: margen táctil</span><span>Cortas ≥ 35–50 %</span><span>Largas y final ≥ 75 %</span><span>Sin ayudas</span></div></details><label class="arcade-backing-option" id="arcadeDebugOption" hidden><input id="arcadeDiagnosticEnabled" type="checkbox"><span>Depuración de Arcade (3 partidas)<small>Registra los toques y sus tiempos únicamente en memoria. Al terminar tres partidas podrás exportar el archivo de análisis; no cambia tu puntuación ni envía datos automáticamente.</small></span></label><div class="arcade-lobby-actions"><button id="arcadeEditMetadata" type="button" class="text-button" hidden>Editar datos</button><button id="arcadeChangeTrack" type="button" class="text-button" hidden>Cambiar pista principal</button><button id="arcadeEditMidi" type="button" class="text-button" hidden>Editar MIDI</button><button id="arcadeEditMelody" type="button" class="text-button" hidden>Editar melodía</button><button id="arcadeExportParc" type="button" class="text-button" hidden>Compartir reto (.parc)</button></div></div></details></div><section class="arcade-ranks" aria-labelledby="arcadeRankHeading"><div class="arcade-ranks-heading"><h3 id="arcadeRankHeading">Récords de esta partitura</h3><p class="arcade-local">Clasificación de los usuarios de este dispositivo.</p></div><div class="arcade-ranks-scroll" tabindex="0" role="region" aria-labelledby="arcadeRankHeading"><ol id="arcadeRanks"></ol><details id="arcadeLegacy" hidden><summary>Récords de reglas anteriores</summary><div id="arcadeLegacy10Wrap" hidden><h4>AR10 · melodía con notas solapadas</h4><ol id="arcadeLegacy10Ranks"></ol></div><div id="arcadeLegacy9Wrap" hidden><h4>AR9 · permitía deslizamientos</h4><ol id="arcadeLegacy9Ranks"></ol></div><div id="arcadeLegacy8Wrap" hidden><h4>AR8 · duración del 75 % sin margen de suelta</h4><ol id="arcadeLegacy8Ranks"></ol></div><div id="arcadeLegacy7Wrap" hidden><h4>AR7 · duración completa hasta el 85 %</h4><ol id="arcadeLegacy7Ranks"></ol></div><div id="arcadeLegacy6Wrap" hidden><h4>AR6 · duración sin margen de puntuación completa</h4><ol id="arcadeLegacy6Ranks"></ol></div><div id="arcadeLegacy5Wrap" hidden><h4>AR5 · sin recuperación tardía</h4><ol id="arcadeLegacy5Ranks"></ol></div><div id="arcadeLegacy4Wrap" hidden><h4>AR4 · duración larga casi completa, sin descuentos</h4><ol id="arcadeLegacy4Ranks"></ol></div><div id="arcadeLegacy3Wrap" hidden><h4>AR3 · duración proporcional con descuento por extras</h4><ol id="arcadeLegacy3Ranks"></ol></div><div id="arcadeLegacy2Wrap" hidden><h4>AR2 · puntuación progresiva anterior</h4><ol id="arcadeLegacy2Ranks"></ol></div><div id="arcadeLegacy1Wrap" hidden><h4>AR1 · reglas originales</h4><ol id="arcadeLegacyRanks"></ol></div></details></div></section></section>
 <section id="arcadeGame" class="arcade-game" hidden><div class="arcade-hud"><div class="arcade-streak-hud"><small>RACHA</small><strong id="arcadeStreak">0</strong></div><div class="arcade-score-hud" role="group" aria-label="Puntos de 10.000"><small>PUNTOS</small><strong id="arcadePoints">0</strong><small> / 10.000</small></div><span id="arcadeFeedback" aria-live="polite"></span><div id="arcadeRecordHud" class="arcade-record-hud"><small id="arcadeRecordLabel" role="status">Récord:</small><strong id="arcadeRecordValue">—</strong></div></div><progress id="arcadeProgress" max="1" value="0" aria-label="Progreso de la partitura"></progress><div class="arcade-stage"><canvas id="arcadeCanvas" aria-label="Barras de la melodía"></canvas><div id="arcadeTune" hidden>
   <div class="tune-card">
    <strong id="tuneTitle" role="status">Afinando instrumentos</strong>
    <div id="tuneMeter"><progress id="tuneProgress" aria-labelledby="tuneTitle" max="100" value="0"></progress><span id="tunePercent">0 %</span></div>
    <button id="tuneBegin" type="button" hidden>Empezar</button>
   </div>
  </div><div id="arcadeCount" class="arcade-count" hidden></div><div id="arcadeGold" class="arcade-gold" aria-hidden="true" hidden>✦ RETO DORADO ✦</div><div id="arcadeCombo" class="arcade-combo" aria-hidden="true" hidden></div></div><div class="arcade-keyboard-zone"><div class="arcade-inactive-keys" aria-hidden="true"></div><div id="arcadeKeyboard" aria-label="Piano táctil Arcade"></div></div></section>
 <section id="arcadeResult" class="arcade-lobby" hidden><div class="arcade-intro arcade-result-hero" id="arcadeResultHero"><p id="arcadeResultPiece" class="arcade-piece-name"></p><span class="arcade-record-badge" id="arcadeRecordBadge" hidden>✦ ¡NUEVO RÉCORD!</span><h3 id="arcadeResultLabel" tabindex="-1"></h3><div class="arcade-score-panel"><small>PUNTUACIÓN FINAL</small><p id="arcadeFinalPoints" class="arcade-final-points"></p><progress id="arcadeFinalMeter" max="10000" value="0" aria-label="Puntuación final"></progress></div><p id="arcadeResultMessage"></p><div class="arcade-result-actions"><button class="button primary" id="arcadeRetry" type="button">Volver a jugar</button><button class="button secondary" id="arcadeShare" type="button">Compartir resultado</button><button class="button plain" id="arcadeBack" type="button">Elegir otra partitura</button></div><small id="arcadeShareStatus" role="status" hidden></small><div id="arcadeDiagnosticPanel" hidden><p id="arcadeDiagnosticProgress" role="status"></p><button class="button secondary" id="arcadeDiagnosticExport" type="button" disabled>Exportar sesión de diagnóstico</button><small id="arcadeDiagnosticStatus" role="status"></small></div><details id="arcadeResultDetails" class="arcade-disclosure"><summary>Ver detalles</summary><p id="arcadeSummary"></p><p id="arcadePointsBreakdown"></p></details></div><section class="arcade-ranks" aria-labelledby="arcadeResultRankHeading"><div class="arcade-ranks-heading"><h3 id="arcadeResultRankHeading">Récords de esta partitura</h3></div><div class="arcade-ranks-scroll" tabindex="0" role="region" aria-labelledby="arcadeResultRankHeading"><ol id="arcadeResultRanks"></ol></div></section></section><dialog id="arcadeConfirm" class="arcade-confirm" role="alertdialog" aria-labelledby="arcadeConfirmTitle" aria-describedby="arcadeConfirmText"><div class="arcade-confirm-body"><h3 id="arcadeConfirmTitle"></h3><p id="arcadeConfirmText"></p><div class="arcade-confirm-actions"><button id="arcadeConfirmCancel" class="button secondary" type="button" autofocus>Continuar</button><button id="arcadeRestart" class="button secondary" type="button">Reiniciar</button><button id="arcadeToScores" class="button secondary" type="button">Volver a Partituras</button><button id="arcadeConfirmApply" class="button primary" type="button">Confirmar</button></div></div></dialog><dialog id="arcadeInterrupted" class="arcade-confirm" role="alertdialog" aria-labelledby="arcadeInterruptedTitle" aria-describedby="arcadeInterruptedMessage"><div class="arcade-confirm-body"><h3 id="arcadeInterruptedTitle">Partida en pausa</h3><p id="arcadeInterruptedMessage">Tu progreso sigue aquí. Continúa cuando estés preparado.</p><div class="arcade-confirm-actions"><button id="arcadeInterruptedExit" class="button secondary" type="button">Salir</button><button id="arcadeInterruptedContinue" class="button primary" type="button">Continuar</button></div></div></dialog>`;
 document.body.append(d);
 const $=id=>d.querySelector('#'+id);$('arcadeTimbre').textContent='Timbre: Piano';const canvas=$('arcadeCanvas'),keyboard=$('arcadeKeyboard'),ctx=canvas.getContext('2d');
 let chart=null,fullChart=null,compactVariant=null,catalogPieceId=null,mode='idle',audio=null,game=null,start=0,queue=[],linkPlan=[],q=0,clicks=[],ci=0,timer=0,frame=0,epoch=0,renderKeys=new Map(),presses=new Map(),nodes=[],lastHit='',result=null,recordAtStart=null,starting=false,promptState=null,pausedAt=null,interruption=null,nativeTransport=null,tailDeadline=0;
 const fmt=n=>String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g,'.'),heldId=id=>'arcade:'+id;
 const fx=arcadeEffects(),sprites=glowSprites();let intense=false,lastDraw=-Infinity,slowUntil=-Infinity,waitPulses=[],waitFinale=null;
 function syncFx(value){intense=value===true;d.dataset.effects=intense?'intense':'classic';$('arcadeEffects').setAttribute('aria-pressed',String(intense));fx.reset();lastDraw=slowUntil=-Infinity;if(game)fx.seed(game.states,game.metrics().streak,{gold:!$('arcadeGold').hidden,record:recordAtStart!==null&&game.metrics().points>recordAtStart});$('arcadeCombo').hidden=true;}
 function motionReduced(){return root.PracticaAppearance?.reduceMotion?.()??root.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;}
 function preferredFx(){if(motionReduced())return false;const v=readEffects?.();return typeof v==='boolean'?v:true;}
 function refreshFx(){const reduce=motionReduced(),button=$('arcadeEffects');button.disabled=reduce;button.title=reduce?'Efectos intensos desactivados por la preferencia de movimiento reducido':'Activar o desactivar efectos intensos';button.setAttribute('aria-label',reduce?'Efectos intensos · movimiento reducido':'Efectos intensos');syncFx(preferredFx());}
 $('arcadeExpressiveBacking').onchange=e=>{const output=root.PracticaOutput;if(!output)return;if(!output.commit({...output.get(),expressive:e.target.checked})){e.target.checked=output.get().expressive!==false;notify('No se pudo guardar la interpretación expresiva.')}};
 $('arcadeEffects').onclick=()=>{if(motionReduced())return;const v=!intense;try{writeEffects?.(v)}catch{notify('No se pudo guardar la preferencia visual.')}syncFx(v);};
 document.addEventListener('practicaappearancechange',()=>{if(d.open)refreshFx();});
 const current=e=>pausedAt===null?outputTime(audio,e,chart)-start:pausedAt;
 // Temporary, explicit opt-in diagnostic. Never stores audio, profiles,
 // or other scores; no network, persistence, or changes to judge/ranking.
 let diagnostic=null,attempt=null,diagFrame=null,touchOffsetMs=0,audioInputEnded=false;const touchLatencies=[];
 // A saved correction is per attempt, not a mutable gameplay setting.
 function snapshotTouchLatency(){
  if(inputMode!=='touch')return 0;
  try{const ms=readTouchLatency?.();return Number.isInteger(ms)?clamp(ms,-250,250):0;}catch{return 0;}
 }
 function scoreTime(raw){return touchOffsetMs?raw-touchOffsetMs/1000:raw;}
 const diagNow=()=>root.performance?.now?.()??0;
 const roundMs=x=>Number.isFinite(x)?Math.round(x*1000)/1000:null;
 function diagLog(type,data={}){
  if(!attempt)return;
  if(attempt.events.length>=60000){attempt.dropped++;return;}
  attempt.events.push({type,receivedMs:roundMs(diagNow()-attempt.origin),at:roundMs(current()),...data});
 }
 function diagPoint(p){return {id:p.identifier!==undefined?'t'+p.identifier:'p'+p.pointerId,x:roundMs(p.clientX),y:roundMs(p.clientY),force:Number.isFinite(p.force)?p.force:null};}
 function diagTarget(e){const t=e.target;return {tag:t?.tagName||null,id:t?.closest?.('#arcadeKeyboard')?'arcadeKeyboard':t?.id||null,midi:t?.closest?.('#arcadeKeyboard [data-midi]')?.dataset.midi??null};}
 function rawDiagnostic(e){
  if(!attempt||mode!=='playing')return;
  const touch=e.type.startsWith('touch'),pointer=e.type.startsWith('pointer')||e.type==='lostpointercapture';
  diagLog('raw',{event:e.type,eventTimestamp:roundMs(e.timeStamp),eventAt:roundMs(current(e)),target:diagTarget(e),cancelable:e.cancelable,defaultPrevented:e.defaultPrevented,
    ...(touch?{changed:Array.from(e.changedTouches||[],diagPoint),active:Array.from(e.touches||[],diagPoint)}:pointer?{point:diagPoint(e),pointerType:e.pointerType,isPrimary:e.isPrimary,buttons:e.buttons,ignoredByNative: nativeTouch&&e.pointerType==='touch'}:{})});
 }
 for(const type of ['touchstart','touchmove','touchend','touchcancel','pointerdown','pointermove','pointerup','pointercancel','lostpointercapture','gesturestart','gestureend','contextmenu'])document.addEventListener(type,rawDiagnostic,{capture:true,passive:true});
 function diagBegin(){
  if(readDebug?.()!==true||!$('arcadeDiagnosticEnabled').checked)return;
  if(!diagnostic||diagnostic.code!==chart.code)diagnostic={schema:'practica.arcade.diagnostic/1',units:{at:'seconds from first note timeline',eventAt:'seconds from first note timeline',receivedMs:'milliseconds from diagnostic start',eventTimestamp:'browser event timestamp in milliseconds'},version:document.querySelector('meta[name=application-version]')?.content||null,code:chart.code,title:chart.title,
    chart:{bpm:chart.bpm,duration:chart.duration,lead:chart.lead,notes:chart.notes.map(n=>({...n})),register:chart.register,input:inputMode,displayRegister,...(chart.variant==='compact'?{variant:'compact',fullCount:chart.fullCount,automaticCount:chart.autoMelody.length,foldedCount:chart.foldedCount}: {})},attempts:[],interrupted:[]};
  if(diagnostic.attempts.length>=3)return;
  const r=keyboard.getBoundingClientRect();
  attempt={origin:diagNow(),device:{ua:root.navigator?.userAgent,platform:root.navigator?.platform,maxTouchPoints:root.navigator?.maxTouchPoints,nativeTouch,viewport:[root.innerWidth,root.innerHeight],dpr:root.devicePixelRatio,standalone:!!root.navigator?.standalone,keyboard:{x:r.x,y:r.y,width:r.width,height:r.height},effects:intense,...(touchOffsetMs?{touchOffsetMs}:{})},events:[],dropped:0};
  diagFrame=null;diagLog('start',{clockStart:start,audioTime:audio.currentTime,baseLatency:audio.baseLatency??null,outputLatency:audio.outputLatency??null});
 }
 function diagEnd(completed){
  if(!attempt)return;
  diagLog(completed?'finish':'interrupted');
  attempt.completed=completed;attempt.result=completed?result:game?.metrics();
  attempt.notes=game?.states.map(n=>({i:n.i,status:n.status,attack:n.attack,quality:n.quality,durationCredit:n.durationCredit,recovered:!!n.recovered}))||[];
  const {origin,...snapshot}=attempt;attempt=null;
  if(completed)diagnostic.attempts.push(snapshot);else if(diagnostic.interrupted.length<3)diagnostic.interrupted.push(snapshot);
 }
 function diagStatus(){
  const n=diagnostic?.attempts.length||0;
  $('arcadeDiagnosticPanel').hidden=readDebug?.()!==true||!$('arcadeDiagnosticEnabled').checked;
  $('arcadeDiagnosticProgress').textContent='Diagnóstico temporal: '+n+'/3 partidas. '+(n>=3?'Listo para exportar.':'Pulsa Volver a jugar para continuar.');
  $('arcadeDiagnosticExport').disabled=n<3;
  $('arcadeDiagnosticStatus').textContent='';
 }
 $('arcadeDiagnosticEnabled').onchange=()=>{if(!$('arcadeDiagnosticEnabled').checked){diagnostic=null;attempt=null;}};
 $('arcadeDiagnosticExport').onclick=async()=>{
  if(readDebug?.()!==true||!diagnostic||diagnostic.attempts.length<3)return;
  let file=new File([JSON.stringify(diagnostic)],'practica-arcade-diagnostico.json',{type:'application/json'});
  if(file.size>4*1024*1024&&typeof CompressionStream==='function')try{const blob=await new Response(file.stream().pipeThrough(new CompressionStream('gzip'))).blob();file=new File([blob],file.name+'.gz',{type:'application/gzip'});}catch{}
  const status=$('arcadeDiagnosticStatus');
  try{if(root.navigator?.canShare?.({files:[file]})&&root.navigator.share){await root.navigator.share({files:[file],title:'Diagnóstico Arcade'});status.textContent='Archivo preparado para compartir.';return;}}catch(e){if(e?.name==='AbortError')return;}
  const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);status.textContent='Archivo de diagnóstico descargado.';
 };

 const phoneDevice=devicePhone();
 // An iPad can request a desktop user agent. Touch capability plus the
 // physical short screen edge identifies it without confusing desktop PCs.
 const tabletDevice=deviceTablet(),desktopDevice=!phoneDevice&&!tabletDevice;
 let inputMode=desktopDevice?'pc':'touch',displayRegister=null,physicalKeys=new Map(),midiInput=null,midiDevicesPending=false,inputToken=0;
 d.dataset.layout=tabletDevice?'tablet':desktopDevice?'desktop':'standard';
 const input=$('arcadeInput'),midiDevice=$('arcadeMidiDevice'),midiHint=$('arcadeInputHint');
 input.value=inputMode;input.querySelector('[value="pc"]').hidden=input.querySelector('[value="pc"]').disabled=!desktopDevice;
 input.querySelector('[value="midi"]').disabled=!root.PianoMIDI?.supported?.();
 if(input.querySelector('[value="midi"]').disabled)input.querySelector('[value="midi"]').textContent='Teclado MIDI (no disponible en este navegador)';
 function syncInput(){
  d.dataset.input=inputMode;
  $('arcadeLobbyInputSummary').textContent=inputLabel(inputMode);
  d.querySelector('.arcade-heading small').textContent=inputLabel(inputMode).toUpperCase()+' · MODO ARCADE';
  $('arcadeMidiLabel').hidden=midiDevice.hidden=inputMode!=='midi';
  midiHint.hidden=inputMode==='touch';
  if(inputMode==='pc')midiHint.textContent='Pulsa las letras que aparecen en las teclas; las laterales atenuadas no se utilizan.';
  if(inputMode==='touch')midiHint.textContent='';
 }
 async function loadMidiDevices(){
  const token=++inputToken;midiDevicesPending=true;midiDevice.replaceChildren();midiHint.textContent='Buscando teclados MIDI…';checkWidth();
  try{const rows=await root.PianoMIDI.listInputs();if(token!==inputToken||inputMode!=='midi')return;
   for(const row of rows){const o=document.createElement('option');o.value=row.id;o.textContent=row.name;midiDevice.append(o);}
   midiHint.textContent=rows.length?'Toca directamente en tu teclado MIDI.':'No se ha encontrado ningún teclado MIDI. Conéctalo y vuelve a elegir esta entrada.';
  }catch(e){if(token===inputToken)midiHint.textContent=/denied|permission|notallowed/i.test(e?.name+' '+e?.message)?'Permiso MIDI denegado. Permite el acceso MIDI en los ajustes del navegador y vuelve a intentarlo.':'No se puede utilizar el teclado MIDI. Comprueba la conexión y vuelve a intentarlo.';}
  finally{if(token===inputToken){midiDevicesPending=false;checkWidth();}}
 }
 input.onchange=()=>{if(mode!=='lobby'||starting){input.value=inputMode;return;}inputMode=input.value;inputToken++;midiDevicesPending=false;syncInput();refreshDeviceChart(true);if(inputMode==='midi')loadMidiDevices();};
 syncInput();
 const keyZone=keyboard.parentElement,inactive=keyZone.querySelector('.arcade-inactive-keys');
 let decorationSignature='',challengeCapacity=null;
 // DOM keyboard is the authoritative geometry. The visual lane mapping
 // reads its actual width and centres within the full-size effects canvas.
 function laneGeometry(w=canvas.clientWidth){
  // Fractional CSS widths occur when a narrow desktop window is divided
  // into twelve white keys. Use the actual DOM geometry so all bars land
  // on the centre of their corresponding keys without cumulative rounding.
  const keyRect=keyboard.getBoundingClientRect(),canvasRect=canvas.getBoundingClientRect();
  const laneWidth=keyRect.width||keyboard.clientWidth||w,left=keyRect.width?keyRect.left-canvasRect.left:(w-laneWidth)/2;
  return {left,width:laneWidth,x:v=>left+v*laneWidth,fraction:v=>w?(left+v*laneWidth)/w:v};
 }
 function decorateKeys(room,width,white){
  const signature=[displayRegister.lo,displayRegister.hi,room,width].join(':');
  if(signature===decorationSignature)return;decorationSignature=signature;inactive.replaceChildren();
  if((!tabletDevice&&!desktopDevice)||width>=room-1)return;
  // Extend the real chromatic pattern but do not expose interactive
  // buttons, pitches, key labels or event targets in the shaded flanks.
  const all=registerBounds(0,127),first=all.keys.find(k=>k.m===displayRegister.lo),origin=(room-width)/2-first.x*all.whites*white,fragment=document.createDocumentFragment();
  for(const k of all.keys){
   if(k.m>=displayRegister.lo&&k.m<=displayRegister.hi)continue;
   const x=origin+k.x*all.whites*white,w=k.w*all.whites*white;
   if(x+w<=0||x>=room)continue;
   const key=document.createElement('span');key.className='arcade-inactive-key '+(k.dark?'black':'white');key.style.left=x+'px';key.style.width=w+'px';fragment.append(key);
  }
  inactive.append(fragment);
 }
 const rotatedPhone=()=>phoneDevice&&root.innerWidth>root.innerHeight;
 function syncOrientation(){
  const blocked=rotatedPhone();d.dataset.orientationBlocked=String(blocked);
  $('arcadeRotate').hidden=!blocked;$('arcadeLobby').hidden=blocked||mode!=='lobby';$('arcadeGame').hidden=blocked||!['playing','tuning'].includes(mode);$('arcadeResult').hidden=blocked||mode!=='result';const playing=mode==='playing',exit=$('arcadeExit');
  exit.title=playing?'Pausar partida':'Salir de Arcade';exit.setAttribute('aria-label',exit.title);
  exit.querySelector('path').setAttribute('d',playing?'M8 5v14M16 5v14':'M13 21H5V3h8v4m0 10v4m-3-9h11m-4-4 4 4-4 4');
  if(!blocked)$('arcadeRotateNotice').hidden=true;
  return !blocked;
 }

 let closeTarget='catalog';
 function closeTo(target){closeTarget=target;if(d.open)d.close();}
 function show(which){mode=which;d.dataset.mode=which;$('arcadeLibraryBack').hidden=which!=='lobby';syncOrientation();}
 function ranks(code=chart.code){const entries=[];for(const p of profiles()){try{const r=readRecords(p.id).find(x=>x.code===code&&recordInput(x)===inputMode);if(r)entries.push({...r,name:p.name,id:p.id})}catch{}}
  return entries.sort((a,b)=>b.points-a.points||b.best-a.best||a.when-b.when).slice(0,20);}
 function printRanks(id,code=chart.code){const ol=$(id);ol.replaceChildren();const scroll=ol.closest(".arcade-ranks-scroll");if(scroll)scroll.scrollTop=0;const rows=ranks(code);if(!rows.length){const li=document.createElement('li');li.textContent='Todavía no hay marcas. ¡Sé el primero!';ol.append(li);return}
  for(const [i,row] of rows.entries()){const li=document.createElement('li'),rank=document.createElement('span'),who=document.createElement('span'),pts=document.createElement('strong');rank.textContent=String(i+1);who.textContent=row.name+(row.id===profile.id?' · tú':'');pts.textContent=fmt(row.points)+' pts';li.append(rank,who,pts);ol.append(li);}
 }
 function checkWidth(){if(!chart)return false;const allowed=syncOrientation(),width=d.clientWidth||innerWidth,style=getComputedStyle($('arcadeGame')),room=width-(parseFloat(style.paddingLeft)||0)-(parseFloat(style.paddingRight)||0)-2,registerOk=inputMode==='pc'?chart.register.whites<=12:inputMode==='midi'||room/chart.register.whites>=(phoneDevice&&chart.register.whites<=12?Math.min(MIN_WHITE,Math.max(23,room/12)):MIN_WHITE),midiOk=inputMode!=='midi'||(!midiDevicesPending&&!!midiDevice.value),ok=registerOk&&midiOk;const warning=$('arcadeWarning');warning.hidden=registerOk;warning.textContent=registerOk?'':inputMode==='pc'?'Esta melodía no cabe en las 12 teclas del ordenador. Elige teclado táctil o MIDI.':'El registro de esta melodía necesita '+chart.register.whites+' teclas blancas. '+(phoneDevice?'Usa una tablet u otra pantalla mayor':'Usa una pantalla mayor')+' para jugar con precisión.';$('arcadeStart').disabled=$('arcadeRetry').disabled=starting||!allowed||!ok;if(mode==='lobby'&&!starting&&allowed&&!ok)$('arcadeLobbyOptions').open=true;return allowed&&ok;}
 function paintKeys(){const held=new Set([...presses.values()].map(x=>x.m)),gold=new Set([...presses.values()].filter(x=>x.gold).map(x=>x.m));for(const [m,k] of renderKeys){k.classList.toggle('is-held',held.has(m));k.classList.toggle('is-gold-held',gold.has(m));}}
 function sizeKeys(){
  if(!chart||!displayRegister||!d.open||rotatedPhone())return;
  // Use only the dialog viewport (minus safe-area insets), never the
  // keyboard/canvas width calculated during a previous song or tuning.
  // The phone's twelve-key geometry and the larger screens' physical
  // key scale define height, even for narrow or full-range MIDI charts.
  const style=getComputedStyle($('arcadeGame'));
  const room=Math.max(1,(d.clientWidth||root.innerWidth)-(parseFloat(style.paddingLeft)||0)-(parseFloat(style.paddingRight)||0));
  const height=d.clientHeight||root.innerHeight;
  if(tabletDevice||desktopDevice){
   const width=tabletDevice?Math.min(room,displayRegister.whites*TABLET_WHITE):desktopKeyboardWidth(room,displayRegister.whites),white=width/displayRegister.whites;
   const referenceWhite=tabletDevice?Math.min(TABLET_WHITE,room/12):desktopKeyboardWidth(room,12)/12;
   keyboard.style.width=width+'px';
   keyboard.style.setProperty('--arcade-height',Math.max(84,Math.min(referenceWhite*3.35,height*.26,202))+'px');
   decorateKeys(room,width,white);
  }else{
   keyboard.style.removeProperty('width');
   keyboard.style.setProperty('--arcade-height',Math.max(68,Math.min(room/12*4.3,height*.31,200))+'px');
  }
 }
 const keyByPitch=new Map();
 function buildKeys(){keyByPitch.clear();for(const key of displayRegister.keys)keyByPitch.set(key.m,key);keyboard.replaceChildren();renderKeys=new Map();const labels=new Map();if(inputMode==='pc')for(const v of physicalKeys.values())labels.set(v.m,v.label);for(const k of displayRegister.keys){const b=document.createElement('button');b.type='button';b.className='arcade-key '+(k.dark?'black':'white');b.dataset.midi=k.m;b.style.left=(k.x*100)+'%';b.style.width=(k.w*100)+'%';const label=labels.get(k.m);b.setAttribute('aria-label',name(k.m)+(label?' · '+label:''));if(label){const span=document.createElement('span');span.className='arcade-physical-label';span.textContent=label;b.append(span);}keyboard.append(b);renderKeys.set(k.m,b);}
  sizeKeys();paintKeys();
 }
 function draw(t,metrics){if(!chart||!ctx||mode!=='playing')return;if(intense&&Number.isFinite(lastDraw)&&t-lastDraw>.075)slowUntil=t+1.35;const economy=intense&&t<slowUntil,interval=economy?1/30:intense?1/60:0;if(t-lastDraw<interval-.002)return;lastDraw=t;const renderStarted=root.performance?.now?.()??0,w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;const lane=laneGeometry(w),laneWidth=lane.width;const dpr=intense?Math.max(1,Math.min(1.5,root.devicePixelRatio||1,Math.sqrt(600000/(w*h)))):Math.min(2,root.devicePixelRatio||1);if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  // The static background is a CSS gradient, so it is composited without
  // a full-size canvas readback/copy. A CSS-pixel effects layer keeps the
  // render cost independent of the phone's Retina pixel density.
  if(!intense){ctx.fillStyle='#101c2c';ctx.fillRect(0,0,w,h)}
  if(lane.left>1){
   ctx.fillStyle=intense?'#07111d80':'#091421';ctx.fillRect(0,0,lane.left,h);ctx.fillRect(lane.left+laneWidth,0,w-lane.left-laneWidth,h);
   ctx.fillStyle='#597aa34d';ctx.fillRect(lane.left,0,1,h);ctx.fillRect(lane.left+laneWidth-1,0,1,h);
  }
  ctx.fillStyle=intense?'#30466b80':'#203247';for(const k of displayRegister.keys)if(!k.dark)ctx.fillRect(lane.x(k.x),0,1,h);
  const px=h/LOOK,hit=h-2,contacts=[],separators=[],trails=intense?[]:null,trailLimit=economy?FX_TRAIL_ECONOMY:FX_TRAIL_LIMIT,held=intense?new Set([...presses.values()].map(x=>x.m)):null;
  const cutoff=t-(intense?FX_BURN_TIME:.22);
  for(let i=game.firstVisible(cutoff);i<game.states.length;i++){
   const n=game.states[i];if(n.at>t+LOOK+.1)break;if(n.end<cutoff)continue;
   const k=keyByPitch.get(n.midi);if(!k)continue;const visual=repeatGeometry(n,px);if(visual.separator)separators.push({x:lane.x(k.x),width:k.w*laneWidth,top:hit-(visual.separator.to-t)*px,bottom:hit-(visual.separator.from-t)*px});const y=hit-(visual.end-t)*px,bottom=hit-(n.at-t)*px,top=Math.max(-8,y),height=Math.max(2,Math.min(hit+4,bottom)-top);if(height<=2&&bottom<0)continue;
   if(intense){
    const gap=Math.min(3,k.w*laneWidth*.08),x=lane.x(k.x)+gap,bw=Math.max(3,k.w*laneWidth-gap*2);
    if(y<hit)neonBar(ctx,x,top,bw,height,n.status,Math.abs(n.at-t)<.40||n.status==='held'||n.status==='good',n.gold);
    if(trails.length<trailLimit){const b=arcadeTrail(n,visual,t,x,bw,px,hit);if(b)trails.push(b);}
    if(n.status==='good')fx.award(n.i,lane.fraction(k.c),n.gold);
    if(held.has(n.midi)&&['held','good'].includes(n.status)&&t>=n.at-.018&&t<=(n.displayEnd??n.end)+.018)contacts.push({x:lane.fraction(k.c),width:k.w*laneWidth/w,gold:n.gold});
   }else{const x=lane.x(k.x)+1,bw=Math.max(3,k.w*laneWidth-2);const base=n.status==='good'?'#43d7a1':n.status==='miss'?'#e26d70':n.status==='held'?(n.gold?'#ffe486':'#a7f5de'):n.gold?'#dca436':'#4cadd9';const g=ctx.createLinearGradient(x,0,x+bw,0);g.addColorStop(0,base);g.addColorStop(.52,n.status==='waiting'?(n.gold?'#fff1a4':'#96ddf7'):base);g.addColorStop(1,base);ctx.fillStyle=g;ctx.fillRect(x,top,bw,height);ctx.fillStyle='#ffffff60';ctx.fillRect(x+1,top+1,Math.max(1,bw-2),2);}
   if((!intense||y<hit)&&(n.ornament||n.linkedSources?.length>1||Number.isInteger(n.soundingMidi))&&height>=17&&top>=0){ctx.save();ctx.fillStyle='#ecf8ff';ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.textBaseline='top';ctx.fillText((n.ornament||n.linkedSources?.length>1?'~':'')+(Number.isInteger(n.soundingMidi)?(n.soundingMidi>n.midi?'↑':'↓'):'') ,lane.x(k.c),top+2);ctx.restore();}
  }
  if(intense)drawArcadeTrails(ctx,trails,sprites,economy);
  if(intense)drawWaitPulse(ctx,w,h,waitPulses,t,sprites.waitPulse,economy,waitFinale);
  // Repeated-note gaps are explicitly painted over all glows.
  ctx.fillStyle='#061017';for(const g of separators){const top=Math.max(0,g.top),bottom=Math.min(hit,g.bottom);if(bottom>top)ctx.fillRect(g.x,top,g.width,bottom-top)}
  const activeGold=chart.goldMeasures.some(g=>t>=g.start&&t<g.end);if($('arcadeGold').hidden===activeGold)$('arcadeGold').hidden=!activeGold;
  if(intense){metrics??=game.metrics();const state=fx.step(t,contacts,metrics.streak,w,h,{gold:activeGold,record:recordAtStart!==null&&metrics.points>Math.max(0,recordAtStart)},economy?.62:1);drawArcadeGlow(ctx,w,h,hit,contacts,state,sprites,lane);if((root.performance?.now?.()??renderStarted)-renderStarted>10)slowUntil=t+1.35;const combo=$('arcadeCombo');if(combo.hidden!==!state.combo)combo.hidden=!state.combo;if(state.combo&&combo.textContent!=='✦ RACHA '+state.combo+' ✦'){combo.textContent='✦ RACHA '+state.combo+' ✦';if(typeof combo.animate==='function'){combo.getAnimations?.().forEach(a=>a.cancel());combo.animate([{opacity:.60,transform:'translateX(-50%) scale(.94)'},{opacity:1,transform:'translateX(-50%) scale(1)'}],{duration:300,easing:'cubic-bezier(.2,.8,.2,1)'});}}}
  else{ctx.fillStyle='#e6f4ff';ctx.fillRect(lane.left,hit,laneWidth,2);}
  // Dim only the rendering stage after the final written note. The
  // hit-testing keyboard, audio clock, points and results remain untouched.
  const dim=intense?finaleLight(waitFinale,t).dim:0,opacity=dim?String(1-dim):'';
  if(canvas.parentElement.style.opacity!==opacity)canvas.parentElement.style.opacity=opacity;
 }
 // This HUD is a view of the existing local challenge ranking. The
 // threshold is captured once per attempt; no score or record is written here.
 function updateRecordHud(points){
  const next=points>Math.max(0,recordAtStart??0),hud=$('arcadeRecordHud'),label=next?'¡Nuevo récord!':'Récord:',value=next?fmt(points):recordAtStart===null?'—':fmt(recordAtStart);
  if(hud.classList.contains('new-record')!==next)hud.classList.toggle('new-record',next);
  if($('arcadeRecordLabel').textContent!==label)$('arcadeRecordLabel').textContent=label;
  if($('arcadeRecordValue').textContent!==value)$('arcadeRecordValue').textContent=value;
 }
 function feedback(t,m=game.metrics()){const points=fmt(m.points),streak=String(m.streak),progress=clamp(t/chart.duration,0,1);updateRecordHud(m.points);if($('arcadePoints').textContent!==points)$('arcadePoints').textContent=points;if($('arcadeStreak').textContent!==streak)$('arcadeStreak').textContent=streak;if(Math.abs($('arcadeProgress').value-progress)>.003||progress===1)$('arcadeProgress').value=progress;const label=m.correct+' aciertos · '+m.missed+' fallos'+(m.extra?' · '+m.extra+' extras':'');if(label!==lastHit){lastHit=label;$('arcadeFeedback').textContent=label}}
 function rememberNode(node,until){if(node)nodes.push({node,until});}
 function schedule(){if(mode!=='playing'||pausedAt!==null)return;const t=audio.currentTime,look=t+.45;nodes=nodes.filter(n=>n.until+1>t);
  while(ci<clicks.length&&clicks[ci].at<look){const c=clicks[ci++];if(c.at>=t-.045)rememberNode(sound(c.strong?1:0,c.at,.025,'click',null,null),c.at+.1)}
  while(q<queue.length&&start+queue[q].on<look){const e=queue[q++],at=start+e.on,end=start+e.end;if(end>t+.005)rememberNode(sound(e.note.midi,Math.max(t,at),Math.max(.01,end-Math.max(t,at)),'guide',null,e.mixEnvelope?{...e,mixOffset:Math.max(0,t-at)}:e),end)}
 }
 function releaseContactSound(id,p){if(p?.soundReleased)return;release(heldId(id));if(p?.ornamentNodes?.length){stopSound(p.ornamentNodes);p.ornamentNodes=[];}if(p?.linkedNodes?.length&&p.linkedMatch?.status!=='good'){stopSound(pendingLinkedNodes(p.linkedNodes,audio?.currentTime??Infinity));p.linkedNodes=[];}}
 function releaseAll(){for(const [id,p] of presses)releaseContactSound(id,p);presses.clear();paintKeys()}
 // Keep the original raw audio cutoff while a positive offset still
 // allows timestamped contacts to finish their existing judge window.
 function endLiveAudio(){if(audioInputEnded)return;audioInputEnded=true;for(const [id,p] of presses){releaseContactSound(id,p);p.soundReleased=true;}}
 let beginPending=null;
 function closeTuning(){
  beginPending?.(false);beginPending=null;
  $('arcadeTune').hidden=true;keyboard.inert=false;
  if(mode==='tuning')show('lobby');
 }
 function openTuning(request,showProgress){
  $('arcadeCount').hidden=true;
  ctx?.clearRect(0,0,canvas.width,canvas.height);
  $('tuneTitle').textContent=showProgress?'Afinando instrumentos':'Preparando partitura…';
  $('tuneMeter').hidden=!showProgress;$('tuneBegin').hidden=true;
  $('arcadeTune').hidden=false;keyboard.inert=true;show('tuning');buildKeys();
  let last=-1;
  function progress(value){
   const next=Math.min(100,Math.floor(value));
   if(request!==epoch||mode!=='tuning'||!(next>last))return;
   last=next;$('tuneProgress').value=next;$('tunePercent').textContent=next+' %';
  }
  progress(0);return showProgress?progress:null;
 }
 $('tuneBegin').onclick=()=>{const resolve=beginPending;if(!resolve)return;beginPending=null;
  // Resume from this explicit gesture, rather than from a later async task.
  try{const resume=audio?.state!=='running'?audio?.resume():null;Promise.resolve(resume).then(()=>resolve(true),()=>resolve(false));}catch{resolve(false);}
 };
 function cleanup(){resetOutputClock?.();closeTuning();nativeTransport?.stop();nativeTransport=null;if(audio)cancelPreparation?.(audio);midiInput?.stop();midiInput=null;canvas.parentElement.style.opacity='';chart?.stopHarmonyPreview?.();epoch++;starting=false;const paused=interruption;interruption=null;if($('arcadeInterrupted').open)$('arcadeInterrupted').close();if(paused)paused.suspension?.then(()=>paused.audio.resume()).catch(()=>{});clearActionPrompt();clearInterval(timer);cancelAnimationFrame(frame);fx.reset();$('arcadeCombo').hidden=true;$('arcadeCombo').textContent='';$('arcadeGold').hidden=true;releaseAll();stopSound(nodes.map(n=>n.node));nodes=[];queue=[];linkPlan=[];if(audio)endVolume?.(audio);}
 function guardClock(){if(outputClockHealthy?.()===false){stop();show('lobby');checkWidth();notify('No se pudo conservar la sincronización de audio. No se guarda una marca parcial.');return false;}return true;}
 function stop(){diagEnd(false);cleanup();game=null;result=null;tailDeadline=0;}
 function freezeEnding(){if(result)return;result=game.finish(chart.duration+.22);releaseAll();feedback(chart.duration);}
 function finish(){if(mode!=='playing')return;freezeEnding();diagEnd(true);cleanup();let saved=false;
  try{const old=readRecords(profile.id).find(x=>x.code===chart.code&&recordInput(x)===inputMode);if(!old||result.points>old.points||result.points===old.points&&result.best>old.best){writeRecord({code:chart.code,input:inputMode,...(chart.compactCapacity>12?{whiteCapacity:chart.compactCapacity}:{}),title:chart.title.slice(0,140),points:result.points,best:result.best,when:Date.now()});saved=true}}catch{notify('No se pudo guardar la marca en este dispositivo.');}
  show('result');diagStatus();const rating=performanceRating(result.points);$('arcadeResultHero').dataset.rating=rating.tone;$('arcadeResultPiece').textContent=chart.title+(chart.variant==='compact'?' · Compacto':'');$('arcadeResultLabel').textContent=rating.label;$('arcadeRecordBadge').hidden=!saved;$('arcadeResultMessage').textContent=rating.message;$('arcadeFinalPoints').textContent=fmt(result.points)+' / 10.000';$('arcadeFinalMeter').value=result.points;$('arcadeResultDetails').open=false;$('arcadeResult').scrollTop=0;$('arcadeSummary').textContent=result.correct+' / '+result.count+' notas correctas · '+result.missed+' fallos · '+result.extra+' pulsaciones extra · Racha '+result.best;$('arcadePointsBreakdown').textContent='Precisión: '+fmt(result.precisionPoints)+' / 8.500 (ataques '+fmt(result.attackPoints)+' · duración '+fmt(result.durationPoints)+') · Racha: '+fmt(result.streakPoints)+' / 1.500'+(result.extraPoints?' · Extra: −'+fmt(result.extraPoints):'')+(result.goldCount?' · Dorados sin fallos: '+result.goldPerfect+'/'+result.goldCount:'')+(result.recoveredNotes?' · Recuperación de duración: '+result.recoveredNotes+(result.recoveredNotes===1?' nota, ':' notas, ')+fmt(result.recoveredDurationPoints)+' pts (incluidos en duración)':'');$('arcadeShareStatus').textContent='';$('arcadeShareStatus').hidden=true;printRanks('arcadeResultRanks');$('arcadeResultLabel').focus({preventScroll:true});
 }
 function loop(){if(mode!=='playing'||pausedAt!==null)return;if(rotatedPhone()){interruptRotation();return}const t=current();if(!guardClock())return;for(const [id,p] of presses){if(!p.soundReleased&&!p.transferred&&Number.isFinite(p.handoffAt)&&t>=p.handoffAt){p.transferred=true;release(heldId(id));}}if(attempt){const now=diagNow();if(diagFrame!==null&&now-diagFrame>75)diagLog('frameGap',{gapMs:roundMs(now-diagFrame)});diagFrame=now;}if(!result){const judged=scoreTime(t),ending=t>=chart.duration+.30;if(ending&&judged>=chart.duration+.30)freezeEnding();else{game.tick(judged);if(ending)endLiveAudio();}}const metrics=game.metrics();draw(t,metrics);feedback(t,metrics);const countdown=$('arcadeCount'),hide=t>=0,label=t<-chart.lead.duration?'Preparados':t<0?String(Math.min(chart.lead.count,Math.max(1,Math.ceil(-t/chart.lead.unit-1e-7)))):'';if(countdown.hidden!==hide)countdown.hidden=hide;if(countdown.textContent!==label)countdown.textContent=label;
  if(t>=tailDeadline){finish();return}frame=requestAnimationFrame(loop);
 }
 async function startGame(){chart?.stopHarmonyPreview?.();if(promptState||starting||mode!=='lobby'&&mode!=='result')return;refreshDeviceChart();if(!checkWidth()){if(!rotatedPhone())show('lobby');return}const request=++epoch;starting=true;$('arcadeStart').disabled=$('arcadeRetry').disabled=true;
  const valid=()=>request===epoch&&d.open&&!document.hidden;
  let prepared;
  try{
   const progress=openTuning(request,!!chart.nativeMidi);
   audio=getAudio();if(!audio)throw Error('Audio no disponible.');
   await audio.resume();if(!valid())return;
   prepared=await prepare(audio,chart,progress,valid);
   if(!valid())return;
   if(chart.nativeFallback)$('arcadeTimbre').textContent='Piano · Acompañamiento compatible (algunos efectos MIDI aproximados)';
   progress?.(100);
   // All scores require an explicit gesture before their clock starts.
   $('tuneTitle').textContent='Todo preparado';$('tuneMeter').hidden=true;
   const confirmed=new Promise(resolve=>{beginPending=resolve;});
   $('tuneBegin').hidden=false;$('tuneBegin').focus({preventScroll:true});
   const accepted=await confirmed;if(!valid())return;
   if(!accepted)throw Error('Activa el sonido y pulsa Jugar de nuevo.');
   if(audio.state!=='running')await audio.resume();
   if(!valid())return;
   if(audio.state!=='running')throw Error('Activa el sonido y pulsa Jugar de nuevo.');
   resetOutputClock?.();await primeOutputClock?.(audio,chart);if(!valid())return;
   if(!checkWidth()){if(rotatedPhone())interruptRotation();return}
   if(inputMode==='midi'){
    const midiClock=t=>{const at=current()+(Number.isFinite(t)?t-audio.currentTime:0);return {at,rawAt:at,stamp:null};};
    const session=root.PianoMIDI.createInput({audioContext:audio,deviceId:midiDevice.value,onNoteOn:(m,t,id)=>down(id,m,null,null,midiClock(t)),onNoteOff:(m,t,id)=>up(id,null,midiClock(t)),onDisconnect:()=>{if(midiInput!==session)return;stop();show('lobby');notify('El teclado MIDI se ha desconectado. No se guarda una partida incompleta.');loadMidiDevices();}});
    midiInput=session;await session.start();if(request!==epoch||!d.open||document.hidden){session.stop();return;}
   }
   touchOffsetMs=snapshotTouchLatency();audioInputEnded=false;game=judge(chart);linkPlan=linkedPlaybackPlan(chart,plan);recordAtStart=ranks()[0]?.points??null;updateRecordHud(0);fx.reset();lastDraw=slowUntil=-Infinity;$('arcadeCombo').hidden=true;$('arcadeGold').hidden=true;result=null;lastHit='';queue=chart.nativeMidi?(chart.nativeFallback?plan(chart.backing,chart.clock.secAt,chart.endBeat):[]):expressiveBacking(chart,plan(chart.backing,chart.clock.secAt,chart.endBeat),root.PracticaOutput?.get?.().expressive!==undefined||$('arcadeExpressiveBacking').checked).concat(continuationEvents(chart,plan),plan(chart.autoMelody||[],chart.clock.secAt,chart.endBeat),plan(chart.harmony?.()||[],chart.clock.secAt,chart.endBeat)).sort((a,b)=>a.on-b.on);prepareVolume?.(audio,chart,queue);tailDeadline=arcadeTailEnd(chart.duration,queue,linkPlan);q=ci=0;start=audio.currentTime+.35+chart.lead.duration;if(chart.nativeMidi&&!chart.nativeFallback){nativeTransport=prepared?.start?prepared.start(start):root.PracticaMSBasic.startMidi(audio,arcadeTailMidiEvents(chart.nativeMidi,chart.duration),start,chart.duration+ARCADE_TAIL_SECONDS);if(!nativeTransport)throw Error('No se pudo iniciar el MIDI original.');}clicks=Array.from({length:chart.lead.count},(_,i)=>({at:start-chart.lead.duration+i*chart.lead.unit,strong:i%chart.lead.meterCount===0}));
   // Queue the entire count-in before any layout or canvas work can delay JS.
   for(const c of clicks)rememberNode(sound(c.strong?1:0,c.at,.025,'click',null,null),c.at+.1);ci=clicks.length;
   starting=false;show('playing');closeTuning();schedule();timer=setInterval(schedule,25);sizeKeys();touchLatencies.length=0;diagBegin();loop();try{onPlay?.(catalogPieceId)}catch{};
  }catch(e){if(request===epoch){nativeTransport?.stop();nativeTransport=null;if(audio)cancelPreparation?.(audio);midiInput?.stop();midiInput=null;if(mode==='playing'){cleanup();show('lobby');checkWidth();}notify(e?.message||'No se pudo iniciar Arcade.');}}finally{if(request!==epoch||mode!=='playing')prepared?.discard?.();if(request===epoch){closeTuning();starting=false;checkWidth();}}
 }
 // Hit-test every contact independently. A rounded bevel or subpixel
 // gap may hit the container; in that case use the painted white-key region.
 function keyAt(point){
  const hit=document.elementFromPoint(point.clientX,point.clientY),button=hit?.closest('#arcadeKeyboard button[data-midi]');
  if(button&&keyboard.contains(button))return Number(button.dataset.midi);
  if(hit!==keyboard&&!keyboard.contains(hit))return null;
  const r=keyboard.getBoundingClientRect(),x=(point.clientX-r.left)/r.width,y=(point.clientY-r.top-(keyboard.clientTop||0))/Math.max(1,keyboard.clientHeight);
  if(!Number.isFinite(x)||x<0||x>=1||!Number.isFinite(y)||y<0||y>=1)return null;
  return displayRegister?.keys.find(k=>!k.dark&&x>=k.x&&x<k.x+k.w)?.m??null;
 }
 function contactTime(e,id){
  const rawAt=current(e),receipt=current(),native=nativeTouch&&e?.type?.startsWith('touch'),stamp=e?.timeStamp;
  const eventAt=native?repairTouchAttack(rawAt,receipt,stamp,[...presses.entries()].filter(([k])=>k.startsWith('t')&&k!==id).flatMap(([,p])=>[p.startStamp,p.lastStamp]),touchLatencies):rawAt;
  if(native&&eventAt===rawAt&&receipt-rawAt>=0&&receipt-rawAt<=.06){touchLatencies.push(receipt-rawAt);if(touchLatencies.length>32)touchLatencies.shift();}
  // Positive calibration means the device registered the touch late.
  // Correct only the judge's timestamps, after native repair and sampling.
  const at=scoreTime(eventAt);
  return {at,eventAt,rawAt,stamp};
 }
 function down(id,m,e,point=e,timing=null,startStamp=null){if(mode!=='playing'||pausedAt!==null||result||presses.has(id)){diagLog('downIgnored',{id,m,mode,paused:pausedAt!==null,duplicate:presses.has(id)});return;}if(rotatedPhone()){interruptRotation();return}
 const {at,rawAt,stamp,eventAt=at}=timing||contactTime(e,id);if(!guardClock())return;
 presses.set(id,{m,x:point?.clientX,y:point?.clientY,startStamp:startStamp??stamp,lastStamp:stamp,...(audioInputEnded?{soundReleased:true}:{})});const matched=game.on(m,at,id);diagLog('down',{id,m,eventAt:roundMs(at),eventTimestamp:roundMs(stamp),rawEventAt:roundMs(rawAt),timingRepaired:eventAt!==rawAt,...(touchOffsetMs?{repairedEventAt:roundMs(eventAt),touchOffsetMs}:{}),active:[...presses.keys()],matched:matched?.i??null,recovered:!!matched?.recovered,quality:matched?.quality??null});presses.get(id).gold=!!matched?.gold&&!matched.recovered;presses.get(id).handoffAt=matched?.handoffAt;
 if(!audioInputEnded){if(matched?.linkedSources){
  const contact=presses.get(id),atNow=Math.max(eventAt,current());contact.linkedMatch=matched;contact.linkedNodes=[];
  for(const event of linkedEvents(chart,matched,plan,atNow,linkPlan)){const t=audio.currentTime+Math.max(0,event.on-atNow),d=event.end-event.on,node=sound(event.note.midi,t,d,'key',null,event,chart);if(node){const row={node,at:t,until:t+d,linked:true};contact.linkedNodes.push(row);nodes.push(row);}}
  // Only successful attacks activate the source. Before the minimum hold
  // is achieved, a release cancels pending attacks, not sounding releases.
 }else if(matched?.ornament){
  const contact=presses.get(id),atNow=Math.max(eventAt,current());contact.ornamentNodes=[];
  for(const event of ornamentEvents(chart,matched,plan,atNow)){
   const t=audio.currentTime+Math.max(0,event.on-atNow),d=event.end-event.on;
   const node=sound(event.note.midi,t,d,'key',null,event,chart);if(node)contact.ornamentNodes.push(node);
  }
  diagLog('ornamentStart',{id,index:matched.i,scheduled:contact.ornamentNodes.length});
 }else if(matched||!chart.principalOnlySound)sound(soundingPitch(matched,m),audio.currentTime,.25,'key',heldId(id),chart.nativeMidi&&matched?{note:chart.sourceTargets[matched.i]}:null,chart);}if(intense){const k=displayRegister.keys.find(k=>k.m===m);if(k)fx.attack(laneGeometry().fraction(k.c),!!matched&&!matched.recovered,!!matched?.gold&&!matched.recovered)}paintKeys();feedback(current());}
 function up(id,e,timing=null){if(!presses.has(id)){diagLog('upIgnored',{id,eventAt:roundMs(current(e))});return;}const p=presses.get(id),{at,rawAt,stamp,eventAt=at}=timing||contactTime(e,id),m=p.m;if(!guardClock())return;game?.off(id,at);diagLog('up',{id,m,eventAt:roundMs(at),eventTimestamp:roundMs(stamp),rawEventAt:roundMs(rawAt),timingRepaired:eventAt!==rawAt,...(touchOffsetMs?{repairedEventAt:roundMs(eventAt),touchOffsetMs}:{}),active:[...presses.keys()]});releaseContactSound(id,p);presses.delete(id);paintKeys();if(mode==='playing'&&pausedAt===null)feedback(current());}
 // The Touch Events path is authoritative on actual touch devices. Safari
 // can retarget captured PointerEvents and cancel secondary pointer streams
 // around native gestures. Each changed touch has a stable, independent ID;
 // the pointer path remains available for mouse, pen and pointer-only devices.
 const nativeTouch='ontouchstart' in root&&Number(root.navigator?.maxTouchPoints)>0;
 // Each contact owns its original key until lift/cancel. Movement
 // never ends an attack or starts another. Observe native timestamps for
 // Safari repair and optionally retain diagnostic evidence of key changes.
 function moveContact(id,point,event,touch){
  const p=presses.get(id);if(!p)return;
  if(touch)p.lastStamp=event.timeStamp;
  if(attempt){const m=keyAt(point);if(m!==p.m)diagLog('moveHit',{id,from:p.m,m,ignored:true,x:roundMs(point.clientX),y:roundMs(point.clientY),distance:Math.hypot(point.clientX-p.x,point.clientY-p.y)});}
 }
 const fromNativeTouch=e=>nativeTouch&&e.pointerType==='touch';
 keyboard.addEventListener('pointerdown',e=>{
  if(inputMode!=='touch'||mode!=='playing'||fromNativeTouch(e)||(e.pointerType!=='touch'&&e.button!==0))return;
  const m=keyAt(e);if(m==null)return;e.preventDefault();try{keyboard.setPointerCapture(e.pointerId)}catch{}down('p'+e.pointerId,m,e);
 });
 keyboard.addEventListener('pointermove',e=>{if(!fromNativeTouch(e))moveContact('p'+e.pointerId,e,e,e.pointerType==='touch')});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])keyboard.addEventListener(type,e=>{if(!fromNativeTouch(e))up('p'+e.pointerId,e)});
 keyboard.addEventListener('touchstart',e=>{
  if(inputMode!=='touch'||mode!=='playing')return;if(e.cancelable)e.preventDefault();if(!nativeTouch)return;
  for(const point of Array.from(e.changedTouches||[])){const m=keyAt(point);diagLog('touchHit',{id:'t'+point.identifier,m,x:roundMs(point.clientX),y:roundMs(point.clientY)});if(m!=null)down('t'+point.identifier,m,e,point)}
 },{passive:false});
 keyboard.addEventListener('touchmove',e=>{
  if(mode!=='playing')return;if(e.cancelable)e.preventDefault();if(!nativeTouch)return;
  for(const point of Array.from(e.changedTouches||[]))moveContact('t'+point.identifier,point,e,true);
 },{passive:false});
 for(const type of ['touchend','touchcancel'])keyboard.addEventListener(type,e=>{
  if(mode==='playing'&&e.cancelable)e.preventDefault();if(!nativeTouch)return;
  for(const point of Array.from(e.changedTouches||[]))up('t'+point.identifier,e);
 },{passive:false});
 for(const type of ['contextmenu','selectstart','gesturestart','gesturechange','gestureend','dragstart'])keyboard.addEventListener(type,e=>{if(mode==='playing'&&e.cancelable)e.preventDefault()},{passive:false});
 d.addEventListener('keydown',e=>{if(inputMode==='touch'&&mode==='playing'&&e.target.matches('.arcade-key')&&(e.key===' '||e.key==='Enter')){e.preventDefault();if(!e.repeat)down('k'+e.target.dataset.midi,+e.target.dataset.midi,e)}});
 d.addEventListener('keyup',e=>{if(inputMode==='touch'&&e.target.matches('.arcade-key')&&(e.key===' '||e.key==='Enter')){e.preventDefault();up('k'+e.target.dataset.midi,e)}});
 root.addEventListener('keydown',e=>{if(!d.open||inputMode!=='pc'||mode!=='playing'||pausedAt!==null||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.target?.closest?.('input,textarea,select,[contenteditable=true]'))return;const key=physicalKeys.get(e.code);if(!key)return;e.preventDefault();if(!e.repeat&&!([...presses].some(([id,p])=>id.startsWith('pc:')&&p.m===key.m)))down('pc:'+e.code,key.m,e);});
 root.addEventListener('keyup',e=>{const id='pc:'+e.code;if(presses.has(id)){e.preventDefault();up(id,e);}});
 root.addEventListener('blur',()=>{if(!d.open||inputMode!=='pc')return;for(const id of [...presses.keys()])if(id.startsWith('pc:'))up(id);});
 function clearActionPrompt(){
  const state=promptState;promptState=null;pausedAt=null;
  if($('arcadeConfirm').open)$('arcadeConfirm').close();
  if(state?.wasPlaying&&state.context)try{Promise.resolve(state.context.resume()).catch(()=>{});}catch{}
 }
 function pauseChoices(){
  $('arcadeConfirmTitle').textContent='Partida en pausa';
  $('arcadeConfirmText').textContent='Al reiniciar o salir se perderá el progreso de esta partida.';
  $('arcadeConfirmApply').textContent='Salir de Arcade';
  $('arcadeConfirmCancel').textContent='Continuar';
  $('arcadeConfirm').showModal();$('arcadeConfirmCancel').focus({preventScroll:true});
 }
 function askAction(action,opener){
  if(promptState||!d.open||action==='restart'&&mode!=='playing')return;
  // No active run means no unsaved performance to protect: return
  // directly from the lobby or results, including the keyboard Escape.
  if(action==='exit'&&mode!=='playing'){closeTo('home');return;}
  if(interruption){
   if(action!=='exit')return;
   promptState={action,opener,wasPlaying:true,context:audio,epoch,fromInterruption:true,suspension:interruption.suspension};
   $('arcadeConfirmTitle').textContent='¿Salir de Arcade?';$('arcadeConfirmText').textContent='Perderás el progreso actual. Tu récord anterior se conserva.';$('arcadeConfirmApply').textContent='Salir';
   pauseChoices();return;
  }
  if(pausedAt!==null)return;
  const wasPlaying=mode==='playing',context=wasPlaying?audio:null;
  // Freeze the audible clock and all game loops while the dialog is open.
  // Hide the chart with an opaque backdrop; cancellation neither fast-
  // forwards the music nor inserts artificial attacks or a partial record.
  if(wasPlaying){const t=current();if(!guardClock())return;diagLog('confirmation',{action});game.tick(scoreTime(t));feedback(t);pausedAt=t;clearInterval(timer);cancelAnimationFrame(frame);if(chart.notes.some(n=>n.linkedSources)){for(const id of [...presses.keys()])up(id);stopSound(pendingLinkedNodes(nodes.filter(n=>n.linked),audio.currentTime));}}
  else if(starting){epoch++;starting=false;checkWidth();}
  const state={action,opener,wasPlaying,context,epoch};promptState=state;
  $('arcadeConfirmTitle').textContent=action==='restart'?'¿Reiniciar partida?':'¿Salir de Arcade?';
  $('arcadeConfirmText').textContent=wasPlaying?(action==='restart'?'Perderás el progreso actual y volverás a empezar desde el principio. Tu récord anterior se conserva.':'Perderás el progreso actual. Tu récord anterior se conserva.'):'Volverás al selector de partituras. Los récords guardados se conservan.';
  $('arcadeConfirmApply').textContent=action==='restart'?'Reiniciar':'Salir';
  if(context)try{state.suspension=Promise.resolve(context.suspend());state.suspension.catch(()=>{if(promptState===state){stop();show('lobby');checkWidth();notify('No se pudo pausar el audio. La partida se ha interrumpido sin guardar una marca parcial.');}})}catch{stop();show('lobby');checkWidth();notify('No se pudo pausar el audio. La partida se ha interrumpido sin guardar una marca parcial.');return;}
  pauseChoices();
 }
 function cancelAction(){
  const state=promptState;if(!state)return;promptState=null;$('arcadeConfirm').close();
  if(!state.wasPlaying||state.fromInterruption){state.opener?.focus({preventScroll:true});return;}
  const resume=async()=>{if(state.epoch!==epoch||mode!=='playing'||!d.open)return;if(await primeOutputClock?.(audio,chart,true)===false){failed();return;}if(state.epoch!==epoch||mode!=='playing'||!d.open)return;pausedAt=null;lastDraw=-Infinity;state.opener?.focus({preventScroll:true});schedule();timer=setInterval(schedule,25);loop();};
  const failed=()=>{if(state.epoch===epoch&&d.open){stop();show('lobby');checkWidth();notify('No se pudo reanudar el audio. No se guarda una marca parcial.');}};
  try{Promise.resolve(state.context.resume()).then(resume,failed)}catch{failed()}
 }
 function applyAction(){const state=promptState;if(!state)return;const restart=state.action==='restart';stop();if(restart&&d.open&&!rotatedPhone()){show('lobby');startGame()}else closeTo('home');}
 $('arcadeEditMidi').onclick=()=>{if(mode!=='lobby'||starting||!onEditMidi||!canEditMidi?.(catalogPieceId))return;const id=catalogPieceId;d.addEventListener('close',()=>{Promise.resolve(onEditMidi(id)).catch(e=>notify(e?.message||'No se pudo abrir el MIDI.'));},{once:true});closeTo('catalog');};
 $('arcadeEditMetadata').onclick=()=>{if(mode!=='lobby'||starting||!onEditMetadata||!canEditMetadata?.(catalogPieceId))return;const id=catalogPieceId;d.addEventListener('close',()=>{Promise.resolve(onEditMetadata(id)).catch(e=>notify(e?.message||'No se pudieron editar los datos.'));},{once:true});closeTo('catalog');};
 $('arcadeChangeTrack').onclick=()=>{if(mode!=='lobby'||starting||!onChangeTrack||!canChangeTrack?.(catalogPieceId))return;const id=catalogPieceId;d.addEventListener('close',()=>{Promise.resolve(onChangeTrack(id)).catch(e=>notify(e?.message||'No se pudo cambiar la pista principal.'));},{once:true});closeTo('catalog');};
 $('arcadeEditMelody').onclick=()=>{
  if(mode!=='lobby'||starting||!onEdit||!canEdit?.(catalogPieceId))return;
  const id=catalogPieceId;d.addEventListener('close',()=>{Promise.resolve(onEdit(id)).catch(e=>notify(e?.message||'No se pudo abrir la melodía.'));},{once:true});closeTo('catalog');
 };
 $('arcadeExit').onclick=() => askAction('exit',$('arcadeExit'));
 $('arcadeRestart').onclick=()=>{if(promptState){promptState.action='restart';applyAction();}};
 $('arcadeToScores').onclick=()=>{if(promptState){stop();closeTo('scores');}};
 $('arcadeBack').onclick=()=>closeTo('catalog');
 $('arcadeLibraryBack').onclick=()=>{if(mode==='lobby')closeTo('catalog');};
 $('arcadeConfirmCancel').onclick=cancelAction;$('arcadeConfirmApply').onclick=applyAction;
 $('arcadeConfirm').addEventListener('cancel',e=>{e.preventDefault();e.stopPropagation();cancelAction()});
 $('arcadeStart').onclick=$('arcadeRetry').onclick=startGame;
 $('arcadeExportParc').hidden=typeof onExport!=='function';$('arcadeExportParc').onclick=()=>{if(mode==='lobby'&&!starting)onExport?.(catalogPieceId,fullChart?.code)};
 $('arcadeShare').onclick=async()=>{if(!result)return;const text=chart.title+' · Arcade'+(chart.variant==='compact'?' compacto':'')+' · '+inputLabel(inputMode)+' '+fmt(result.points)+'/10.000 puntos · Racha '+result.best+' · Reto '+chart.code;try{if(navigator.share){await navigator.share({text});return}await navigator.clipboard.writeText(text);$('arcadeShareStatus').textContent='Resultado copiado.';$('arcadeShareStatus').hidden=false}catch(e){if(e?.name!=='AbortError'){$('arcadeShareStatus').textContent='No se pudo compartir el resultado.';$('arcadeShareStatus').hidden=false}}};
 d.addEventListener('cancel',e=>{e.preventDefault();if(e.target!==d)return;if(promptState)cancelAction();else if(mode==='playing')askAction('exit',$('arcadeExit'));else closeTo('catalog')});d.addEventListener('close',()=>{if(!d.open){const target=closeTarget;closeTarget='catalog';stop();mode='idle';onClose?.(target)}});
 function showInterrupted(){
  if(!interruption||document.hidden||promptState||!d.open||rotatedPhone())return;
  $('arcadeInterruptedMessage').textContent=interruption.failed?'El reloj de audio no se ha podido conservar. Tu récord anterior sigue intacto; no se guardará una marca parcial.':'Tu progreso sigue aquí. Continúa cuando estés preparado.';
  $('arcadeInterruptedContinue').disabled=!!interruption.failed;
  if(!$('arcadeInterrupted').open)$('arcadeInterrupted').showModal();
 }
 function interruptGame(){
  if(mode==='tuning'){stop();checkWidth();return;}
  if(!d.open||mode!=='playing'||interruption)return;
  // A confirmation already owns the suspended clock. Reuse its paused point
  // and do not resume automatically when the app returns.
  const at=pausedAt??current();if(!guardClock())return;const context=audio,state={epoch,audio:context,at:context.currentTime,failed:false};
  diagLog('interruption',{reason:document.hidden?'hidden':'pagehide'});interruption=state;pausedAt=at;clearInterval(timer);cancelAnimationFrame(frame);
  for(const id of [...presses.keys()])up(id);stopSound(pendingLinkedNodes(nodes.filter(n=>n.linked),context.currentTime));feedback(at);
  if(promptState){
   const confirmation=promptState;promptState=null;if($('arcadeConfirm').open)$('arcadeConfirm').close();
   state.suspension=confirmation.suspension||Promise.resolve();
  }else try{state.suspension=Promise.resolve(context.suspend());}catch{state.failed=true;state.suspension=Promise.resolve();}
  state.suspension=state.suspension.then(()=>{if(Math.abs(context.currentTime-state.at)>.14||context.state==='closed')state.failed=true;showInterrupted()},()=>{state.failed=true;showInterrupted()});
  showInterrupted();
 }
 $('arcadeInterruptedContinue').onclick=async()=>{
  const state=interruption;if(!state||state.failed||state.resuming||document.hidden||rotatedPhone())return;
  state.resuming=true;
  try{await state.suspension;if(state!==interruption||state.epoch!==epoch||state.failed||Math.abs(state.audio.currentTime-state.at)>.14)throw Error('Reloj interrumpido');
   await state.audio.resume();if(state!==interruption||state.epoch!==epoch)return;
   if(document.hidden||rotatedPhone()){state.resuming=false;state.suspension=Promise.resolve(state.audio.suspend());return;}
   if(state.audio.state!=='running')throw Error('Audio no disponible');
   if(await primeOutputClock?.(audio,chart,true)===false)throw Error('Reloj interrumpido');if(state!==interruption||state.epoch!==epoch)return;
   interruption=null;pausedAt=null;$('arcadeInterrupted').close();lastDraw=-Infinity;schedule();timer=setInterval(schedule,25);loop();
  }catch{if(state===interruption){state.failed=true;state.resuming=false;showInterrupted();}}
 };
 $('arcadeInterruptedExit').onclick=()=>askAction('exit',$('arcadeInterruptedExit'));
 $('arcadeInterrupted').addEventListener('cancel',e=>{e.preventDefault();e.stopPropagation()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)interruptGame();else showInterrupted();});
 root.addEventListener('pagehide',interruptGame);
 root.addEventListener('pageshow',showInterrupted);
 function interruptRotation(){
  const active=mode==='playing',pending=starting;
  if(active){
   interruptGame();
   $('arcadeRotateNotice').hidden=false;
  }else if(pending)stop();
  checkWidth();
 }
 function handleSize(){
  if(!d.open)return;
  if(rotatedPhone()){if(interruption){syncOrientation();return}interruptRotation();return}
  if(interruption){syncOrientation();sizeKeys();showInterrupted();return;}
  if(mode==='playing'){if(!checkWidth())interruptGame();else sizeKeys()}else{if(mode==='tuning')sizeKeys();if(mode==='lobby'&&!starting)refreshDeviceChart();checkWidth();}
 }
 root.addEventListener('resize',handleSize);

 function setLobbyChart(c){
  const debug=readDebug?.()===true;$('arcadeDebugOption').hidden=!debug;
  if(!debug||diagnostic&&diagnostic.code!==c.code){diagnostic=null;attempt=null;$('arcadeDiagnosticEnabled').checked=false;}
  chart?.stopHarmonyPreview?.();chart=c;displayRegister=inputMode==='pc'||phoneDevice&&inputMode==='touch'?keyboardRegister(c.register):c.register;physicalKeys=inputMode==='pc'?computerKeyMap(displayRegister):new Map();syncInput();waitPulses=waitPulseTimes(c);waitFinale=waitingFinale(c,waitPulses);
  const compact=c.variant==='compact',capacity=c.compactCapacity??12;
  $('arcadeTitle').textContent=compact?'Arcade compacto':'Arcade';
  $('arcadeIntroTitle').textContent=c.title;$('arcadeTimbre').textContent=c.nativeMidi?'Piano · Acompañamiento MIDI '+(c.nativeMidi.edited?'editado':'original')+' (MS Basic completo)':'Timbre: Piano';
  $('arcadeDetails').textContent=(c.linkedArcade?'Versión Arcade vinculada · ':'')+Math.round(c.bpm)+' ppm de inicio · '+c.notes.length+' notas · '+name(c.register.lo)+'–'+name(c.register.hi)+(c.ornamentCount?' · '+c.ornamentCount+' floreos asistidos':'');
  $('arcadeCompactChoice').hidden=!compact;
  if(compact){$('arcadeCompactChoice').querySelector('strong').textContent='Teclado compacto · '+capacity+' teclas blancas';$('arcadeCompactHint').textContent='Registro adaptado automáticamente para '+(inputMode==='pc'?'este teclado del ordenador':phoneDevice?'este móvil':'esta pantalla')+'. '+c.notes.length+' notas para tocar · '+c.foldedCount+' recolocadas por octava (↑/↓).'+(c.manualCompact?' Adaptación personalizada.':'')+' Suenan en su altura original. Récord independiente.';}
  $('arcadeRankHeading').textContent=$('arcadeResultRankHeading').textContent=(compact?'Récords · Compacto':'Récords')+' · '+inputLabel(inputMode);
  $('arcadeBackingOption').hidden=!!c.nativeMidi||!c.backing.length;
  $('arcadeExpressiveBacking').checked=root.PracticaOutput?.get?.().expressive!==false;
  let harmony=$('arcadeHarmony');if(!harmony){harmony=document.createElement('section');harmony.id='arcadeHarmony';$('arcadeLobbyRules').after(harmony);}
  harmony.hidden=!c.harmonyControls;harmony.replaceChildren();c.harmonyControls?.(harmony);
  printRanks('arcadeRanks');
  const old1=ranks(c.previousCode).length,old2=ranks(c.previousProgressCode).length,old3=ranks(c.previousHoldCode).length,old4=ranks(c.previousNoPenaltyCode).length,old5=ranks(c.previousRecoveryCode).length,old6=ranks(c.previousGoldCode).length,old7=ranks(c.previousTouchCode).length,old8=ranks(c.previousGraceCode).length,old9=ranks(c.previousLockCode).length,old10=ranks(c.previousMonoCode).length;$('arcadeLegacy').hidden=c.variant==='compact'||!old1&&!old2&&!old3&&!old4&&!old5&&!old6&&!old7&&!old8&&!old9&&!old10;$('arcadeLegacy10Wrap').hidden=!old10;if(old10)printRanks('arcadeLegacy10Ranks',c.previousMonoCode);$('arcadeLegacy9Wrap').hidden=!old9;if(old9)printRanks('arcadeLegacy9Ranks',c.previousLockCode);$('arcadeLegacy8Wrap').hidden=!old8;if(old8)printRanks('arcadeLegacy8Ranks',c.previousGraceCode);$('arcadeLegacy7Wrap').hidden=!old7;if(old7)printRanks('arcadeLegacy7Ranks',c.previousTouchCode);$('arcadeLegacy6Wrap').hidden=!old6;if(old6)printRanks('arcadeLegacy6Ranks',c.previousGoldCode);$('arcadeLegacy5Wrap').hidden=!old5;if(old5)printRanks('arcadeLegacy5Ranks',c.previousRecoveryCode);$('arcadeLegacy4Wrap').hidden=!old4;if(old4)printRanks('arcadeLegacy4Ranks',c.previousNoPenaltyCode);$('arcadeLegacy1Wrap').hidden=!old1;$('arcadeLegacy2Wrap').hidden=!old2;$('arcadeLegacy3Wrap').hidden=!old3;if(old1)printRanks('arcadeLegacyRanks',c.previousCode);if(old2)printRanks('arcadeLegacy2Ranks',c.previousProgressCode);if(old3)printRanks('arcadeLegacy3Ranks',c.previousHoldCode);
  checkWidth();
 }
 function refreshDeviceChart(force=false){
  if(!fullChart)return;
  const capacity=inputCapacity(inputMode);
  if(!force&&capacity===challengeCapacity)return;
  challengeCapacity=capacity;const selected=deviceChart(fullChart,capacity);compactVariant=selected.variant==='compact'?selected:null;
  setLobbyChart(selected);
 }
 function open(c,pieceId=null){
  stop();fullChart=c;
  $('arcadeRotateNotice').hidden=true;catalogPieceId=pieceId;mode='idle';
  refreshDeviceChart(true);refreshFx();
  $('arcadeStart').disabled=$('arcadeRetry').disabled=false;
  $('arcadeEditMetadata').hidden=!(onEditMetadata&&canEditMetadata?.(catalogPieceId));
  $('arcadeEditMelody').hidden=!(onEdit&&canEdit?.(catalogPieceId));$('arcadeChangeTrack').hidden=!(onChangeTrack&&canChangeTrack?.(catalogPieceId));$('arcadeEditMidi').hidden=!(onEditMidi&&canEditMidi?.(catalogPieceId));
  show('lobby');$('arcadeLobbyOptions').open=false;$('arcadeLobbyRules').open=false;$('arcadeLobby').scrollTop=0;
  $('arcadeTimbre').textContent=chart.nativeMidi?'Piano · Acompañamiento MIDI '+(chart.nativeMidi.edited?'editado':'original')+' (MS Basic completo)':'Timbre: Piano';$('arcadeBackingOption').hidden=!!chart.nativeMidi||!chart.backing.length;d.showModal();checkWidth();requestAnimationFrame(checkWidth);if(inputMode==='midi')loadMidiDevices();
 }
 return {open,active:()=>d.open,input:()=>inputMode};
}
return {ARCADE_TAIL_SECONDS,arcadeTailEnd,arcadeTailMidiEvents,nativeMidiCompatible,nativeMidiPlan,nativeNoteEditsShape,applyNativeNoteEdits,nativeNoteRevision,nativeCustomShape,nativeCustomTargets,syncNativeCustomNotes,repairTouchAttack,RULES,MAX_POINTS,MIN_WHITE,arcadePhone,devicePhone,deviceTablet,deviceCapacity,deviceChart,capacityForViewport,TABLET_WHITE,desktopKeyboardWidth,keyboardRegister,computerKeyMap,defaultInput,inputCapacity,inputLabel,recordInput,compactRange,compactChart,compactAutomatic,phraseMetricBoundaries,compactWindows,compactWindowFor,validCompactMap,sameCompactMap,foldPitch,phraseOctaves,soundingPitch,fastFloreos,ornamentChart,ornamentEvents,linkedEvents,linkedPlaybackPlan,pendingLinkedNodes,audioRole,mixArcadeBacking,ARCADE_MIX,performanceRating,expressiveBacking,melody,monophonicTargets,continuationEvents,countIn,register,challenge,judge,arcadeMeasures,arcadeDifficulty,repeatGeometry,jumpRelease,waitPulseTimes,waitingPulse,waitingFinale,finaleLight,arcadeTrail,drawArcadeTrails,FX_BURN_TIME,arcadeEffects,FX_LIMIT,FX_RINGS,FX_CELEBRATIONS,celebrate,mount};
});
