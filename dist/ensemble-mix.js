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
const noiseBuffers=new WeakMap();
function noise(context){if(!noiseBuffers.has(context)){const b=context.createBuffer(1,Math.round(context.sampleRate*.65),context.sampleRate),x=b.getChannelData(0);let seed=1234567;for(let i=0;i<x.length;i++){seed=(Math.imul(seed,1664525)+1013904223)|0;x[i]=(seed>>>0)/2147483648-1;}noiseBuffers.set(context,b)}return noiseBuffers.get(context)}
function legacyDrum(context,midi,time,velocity=85,volume=100,output=context?.destination){
 if(!context||!Number.isInteger(midi)||midi<0||midi>127||!(volume>0))return null;
 const t=Math.max(context.currentTime,time),v=context.createGain(),amp=.28*clamp(velocity/127,.04,1)*volume/100,nodes=[],filters=[];
 v.gain.setValueAtTime(.0001,t);v.gain.exponentialRampToValueAtTime(Math.max(.0002,amp),t+.004);v.connect(output);
 let length=.12;
 function sine(freq,end){const o=context.createOscillator();o.type='sine';o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,end),t+length*.8);o.connect(v);nodes.push(o)}
 function hiss(type,frequency,q=.7){const s=context.createBufferSource(),f=context.createBiquadFilter();s.buffer=noise(context);f.type=type;f.frequency.value=frequency;f.Q.value=q;s.connect(f);f.connect(v);nodes.push(s);filters.push(f)}
 if([35,36].includes(midi)){length=.18;sine(145,42)}
 else if([38,40,37,39].includes(midi)){length=.13;hiss('bandpass',1800,.5);sine(180,110)}
 else if([42,44,46].includes(midi)){length=midi===46?.27:.055;hiss('highpass',6500)}
 else if([41,43,45,47,48,50].includes(midi)){length=.22;sine(95+(midi-41)*19,55+(midi-41)*8)}
 else if([49,51,52,55,57,59].includes(midi)){length=.44;hiss('highpass',4300)}
 else{length=.12;hiss('bandpass',900+(midi%20)*115,1.4)}
 v.gain.exponentialRampToValueAtTime(.0001,t+length);let pending=nodes.length;
 for(const n of nodes){n.onended=()=>{try{n.disconnect()}catch{}if(--pending===0){for(const f of filters)try{f.disconnect()}catch{}try{v.disconnect()}catch{}}};n.start(t);n.stop(t+length+.01)}
 return {o:{stop(){for(const n of nodes)try{n.stop()}catch{}}},v};
}
function drum(context,midi,time,velocity=85,volume=100,output=context?.destination,timbre='drums'){
 if(globalThis.PulsoTimbres?.engineFor?.(context)!=='complete')return legacyDrum(context,midi,time,velocity,volume,output);
 if(!context||!Number.isInteger(midi)||midi<0||midi>127||!(volume>0))return null;
 return globalThis.PulsoTimbres?.play(context,midi,time,.9,'percussion',false,{sampleVelocity:velocity,gain:Math.max(0,volume/100),mixOnly:true},output,timbre)||null;
}
return {validate,trackKey,isEnsemble,mixTracks,percussion,drum,legacyDrum,noteTimbre,programTimbre,drumsTimbre};
});
