const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('dist/index.html','utf8');
const read=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const ctx={};
vm.runInNewContext(read('function hasSimultaneousNotes(','function expressionEligible('),ctx);
const n=(beat,duration,midi)=>({beat,duration,midi});
const groups=notes=>notes.map(k=>({beat:k.beat,notes:[k]}));
const melody=[n(0,1,60),n(1,.5,62),n(1.5,.5,64),n(2,1,64)];
const chord=[n(0,1,60),n(0,1,64)];
const overlap=[n(0,2,60),n(1,1,64)];
for(const mode of ['notes','rhythm','pulse']){
 assert.equal(ctx.usePolyphonicMic('mic','piano',mode,melody,groups(melody)),false);
 assert.equal(ctx.usePolyphonicMic('mic','piano',mode,chord,[{beat:0,notes:chord}]),true);
 assert.equal(ctx.usePolyphonicMic('mic','piano',mode,overlap,groups(overlap)),true);
 assert.equal(ctx.usePolyphonicMic('mic','piano',mode,chord,groups(chord),'normal'),false);
 assert.equal(ctx.usePolyphonicMic('mic','piano',mode,overlap,groups(overlap),'normal'),false);
 assert.equal(ctx.usePolyphonicMic('mic','piano',mode,melody,groups(melody),'normal'),false);

 assert.equal(ctx.usePolyphonicMic('mic','violin',mode,chord,groups(chord)),false);
 assert.equal(ctx.usePolyphonicMic('touch','piano',mode,chord,groups(chord)),false);
 assert.equal(ctx.usePolyphonicMic('midi','piano',mode,chord,groups(chord)),false);
}
assert.equal(ctx.usePolyphonicMic('mic','piano','expression',melody,groups(melody)),false);
assert.match(html,/const polyphonic=usePolyphonicMic\(input,instrumentId,expression\?'expression':recital\?'pulse':level,notes,groups,micMode\);/);
assert.match(html,/mic=\(polyphonic\?window\.PianoPolyphonic:PulsoAudio\)\.createMic/);
assert.match(html,/<select id="recitalInput">[^<]*<option value="touch">Piano táctil<\/option><option value="mic">Micrófono automático<\/option><option value="mic-normal">Micrófono normal<\/option>/);
assert.match(html,/const pianoMic=instrumentId==='piano'&&input==='mic',polyPiano=usePolyphonicMic/);
const els=new Map(),$=id=>{if(!els.has(id))els.set(id,{classList:{toggle(){}},querySelector(){return this.label??(this.label={})},setAttribute(k,v){this[k]=v}});return els.get(id)};
const state={flowMode:'practice',instrumentId:'piano',input:'mic',view:'staff',document:{body:{dataset:{}}},$,window:{PulsoEngrave:{setNoteNames(){}}},safeGet:(_k,f)=>f};
state.PulsoEngrave=state.window.PulsoEngrave;
state.syncPianoHeight=()=>{};
state.flowMode='practice';state.level='notes';state.session=null;
vm.runInNewContext(read('function keyboardAssistanceKey(){','function showTarget(){')+read('function syncPianoReading(','function syncPianoFocus('),state);
for(const view of ['staff','roll']){
 for(const [input,show] of [['mic',false],['touch',true],['midi',true]]){
  Object.assign(state,{input,view});state.syncPianoReading();
  assert.equal(state.document.body.dataset.pianoKeyboard,String(show),input+' '+view);
  assert.equal($('keyboardGuideToggle').hidden,input==='touch'||view==='staff'&&input!=='midi');
 }
}
state.input='mic';state.view='roll';state.safeGet=(key,f)=>key==='showCascadeMicGuide'?true:f;state.syncPianoReading();
assert.equal(state.document.body.dataset.pianoKeyboard,'true');assert.equal($('keyboardGuideToggle')['aria-pressed'],'true');
state.view='staff';state.syncPianoReading();assert.equal(state.document.body.dataset.pianoKeyboard,'false');
state.input='midi';state.view='roll';state.safeGet=(key,f)=>key==='showCascadeMidiGuide'?false:f;state.syncPianoReading();
assert.equal(state.document.body.dataset.pianoKeyboard,'false');
state.view='staff';state.syncPianoReading();assert.equal(state.document.body.dataset.pianoKeyboard,'true','score-mode MIDI preference separate');
state.input='touch';state.view='roll';state.syncPianoReading();assert.equal(state.document.body.dataset.pianoKeyboard,'true','touch always usable');
state.instrumentId='violin';state.input='mic';state.syncPianoReading();
assert.equal(state.document.body.dataset.pianoKeyboard,'false');
const calls=[];
const drawCtx={flowMode:'practice',page:'practice',view:'staff',level:'notes',session:{level:'notes',done:false,pending:false},$,
 targetGroup:()=>({beat:2,notes:[n(2,1,60)]}),notes:melody,segment:'all',hearing:false,guidePausedBeat:null,timeBeat:2,
 PulsoEngrave:{show(...args){calls.push(args)}}};
vm.runInNewContext(read('function draw(){','let rollContacts='),drawCtx);
drawCtx.draw();
assert.deepEqual(calls,[[2,true,true,null,true]]);
assert.doesNotMatch(html,/id="showBlueNote"/);
assert.match(html, /paintMarks\(\)/);
console.log('Mic routing: single melody, chords, overlapping voices, all timed modes and input types; microphone keyboard hidden, normal score retained.');

const backup=require('../dist/practica-backup.js');
const profile={id:'a',name:'Ana',instrument:'piano',createdAt:1660000000000};
const data={scores:[],attempts:[],expression:[],prefs:{piano:{input:'mic',pianoMicMode:'normal'}}};
const copy=backup.make(profile,data,['piano','violin']);
assert.equal(copy.data.prefs.piano.pianoMicMode,'normal');
assert.deepEqual(backup.parse(JSON.stringify(copy),['piano','violin']),copy);
assert.throws(()=>backup.make(profile,{...data,prefs:{violin:{pianoMicMode:'normal'}}},['piano','violin']));
assert.throws(()=>backup.make(profile,{...data,prefs:{piano:{pianoMicMode:'invalid'}}},['piano','violin']));
const switches=[];
const inputCtx={input:'touch',instrumentId:'piano',page:'practice',session:null,hearing:null,introAwaiting:null,preparingIntroStart:false,$,
 safeGet:()=>false,safeSet:(key,value)=>{switches.push([key,value]);return true},updateSettings(){},showTarget(){},draw(){}};
vm.runInNewContext(read('function changeInput(','/* A recent lesson'),inputCtx);
inputCtx.changeInput('mic-normal');assert.equal(inputCtx.input,'mic');assert.deepEqual(switches.at(-1),['input','mic-normal']);
assert.equal($('micRequest').hidden,false);
inputCtx.changeInput('mic');assert.equal(inputCtx.input,'mic');assert.deepEqual(switches.at(-1),['input','mic']);
inputCtx.instrumentId='violin';inputCtx.changeInput('mic-normal');assert.deepEqual(switches.at(-1),['input','mic']);
assert.match(html,/if\(input==='mic'&&!polyphonic&&hasSimultaneousNotes\(notes,groups\)\)\{tell/);
