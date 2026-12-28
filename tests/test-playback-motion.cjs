'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('dist/index.html','utf8');
function section(start,end){
 const a=html.indexOf(start),b=html.indexOf(end,a);
 assert(a>=0&&b>a);
 return html.slice(a,b);
}
const ctx=vm.createContext({});
vm.runInContext(section('const playbackWindows=', 'function playerTime(')+
 section('function presentationTime(', 'function animate(')+
 section('function scrollPaper(', 'function followContinuous('),ctx);

// Real-time attacks and releases must still match a full timeline scan,
// including long tones, arbitrary seeks and notes sharing the same onset.
const list=Array.from({length:20000},(_,i)=>({beat:Math.floor(i/4)/4,duration:i%137===0?10:.25}));
for(const beat of [0,1.25,888.01,123,122.99999999,1249.75,1300,0]){
 const expected=list.filter(n=>n.beat<=beat+1e-7&&beat<n.beat+n.duration-1e-7);
 assert.deepEqual(Array.from(ctx.playerActiveNotes(list,beat)),expected);
 const [first,end]=ctx.noteWindow(list,beat-1,beat+4);
 assert(end-first<260);
 assert.deepEqual(list.slice(first,end).filter(n=>n.beat+n.duration>=beat-1),list.filter(n=>n.beat+n.duration>=beat-1&&n.beat<=beat+4));
}
for(const hz of [60,90,120]){
 const session={start:1};
 let last=0;
 for(let i=0;i<5*hz;i++){
  const t=i/hz;
  const visual=ctx.presentationTime(session,Math.round(t*50)/50,t*1000);
  assert(Math.abs(t-visual)<.011);
  if(i)assert(Math.abs(visual-last-1/hz)<.003);
  last=visual;
 }
 assert.equal(ctx.presentationTime(session,7,7000),7);
 session.start=2;
 assert.equal(ctx.presentationTime(session,7.035,7016),7.035);
}
const paper={style:{}},outer={pos:0,get scrollLeft(){return this.pos},set scrollLeft(v){this.pos=Math.round(v)}};
for(const x of [0,.1,.25,.5,.75,1,7.4,7.05,0]){
 ctx.scrollPaper(outer,paper,x);
 const dx=parseFloat(paper.style.transform.split('(')[1]||0);
 assert(Math.abs(outer.scrollLeft-dx-x)<.001);
}
console.log('PASS playback windows, sustained notes, seek, display timing and fractional score tracking');
