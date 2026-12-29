/* Shared score mix. Values are linear percentages, independent of the device
   output and practice preferences. MusicXML also carries a standard part level. */
(function(root){
'use strict';
const tag='practica-mix-v1',key=(id,staff)=>JSON.stringify([id,Number(staff)||1]);
const clamp=v=>Math.max(0,Math.min(200,Math.round(v)));
const volume=(v,f=100)=>Number.isFinite(v)?clamp(v):f;
const state=v=>({volume:volume(v?.volume),mute:v?.mute===true,solo:v?.solo===true});
const docOf=x=>typeof x==='string'?new DOMParser().parseFromString(x,'application/xml'):x;
const parts=d=>[...d.querySelectorAll('part-list > score-part')];
const field=d=>d.querySelector('miscellaneous-field[name="'+tag+'"]');
const xml=d=>new XMLSerializer().serializeToString(d);
function read(x,local=false){
 const d=docOf(x),map=new Map();map.master=100;
 let saved;
 try{saved=JSON.parse(field(d)?.textContent||'null')}catch{}
 map.master=volume(saved?.master);
 const channels=new Map();
 for(const r of Array.isArray(saved?.channels)?saved.channels:[])if(r&&typeof r.id==='string')channels.set(key(r.id,r.staff),state(r));
 for(const part of parts(d)){
  const id=part.id,standard=part.querySelector('midi-instrument > volume');
  const level=standard?volume(Number(standard.textContent)):100;
  for(const staff of [1,2]){
   const row=channels.get(key(id,staff))||channels.get(key(id,1))||{volume:level};
   map.set(key(local?'local':id,staff),state(row));
  }
 }
 return map;
}
function add(parent,name,before=null){
 const e=parent.ownerDocument.createElementNS(parent.namespaceURI,name);parent.insertBefore(e,before);return e;
}
function write(x,map,local=false){
 const d=docOf(x),r=d.documentElement;
 const identification=r.querySelector(':scope > identification')||add(r,'identification',r.querySelector('defaults,credit,part-list'));
 const misc=identification.querySelector('miscellaneous')||add(identification,'miscellaneous');
 const f=field(d)||add(misc,'miscellaneous-field');f.setAttribute('name',tag);
 const channels=[];
 for(const p of parts(d)){
  const part=[...r.children].find(e=>e.localName==='part'&&e.id===p.id);
  const two=part?.querySelector('staves')?.textContent.trim()==='2'||[...(part?.querySelectorAll('note > staff')||[])].some(s=>s.textContent==='2');
  const levels=[];
  for(const staff of two?[1,2]:[1]){
   const v=state(map.get(key(local?'local':p.id,staff)));
   channels.push({id:p.id,staff,...v});levels.push(v.mute?0:v.volume);
  }
  for(const midi of p.querySelectorAll('midi-instrument')){
   const el=midi.querySelector('volume')||add(midi,'volume',midi.querySelector('pan,elevation'));
   el.textContent=String(Math.min(100,Math.max(...levels)));
  }
 }
 f.textContent=JSON.stringify({master:volume(map.master),channels});
 return xml(d);
}
function attach(p,d){
 if(!field(d)&&!d.querySelector('midi-instrument > volume'))return;
 const map=read(d),tracks=[...p.tracks,...(p.playbackOnlyTracks||[])];
 const rows=tracks.map(t=>map.get(key(t.xmlPart,t.xmlStaff))||state());
 const solo=rows.some(v=>v.solo&&!v.mute);
 p.songMix={master:map.master,channels:[...map]};
 tracks.forEach((t,i)=>{
  if(t.compositeTrack||t.reduction||t.pianoHand)return;
  const v=rows[i],gain=v.mute||solo&&!v.solo?0:v.volume*map.master/10000;
  for(const n of t.notes){n.playback||={};n.playback.songGain=gain}
 });
}
function importMidi(text,p){
 const tracks=[...p.tracks,...(p.playbackOnlyTracks||[])].filter(t=>!t.compositeTrack).sort((a,b)=>a.midiTrack-b.midiTrack||a.midiChannel-b.midiChannel);
 if(!tracks.some(t=>t.channelLevel!=null))return text;
 const d=docOf(text),mix=read(d),used=new Set();
 for(const [i,part] of parts(d).entries()){
  const channel=Number(part.querySelector('midi-channel')?.textContent)-1;
  const t=tracks.find(t=>!used.has(t)&&t.midiChannel===channel)||tracks.find(t=>!used.has(t));
  if(!t)continue;used.add(t);
  if(t.channelLevel!=null)for(const staff of [1,2])mix.set(key(part.id,staff),state({volume:t.channelLevel}));
 }
 return write(d,mix);
}
function importMuse(text,raw,settings){
 const d=docOf(text),mix=read(d),native=docOf(new TextDecoder().decode(raw));
 const originals=[...native.querySelectorAll('Score > Part')];
 const amp=db=>volume(100*Math.pow(10,db/20));
 let found=false;
 if(Number.isFinite(settings?.master?.volumeDb)){mix.master=amp(settings.master.volumeDb);found=true}
 for(const [i,part] of parts(d).entries()){
  const original=originals[i];if(!original)continue;
  const tr=settings?.tracks?.find(t=>String(t.partId)===original.getAttribute('id'));
  const controller=original.querySelector('Channel controller[ctrl="7"]');
  const level=Number.isFinite(tr?.out?.volumeDb)?amp(tr.out.volumeDb):controller?volume(Number(controller.getAttribute('value'))*100/127):null;
  if(level==null&&!tr?.soloMuteState)continue;
  found=true;
  for(const staff of [1,2])mix.set(key(part.id,staff),state({...tr?.soloMuteState,volume:level??mix.get(key(part.id,staff))?.volume}));
 }
 return found?write(d,mix):text;
}
// The analyser reports sample peak, not an instantaneous true-peak measurement.
function paintMeter(container,value){
 const m=value||{},db=Number.isFinite(m.db)?m.db:null,ground=db==null||db<-60;
 const level=Math.max(-60,Math.min(0,db??-60)),bar=container.querySelector('.sm-meter'),fill=bar.firstElementChild,caption=container.querySelector('.sm-output-caption'),label=container.querySelector('.sm-output-value');
 const limited=m.limiting===true,captionText=limited?'Protección':'Salida',labelText=ground?'Sin señal':db.toFixed(1)+' dBFS';
 const accessible=labelText+(limited?' · protección activa':'');
 if(caption.textContent!==captionText)caption.textContent=captionText;
 if(label.textContent!==labelText)label.textContent=labelText;
 container.dataset.limiting=String(limited);
 fill.style.width=(100*(level+60)/60)+'%';
 bar.setAttribute('aria-valuenow',level.toFixed(1));bar.setAttribute('aria-valuetext',accessible);
 container.title=accessible;
}
function show({host,rows,mix,get,preview,update,play,playing}){
 const d=document.createElement('dialog');d.className='song-mixer';d.setAttribute('aria-label','Mezclador');
 d.innerHTML='<header><strong>Mezclador</strong><button type="button">▶ Escuchar</button><button type="button">Listo</button></header><div class="sm-console"><div class="sm-bank"></div></div><small>M · Silencio　 S · Solo　 Pulsa el porcentaje para volver al 100 %.</small>';
 const [listen,done]=d.querySelectorAll('button'),bank=d.querySelector('.sm-bank');
 let outputMeter=null;
 const refresh=()=>{listen.textContent=playing()?'Ⅱ Pausa':'▶ Escuchar';if(outputMeter)paintMeter(outputMeter,root.PracticaOutput?.meter?.());};
 listen.onclick=()=>{play();refresh()};done.onclick=()=>d.close();
 let timer=null;
 d.onclose=()=>{if(timer!==null)clearInterval(timer);timer=null;d.remove()};
 function strip(row){
  const channel=document.createElement('section'),v=row?get(row):mix,k=row?'volume':'master';
  channel.className='sm-strip'+(row?'':' sm-master');
  channel.style.setProperty('--channel',v.color||row?.color||'var(--accent,#6042be)');
  channel.innerHTML='<b></b><button type="button"></button><input type="range" min="0" max="200" step="1"><div><button type="button">M</button><button type="button">S</button></div>';
  const label=row?.name||'General',heading=channel.querySelector('b'),fader=channel.querySelector('input'),[reset,mute,solo]=channel.querySelectorAll('button');
  heading.textContent=heading.title=label;
  fader.setAttribute('aria-label','Volumen · '+label);reset.title='Restablecer '+label;
  mute.setAttribute('aria-label','Silenciar '+label);solo.setAttribute('aria-label','Solo '+label);
  const paint=()=>{
   reset.textContent=v[k]+' %';fader.value=v[k];fader.setAttribute('aria-valuetext',reset.textContent);
   mute.setAttribute('aria-pressed',String(!!v.mute));solo.setAttribute('aria-pressed',String(!!v.solo));
   channel.dataset.muted=String(!!v.mute||!v[k]);
  };
  if(!row){
   channel.querySelector('div').remove();
   outputMeter=document.createElement('section');outputMeter.className='sm-output-level';
   outputMeter.innerHTML='<span class="sm-output-caption">Salida</span><div class="sm-meter" role="meter" aria-label="Pico de salida general" aria-valuemin="-60" aria-valuemax="0" aria-valuenow="-60" aria-valuetext="Sin señal"><i></i></div><span class="sm-output-value">Sin señal</span>';
   channel.append(outputMeter);
  }
  reset.onclick=()=>{update(()=>v[k]=100);paint()};
  mute.onclick=()=>{update(()=>{v.mute=!v.mute;if(v.mute)v.solo=false});paint()};
  solo.onclick=()=>{update(()=>{v.solo=!v.solo;if(v.solo)v.mute=false});paint()};
  fader.oninput=()=>{preview(row,+fader.value);reset.textContent=fader.value+' %';fader.setAttribute('aria-valuetext',reset.textContent)};
  fader.onchange=()=>{update(()=>{delete v.preview;v[k]=+fader.value},true);paint()};
  paint();(row?bank:bank.parentNode).append(channel);
 }
 d.addEventListener('close',()=>{for(const r of rows)delete get(r).preview;preview(null,mix.master)});
 rows.forEach(strip);strip(null);host.append(d);d.showModal();refresh();timer=setInterval(()=>{if(!d.isConnected||!d.open){clearInterval(timer);timer=null;return}refresh()},100);
}
root.PracticaSongMix={read,write,attach,importMidi,importMuse,show};
})(globalThis);
