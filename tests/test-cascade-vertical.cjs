'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('dist/index.html','utf8');
const read=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const timeline=html.split('/* Pulso · tiempo original expresado en negras MusicXML/MIDI. */\n')[1].split('</script>')[0];
const bars=[],paths=[];
const ctx={
 flowMode:'lesson',playerAudibleTracks:()=>null,instrumentId:'piano',pianoViewport:null,hearing:null,guidePausedBeat:null,session:null,timeBeat:0,cascadeZoom:100,cascadeVerticalGuides:true,cascadeHorizontalGuides:true,layout:[],notes:[],piece:{bpm:75,meter:[4,4]},part:0,flowMode:'practice',segment:'all',
 canvas:{getBoundingClientRect:()=>({left:11})}, $:()=>({getBoundingClientRect:()=>({left:11,width:896})}),
 ctx:{createLinearGradient(){return {addColorStop(){}}},fillRect(){},beginPath(){},moveTo(x,y){paths.push(['move',x,y])},lineTo(x,y){paths.push(['line',x,y])},stroke(){},fillText(){}},
 paintCascadeRuler(){},rollAnnotations:new Map(),rollNamesEnabled:false,rollFingeringsEnabled:false,cascadeNoteLabels:()=>({name:'',fingers:''}),glassNote(_ctx,x,y,w,h,hand,active){bars.push({x,y,w,h,hand,active})},
 performance:{now:()=>1000},targetGroup:()=>null,handForNote:()=> 'right',colorText:()=> '#fff',rollHandColor:()=> '#50d49a',visibleKeys:new Map(),reduce:true,resetRollEffects(){},rollContacts:new Map(),rollFlashes:[],rollParticles:[],N:['Do']
};
vm.createContext(ctx);vm.runInContext(timeline+read('const playbackWindows=', 'function activeGuideNotes(')+read('function cascadeTimeGeometry(','function reviewScore('),ctx);
vm.runInContext('function currentBpm(){return piece.bpm};function originalClock(){return PulsoTimeline.timeline(piece)};function lessonClock(bpm){return PulsoTimeline.timeline({bpm,meter:piece.meter})}',ctx);
const geometry=ctx.cascadeTimeGeometry;
for(const h of [180,218,254,310,414,682,800,1024]){
 const {strike,unit,ahead,past}=geometry(h);
 assert(strike>0&&unit>0&&ahead>=1.8&&past>0);
 assert(unit>(h-24)/4.2,'vertical enlargement at '+h+'px');
}
const landscape=geometry(254);
assert(landscape.unit>=124,'wide iPhone piano has a tall quarter-note bar');
assert(landscape.unit-2>896/8*.72*1.5,'quarter bar taller than very wide key proportion');
assert(geometry(682).unit>=190,'portrait score uses its extra height');
assert(geometry(800).unit>=230,'iPad portrait score uses extra height');
// Exact quarter-note beat lines, including a six-eighth count-in and 3/8.
const p34=ctx.PulsoTimeline.timeline({bpm:90,meter:[3,4]});
const clean=a=>Array.from(a,x=>({beat:x.beat,strong:x.strong}));
assert.deepEqual(clean(ctx.cascadePulseLines(p34,-3,3)),[-3,-2,-1,0,1,2,3].map(beat=>({beat,strong:beat%3===0})));
const p68=ctx.PulsoTimeline.timeline({bpm:90,meter:[6,8]});
assert.deepEqual(clean(ctx.cascadePulseLines(p68,-3,3)),Array.from({length:13},(_,i)=>({beat:-3+i*.5,strong:i%6===0})));
const p38=ctx.PulsoTimeline.timeline({bpm:90,meter:[3,8]});
assert.deepEqual(clean(ctx.cascadePulseLines(p38,1.49,2.1)),[{beat:1.5,strong:true},{beat:2,strong:false}]);
const mixed=ctx.PulsoTimeline.timeline({bpm:90,meter:[4,4],meters:[{beat:0,value:[4,4]},{beat:5,value:[6,8]}],notation:{measureStarts:[0,1,5,8]}});
assert.deepEqual(clean(ctx.cascadePulseLines(mixed,.5,6.1)),[{beat:1,strong:true},{beat:2,strong:false},{beat:3,strong:false},{beat:4,strong:false},{beat:5,strong:true},{beat:5.5,strong:false},{beat:6,strong:false}]);
// Draw the actual bars and compare two ranges with same canvas dimensions.
const score=[{midi:60,beat:0,duration:1},{midi:60,beat:1,duration:.5},{midi:60,beat:1.5,duration:2}];
ctx.notes=score;ctx.layout=[{m:60,x:0,w:1/8,c:1/16,dark:false}];
ctx.session={met:p34};ctx.timeBeat=0;ctx.drawRoll(896,254);
const wide=bars.map(x=>({...x}));assert.equal(wide.length,3);assert.equal(wide[0].x,56);assert.equal(wide[0].y+wide[0].h,landscape.strike);
// Repeated attacks on the same key reserve a 5 px gap at this tempo.
assert(Math.abs(wide[0].h-(landscape.unit-5))<1e-8);
assert(Math.abs(wide[1].h-(landscape.unit*.5-5))<1e-8);
assert(Math.abs(wide[2].h-(landscape.unit*2-2))<1e-8);
bars.length=0;ctx.layout=[{m:60,x:0,w:1/22,c:1/44,dark:false}];ctx.drawRoll(896,254);
assert.equal(bars[0].h,wide[0].h);assert.equal(bars[0].x,896/44);assert(bars[0].w<wide[0].w);
bars.length=0;ctx.cascadeZoom=140;ctx.drawRoll(896,254);
assert(Math.abs(bars[0].h-(landscape.unit*1.4-5))<1e-8);
assert.equal(bars[0].x,896/44);assert.equal(bars[0].y+bars[0].h,landscape.strike);
assert(geometry(254,60).ahead>landscape.ahead);assert(geometry(254,150).ahead<landscape.ahead);
assert.equal(geometry(254,1000).unit,geometry(254,150).unit);ctx.cascadeZoom=100;

bars.length=0;ctx.timeBeat=.5;ctx.drawRoll(896,254);assert(Math.abs(bars[0].y-wide[0].y-landscape.unit*.5)<1e-8);
// Clock time moves all rectangles by the same beat scale; only the tempo
// changes pixels per second. The last note fully clears the canvas.
const fast=ctx.PulsoTimeline.timeline({bpm:120,meter:[4,4]}),slow=ctx.PulsoTimeline.timeline({bpm:60,meter:[4,4]});
assert.equal(fast.beatAt(.25),slow.beatAt(.25)*2);
bars.length=0;ctx.notes=[{midi:60,beat:1,duration:1}];ctx.timeBeat=2.36;ctx.drawRoll(896,254);assert.equal(bars.length,0);
console.log('Cascade vertical: iPhone/iPad aspect; invariant duration across key widths, proportional notes/tempo, 3/4–6/8–3/8/mixed meter and count-in, strike alignment, final tail.');
// A pickup's grid shares the phase of the click track (including fractional
// pickups): 3 count-in beats, one weak pickup beat, then the true downbeat.
const upbeat=ctx.PulsoTimeline.timeline({bpm:120,meter:[4,4],notation:{measureStarts:[0,1,5,9]}});
assert.deepEqual(clean(ctx.cascadePulseLines(upbeat,-3,2)),[{beat:-3,strong:true},{beat:-2,strong:false},{beat:-1,strong:false},{beat:0,strong:false},{beat:1,strong:true},{beat:2,strong:false}]);
const eighthPickup=ctx.PulsoTimeline.timeline({bpm:120,meter:[4,4],notation:{measureStarts:[0,.5,4.5,8.5]}});
assert.deepEqual(clean(ctx.cascadePulseLines(eighthPickup,-3.5,1.5)),[{beat:-3.5,strong:true},{beat:-2.5,strong:false},{beat:-1.5,strong:false},{beat:-.5,strong:false},{beat:.5,strong:true},{beat:1.5,strong:false}]);
console.log('Pickup cascade grid accents and fractional spacing match the metronome.');

// Manual register scrolling shifts the matching bar and key centres together.
ctx.notes=score;ctx.timeBeat=0;ctx.layout=[{m:60,x:.4,w:.05,c:.425,dark:false}];ctx.pianoViewport={center:0,offset:250,contentWidth:1200};bars.length=0;ctx.drawRoll(896,254);assert.equal(bars[0].x,.425*1200-250);assert.equal(bars[0].h,wide[0].h);
console.log('Manual keyboard pan keeps cascade columns aligned.');
