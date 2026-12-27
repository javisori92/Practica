/* Mini-staves use the actual vector glyphs exported by the bundled MuseScore
   renderer. The same native clefs, notehead, gap and line thickness are
   retained; only the unused measure length and page margins are removed. */
(function(root,factory){
 const native=typeof module==='object'&&module.exports?require('./piano-key-native-glyphs.js'):root.PracticaNativeKeyGlyphs;
 const api=factory(native);if(typeof module==='object'&&module.exports)module.exports=api;else root.PracticaKeyStaff=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(native){
 'use strict';
 const steps=[0,-1,1,-1,2,3,-1,4,-1,5,-1,6],diatonic=m=>7*Math.floor(m/12)+steps[m%12];
 const WIDTH=6.7,MIN_WIDTH=34,BASE_STAFF_WIDTH=6.45;
 // Bounds measured from the exact native paths, in units of staff spaces.
 // The treble clef extends outside the five lines, unlike the bass clef.
 const clefBounds={treble:[-1.449,5.665],bass:[-.004,3.469]};
 function describe(m,requested){
  if(!Number.isInteger(m)||m<0||m>127||steps[m%12]<0)return [];
  const clefs=Array.isArray(requested)&&requested.length?[...new Set(requested.filter(c=>c==='treble'||c==='bass'))]:m===60?['treble','bass']:[m<60?'bass':'treble'];
  return clefs.map(clef=>{
   let written=m,shift=0;
   if(clef==='treble'){while(written>84){written-=12;shift++}while(written<55){written+=12;shift--}}
   else {while(written<36){written+=12;shift--}while(written>72){written-=12;shift++}}
   const position=diatonic(written)-diatonic(clef==='treble'?64:43);
   const ledger=[];
   if(position<0)for(let p=-2;p>=position;p-=2)ledger.push(p);
   if(position>8)for(let p=10;p<=position;p+=2)ledger.push(p);
   const n=Math.abs(shift),octave=n===0?'':n===1?(shift>0?'8va':'8vb'):n===2?(shift>0?'15ma':'15mb'):(7*n+1)+(shift>0?'ma':'mb');
   return {clef,written,shift,position,ledger,octave};
  });
 }
 const y=p=>4-p*.5;
 function bounds(d){
  const at=y(d.position),cb=clefBounds[d.clef],font=1.04;
  // Do not clip the native treble descender, extreme ledger lines or marks.
  const baseline=d.shift>0?at-.83:at+1.6;
  const min=Math.min(-.06,cb[0],at-.544,d.octave&&d.shift>0?baseline-font:Infinity)-.17;
  const max=Math.max(4.06,cb[1],at+.537,d.octave&&d.shift<0?baseline+.22:0)+.17;
  return {min,max,height:max-min,baseline,font};
 }
 const ratio=(m,clefs)=>describe(m,clefs).reduce((sum,d)=>sum+bounds(d).height/WIDTH,0);
 function layout(width,freeHeight,hasMiddleC,names,screenWidth,screenHeight,midis,clefsFor){
  const nameSize=names?Math.min(20,Math.max(14,width*.23)):0;
  // Use one viewBox for every visible key, so all five staff lines share
  // the same baseline even when notes or octave marks extend the bounds.
  const pitches=Array.isArray(midis)&&midis.length?midis:hasMiddleC?[60]:[21,108,76,43];
  const entries=pitches.map(m=>describe(m,clefsFor?.(m))).filter(a=>a.length);
  const extents=entries.flat().map(bounds);
  const min=Math.min(-.23,...extents.map(b=>b.min)),max=Math.max(4.23,...extents.map(b=>b.max));
  const frame={min,max,height:max-min},rows=Math.max(1,...entries.map(a=>a.length));
  const r=frame.height/WIDTH*rows;
  const staffWidth=Math.min(82,width-8,(freeHeight-nameSize-10)/Math.max(r,1));
  return {fits:Math.min(screenWidth,screenHeight)>=550&&width>=44&&staffWidth>=MIN_WIDTH,staffWidth,nameSize,frame,staffHeight:r*staffWidth};
 }
 function fits(...args){return layout(...args).fits}
 function staff(d,frame){
  const g=native?.[d.clef];if(!g)return '';
  const b=bounds(d),viewport=frame||b,at=y(d.position);
  const lines=Array.from({length:5},(_,i)=>'<path d="M0 '+i+'H'+BASE_STAFF_WIDTH+'"/>').join('');
  const ledger=d.ledger.map(p=>'<path d="M'+(g.noteX-g.ledgerBefore)+' '+y(p)+'H'+(g.noteX+g.ledgerAfter)+'"/>').join('');
  const mark=d.octave?'<text class="native-octave-mark" x="'+(g.noteX+.7459)+'" y="'+b.baseline+'" text-anchor="middle" font-family="Arial,sans-serif" font-size="'+b.font+'" font-weight="700" fill="currentColor">'+d.octave+'</text>':'';
  return '<svg class="key-mini-staff native-key-staff" viewBox="-.125 '+viewport.min+' '+WIDTH+' '+viewport.height+'" width="'+WIDTH+'" height="'+viewport.height+'" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><g class="native-staff-lines" fill="none" stroke="currentColor" stroke-width="'+g.staffStroke+'">'+lines+'</g><g class="native-ledger-lines" fill="none" stroke="currentColor" stroke-width="'+g.ledgerStroke+'">'+ledger+'</g><path class="native-key-clef" fill="currentColor" transform="translate('+g.clefX+' '+g.clefY+') scale('+g.clefScale+')" d="'+g.clefPath+'"/><path class="native-key-note" fill="currentColor" transform="translate('+g.noteX+' '+at+') scale('+g.noteScale+')" d="'+g.notePath+'"/>'+mark+'</svg>';
 }
 function markup(m,clefs,frame){return describe(m,clefs).map(d=>staff(d,frame)).join('')}
 // The printed clef is determined by the actual written staff, not by MIDI
 // pitch. Extract a timeline before practice, including changes within bars.
 function readClefTimeline(doc,measureStarts){
  const child=(n,key)=>Array.from(n?.children||[]).find(e=>e.localName===key);
  const children=(n,key)=>Array.from(n?.children||[]).filter(e=>e.localName===key);
  const root=doc?.documentElement,events=new Map(),parts=new Map();
  if(!root||!Array.isArray(measureStarts))return events;
  if(root.localName==='score-partwise')for(const [i,p] of children(root,'part').entries())parts.set(p.getAttribute('id')||'P'+(i+1),children(p,'measure'));
  else if(root.localName==='score-timewise')for(const [j,m] of children(root,'measure').entries())for(const [i,p] of children(m,'part').entries()){const id=p.getAttribute('id')||'P'+(i+1);if(!parts.has(id))parts.set(id,[]);parts.get(id)[j]=p;}
  for(const [id,bars] of parts){
   let div=1;
   for(const [i,bar] of bars.entries()){
    if(!bar||!Number.isFinite(measureStarts[i]))continue;
    let at=0;
    for(const n of bar.children){
     if(n.localName==='attributes'){
      const d=child(n,'divisions');if(d&&Number(d.textContent)>0)div=Number(d.textContent);
      for(const c of children(n,'clef')){
       const sign=child(c,'sign')?.textContent,line=Number(child(c,'line')?.textContent);
       const clef=sign==='G'&&line===2?'treble':sign==='F'&&line===4?'bass':null;
       const key=id+':'+(c.getAttribute('number')||'1');if(!events.has(key))events.set(key,[]);
       events.get(key).push({beat:measureStarts[i]+at,clef});
      }
     }else if(['note','backup','forward'].includes(n.localName)){
      const dur=Number(child(n,'duration')?.textContent||0)/div;
      if(Number.isFinite(dur)&&dur>=0&&!(n.localName==='note'&&(child(n,'chord')||child(n,'grace'))))at+=(n.localName==='backup'?-1:1)*dur;
     }
    }
   }
  }
  for(const arr of events.values())arr.sort((a,b)=>a.beat-b.beat);
  return events;
 }
 function clefAt(events,voiceKey,beat){
  const key=String(voiceKey||'').split(':').slice(0,-1).join(':'),a=events.get(key)||[];
  let lo=0,hi=a.length;while(lo<hi){const mid=(lo+hi)>>1;if(a[mid].beat<=beat+1e-5)lo=mid+1;else hi=mid;}
  return a[lo-1]?.clef||null;
 }
 function choices(state,m){return state?.overrides?.[m]|| (state?.uniform?[state.uniform]:state?.boundary!=null?(state.boundary===59&&m===60?['treble','bass']:[m<=state.boundary?'bass':'treble']):undefined)}
 // Precompute only changes that the written notes actually require. In a
 // two-hand overlap, move the boundary minimally; a crossing chord can
 // carry per-key overrides (or both clefs for a written unison).
 function plan(records,{single=false}={}){
  const ordered=records.filter(n=>Number.isFinite(n.beat)&&Number.isInteger(n.midi)&&['treble','bass'].includes(n.clef)).sort((a,b)=>a.beat-b.beat||a.midi-b.midi);
  if(!ordered.length)return [];
  const all=new Set(ordered.map(n=>n.clef));
  const allBass=ordered.filter(n=>n.clef==='bass').map(n=>n.midi),allTreble=ordered.filter(n=>n.clef==='treble').map(n=>n.midi);
  // In the exposed keyboard the pitches outside a hand's range still use
  // the appropriate clef; preserve the written clefs of the actual notes.
  const bassTop=allBass.length?Math.max(...allBass):-1,trebleBottom=allTreble.length?Math.min(...allTreble):128;
  const initialBoundary=allTreble.length?trebleBottom-1:bassTop;
  if(all.size===1||bassTop<trebleBottom)return [{beat:0,boundary:initialBoundary,overrides:initialBoundary===59&&allTreble.includes(60)?{60:['treble']}: {}}];
  const groups=[];
  for(const n of ordered){let g=groups.at(-1);if(!g||Math.abs(n.beat-g.beat)>1e-5){g={beat:n.beat,by:new Map()};groups.push(g)}if(!g.by.has(n.midi))g.by.set(n.midi,new Set());g.by.get(n.midi).add(n.clef);}
  const out=[];let state={beat:0,boundary:Math.max(-1,Math.min(127,initialBoundary)),overrides:{}};
  for(const [index,g] of groups.entries()){
   const c=new Set([...g.by.values()].flatMap(x=>[...x]));
   let next=state;
   if(single&&c.size===1){const clef=[...c][0]; const boundary=clef==='treble'?Math.min(...g.by.keys())-1:Math.max(...g.by.keys());if(state.boundary!==boundary)next={beat:g.beat,boundary,overrides:{}};}
   else{
    const exact=Array.from(g.by).every(([m,v])=>{const shown=choices(state,m)||[];return shown.length===v.size&&shown.every(s=>v.has(s))});
    if(!exact||index===0){
     const bass=Array.from(g.by).filter(([,v])=>v.has('bass')).map(([m])=>m),treble=Array.from(g.by).filter(([,v])=>v.has('treble')).map(([m])=>m);
     const low=bass.length?Math.max(...bass):-1,high=treble.length?Math.min(...treble)-1:127;
     let boundary=state.boundary??59;
     if(low<=high)boundary=Math.max(low,Math.min(high,boundary));
     else {
      let best=Infinity,chosen=boundary;
      for(let b=-1;b<=127;b++){const wrong=[...g.by].filter(([m,v])=>!v.has(m<=b?'bass':'treble')).length;const cost=wrong*200+Math.abs(b-boundary);if(cost<best){best=cost;chosen=b}}boundary=chosen;
     }
     const overrides=boundary===state.boundary&&!state.uniform?{...state.overrides}:{};
     for(const [m,v] of g.by){const base=boundary===59&&m===60?['treble','bass']:[m<=boundary?'bass':'treble'];if(base.length===v.size&&base.every(x=>v.has(x)))delete overrides[m];else overrides[m]=['treble','bass'].filter(x=>v.has(x));}
     if(state.boundary!==boundary||state.uniform||JSON.stringify(overrides)!==JSON.stringify(state.overrides))next={beat:g.beat,boundary,overrides};
    }
   }
   if(index===0||next!==state){if(index===0)next={...next,beat:0};out.push(next);state=next;}
  }
  return out;
 }
 function contextAt(segments,beat){let lo=0,hi=segments.length;while(lo<hi){const mid=(lo+hi)>>1;if(segments[mid].beat<=beat+1e-5)lo=mid+1;else hi=mid}return segments[lo-1]||null;}

 return {describe,fits,layout,markup,bounds,readClefTimeline,clefAt,plan,choices,contextAt};
});
