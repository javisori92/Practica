'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('dist/index.html','utf8');
function section(start,end){
 const a=html.indexOf(start),b=html.indexOf(end,a);
 assert(a>=0&&b>a);
 return html.slice(a,b);
}
const ctx=vm.createContext({cap:(v,min,max)=>Math.max(min,Math.min(v,max))});
vm.runInContext(section('const playbackWindows=', 'function playerTime(')+
 section('function playbackPosition(', 'function animate(')+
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
// The visual transport must track audio output even when a frame is late,
// playback resumes in the middle of a note or the tempo is changed.
for(const hz of [60,90,120]){
 for(const bpm of [60,120,125,180]){
  const source=[{beat:7,duration:3}],from=8,outputStart=12;
  const h={from,to:100,outputStart,start:outputStart-from*60/bpm,beatAt:t=>t*bpm/60};
  assert.equal(ctx.playbackPosition(h,11.86),from);
  assert.equal(ctx.soundingNotes(h,source,from).length,0);
  h.audibleStarted=true;
  assert.equal(ctx.soundingNotes(h,source,from).length,1);
  for(let i=0;i<5*hz;i++){
   const t=i/hz+(i>=hz?.137:0);
   const beat=ctx.playbackPosition(h,outputStart+t);
   assert(Math.abs(beat-(from+t*bpm/60))<1e-10);
  }
  assert.equal(ctx.playbackPosition(h,200),h.to);
 }
}
assert(!html.includes('presentationTime('));
assert(html.includes('h.audibleStarted=audible>=h.outputStart;'));
assert(html.includes('timeBeat=playbackPosition(h,audible);'));
const paper={style:{}},outer={pos:0,get scrollLeft(){return this.pos},set scrollLeft(v){this.pos=Math.round(v)}};
for(const x of [0,.1,.25,.5,.75,1,7.4,7.05,0]){
 ctx.scrollPaper(outer,paper,x);
 const dx=parseFloat(paper.style.transform.split('(')[1]||0);
 assert(Math.abs(outer.scrollLeft-dx-x)<.001);
}
console.log('PASS playback windows, sustained notes, seek, display timing and fractional score tracking');
