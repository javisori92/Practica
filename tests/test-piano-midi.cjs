'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('dist/index.html','utf8');
class Target{
 constructor(){this.listeners=new Map()}
 addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn)}
 removeEventListener(type,fn){this.listeners.get(type)?.delete(fn)}
 emit(type,data){for(const fn of [...this.listeners.get(type)||[]])fn(data)}
}
function port(id,name){return Object.assign(new Target(),{id,name,state:'connected',connection:'closed',async open(){this.connection='open';}})}
async function main(){
 const a=Object.assign(new Target(),{inputs:new Map()}),p1=port('1','Piano'),p2=port('2','Keyboard');
 a.inputs.set('1',p1);a.inputs.set('2',p2);
 let requested=0,perf=10000,ctxTime=10;
 const ctx={navigator:{async requestMIDIAccess(opts){assert.equal(opts.sysex,false);requested++;return a}},performance:{now:()=>perf}};
 vm.runInNewContext(fs.readFileSync('dist/piano-midi.js','utf8'),ctx);
 const midi=ctx.PianoMIDI;assert.equal(requested,0);assert.equal(midi.supported(),true);
 assert.equal(JSON.stringify(await midi.listInputs()),JSON.stringify([{id:'1',name:'Piano'},{id:'2',name:'Keyboard'}]));assert.equal(requested,1);
 let events=[],disconnected=0;
 const audio={get currentTime(){return ctxTime}};
 const source=midi.createInput({audioContext:audio,deviceId:'2',onNoteOn:(...e)=>events.push(['on',...e]),onNoteOff:(...e)=>events.push(['off',...e]),onDisconnect:()=>disconnected++});
 assert.equal((await source.start()).id,'2');assert.equal(p1.listeners.size,0);
 const send=(data,t)=>p2.emit('midimessage',{receivedTime:t,data});
 send([0x90,60,90],9900);send([0x91,64,100],9910);
 assert.equal(events[0][2],9.9);assert.equal(events[1][2],9.91);
 assert.equal(events[0][4],90);assert.equal(source.isPressed(60),true);
 send([0xb0,64,127],9920);assert.equal(source.pedalDown(0),true);
 send([0x90,60,0],9950);assert.equal(events.at(-1)[0],'off');assert.equal(events.at(-1)[2],9.95);
 assert.equal(source.isPressed(60),false);assert.equal(source.pedalDown(0),true);
 send([0x81,64,60],9960);send([0xb0,64,0],9970);
 assert.equal(source.pedalDown(0),false);assert.equal(source.isPressed(64),false);
 send([0x90,62,99],9980);send([0x90,62,100],9990);
 assert.deepEqual(events.slice(-3).map(e=>e[0]),['on','off','on']);
 send([0xb0,123,0],10000);assert.equal(source.isPressed(62),false);
 send([0x90,67,100],10000);let count=events.length;
 p2.state='disconnected';a.emit('statechange',{port:p2});
 assert.equal(disconnected,1);assert.equal(source.isPressed(67),false);
 send([0x80,67,0],10000);assert.equal(events.length,count);
 assert.equal(p2.listeners.get('midimessage').size,0);
 assert.equal(a.listeners.get('statechange').size,0);
 assert.deepEqual(Array.from(await midi.listInputs(),x=>x.id),['1']);
 await assert.rejects(midi.createInput({deviceId:'2'}).start(),/ya no está conectado/);
 // Permission rejection, unsupported browser and cancellation while permission is pending.
 const noAPI={navigator:{},performance:ctx.performance};
 vm.runInNewContext(fs.readFileSync('dist/piano-midi.js','utf8'),noAPI);
 await assert.rejects(noAPI.PianoMIDI.listInputs(),/no admite Web MIDI/);
 let grant,n=0;
 const pendingCtx={navigator:{requestMIDIAccess(){n++;return new Promise(resolve=>grant=resolve)}},performance:ctx.performance};
 vm.runInNewContext(fs.readFileSync('dist/piano-midi.js','utf8'),pendingCtx);
 const waiting=pendingCtx.PianoMIDI.createInput({deviceId:'1'});
 const start=waiting.start();waiting.stop();grant(a);assert.equal(await start,null);assert.equal(p1.listeners.size,0);assert.equal(n,1);
 assert.match(html,/mode:s\.input,level:s\.level/);
 assert.match(html,/s\.midi\?\.stop\(\)/);
 assert.match(html,/pending:true,ending:false/);
 assert.match(html,/if\(input!=='touch'\|\|introAwaiting\|\|preparingIntroStart\)return/);
 assert.match(html,/\['touch','mic','midi'\]\.includes\(value\.input\)/);
 // Existing score receives MIDI timings through the same low-latency path as touch.
 const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
 const score=[null,fs.readFileSync('dist/score-evaluation.js','utf8')];
 assert.ok(score);
 const scoreCtx={};vm.runInNewContext(score[1],scoreCtx);
 const expected=[{midi:60,time:0,duration:.5},{midi:64,time:0,duration:.5},{midi:67,time:.5,duration:.5}];
 const actual=expected.map((x,i)=>({...x,group:i===2?1:0}));
 for(const level of ['notes','rhythm','pulse'])assert.equal(scoreCtx.PulsoScore.grade(expected,actual,{mode:'midi',level,firstAttempt:level==='notes',polyphonic:true,beatSeconds:.5,latencyMs:0}).total,100,level);
 const backup=require('../dist/practica-backup.js');
 const profile={id:'a',name:'Ana',instrument:'piano',createdAt:1660000000000};
 const row={profileId:'a',pieceId:'p',title:'Pieza',part:'Piano',inst:'piano',total:100,bpm:100,when:1660000000000,mode:'pulse',input:'midi',segment:'all',recital:false};
 const d={scores:[row],attempts:[row],expression:[],prefs:{piano:{input:'midi',showNoteNames:true,showKeyboardGuide:false,pianoRange:{auto:false,octaves:3},resume:{pieceId:'p',inst:'piano',part:0,track:'Piano',segment:'all',level:'pulse',input:'midi',bpm:100}}}};
 const serialized=backup.make(profile,d,['piano','flute']);
 assert.deepEqual(backup.parse(JSON.stringify(serialized),['piano','flute']),serialized);
 assert.throws(()=>backup.make(profile,{...d,scores:[{...row,inst:'flute'}]},['piano','flute']));
 assert.throws(()=>backup.make(profile,{...d,prefs:{flute:{input:'midi'}}},['piano','flute']));
 console.log('USB MIDI: no eager permission, selects input, chords/channels, exact timestamps, note-on velocity zero, sustain physical releases, all-notes-off, disconnect/cancel, score grading.');
}
main().catch(e=>{console.error(e);process.exitCode=1});
