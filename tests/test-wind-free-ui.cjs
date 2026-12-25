'use strict';
// An isolated DOM/event fixture exercises actual mount handlers and fake
// microphone callback times, without asking for permission or using music.
const assert=require('node:assert/strict');
class Element {
 constructor(tag){this.tagName=tag;this.children=[];this.style={};this.events={};this.className='';this.value='';this.textContent='';this.open=false;this.clientWidth=380;this.clientHeight=220;this.scrollTop=0;this.classList={toggle(){}};}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 addEventListener(name,fn){this.events[name]=fn}
 setAttribute(name,val){this[name]=val}
 showModal(){this.open=true}
 close(){this.open=false;this.events.close?.()}
 click(){return this.onclick?.()}
 remove(){}
 getContext(){return null}
}
const trigger=new Element('button'),body=new Element('body'),listeners={};
global.document={body,hidden:false,getElementById:id=>id==='windFreeOpen'?trigger:null,createElement:t=>new Element(t),addEventListener:(name,fn)=>listeners[name]=fn};
const mem=new Map();
global.localStorage={getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v)};
global.confirm=()=>true;global.requestAnimationFrame=fn=>{global.nextFrame=fn;return 1};global.cancelAnimationFrame=()=>{};
let context={currentTime:1,resume:async()=>{}},mic,stops=0;
global.PulsoAudio={createMic(config){mic=config;return {start:async()=>{},stop:()=>stops++}}};
const api=require('../dist/wind-free.js');
function find(el,predicate){if(predicate(el))return el;for(const child of el.children){const result=find(child,predicate);if(result)return result;}}
(async()=>{
 const {dialog}=api.mount({profile:{id:'qa',name:'QA'},instrument:'alto-sax',instrumentName:'Saxo alto',transpose:-9,getAudio:()=>context,settings:()=>({referenceHz:442,sensitivity:60,adaptive:true}),canOpen:()=>true});
 assert.equal(trigger.hidden,false);trigger.click();assert(dialog.open);
 const btn=txt=>find(dialog,e=>e.tagName==='button'&&e.textContent===txt);
 assert(btn('● Grabar nueva'));assert(btn('Practicar imitación').disabled);
 await btn('● Grabar nueva').click();
 assert.equal(mic.referenceHz,442);
 mic.onNoteOn(60,1.123);mic.onNoteOff(60,1.443,{evidence:'acoustic',reason:'silence'});
 mic.onNoteOn(62,1.5);context.currentTime=1.9;btn('■ Detener').click();
 assert.equal(stops,1);assert(!btn('Guardar').disabled);
 btn('Guardar').click();
 const saved=api.repository(global.localStorage,'qa','alto-sax').load()[0];
 assert.equal(saved.notes.length,2);assert.equal(saved.notes[0].midi,69);assert.equal(saved.notes[1].midi,71);assert.equal(saved.notes[1].evidence,'unknown');
 assert.equal(saved.duration,.8999999999999999);
 const pick=find(dialog,e=>e['aria-label']==='Seleccionar nota registrada');
 assert(pick);pick.value='n2';pick.onchange();
 const pitch=find(dialog,e=>e['aria-label']==='Nota escrita');pitch.value='70';btn('Aplicar corrección').click();btn('Guardar').click();
 const updated=api.repository(global.localStorage,'qa','alto-sax').load()[0];assert.equal(updated.notes[1].midi,70);assert.equal(updated.notes[1].evidence,'edited');
 // Start practice, exact original recording clock, and finish normally.
 context.currentTime=2;await btn('Practicar imitación').click();const base=5;
 for(const n of updated.notes){mic.onNoteOn(n.midi-9,base+n.start);mic.onNoteOff(n.midi-9,base+n.end,{evidence:'acoustic',reason:'silence'});}
 context.currentTime=base+updated.duration+.4;global.nextFrame();
 const result=find(dialog,e=>e.className==='wf-result');assert.match(result.textContent,/1000 \/ 1000/);
 // Closing during an active mic recording releases capture and retains a draft.
 context.currentTime=8;await btn('● Grabar nueva').click();mic.onNoteOn(60,8.1);context.currentTime=8.5;document.hidden=true;listeners.visibilitychange();
 assert(stops>=3);assert(!btn('Guardar').disabled);btn('Cerrar').click();assert(!dialog.open);
 console.log('PASS: home entry, UI record/start/stop, save, pitch edit, imitation result, background microphone teardown.');
})().catch(err=>{console.error(err);process.exitCode=1;});
