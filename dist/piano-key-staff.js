/* Independent, original mini-staff illustrations for individual white piano keys. */
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.PracticaKeyStaff=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const steps=[0,-1,1,-1,2,3,-1,4,-1,5,-1,6];
 const diatonic=m=>7*Math.floor(m/12)+steps[m%12];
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
   const octave=shift===0?'':(Math.abs(shift)===1?'8':Math.abs(shift)===2?'15':'22')+(shift>0?'va':'vb');
   return {clef,written,shift,position,ledger,octave};
  });
 }
 // At a minimum 44px key width each staff remains legible.
 // Central C needs two systems; never selectively remove one.
 function fits(width,freeHeight,hasMiddleC,names,screenWidth,screenHeight){
  return Math.min(screenWidth,screenHeight)>=550&&width>=44&&freeHeight>=((hasMiddleC?64:32)+(names?17:0)+6);
 }
 function staff(d){
  const y=p=>25-p*2;
  const lines=Array.from({length:5},(_,i)=>'<path d="M2 '+y(i*2)+'H44"/>').join('');
  const ledger=d.ledger.map(p=>'<path d="M26 '+y(p)+'H40"/>').join('');
  // Distinct original vector symbols (no music font dependency).
  const clef=d.clef==='treble'
   ?'<path d="M11 31 C17 34 19 29 17 24 L12 5 C10 -2 16 -2 17 4 C19 11 8 12 7 19 C6 25 12 28 17 25 C22 22 17 15 13 17 C9 18 10 23 14 23" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/><circle cx="11" cy="31" r="1.65" fill="currentColor" stroke="none"/>'
   :'<path d="M7 15 C6 11 14 10 17 15 C20 21 15 27 7 29 C13 25 15 21 14 17 C13 13 10 12 9 15" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="8" cy="15" r="2" fill="currentColor" stroke="none"/><circle cx="21" cy="11" r="1.2" fill="currentColor" stroke="none"/><circle cx="21" cy="15" r="1.2" fill="currentColor" stroke="none"/>';
  // Expand vertical bounds when a ledger line or octave sign needs room.
  const noteY=y(d.position),minY=Math.min(-2,noteY-6,d.octave&&d.shift>0?noteY-13:0),maxY=Math.max(34,noteY+6,d.octave&&d.shift<0?noteY+13:0);
  const mark=d.octave?'<text x="33" y="'+(d.shift>0?Math.min(3,noteY-5):Math.max(33,noteY+10))+'" text-anchor="middle" font-size="7.5" font-weight="700" fill="currentColor" stroke="none">'+d.octave+'</text>':'';
  return '<svg class="key-mini-staff" viewBox="0 '+minY+' 46 '+(maxY-minY)+'" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><g fill="none" stroke="currentColor" stroke-width=".8">'+lines+ledger+clef+'<ellipse cx="33" cy="'+noteY+'" rx="5.2" ry="2.9" fill="#fff" stroke="currentColor" stroke-width="1.2"/>'+mark+'</g></svg>';
 }
 function markup(m){return describe(m).map(staff).join('')}
 return {describe,fits,markup};
});
