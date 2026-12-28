/* Octave numbering is a local presentation preference. Never use these
   values to encode MusicXML, MIDI, pitch tracking or sounding frequencies. */
(function(root){
'use strict';
const KEY='practica.octaveNotation.v1',N=['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'];
const normalize=mode=>mode==='scientific'?'scientific':'franco-belgian';
function load(){try{return normalize(root.localStorage?.getItem(KEY))}catch{return 'franco-belgian'}}
let current=load();
const mode=()=>current;
function setMode(value){try{const next=normalize(value);root.localStorage.setItem(KEY,next);current=next;return true}catch{return false}}
root.addEventListener?.('storage',e=>{if(e.key===KEY||e.key===null)current=load()});
function written(octave){return Number(octave)-(mode()==='scientific'?0:1)}
function octave(midi){return written(Math.floor(midi/12)-1)}
function name(midi){return Number.isFinite(midi)?N[((Math.round(midi)%12)+12)%12]+octave(Math.round(midi)):'—'}
const api=Object.freeze({mode,setMode,written,octave,name});
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.PracticaPitchLabels=api;
})(typeof globalThis==='object'?globalThis:this);
