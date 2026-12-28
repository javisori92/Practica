/* Playback-only ensemble mixer and exact MS Basic GM percussion routing. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.PracticaEnsemble=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),obj=v=>v&&typeof v==='object'&&!Array.isArray(v),key=v=>typeof v==='string'&&v.length>0&&v.length<=512&&!['__proto__','constructor','prototype'].includes(v);
function validate(data){if(!obj(data)||Object.keys(data).length>100)throw Error('Mezclas no válidas.');const out=Object.create(null);
 for(const [id,rows] of Object.entries(data)){if(!key(id)||!obj(rows)||Object.keys(rows).length>128)throw Error('Mezcla no válida.');const maps=Object.create(null);
  for(const [track,v] of Object.entries(rows)){if(!key(track)||!obj(v)||!Number.isInteger(v.volume)||v.volume<0||v.volume>100||typeof v.mute!=='boolean'||typeof v.solo!=='boolean')throw Error('Control de pista no válido.');maps[track]={volume:v.volume,mute:v.mute,solo:v.solo}}
  out[id]=maps;
 }return out;}
function trackKey(t,i=0){return t.sourceTrackId||t.pianoGroupId&&JSON.stringify(['piano-role',t.pianoGroupId,t.pianoRole])||JSON.stringify(['legacy',t.xmlPart||'',t.xmlStaff||'',t.xmlVoice||'',t.midiTrack??'',t.midiChannel??'',t.name||'',i])}
function isEnsemble(p){return !!p&&(globalThis.PracticaVoiceTrack?.requiresVoice(p)||p.playbackOnlyTracks?.length>0||p.pianoSourceGroups?.length>1||new Set((p.tracks||[]).filter(t=>!t.compositeTrack&&!t.pianoHand&&!t.reduction).map((t,i)=>t.xmlPart|| (Number.isInteger(t.midiTrack)?'midi:'+t.midiTrack+':'+t.midiChannel:''))).size>1)}
const programTimbre=p=>Number.isInteger(p)&&p>=0&&p<128?({0:'piano',12:'marimba',13:'xylophone',16:'organ',24:'guitar',26:'electric-guitar',32:'bass',40:'violin',42:'cello',47:'timpani',56:'trumpet',57:'trombone',58:'tuba',59:'muted-trumpet',60:'french-horn',65:'alto-sax',66:'tenor-sax',67:'baritone-sax',68:'oboe',70:'bassoon',71:'clarinet',72:'piccolo',73:'flute',74:'recorder',79:'ocarina',85:'voice-lead'})[p]||'gm-'+p:'';
const drumsTimbre=p=>Number.isInteger(p)&&p>0&&p<128?'drums-'+p:'drums';
function noteTimbre(n,t={}){const p=n.playback?.program,b=n.playback?.bank;if(t.percussion||n.percussion||b===128)return drumsTimbre(p);if(Number.isInteger(b)&&b>0&&Number.isInteger(p)&&p>=0&&p<128)return 'bank-'+b+'-gm-'+p;return programTimbre(p)||t.timbre||t.soundInstrument||'piano'}
function mixTracks(tracks,prefs={},keepMuted=false){const rows=tracks.map((t,i)=>{const id=trackKey(t,i),v=own(prefs,id)?prefs[id]:{},volume=clamp(Number.isInteger(v.volume)?v.volume:100,0,100);return {...t,trackId:id,volume,mute:v.mute===true,solo:v.solo===true,ensemble:true}});const solo=rows.some(t=>t.solo&&!t.mute);return rows.map(t=>({...t,mixMuted:t.mute||t.volume===0||solo&&!t.solo,notes:t.notes.map(n=>({...n,timbre:noteTimbre(n,t)}))})).filter(t=>keepMuted||!t.mixMuted)}
function percussion(p,selected){if(p?.midiFormat!==2)return p?.playbackOnlyTracks||[];return (p.playbackOnlyTracks||[]).filter(t=>t.midiTrack===selected?.midiTrack)}
function drum(context,midi,time,velocity=85,volume=100,output=context?.destination,timbre='drums'){
 if(!context||!Number.isInteger(midi)||midi<0||midi>127||!(volume>0))return null;
 return globalThis.PulsoTimbres?.play(context,midi,time,.9,'percussion',false,{sampleVelocity:velocity,gain:Math.max(0,volume/100),mixOnly:true},output,timbre)||null;
}
return {validate,trackKey,isEnsemble,mixTracks,percussion,drum,noteTimbre,programTimbre,drumsTimbre};
});
