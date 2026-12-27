'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {fitGroups}=require('../dist/adaptive-toolbar.js');
// Priority groups that don't fit are skipped, not partially displayed.
assert.deepEqual(fitGroups(100,[[34],[34],[34]],4),[true,true,false]);
assert.deepEqual(fitGroups(108,[[34],[34],[34]],4),[true,true,false]);
assert.deepEqual(fitGroups(110,[[34],[34],[34]],4),[true,true,true]);
assert.deepEqual(fitGroups(85,[[34,60,34],[34],[34]],4),[false,true,true]);
assert.deepEqual(fitGroups(0,[[34],[34,34]],4),[false,false]);
assert.deepEqual(fitGroups(160,[[34,60,34],[34]],4),[true,false]);
const js=fs.readFileSync('dist/adaptive-toolbar.js','utf8'),html=fs.readFileSync('dist/index.html','utf8'),css=fs.readFileSync('dist/studio-ux.css','utf8'),sw=fs.readFileSync('dist/sw.js','utf8');
assert.match(html,/src="adaptive-toolbar\.js(?:\?v=[0-9.]+)?"/);assert.match(sw,/'adaptive-toolbar\.js'/);
// Display choices use the originals; no persistence, scoring or audio logic.
assert.match(js,/src\.click\(\)/);assert.match(js,/src\.dispatchEvent\(new Event\('change'/);assert.doesNotMatch(js,/localStorage|AudioContext/);
assert.match(js,/isPiano\(\)&&sourceVisible\('noteNamesToggle'\)/);
assert.match(js,/!isPlayer\(\)&&isPiano\(\)&&sourceVisible\('keyboardGuideToggle'\)/);
assert.match(js,/isStaff\(\)&&sourceVisible\('fingeringsToggle'\)/);
assert.match(js,/compactPlayer.*max-width:600px.*orientation:portrait/);
assert.match(css,/\.adaptive-shortcuts\[hidden\][^{]*\{display:none!important\}/);
assert.match(js,/footprint\(map\.get\(c\.id\)\)/);
console.log('Responsive controls: pixel budget, grouped actions, source gating, no scoring/storage changes and narrow overflow fallback.');
// Exercise the actual browser script using a DOM model with synthetic geometry.
// This does not play audio or load music; all actions are the existing controls.
const vm=require('node:vm');
class El{
 constructor(tag='button',w=34){this.tagName=tag.toUpperCase();this.width=w;this.children=[];this.parentElement=null;this.dataset={};this.attributes={};this.listeners={};this.hidden=false;this.disabled=false;this.textContent='';this.value='';this.type=tag;this.options=[];this.classList={contains:()=>false};}
 setAttribute(k,v){this.attributes[k]=String(v)} getAttribute(k){return this.attributes[k]??null} removeAttribute(k){delete this.attributes[k]}
 append(...items){for(const x of items){if(x.parentElement)x.parentElement.children=x.parentElement.children.filter(c=>c!==x);x.parentElement=this;this.children.push(x)}}
 replaceChildren(...items){for(const c of this.children)c.parentElement=null;this.children=[];this.append(...items);if(this.tagName==='SELECT')this.options=items}
 cloneNode(){const x=new El(this.type,this.width);x.value=this.value;x.textContent=this.textContent;x.disabled=this.disabled;return x}
 getBoundingClientRect(){return {width:this.hidden?0:this.width,height:this.hidden?0:34}}
 addEventListener(type,fn){this.listeners[type]=fn} contains(x){return x===this||this.children.some(c=>c.contains(x))} focus(){}
 dispatchEvent(event){this.listeners[event.type]?.(event);this['on'+event.type]?.(event)}
 click(){if(this.disabled)return;if(this.type==='checkbox')this.checked=!this.checked;this.onclick?.();this.listeners.click?.();}
}
const doc={ids:new Map(),body:new El('body'),activeElement:null,createElement:t=>new El(t,t==='select'?110:34),getElementById(id){return this.ids.get(id)},querySelector(q){return q==='.transport'?this.ids.get('transport'):null},addEventListener(){}};
const id=(name,el=new El())=>{doc.ids.set(name,el);return el;};
const host=id('pianoToolbar',new El('div',1300)),transport=id('transport',new El('div',600)),player=id('playerTransport',new El('div',410));
host.clientWidth=1300;transport.clientWidth=600;host.append(new El('div',44),transport,new El('div',76),player);transport.width=170;player.hidden=true;
const options=id('studioOptionsBody',new El('div'));id('studioOptionsDialog',new El('dialog'));id('studioMore');
for(const key of ['noteNamesToggle','fingeringsToggle','keyboardGuideToggle','pianoRangeOpen','scoreZoomReset','playerSlower','playerTempoReset','playerFaster','playerLoopA','playerLoopB','playerLoopReset','engravedPrev','engravedNext','metroLive','instrumentPositionsToggle','guitarTabToggle','playerKeyboard','playerOptions','start','guide','stop','restart','liveTempo','beatLights'])id(key);
for(const key of ['rangeKeyNames','playerLoop']){const el=id(key,new El('input'));el.type='checkbox';el.checked=false;}
let named=0;doc.ids.get('noteNamesToggle').onclick=()=>{named++;doc.ids.get('noteNamesToggle').setAttribute('aria-pressed',String(named%2===1));};
const motion=id('engravedMotion',new El('select',110));motion.value='flow';motion.options=[new El('option'),new El('option')];motion.options[0].value='flow';motion.options[1].value='blocks';let chosen='';motion.onchange=()=>chosen=motion.value;
id('scoreZoomRange').value='0';id('playerTempo').textContent='92 BPM';let tempo=0;doc.ids.get('playerSlower').onclick=()=>tempo--;
doc.body.dataset={page:'practice',flow:'lesson',instrument:'piano',pianoView:'staff',pianoKeyboard:'true'};doc.body.classList.contains=c=>c==='focus-mode';
for(const x of ['keyboardGuideToggle','instrumentPositionsToggle','guitarTabToggle','metroLive'])doc.ids.get(x).hidden=true;
let callbacks=[],portrait=false;const environment={document:doc,window:{},HTMLElement:El,Event:class{constructor(type){this.type=type}},MutationObserver:class{observe(){}},ResizeObserver:class{observe(){}},getComputedStyle:e=>({display:e.hidden?'none':'flex',position:'static',paddingLeft:'4px',paddingRight:'4px',columnGap:'4px'}),matchMedia:()=>({matches:portrait}),addEventListener(){},requestAnimationFrame:fn=>{callbacks.push(fn);return callbacks.length;}};
vm.createContext(environment);vm.runInContext(js,environment);const flush=()=>{const fn=callbacks.shift();if(fn)fn();};flush();
const shortcuts=host.children.find(e=>e.className==='adaptive-shortcuts'),lookup=key=>shortcuts.children.find(e=>e.dataset.quick===key),displayed=key=>!shortcuts.hidden&&!lookup(key).hidden;
assert(displayed('noteNamesToggle'));assert(displayed('engravedMotion'));assert(!displayed('keyboardGuideToggle'));assert(!displayed('playerSlower'));
lookup('noteNamesToggle').click();flush();assert.equal(named,1);assert.equal(lookup('noteNamesToggle').getAttribute('aria-pressed'),'true');
lookup('engravedMotion').value='blocks';lookup('engravedMotion').dispatchEvent({type:'change'});flush();assert.equal(chosen,'blocks');
// A user can still change view on a narrow phone using the original dialog.
host.clientWidth=250;lookup('noteNamesToggle').click();flush();assert(shortcuts.hidden);assert.equal(named,2);
// Player tempo controls are all shown together, not a single orphan minus.
host.clientWidth=1300;doc.body.dataset.flow='player';player.hidden=false;lookup('noteNamesToggle').click();flush();assert(displayed('playerSlower'));assert(displayed('playerTempoReset'));assert(displayed('playerFaster'));assert.equal(lookup('playerTempoReset').textContent,'92 BPM');lookup('playerSlower').click();flush();assert.equal(tempo,-1);
portrait=true;lookup('playerSlower').click();flush();assert(shortcuts.hidden);
// Mono instruments never inherit piano-only shortcuts.
portrait=false;doc.body.dataset.instrument='flute';doc.body.dataset.flow='lesson';lookup('noteNamesToggle').click();flush();assert.equal(shortcuts.parentElement,transport);assert(!displayed('noteNamesToggle'));assert(!displayed('rangeKeyNames'));
console.log('Adaptive DOM integration: direct controls, canonical actions, state sync, grouped playback, narrow fallback and instrument gating.');
