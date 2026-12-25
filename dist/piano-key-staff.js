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
 function describe(m){
  if(!Number.isInteger(m)||m<0||m>127||steps[m%12]<0)return [];
  const clefs=m===60?['treble','bass']:[m<60?'bass':'treble'];
  return clefs.map(clef=>{
   let written=m,shift=0;
   if(clef==='treble')while(written>84){written-=12;shift++}
   else while(written<36){written+=12;shift--}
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
 const ratio=m=>describe(m).reduce((sum,d)=>sum+bounds(d).height/WIDTH,0);
 function layout(width,freeHeight,hasMiddleC,names,screenWidth,screenHeight,midis){
  const nameSize=names?Math.min(20,Math.max(14,width*.23)):0;
  let r=0;
  for(const m of Array.isArray(midis)&&midis.length?midis:hasMiddleC?[60]:[21,108,76,43])r=Math.max(r,ratio(m));
  if(hasMiddleC)r=Math.max(r,ratio(60));
  const staffWidth=Math.min(82,width-8,(freeHeight-nameSize-10)/Math.max(r,1));
  return {fits:Math.min(screenWidth,screenHeight)>=550&&width>=44&&staffWidth>=MIN_WIDTH,staffWidth,nameSize};
 }
 function fits(...args){return layout(...args).fits}
 function staff(d){
  const g=native?.[d.clef];if(!g)return '';
  const b=bounds(d),at=y(d.position);
  const lines=Array.from({length:5},(_,i)=>'<path d="M0 '+i+'H'+BASE_STAFF_WIDTH+'"/>').join('');
  const ledger=d.ledger.map(p=>'<path d="M'+(g.noteX-g.ledgerBefore)+' '+y(p)+'H'+(g.noteX+g.ledgerAfter)+'"/>').join('');
  const mark=d.octave?'<text class="native-octave-mark" x="'+(g.noteX+.7459)+'" y="'+b.baseline+'" text-anchor="middle" font-family="Arial,sans-serif" font-size="'+b.font+'" font-weight="700" fill="currentColor">'+d.octave+'</text>':'';
  return '<svg class="key-mini-staff native-key-staff" viewBox="-.125 '+b.min+' '+WIDTH+' '+b.height+'" width="'+WIDTH+'" height="'+b.height+'" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><g class="native-staff-lines" fill="none" stroke="currentColor" stroke-width="'+g.staffStroke+'">'+lines+'</g><g class="native-ledger-lines" fill="none" stroke="currentColor" stroke-width="'+g.ledgerStroke+'">'+ledger+'</g><path class="native-key-clef" fill="currentColor" transform="translate('+g.clefX+' '+g.clefY+') scale('+g.clefScale+')" d="'+g.clefPath+'"/><path class="native-key-note" fill="currentColor" transform="translate('+g.noteX+' '+at+') scale('+g.noteScale+')" d="'+g.notePath+'"/>'+mark+'</svg>';
 }
 function markup(m){return describe(m).map(staff).join('')}
 return {describe,fits,layout,markup,bounds};
});
