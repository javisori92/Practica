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
    if(!old||old.duration<duration)events.set(key,{beat,duration,midi,timbre,...(n.playback?{playback:n.playback}:{}),...(n.expr?{expr:n.expr}:{}),...(n.voiceKey?{voiceKey:n.voiceKey}:{}),...(track.ensemble?{ensemble:true,trackId:track.trackId,volume:track.volume??100,velocity:n.playback?.velocity??79,percussion:!!track.percussion,program:n.playback?.program??null}:{})});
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
 // Use the same conservative harmonic processing as Arcade on piano
 // accompaniment only. Map the resulting envelopes back to score beats;
 // neither written practice targets nor the metric clock are changed.
 function express(events,{clock,offset=0,explicitPedal=false,plan,enhance,enabled=true}={}){
  if(!enabled||!clock?.secAt||!clock?.beatAt||!plan||!enhance)return events;
  const piano=events.filter(n=>!n.percussion&&n.timbre==='piano');
  if(!piano.length)return events;
  const endBeat=events.reduce((max,n)=>Math.max(max,n.beat+n.duration,Number.isFinite(n.playback?.sustainUntil)?n.playback.sustainUntil-offset:0),0);
  const planned=plan(piano,b=>clock.secAt(b),endBeat,offset),done=enhance({clock,endBeat,explicitPedal},planned,true);
  const mapped=new Map(done.map(e=>[e.note,{...e.note,duration:Math.max(.001,clock.beatAt(e.end)-e.note.beat),expression:{gain:e.gain,endGain:e.endGain,release:e.release,legatoIn:e.legatoIn,legatoOut:e.legatoOut,quickDecay:e.quickDecay}}]));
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
 return Object.freeze({prepare,create,reduceChords,express});
});
