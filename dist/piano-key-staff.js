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
 function describe(m,requested,exact=false){
  if(!Number.isInteger(m)||m<0||m>127||steps[m%12]<0)return [];
  const clefs=Array.isArray(requested)&&requested.length?[...new Set(requested.filter(c=>c==='treble'||c==='bass'))]:[m<60?'bass':'treble'];
  return clefs.map(clef=>{
   // Written pitches must match their score. Only unused extreme keys
   // in the ordinary register may retain the optional compact octave
   // indication; crossings of middle C always keep true ledger lines.
   let written=m,shift=0;
   if(!exact){
    if(clef==='treble'){while(written>84){written-=12;shift++}}
    else {while(written<36){written+=12;shift--}}
   }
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
  // Include the complete native clef, notehead and all ledger lines, plus
  // the optional compact mark of an unused extreme guide.
  const baseline=d.shift>0?at-.83:at+1.6;
  const min=Math.min(-.06,cb[0],at-.544,d.octave&&d.shift>0?baseline-font:Infinity)-.17;
  const max=Math.max(4.06,cb[1],at+.537,d.octave&&d.shift<0?baseline+.22:0)+.17;
  return {min,max,height:max-min,baseline,font};
 }
 const ratio=(m,clefs)=>describe(m,clefs).reduce((sum,d)=>sum+bounds(d).height/WIDTH,0);
 function layout(width,freeHeight,hasMiddleC,names,screenWidth,screenHeight,midis,clefsFor,exactFor){
  let nameSize=names?Math.min(20,Math.max(14,width*.23)):0;
  // Use one viewBox for every visible key, so all five staff lines share
  // the same baseline even when real ledger lines extend the bounds.
  const pitches=Array.isArray(midis)&&midis.length?midis:hasMiddleC?[60]:[21,108,76,43];
  const entries=pitches.map(m=>describe(m,clefsFor?.(m),exactFor?.(m)===true)).filter(a=>a.length);
  const wholeFrame=entries=>{
   const extents=entries.map(bounds),min=Math.min(-.23,...extents.map(b=>b.min)),max=Math.max(4.23,...extents.map(b=>b.max));
   return {min,max,height:max-min};
  };
  const ds=entries.flat(),frame=wholeFrame(ds),rows=Math.max(1,...entries.map(a=>a.length));
  // Shared per-clef row geometry avoids repeating unused ledger height on
  // both rows during a simultaneous hand crossing. Each clef aligns with
  // every instance of that same clef, and all solfège names share a row.
  if(rows>1)frame.rows=['treble','bass'].map(clef=>({...wholeFrame(ds.filter(d=>d.clef===clef)),clef}));
  const r=(frame.rows?frame.rows.reduce((sum,row)=>sum+row.height,0):frame.height)/WIDTH;
  // Real octave extremes can need more vertical staff spaces. Scale the
  // entire common frame proportionally; never crop or transpose just one
  // key. A 28px miniature still gives more than 4px per staff space, but
  // keep the normal readability threshold and the small-phone policy.
  const deep=(frame.rows?Math.max(...frame.rows.map(row=>row.height)):frame.height)>10;
  const minWidth=deep?28:MIN_WIDTH,minKeyWidth=deep?36:44;
  const footer=hasMiddleC?centerLabelHeight(width):0,padding=deep?8:10;
  const available=()=>Math.min(82,width-8,Math.max(0,freeHeight-nameSize-padding-footer)/Math.max(r,1));
  if(deep&&names&&available()<minWidth){nameSize=Math.max(11,nameSize-Math.min(3,Math.max(0,minWidth*Math.max(r,1)-(freeHeight-nameSize-padding-footer))));}
  const staffWidth=available();
  return {fits:Math.min(screenWidth,screenHeight)>=550&&width>=minKeyWidth&&staffWidth>=minWidth,staffWidth,nameSize,frame,staffHeight:r*staffWidth};
 }
 // Reserve the same row for every key, not only C4, so their staves and
 // optional solfège names remain horizontally aligned.
 const centerLabelSize=width=>Math.max(4,Math.min(8,Number(width)*.28||4));
 const centerLabelHeight=width=>centerLabelSize(width)+1;
 function fits(...args){return layout(...args).fits}
 function staff(d,frame){
  const g=native?.[d.clef];if(!g)return '';
  const b=bounds(d),viewport=frame||b,at=y(d.position);
  const lines=Array.from({length:5},(_,i)=>'<path d="M0 '+i+'H'+BASE_STAFF_WIDTH+'"/>').join('');
  const ledger=d.ledger.map(p=>'<path d="M'+(g.noteX-g.ledgerBefore)+' '+y(p)+'H'+(g.noteX+g.ledgerAfter)+'"/>').join('');
  const mark=d.octave?'<text class="native-octave-mark" x="'+(g.noteX+.7459)+'" y="'+b.baseline+'" text-anchor="middle" font-family="Arial,sans-serif" font-size="'+b.font+'" font-weight="700" fill="currentColor">'+d.octave+'</text>':'';
  return '<svg class="key-mini-staff native-key-staff" data-clef="'+d.clef+'" viewBox="-.125 '+viewport.min+' '+WIDTH+' '+viewport.height+'" width="'+WIDTH+'" height="'+viewport.height+'" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><g class="native-staff-lines" fill="none" stroke="currentColor" stroke-width="'+g.staffStroke+'">'+lines+'</g><g class="native-ledger-lines" fill="none" stroke="currentColor" stroke-width="'+g.ledgerStroke+'">'+ledger+'</g><path class="native-key-clef" fill="currentColor" transform="translate('+g.clefX+' '+g.clefY+') scale('+g.clefScale+')" d="'+g.clefPath+'"/><path class="native-key-note" fill="currentColor" transform="translate('+g.noteX+' '+at+') scale('+g.noteScale+')" d="'+g.notePath+'"/>'+mark+'</svg>';
 }
 function markup(m,clefs,frame,exact=false){
  const ds=describe(m,clefs,exact);
  if(!ds.length)return '';
  if(frame?.rows)return frame.rows.map(row=>{
   const d=ds.find(x=>x.clef===row.clef);
   return d?staff(d,row):'<svg class="key-mini-staff native-key-staff-spacer" width="'+WIDTH+'" height="'+row.height+'" viewBox="0 0 '+WIDTH+' '+row.height+'" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"></svg>';
  }).join('');
  return ds.map(d=>staff(d,frame)).join('');
 }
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
 // One contiguous bass region and one contiguous treble region. In a
 // genuinely simultaneous crossing they can overlap; when a note is no
 // longer shared, return to a single clef instead of alternating isolated
 // white keys. Every written onset remains readable in its authored clef.
 function choices(state,m){
  if(!state)return undefined;
  if(state.overlap&&m>=state.overlap[0]&&m<=state.overlap[1])return ['treble','bass'];
  return [m<=state.boundary?'bass':'treble'];
 }
 function plan(records,{single=false}={}){
  const ordered=records.filter(n=>Number.isFinite(n.beat)&&Number.isInteger(n.midi)&&['treble','bass'].includes(n.clef)).sort((a,b)=>a.beat-b.beat||a.midi-b.midi);
  if(!ordered.length)return [];
  let trebleLow=60,bassHigh=59;
  const groups=[];
  for(const n of ordered){
   if(n.clef==='treble')trebleLow=Math.min(trebleLow,n.midi);
   else bassHigh=Math.max(bassHigh,n.midi);
   let g=groups.at(-1);if(!g||Math.abs(n.beat-g.beat)>1e-5){g={beat:n.beat,minTreble:Infinity,maxBass:-Infinity};groups.push(g)}
   if(n.clef==='treble')g.minTreble=Math.min(g.minTreble,n.midi);else g.maxBass=Math.max(g.maxBass,n.midi);
  }
  // Respect globally known single-sided crossings even when their first
  // attack occurs later. If both extend across C, prefer the clef required
  // by the first crossing and maintain it until written evidence conflicts.
  const firstCross=ordered.find(n=>n.clef==='treble'?n.midi<60:n.midi>=60);
  const preferred=trebleLow<60&&(bassHigh<60||firstCross?.clef==='treble')?trebleLow-1:bassHigh;
  let state={beat:0,boundary:preferred,overlap:null},out=[state];
  for(const g of groups){
   let boundary=state.boundary,overlap=null;
   if(g.minTreble<=g.maxBass){
    // Both clefs are necessary simultaneously. Use two complete ranges
    // only over the actual conflicting interval, not disconnected glyphs.
    boundary=g.minTreble-1;overlap=[g.minTreble,g.maxBass];
   }else{
    const lower=g.maxBass,upper=g.minTreble-1;
    if(state.overlap){
     // Once the simultaneous ambiguity ends, favor the newly active stave.
     boundary=Number.isFinite(g.minTreble)&&!Number.isFinite(g.maxBass)?Math.min(preferred,upper):Number.isFinite(g.maxBass)&&!Number.isFinite(g.minTreble)?Math.max(preferred,lower):preferred;
    }
    if(boundary<lower)boundary=Math.max(bassHigh,lower);
    if(boundary>upper)boundary=Math.min(trebleLow-1,upper);
    boundary=Math.max(lower,Math.min(upper,boundary));
   }
   if(boundary!==state.boundary||String(overlap)!==String(state.overlap)){
    state={beat:g.beat,boundary,overlap};if(g.beat===0)out[0]=state;else out.push(state);
   }
  }
  return out;
 }
 function contextAt(segments,beat){let lo=0,hi=segments.length;while(lo<hi){const mid=(lo+hi)>>1;if(segments[mid].beat<=beat+1e-5)lo=mid+1;else hi=mid}return segments[lo-1]||null;}

 return {describe,fits,layout,markup,bounds,centerLabelSize,centerLabelHeight,readClefTimeline,clefAt,plan,choices,contextAt};
});
