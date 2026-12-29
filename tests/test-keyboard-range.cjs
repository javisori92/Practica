const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const html=fs.readFileSync('dist/index.html','utf8');
const range=html.slice(html.indexOf('function fitPianoRange('),html.indexOf('function handForNote('));
const hand=html.slice(html.indexOf('function handForNote('),html.indexOf('function refreshRange('));
const vmctx={
  cap:(x,min,max)=>Math.max(min,Math.min(max,x)),black:m=>[1,3,6,8,10].includes(m%12),
  Map,guideHands:new Map(),instrumentId:'piano',
  piece:{tracks:[{notes:[{midi:60,beat:4},{midi:64,beat:5}]},{notes:[{midi:48,beat:4},{midi:64,beat:5}]},{}]},
  part:2,pianoHands:()=>[0,1,2],notes:[{midi:60,beat:0},{midi:48,beat:0},{midi:64,beat:1},{midi:70,beat:1}]
};
vm.createContext(vmctx);vm.runInContext(range+hand,vmctx);
for(let lo=0;lo<=127;lo++)for(let hi=lo;hi<=127;hi++)for(let oct=1;oct<=7;oct++){
 const [a,b]=vmctx.fitPianoRange(lo,hi,oct);
 assert(a>=0&&b<=127&&a<=lo&&b>=hi&&b-a>=oct*12);
 assert(!vmctx.black(a)&&!vmctx.black(b));
 if(lo>=21&&hi<=108)assert(a>=21&&b<=108);
 // If the range can expand away from either end, its midpoint is invariant
 // within a semitone of natural-key rounding.
 if(a>21&&b<108&&lo>=21&&hi<=108)assert(Math.abs((a+b)-(lo+hi))<=2);
}
assert.deepEqual(Array.from(vmctx.fitPianoRange(60,67,2)),[50,76]);
assert.deepEqual(Array.from(vmctx.fitPianoRange(48,69,1)),[48,69]);
assert.match(html,/Math.max\(pianoRange.octaves,minPianoOctaves\(\)\)/);
assert.match(html,/pianoRangeSpan'\)\.min=String\(minimum\)/);
vmctx.updateGuideHands(4);
assert.deepEqual(vmctx.notes.map(vmctx.handForNote),['right','left','both','']);
vmctx.part=0;vmctx.notes=[{midi:60,beat:0}];assert.deepEqual(Array.from(vmctx.fitPianoRange(60,67,2)),[50,76]);
assert.deepEqual(Array.from(vmctx.fitPianoRange(48,69,1)),[48,69]);
assert.match(html,/Math.max\(pianoRange.octaves,minPianoOctaves\(\)\)/);
assert.match(html,/pianoRangeSpan'\)\.min=String\(minimum\)/);
vmctx.updateGuideHands(4);assert.equal(vmctx.handForNote(vmctx.notes[0]),'right');
assert.match(html,/function touchDown\(m,id,e\)\{[\s\S]*?if\(session\?\.resultPending\|\|session\?\.paused\)return;/);
assert.match(html,/if\(input!=='touch'\|\|introAwaiting\|\|preparingIntroStart\)return;\s*const a=getAudio/);
const guides={pianoGuidePrev:{hidden:false},pianoGuideNext:{hidden:false}};
const hideGuides=html.split('\n').find(line=>line.includes("['pianoGuidePrev','pianoGuideNext']"));
vm.runInNewContext(hideGuides,{$:id=>guides[id]});
assert.ok(guides.pianoGuidePrev.hidden&&guides.pianoGuideNext.hidden);
vmctx.allPlayer=()=>true;
vmctx.piece={};
vmctx.notes=[{midi:36,playerGroup:'bass'},{midi:72,playerGroup:'flute'}];
assert.deepEqual(Array.from(vmctx.pieceRegister()),[36,72]);
vm.runInContext("pianoFocus.set(piece,'flute')",vmctx);
assert.deepEqual(Array.from(vmctx.pieceRegister()),[72,72]);
assert.match(html,/const keys=\$\('keyboard'\).getBoundingClientRect\(\);[\s\S]*?left=keys.left-canvas.getBoundingClientRect\(\).left;[\s\S]*?width=keys.width;/);
console.log('Piano keyboard: all 57,792 octave-range combinations, black boundaries, written hand mapping, microphone guard, guide and canvas alignment verified.');
