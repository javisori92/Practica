/* Written-pitch wind chart, with a timed, tune-aware Solo notas gate. */
(function(root){
'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=Number.isFinite;
const winds=new Set(['flute','recorder','ocarina','clarinet','alto-sax','tenor-sax','oboe','trumpet','trombone','french-horn','tuba']);
const validView=v=>['staff','windbars','windmix'].includes(v)?v:'staff';
const tolerance=d=>d==='flexible'?45:d==='expert'?15:30;
function requiredSeconds(n,beatSeconds,difficulty){
 const fraction=difficulty==='flexible'?.60:difficulty==='expert'?.95:.80;
 const articulation=n.expr?.staccatissimo?.27:n.expr?.staccato?.50:1;
 return Math.max(.025,n.duration*beatSeconds*articulation*fraction);
}
// Causal, conservative periodicity estimate. The real trace is never
// replaced. Only a centered, regular, sufficiently sampled oscillation
// can qualify; sustained offsets remain offsets, even with vibrato.
function vibrato(samples){
 if(samples.length<25||samples.at(-1).t-samples[0].t<.62)return null;
 const n=80,first=samples[0].t,last=samples.at(-1).t,dt=(last-first)/(n-1),ys=[];
 let k=0;
 for(let i=0;i<n;i++){const t=first+i*dt;while(k+1<samples.length-1&&samples[k+1].t<t)k++;const a=samples[k],b=samples[k+1];if(!a||!b||b.t-a.t>.075||!finite(a.c)||!finite(b.c))return null;ys.push(a.c+(b.c-a.c)*clamp((t-a.t)/Math.max(.0001,b.t-a.t),0,1));}
 const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
 const center=avg(ys),half=Math.floor(n/2);
 if(Math.abs(avg(ys.slice(0,half))-avg(ys.slice(half)))>14)return null;
 const z=ys.map(y=>y-center),amplitude=Math.sqrt(avg(z.map(y=>y*y)))*Math.SQRT2;
 if(amplitude<8||amplitude>48||Math.max(...z.map(Math.abs))>70)return null;
 let best=-1,lag=0;
 for(let d=Math.ceil(1/(9*dt));d<=Math.floor(1/(3.5*dt));d++){let xy=0,xx=0,yy=0;for(let i=d;i<n;i++){const a=z[i],b=z[i-d];xy+=a*b;xx+=a*a;yy+=b*b;}const r=xy/Math.sqrt(xx*yy||1);if(r>best){best=r;lag=d;}}
 if(best<.78||!lag)return null;
 let crossings=0;for(let i=1;i<n;i++)if(z[i-1]<0&&z[i]>=0)crossings++;
 if(crossings<2)return null;
 return {center,amplitude,rate:1/(lag*dt),correlation:best};
}
function createGate(difficulty='balanced'){
 let step=-1,attack=null,last=null,elapsed=0,samples=[];
 function reset(index){step=index;attack=null;last=null;elapsed=0;samples=[]}
 function begin(index,target,m,t,tag,meta,previous){
  if(index!==step)reset(index);
  if(m!==target?.midi||previous?.midi===m&&!meta?.freshAttack&&!(meta?.changedPitch))return false;
  attack={m,t,tag,meta};last=null;elapsed=0;samples=[];return true;
 }
 function end(tag){if(attack?.tag===tag){attack=null;last=null;elapsed=0;samples=[]}}
 function frame(index,target,f,transpose,beatSeconds){
  if(index!==step)reset(index);
  const required=requiredSeconds(target,beatSeconds,difficulty);
  if(!attack)return {progress:0,ready:null};
  const pitch=finite(f.midi)&&finite(f.cents)&&f.confidence>=.78?f.midi-transpose+f.cents/100:null;
  const cents=pitch===null?null:(pitch-target.midi)*100;
  if(cents===null||Math.abs(cents)>75){samples=[];}else{samples.push({t:f.t,c:cents});while(samples.length&&samples[0].t<f.t-.86)samples.shift();}
  const vib=Math.abs(cents??100)>tolerance(difficulty)?vibrato(samples):null;
  const good=cents!==null&&Math.abs(vib?.center??cents)<=tolerance(difficulty)&&f.t>=attack.t-.02;
  if(!good){last=null;elapsed=0;return {progress:0,ready:null}}
  if(last!==null){const dt=f.t-last;if(dt>.10||dt<0)elapsed=0;else elapsed+=dt;}
  last=f.t;const progress=clamp(elapsed/required,0,1);
  if(progress<1)return {progress,ready:null};
  const ready=attack;attack=null;last=null;elapsed=0;return {progress:1,ready};
 }
 return {reset,begin,end,frame};
}
function draw(ctx,w,h,state){
 const {notes,beat,livePitch,target,progress,marks,range}=state;
 const left=Math.round(w*.28),top=27,bottom=Math.max(top+24,h-12);
 const span=Math.max(9,range.hi-range.lo+6),origin=(range.hi+range.lo)/2,unit=(bottom-top)/span;
 const px=Math.max(25,(w-left-12)/5.5),xAt=b=>left+(b-beat)*px,yAt=m=>(top+bottom)/2-(m-origin)*unit;
 ctx.fillStyle='#111f32';ctx.fillRect(0,0,w,h);
 ctx.save();ctx.beginPath();ctx.rect(0,top,w,bottom-top);ctx.clip();
 for(let m=Math.floor(origin-span/2);m<=Math.ceil(origin+span/2);m++){
  ctx.strokeStyle=m%12===0?'#344d65':'#23364b';ctx.beginPath();ctx.moveTo(0,yAt(m));ctx.lineTo(w,yAt(m));ctx.stroke();
 }
 for(let b=Math.floor(beat-left/px);b<beat+(w-left)/px;b++){
  ctx.strokeStyle='#25394f';ctx.beginPath();ctx.moveTo(xAt(b),top);ctx.lineTo(xAt(b),bottom);ctx.stroke();
 }
 // Search the first relevant attack rather than redrawing the entire score.
 let lo=0,hi=notes.length;const first=beat-left/px;while(lo<hi){const j=(lo+hi)>>1;if(notes[j].beat+notes[j].duration<first)lo=j+1;else hi=j}
 for(let i=lo;i<notes.length&&notes[i].beat<=beat+(w-left)/px;i++){
  const n=notes[i],x=xAt(n.beat),width=Math.max(2,n.duration*px-2),height=clamp(unit*.8,7,30),y=yAt(n.midi)-height/2,mark=marks.get(i),active=n===target;
  const g=ctx.createLinearGradient(0,y,0,y+height);
  const colors=mark==='miss'?['#ee8791','#a74963']:mark==='hit'?['#82ecc6','#26977d']:mark==='corrected'||mark==='early'||mark==='late'||mark==='timing'?['#ffdcaa','#b77a40']:active?['#b1e6f4','#4c8ca7']:['#7fa6de','#354e75'];
  g.addColorStop(0,colors[0]);g.addColorStop(1,colors[1]);ctx.fillStyle=g;
  ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x+1,y,width,height,Math.min(5,height/2));else ctx.rect(x+1,y,width,height);ctx.fill();
  if(active&&progress>0){ctx.save();ctx.clip();ctx.fillStyle='#65e8ba';ctx.fillRect(x+1,y,width*progress,height);ctx.restore()}
  const text=state.label(n);ctx.font='600 '+clamp(height*.70,10,16)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
  if(ctx.measureText(text).width+8<width&&height>=12){ctx.fillStyle='#112334';ctx.fillText(text,x+width/2,y+height/2);}
 }
 ctx.restore();ctx.strokeStyle='#e5f4fc';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(left,top);ctx.lineTo(left,bottom);ctx.stroke();
 ctx.fillStyle='#d9e8f7';ctx.font='600 12px system-ui';ctx.textAlign='left';ctx.textBaseline='middle';
 const label=target?state.label(target):'Silencio';ctx.fillText(label,10,14);
 if(finite(livePitch)&&target){
  const cents=(livePitch-target.midi)*100,good=Math.abs(cents)<=tolerance(state.difficulty);
  const y=clamp(yAt(livePitch),top+7,bottom-7);
  ctx.fillStyle=good?'#75f5c2':'#ffce94';ctx.beginPath();ctx.arc(left,y,6,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#fff';ctx.stroke();
  ctx.fillStyle=good?'#9cebd4':'#ffd2a5';ctx.textAlign='right';ctx.fillText((cents>=0?'+':'')+Math.round(cents)+' cents',w-10,14);
 }
}
const api={winds,validView,tolerance,requiredSeconds,vibrato,createGate,draw};
if(typeof module==='object'&&module.exports)module.exports=api;else root.PracticaWindBars=api;
})(globalThis);
