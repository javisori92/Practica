/* Identify explicitly written/declared piano + other pitched source. This
   role does not manufacture hands, notes or parts. All IDs remain unchanged. */
(function(root){
'use strict';
const original=t=>t?.notes?.length&&!t.compositeTrack&&!t.reduction&&!t.pianoHand&&!t.playbackOnly&&!t.percussion;
const explicitPiano=t=>{
 if(t.xmlPart)return false; // XML declaration is checked via layout metadata.
 if(!Number.isInteger(t.midiTrack))return false;
 const named=/\b(?:piano(?:forte)?|mano derecha|mano izquierda|right hand|left hand)\b/i.test(t.name||'');
 const programmed=t.programChanges?.length&&t.programs?.length&&t.programs.every(p=>Number.isInteger(p)&&p>=0&&p<=6);
 return t.soundInstrument==='piano'&&(named||programmed);
};
function sourceRoles(p){
 if(!p||p.midiFormat===2)return null;
 const originals=(p.tracks||[]).filter(original);
 const pianoParts=new Set((p.layoutInfo||[]).filter(l=>l.voices>0&&l.piano&&!l.other&&!l.multiple).map(l=>l.xmlPart));
 const piano=originals.filter(t=>pianoParts.has(t.xmlPart)||explicitPiano(t));
 if(!piano.length)return null;
 const selected=new Set(piano.map(t=>t.sourceTrackId));
 // An unknown timbre or channel 10 alone is not a named pitched solist.
 const solo=originals.filter(t=>!selected.has(t.sourceTrackId)&&!pianoParts.has(t.xmlPart)&&typeof t.soundInstrument==='string'&&t.soundInstrument!==''&&t.soundInstrument!=='piano'&&(!Number.isInteger(t.midiTrack)||t.programChanges?.length));
 return solo.length?{selected,pianoParts,solo}:null;
}
function choices(p,indices){
 const roles=sourceRoles(p);if(!roles)return [];
 return indices.filter(i=>{
   const t=p.tracks[i];if(!t||t.reduction||t.compositeTrack||t.playbackOnly)return false;
   if(t.pianoHand)return !!t.sourceTrackIds?.length&&t.sourceTrackIds.every(k=>roles.selected.has(k));
   return original(t)&&roles.selected.has(t.sourceTrackId);
 });
}
const api={sourceRoles,choices};
if(typeof module==='object'&&module.exports)module.exports=api;else root.PracticaPianistRole=api;
})(globalThis);
