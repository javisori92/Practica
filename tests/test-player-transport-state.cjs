const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('dist/index.html','utf8');
const block=source.slice(source.indexOf('let timbreGuideRequest=0,playerBeat=0,'),source.indexOf('function updateBeat(i)'));
const elements=new Map(), get=id=>{if(!elements.has(id))elements.set(id,{value:0,dataset:{},replaceChildren(){},attributes:{},hidden:false,classList:{toggle(){return false},add(){},remove(){}},style:{setProperty(){}},addEventListener(){},before(){},setAttribute(k,v){this.attributes[k]=v},getAttribute(k){return this.attributes[k]},showModal(){this.open=true},close(){this.open=false}});return elements.get(id)};
get('bpm').value=120;
const env={
 safeGet:(k,d)=>d,navigator:{},clearInterval(){},PracticaOutput:{get:()=>({expressive:true,pedalMode:'automatic'})},PracticaAccompaniment:{policy:()=>({expressive:true,pedalMode:'automatic'})},
 allPlayer:()=>false,audio:null,view:'roll',PulsoTimbres:{engineMode:'compatible',engineFor:()=> 'compatible'},audibleNow:()=>7.25,
 $:get,notes:[{beat:0,duration:20}],segment:'all',practiceMeasureMap:()=>({edges:[0,1,5,8,11,14,17],end:20}),safeSet:()=>true,flowMode:'player',instrumentId:'piano',hearing:null,timeBeat:0,
 document:{createComment:()=>({after(){}}),body:{classList:{toggle(){}}},querySelector:()=>({prepend(){}}),activeElement:null},
 originalClock:()=>({bpm:120,secAt:b=>b/2,beatAt:t=>t*2}),currentBpm:()=>Number(get('bpm').value),adjustBpm:d=>Math.max(35,Math.min(220,Number(get('bpm').value)+d)),
 cap:(x,a,b)=>Math.max(a,Math.min(x,b)),showTarget(){},draw(){},tell(msg){env.notice=msg},session:null,
 piece:{tracks:[]},part:0,harmonyAvailable:()=>false,syncHarmonyControls(){},stopHarmonyPreview(){},syncPianoReading(){},requestAnimationFrame(){},silence(){},resetRollEffects(){},updateTransport(){},getAudio(){throw Error('No audio should be activated in silent state test')}
};
const context=vm.createContext(env);
vm.runInContext(block+source.slice(source.indexOf('function playbackPosition('),source.indexOf('function animate(')),context);
const go=cmd=>vm.runInContext(cmd,context);
go('playerLoop={enabled:false,a:0,b:playerEnd()};syncPlayer()');
assert.equal(get('playerPosition').textContent,'0:00 / 0:10');
get('playerForward').onclick();assert.equal(go('playerBeat'),1);
get('playerLoopA').onclick();assert.equal(go('playerLoop.a'),1);
get('playerForward').onclick();assert.equal(go('playerBeat'),5);
get('playerLoopB').onclick();assert.equal(go('playerLoop.b'),5);
get('playerLoop').onchange({target:{checked:true}});assert.equal(go('playerLoop.enabled'),true);
get('playerBack').onclick();assert.equal(go('playerBeat'),1);
get('playerStop').onclick();assert.equal(go('playerBeat'),0);
get('playerLoopB').onclick();assert.match(env.notice,/después/);
get('playerSlower').onclick();assert.equal(get('bpm').value,115);
get('playerTempoReset').onclick();assert.equal(get('bpm').value,120);
get('playerLoopReset').onclick();assert.equal(go('playerLoop.enabled'),false);
get('playerMetro').onclick();assert.equal(get('playerMetro').getAttribute('aria-pressed'),'true');assert.equal(get('playerMetroOption').checked,true);
get('playerSeek').value=650;get('playerSeek').oninput();assert.equal(go('playerBeat'),13);get('playerSeek').onchange();assert.equal(go('playerBeat'),13);
get('playerBack').onclick();assert.equal(go('playerBeat'),11);get('playerForward').onclick();assert.equal(go('playerBeat'),14);
env.instrumentId='flute';go('syncPlayer()');assert.equal(get('playerKeyboard').hidden,true);
assert.match(source,/h\.loop&&playerLoop\.enabled/);
assert.match(source,/if\(flowMode==='player'\)\{setFocus\(true\)/);
// The paused keyboard reflects every sounding voice, not just the chosen head.
const chord=[{midi:48,beat:0,duration:2},{midi:60,beat:0,duration:1},{midi:62,beat:1,duration:1},{midi:65,beat:1,duration:1}];
assert.deepEqual(Array.from(go('playerActiveNotes('+JSON.stringify(chord)+',0).map(n=>n.midi)'),Number),[48,60]);
assert.deepEqual(Array.from(go('playerActiveNotes('+JSON.stringify(chord)+',1).map(n=>n.midi)'),Number),[48,62,65]);
assert.equal(go('playerActiveNotes('+JSON.stringify(chord)+',2).length'),0);
// Position slider reflects actual elapsed seconds across variable tempos.
env.originalClock=()=>({bpm:120,secAt:b=>b<=4?b*.5:2+b-4,beatAt:t=>t<=2?t*2:4+t-2});
assert.equal(go('playerSeekValue(11)'),500);assert.equal(go('playerSeekBeat(500)'),11);
// Meter changes and pickup: validate the player's actual click scheduler against the shared score clock.
const script=[...source.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(m=>m[1].includes('root.PulsoTimeline=Object.freeze({timeline})'))[1];
const clicks=[],timing=vm.createContext({playTone:(m,t)=>{clicks.push([m,t]);return {} }});vm.runInContext(script,timing);vm.runInContext(source.slice(source.indexOf('function advancePlayerClicks('),source.indexOf('function ensureAnim(')),timing);
const c=timing.PulsoTimeline.timeline({bpm:120,meter:[4,4],tempi:[{beat:0,value:120},{beat:5,value:60}],meters:[{beat:0,value:[4,4]},{beat:5,value:[3,4]}],notation:{measureStarts:[0,1,5,8]}});
const hearing={tempoMap:c,nextClick:c.firstPulse,from:0,to:8,start:0,secAt:c.secAt,nodes:[]};for(let t=0;t<6;t+=.025)timing.advancePlayerClicks(hearing,t);
assert.deepEqual(clicks,[ [0,0],[1,.5],[0,1],[0,1.5],[0,2],[1,2.5],[0,3.5],[0,4.5] ]);
console.log('Player transport silent state: skip, seek, time, loop validation, tempo, reset, non-piano keyboard gating.');

// Pause at audible time even when the last rendered frame was late.
env.draw=()=>{env.renderedBeat=env.timeBeat};env.hearing={nodes:[],start:0,outputStart:0,from:0,to:20,beatAt:t=>t};env.timeBeat=7.19;get('playerPlay').onclick();
assert.equal(go('playerBeat'),7.25);assert.equal(env.timeBeat,7.25);assert.equal(env.renderedBeat,7.25);assert.equal(env.hearing,null);
assert.match(source,/const anchor=hearing\|\|guidePausedBeat!==null\|\|flowMode==='player'\?timeBeat:cascadeVisualAnchor/);
get('playerStop').onclick();assert.equal(env.renderedBeat,0);
console.log('Player pause preserves the score and cascade beat; explicit stop resets.');
