/* Exportación local de vídeo y SMF sincronizado. No captura micrófono, DOM,
 * controles ni datos de red; usa el reloj y muestras existentes de Práctica. */
(function(root){
'use strict';
const LEAD=5, TAIL=5, FPS=30, PPQ=1920;
const clamp=(v,l,h)=>Math.max(l,Math.min(v,h));
const natural=m=>![1,3,6,8,10].includes(((m%12)+12)%12),names=['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'];
const midiName=m=>names[((m%12)+12)%12];
const GM=Object.freeze({piano:0,organ:19,guitar:24,bass:32,violin:40,cello:42,timpani:47,trumpet:56,trombone:57,tuba:58,'french-horn':60,'alto-sax':65,'tenor-sax':66,oboe:68,bassoon:70,clarinet:71,piccolo:72,flute:73,recorder:74,ocarina:79,xylophone:13,marimba:12,voice:0});
function dimensions(aspect,resolution){
 const short=Number(resolution)===1080?1080:720,long=short*16/9;
 return aspect==='portrait'?{width:short,height:long}:{width:long,height:short};
}
function scaledClock(source,bpm){
 const factor=source.bpm/clamp(Number(bpm)||source.bpm,15,350);
 // Same tempo scaling as the player, including the written tempo contour.
 return {bpm:source.bpm/factor,factor,secAt:b=>source.secAt(b)*factor,beatAt:t=>source.beatAt(t/factor),bpmAt:b=>source.bpmAt(b)/factor,pulseAt:b=>source.pulseAt(b)};
}
function prepareTimeline(model,bpm,playback=root.PulsoPlayback){
 const clock=scaledClock(model.tempo,bpm),events=playback.plan(model.notes,clock.secAt,model.endBeat,0);
 if(!events.length)throw Error('No hay eventos de reproducción.');
 const musicEnd=events.reduce((a,e)=>Math.max(a,e.end),0);
 if(!(musicEnd>0)||!Number.isFinite(musicEnd))throw Error('La duración no es válida.');
 for(const e of events)if(!Number.isInteger(e.note.midi+model.transpose)||e.note.midi+model.transpose<0||e.note.midi+model.transpose>127)throw Error('La transposición contiene notas fuera del rango MIDI.');
 const sourceTempos=Array.isArray(model.track?.tempi)?model.track.tempi:model.piece?.tempi||[];
 const sourceMeters=Array.isArray(model.track?.meters)?model.track.meters:model.piece?.meters||[];
 const tempoBeats=[...new Set([0,...sourceTempos.map(d=>d.beat).filter(b=>Number.isFinite(b)&&b>0&&clock.secAt(b)<musicEnd)])].sort((a,b)=>a-b);
 const tempos=tempoBeats.map(beat=>({beat,value:clock.bpmAt(beat)}));
 const meters=[{beat:0,value:model.track?.meter||model.piece?.meter||[4,4]},...sourceMeters.filter(d=>Number.isFinite(d.beat)&&d.beat>=0&&clock.secAt(d.beat)<musicEnd)];
 return {clock,events,tempos,meters,musicEnd,total:LEAD+musicEnd+TAIL};
}
// Standard MIDI file (format 0, PPQ). Lead-in and tail each have a 120 BPM
// tempo meta event and exactly 10 quarter notes. The performed section uses
// the same scaled tempo contour, note attacks and physical key releases as
// the exported audio. Source controller values retain their own channel.
const u16=n=>[(n>>>8)&255,n&255],u32=n=>[(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255];
function vlq(n){if(!Number.isSafeInteger(n)||n<0||n>0x0fffffff)throw Error('El MIDI excede la duración admitida.');let a=[n&127];while(n>>>=7)a.unshift((n&127)|128);return a;}
const ascii=s=>[...s].map(c=>c.charCodeAt(0));
function meta(type,bytes){return [255,type,...vlq(bytes.length),...bytes]}
function tempoBytes(bpm){const n=clamp(Math.round(60000000/bpm),1,0xffffff);return meta(0x51,[(n>>>16)&255,(n>>>8)&255,n&255])}
function channelFor(n){const ch=n.playback?.midiChannel;return Number.isInteger(ch)&&ch>=0&&ch<16&&ch!==9?ch:0}
function makeMidi(model,timeline,velocity=root.PulsoPlayback.velocity){
 const {clock,events,musicEnd,tempos,meters}=timeline,leadTicks=PPQ*10,tailTicks=PPQ*10;
 const atBeat=b=>leadTicks+Math.max(0,Math.round(b*PPQ)),atTime=s=>atBeat(clock.beatAt(s));
 const last=atTime(musicEnd),final=last+tailTicks,rows=[];let serial=0;
 const push=(tick,order,bytes)=>rows.push({tick:Math.max(0,Math.min(final,tick)),order,bytes,serial:serial++});
 push(0,0,tempoBytes(120));
 const text=new TextEncoder();
 push(0,1,meta(0x03,[...text.encode(String(model.title||'Práctica').slice(0,240))]));
 const copyright=String(model.composer||'').trim();if(copyright)push(0,1,meta(0x01,[...text.encode('Autor: '+copyright.slice(0,200))]));
 for(const t of tempos){if(clock.secAt(t.beat)<musicEnd)push(atBeat(t.beat),0,tempoBytes(t.value));}
 for(const m of meters){
  const [num,den]=m.value||[],power=Math.log2(den);
  if(Number.isInteger(num)&&num>=1&&num<=64&&Number.isInteger(power)&&power>=0&&power<=6)push(atBeat(m.beat),1,meta(0x58,[num,power,24,8]));
 }
 const channels=new Set(events.map(e=>channelFor(e.note))),explicit=new Map();
 for(const d of model.controllers||[]){
  const ch=Number.isInteger(d.channel)?d.channel:0;
  if(!channels.has(ch)||!Number.isFinite(d.beat)||d.beat<0||clock.secAt(d.beat)>musicEnd+1e-6||!Number.isInteger(d.value)||d.value<0||d.value>127)continue;
  const list=explicit.get(ch)||[];list.push(d);explicit.set(ch,list);
  // Preserve change off/on ordering within the original time.
  push(atBeat(d.beat),2,[0xb0|ch,64,d.value]);
 }
 for(const ch of channels)push(0,2,[0xc0|ch,GM[model.timbre]??0]);
 const pedalAt=(ch,t)=>{let v=0;for(const c of explicit.get(ch)||[]){if(c.beat>t+1e-7)break;v=c.value}return v;};
 let sustainFolded=0;
 // If the original controller stream is missing, keep the audible sustain
 // by extending this note's release instead of inventing pedal events.
 for(const e of events){
  const ch=channelFor(e.note),m=e.note.midi+model.transpose,on=atTime(e.on),keyBeat=clock.beatAt(e.keyEnd);
  const pedalPresent=explicit.has(ch)&&pedalAt(ch,keyBeat)>=64;
  let end=e.keyEnd;if(e.end>e.keyEnd+1e-6&&!pedalPresent){end=e.end;sustainFolded++}
  const off=Math.max(on+1,atTime(end));
  push(on,4,[0x90|ch,m,clamp(Math.round(velocity(e.note)),1,127)]);
  push(off,3,[0x80|ch,m,0]);
 }
 for(const ch of explicit.keys())push(last,5,[0xb0|ch,64,0]); // release at the video cut.
 push(last,6,tempoBytes(120));push(final,10,meta(0x2f,[]));
 rows.sort((a,b)=>a.tick-b.tick||a.order-b.order||a.serial-b.serial);
 const track=[];let prev=0;
 for(const r of rows){track.push(...vlq(r.tick-prev),...r.bytes);prev=r.tick;}
 const bytes=Uint8Array.from([...ascii('MThd'),...u32(6),...u16(0),...u16(1),...u16(PPQ),...ascii('MTrk'),...u32(track.length),...track]);
 return {bytes,sustainFolded,controllers:[...explicit.values()].reduce((a,b)=>a+b.length,0)};
}
function keyLayout(lo,hi){
 const count=Array.from({length:hi-lo+1},(_,i)=>lo+i).filter(natural).length||1;
 const keys=[];let index=0;
 for(let midi=lo;midi<=hi;midi++){
  if(natural(midi)){keys.push({midi,dark:false,x:index/count,w:1/count,c:(index+.5)/count});index++}
  else {const w=.62/count;keys.push({midi,dark:true,x:index/count-w/2,w,c:index/count})}
 }
 return {keys,count,map:new Map(keys.map(k=>[k.midi,k]))};
}
function exportRegister(min,max){
 let lo=clamp(min,21,108),hi=clamp(max,lo,108);
 while(hi-lo<12){if(lo>21)lo--;if(hi-lo<12&&hi<108)hi++}
 while(!natural(lo)&&lo>21)lo--;while(!natural(hi)&&hi<108)hi++;
 return [lo,hi];
}
function panels(width,height,options,model,range){
 const piano=model.instrument==='piano',g=height*.013;
 const count=Number(options.score)+Number(options.cascade)+Number(options.keyboard);
 if(!count)throw Error('Activa al menos una vista.');
 const min=model.notes.reduce((a,n)=>Math.min(a,n.midi),127),max=model.notes.reduce((a,n)=>Math.max(a,n.midi),0);
 const keyboardBudget=options.keyboard?height*(count===1?.83:options.cascade?(options.score?.19:.25):.31):height*.24;
 const [lo,hi]=exportRegister(min,max),keyboard=keyLayout(lo,hi);
 const keyHeight=options.keyboard?Math.min(keyboardBudget,width/keyboard.count*6.2):0;
 const keyWidth=Math.min(width,(keyHeight||keyboardBudget)*keyboard.count/5.6),keyX=(width-keyWidth)/2;
 const body=height-keyHeight-(options.keyboard&&count>1?g:0),scoreHeight=options.score?(options.cascade?body*.50:body):0;
 const cascadeHeight=options.cascade?body-scoreHeight-(options.score?g:0):0;
 const laneWidth=piano&&options.keyboard?keyWidth:width;
 return {piano,keyboard,score:options.score?{x:0,y:0,w:width,h:scoreHeight}:null,cascade:options.cascade?{x:(width-laneWidth)/2,y:scoreHeight+(options.score?g:0),w:laneWidth,h:cascadeHeight}:null,keys:options.keyboard?{x:keyX,y:count===1?(height-keyHeight)/2:height-keyHeight,w:keyWidth,h:keyHeight}:null};
}
function indexAt(values,beat,field='beat'){
 let lo=0,hi=values.length;while(lo<hi){const mid=(lo+hi)>>1;if(values[mid][field]<=beat+1e-7)lo=mid+1;else hi=mid;}return Math.max(0,lo-1);
}
function nativeCursor(measure,beat){
 const starts=measure.xAnchors||[],anchors=[{beat:measure.beat,x:measure.x},...starts,{beat:measure.end,x:measure.x+measure.sx}];
 // At a written attack use the native glyph column, including chords.
 const same=starts.find(a=>Math.abs(a.beat-beat)<.00001);
 if(same)return same.x;
 const i=indexAt(anchors,beat),a=anchors[i],b=anchors[i+1];
 return !b||b.beat<=a.beat?a.x:a.x+(b.x-a.x)*clamp((beat-a.beat)/(b.beat-a.beat),0,1);
}
function staffHasTiming(layout,notes){
 if(!layout?.exactMeasures||!layout.measures?.length)return false;
 return notes.every(n=>{
  const measure=layout.measures[indexAt(layout.measures,n.beat)];
  return measure&&measure.xAnchors?.some(a=>Math.abs(a.beat-n.beat)<.00005);
 });
}
const DEFAULT={right:'#50d49a',left:'#54a9ff',other:'#b49af2'};
function color(hand,palette=DEFAULT){
 const value=k=>/^#[0-9a-f]{6}$/i.test(palette?.[k]||'')?palette[k]:DEFAULT[k];
 if(hand==='both'){const a=value('left'),b=value('right');return '#'+[1,3,5].map(i=>Math.round((parseInt(a.slice(i,i+2),16)+parseInt(b.slice(i,i+2),16))/2).toString(16).padStart(2,'0')).join('')}
 return value(hand==='left'||hand==='right'?hand:'other');
}
function pulseLines(clock,first,last){
 let out=[],b=first<=0?0:clock.pulseAt(first-1e-6).next;
 for(let i=0;i<256&&Number.isFinite(b)&&b<=last+1e-7;i++){
  const p=clock.pulseAt(b);if(b>=first-1e-6)out.push({beat:b,strong:p.index===0});
  if(!(p.next>b+1e-7))break;b=p.next;
 }
 return out;
}
function round(g,x,y,w,h,r){
 g.beginPath();r=Math.max(0,Math.min(r,w/2,h/2));
 if(typeof g.roundRect==='function')g.roundRect(x,y,w,h,r);
 else {g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r)}
}
function drawBar(g,x,y,w,h,col,active=false){
 if(w<=0||h<=0)return;round(g,x,y,w,h,Math.min(w,h)*.15);
 const grad=g.createLinearGradient(x,y,x+w,y+h);grad.addColorStop(0,col);grad.addColorStop(1,active?'#e4f6fb':'#285066');
 g.fillStyle=grad;g.fill();g.strokeStyle=active?'rgba(246,255,255,.82)':'rgba(224,245,255,.24)';g.lineWidth=Math.max(.65,w*.035);g.stroke();
}
function backdrop(g,r){
 const grad=g.createLinearGradient(0,r.y,0,r.y+r.h);grad.addColorStop(0,'#0b121e');grad.addColorStop(.65,'#111c2c');grad.addColorStop(1,'#172a3d');g.fillStyle=grad;g.fillRect(r.x,r.y,r.w,r.h);
}
function clip(g,r){g.save();g.beginPath();g.rect(r.x,r.y,r.w,r.h);g.clip()}
function drawScore(g,r,staff,beat){
 const measure=staff.measures[indexAt(staff.measures,beat)],sys=staff.systems[measure.system],frame=staff.frames[measure.system],crop=sys.crop;
 g.fillStyle='#fff';g.fillRect(r.x,r.y,r.w,r.h);
 const markerSpace=Math.max(14,r.h*.045),scale=Math.min(r.w*.96/crop.w,(r.h-markerSpace)/crop.h),w=crop.w*scale,h=crop.h*scale,x=r.x+(r.w-w)/2,y=r.y+markerSpace+(r.h-markerSpace-h)/2;
 g.drawImage(frame.image,x,y,w,h);
 const cursor=x+(nativeCursor(measure,beat)-crop.x)*scale;
 g.strokeStyle='#237cbc99';g.lineWidth=Math.max(1.5,r.w/560);g.beginPath();g.moveTo(cursor,y);g.lineTo(cursor,y+h);g.stroke();
 g.fillStyle='#237cbc';g.beginPath();g.moveTo(cursor,y);g.lineTo(cursor-6,y-10);g.lineTo(cursor+6,y-10);g.closePath();g.fill();
}
function drawKeys(g,r,layout,active,showNames,palette){
 clip(g,r);g.fillStyle='#09101a';g.fillRect(r.x,r.y,r.w,r.h);
 for(const dark of [false,true])for(const k of layout.keys){
  if(k.dark!==dark)continue;const x=r.x+k.x*r.w,w=k.w*r.w,h=dark?r.h*.62:r.h,hit=active.get(k.midi),c=hit?color(hit.hand,palette):null;
  const grad=g.createLinearGradient(x,r.y,x,r.y+h);
  grad.addColorStop(0,c|| (dark?'#424b59':'#ffffff'));grad.addColorStop(1,c|| (dark?'#131a24':'#dce4ec'));g.fillStyle=grad;
  round(g,x+Math.min(1,w*.02),r.y,w-Math.min(2,w*.03),h-1,Math.min(5,w*.1));g.fill();
  g.strokeStyle=dark?'#070a0f':'#a0adb9';g.lineWidth=Math.min(1.2,w*.06);g.stroke();
  if(showNames&&w>=12){const size=Math.min(r.h*.15,w*.45,18);g.fillStyle=c?'#102031':dark?'#f0f7ff':'#435368';g.font='600 '+size+'px system-ui,sans-serif';g.textAlign='center';g.textBaseline='bottom';g.fillText(midiName(k.midi),x+w/2,r.y+h-Math.max(4,h*.08),w-2);}
 }
 g.restore();
}
function visibleNotes(model,beat,first,last){
 // A sweep is unnecessary over a bounded export, but avoid walking the
 // whole timeline on each frame: binary search the upcoming attacks and
 // retain a small prefix window for very long sustained notes.
 const notes=model.notes,end=indexAt(notes,beat+last)+1;let i=Math.max(0,indexAt(notes,beat-first-model.maxDuration)-1),out=[];
 for(;i<end;i++){const n=notes[i];if(n.beat+n.duration>=beat-first-1e-6&&n.beat<=beat+last)out.push(n)}
 return out;
}
function drawPianoCascade(g,r,model,layout,beat,options,active,clock){
 clip(g,r);backdrop(g,r);
 const strike=r.y+r.h-2,unit=Math.max(1,(r.h-18)/3.3),ahead=r.h/unit;
 for(const k of layout.keys){if(k.dark)continue;const x=r.x+k.x*r.w;g.strokeStyle='rgba(146,170,196,.13)';g.lineWidth=Math.max(.7,r.w/1400);g.beginPath();g.moveTo(x,r.y);g.lineTo(x,r.y+r.h);g.stroke()}
 for(const k of layout.keys)if(k.dark){g.fillStyle='rgba(4,9,16,.22)';g.fillRect(r.x+k.x*r.w,r.y,k.w*r.w,r.h)}
 for(const p of pulseLines(clock,beat-.1,beat+ahead)){const y=strike-(p.beat-beat)*unit;g.strokeStyle=p.strong?'#8eb1cd55':'#8eb1cd22';g.beginPath();g.moveTo(r.x,y);g.lineTo(r.x+r.w,y);g.stroke()}
 for(const n of visibleNotes(model,beat,.1,ahead)){
  const k=layout.map.get(n.midi);if(!k)continue;const w=Math.max(2,k.w*r.w*(k.dark?.94:.76)),x=r.x+k.c*r.w-w/2,y=strike-(n.beat-beat)*unit,h=Math.max(2,n.duration*unit-2);
  drawBar(g,x,y-h,w,h,color(n.hand,model.palette),Math.abs((active.get(n.midi)?.beat??Infinity)-n.beat)<1e-7);
  if(w>12&&h>15&&(options.names||options.fingerings)){
   const labels=[options.names?(n.writtenLabel||midiName(n.midi)):'',options.fingerings?n.fingerings?.join('·'):''].filter(Boolean),size=Math.min(18,Math.max(10,w*.48));
   g.textAlign='center';g.textBaseline='middle';g.fillStyle='#edf8ff';g.font='700 '+size+'px system-ui,sans-serif';
   labels.forEach((s,i)=>{const a=y-12-i*(size+2);if(a>y-h+size*.5)g.fillText(s,x+w/2,a,w-4)})
  }
 }
 g.fillStyle='#e7f2ffbd';g.fillRect(r.x,strike,r.w,2);g.restore();
}
function drawHorizontal(g,r,model,layout,beat,options,active,clock){
 clip(g,r);backdrop(g,r);
 const pitches=layout.keys.map(k=>k.midi).reverse(),lanes=new Map(pitches.map((m,i)=>[m,i])),lane=r.h/Math.max(1,pitches.length),strike=r.x+r.w*.22,unit=r.w*.75/4;
 for(const [i,pitch] of pitches.entries()){
  if(!natural(pitch)){g.fillStyle='#080d1633';g.fillRect(r.x,r.y+i*lane,r.w,lane)}
  if(lane>=12){g.fillStyle='#ced9e9aa';g.font='500 '+Math.min(lane*.72,14)+'px system-ui,sans-serif';g.textBaseline='middle';g.textAlign='left';g.fillText(midiName(pitch),r.x+4,r.y+(i+.5)*lane,38)}
 }
 for(const p of pulseLines(clock,beat-2,beat+4.5)){const x=strike+(p.beat-beat)*unit;g.strokeStyle=p.strong?'#8eb1cd55':'#8eb1cd22';g.beginPath();g.moveTo(x,r.y);g.lineTo(x,r.y+r.h);g.stroke()}
 for(const n of visibleNotes(model,beat,2,4.5)){
  if(!lanes.has(n.midi))continue;const y=r.y+lanes.get(n.midi)*lane+lane*.15,x=strike+(n.beat-beat)*unit,w=Math.max(2,n.duration*unit-2),h=Math.max(1,lane*.70);
  drawBar(g,x,y,w,h,color(n.hand,model.palette),Math.abs((active.get(n.midi)?.beat??Infinity)-n.beat)<1e-7);
  if((options.names||options.fingerings)&&w>=20&&h>=12){const label=[options.names?(n.writtenLabel||midiName(n.midi)):'',options.fingerings?n.fingerings?.join('·'):''].filter(Boolean).join(' · ');g.fillStyle='#f0faff';g.font='700 '+Math.min(17,h*.7)+'px system-ui,sans-serif';g.textBaseline='middle';g.textAlign='left';g.fillText(label,x+4,y+h/2,w-8)}
 }
 g.fillStyle='#e7f2ffbd';g.fillRect(strike,r.y,2,r.h);g.restore();
}
function titleFrame(g,width,height,meta){
 const grad=g.createLinearGradient(0,0,width,height);grad.addColorStop(0,'#182c43');grad.addColorStop(1,'#0b1424');g.fillStyle=grad;g.fillRect(0,0,width,height);
 const maxW=width*.84;
 let main=Math.min(width*.085,height*.10),sub=Math.min(width*.041,height*.05),lines,details,total;
 const fields=[meta.subtitle,meta.composer?'Autor: '+meta.composer:'',meta.performer?'Intérprete: '+meta.performer:''].filter(Boolean);
 for(let i=0;i<8;i++){
  g.font='700 '+main+'px system-ui,sans-serif';lines=wrap(g,meta.title,maxW,3);
  g.font='500 '+sub+'px system-ui,sans-serif';details=fields.flatMap(d=>wrap(g,d,maxW,2));
  total=lines.length*main*1.12+(details.length?main*.35+details.length*sub*1.33:0);
  if(total<height*.79)break;main*=.86;sub*=.86;
 }
 g.textAlign='center';g.textBaseline='middle';g.fillStyle='#f4f8fc';g.font='700 '+main+'px system-ui,sans-serif';
 let y=(height-total)/2+main*.56;
 for(const line of lines){g.fillText(line,width/2,y,maxW);y+=main*1.12}
 y+=main*.35-(main*.56)+sub*.66;g.fillStyle='#c2dae8';g.font='500 '+sub+'px system-ui,sans-serif';
 for(const line of details){g.fillText(line,width/2,y,maxW);y+=sub*1.33}
}
function wrap(g,text,width,max){
 const words=String(text||'').trim().split(/\s+/),lines=[];let line='';
 for(const word of words){const next=(line+' '+word).trim();if(line&&g.measureText(next).width>width&&lines.length<max-1){lines.push(line);line=word}else line=next}
 if(line)lines.push(line);
 return lines.slice(0,max);
}
function drawFrame(g,canvas,render,seconds){
 const {model,timeline,layout,options,staff,meta}=render,w=canvas.width,h=canvas.height;
 if(seconds<LEAD){titleFrame(g,w,h,meta);return}
 const music=Math.max(0,Math.min(timeline.musicEnd,seconds-LEAD)),beat=Math.min(model.endBeat,timeline.clock.beatAt(music)),active=new Map();
 // Prefer actual key releases rather than sounding pedal tails for key color.
 const events=timeline.events,lim=indexAt(events,music,'on')+1;
 let i=Math.max(0,indexAt(events,music-render.maxSeconds,'on')-1);
 for(;i<lim;i++){const e=events[i];if(e.on<=music+1e-7&&music<e.keyEnd-1e-7)active.set(e.note.midi,e.note)}
 g.fillStyle='#09101a';g.fillRect(0,0,w,h);
 if(layout.score)drawScore(g,layout.score,staff,beat);
 if(layout.cascade)(layout.piano?drawPianoCascade:drawHorizontal)(g,layout.cascade,model,layout.keyboard,beat,options,active,timeline.clock);
 if(layout.keys)drawKeys(g,layout.keys,layout.keyboard,active,options.keyNames,model.palette);
 if(seconds>LEAD+timeline.musicEnd){const fade=clamp((seconds-LEAD-timeline.musicEnd)/TAIL,0,1);g.fillStyle='rgba(0,0,0,'+fade+')';g.fillRect(0,0,w,h)}
}
function mimeCandidates(MR){
 if(!MR)return [];
 const order=['video/mp4;codecs="avc1.420028,mp4a.40.2"','video/mp4;codecs="avc1.4d0028,mp4a.40.2"','video/mp4;codecs="avc1,mp4a.40.2"','video/mp4','video/webm;codecs=vp8,opus','video/webm;codecs=vp9,opus','video/webm'];
 // Some WebKit releases throw on certain MIME strings.
 return order.filter(t=>{try{return typeof MR.isTypeSupported==='function'?MR.isTypeSupported(t):false}catch{return false}});
}
function createRecorder(stream,MediaRecorder,width,preference='auto'){
 const bitrate=width>=1080?4500000:2500000;
 const variants=mimeCandidates(MediaRecorder).filter(t=>preference==='webm'?t.includes('webm'):preference==='mp4'?t.includes('mp4'):true);if(!variants.length)throw Error('Este navegador no dispone de un codificador de vídeo con audio compatible.');
 for(const mime of variants){try{return {recorder:new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:bitrate,audioBitsPerSecond:160000}),mime}}catch{}}
 throw Error('No se pudo iniciar el codificador de vídeo en este dispositivo.');
}
class VideoFormatError extends Error{constructor(message){super(message);this.name='VideoFormatError'}}
function boxType(bytes,i){return String.fromCharCode(...bytes.slice(i,i+4))}
function boxes(bytes,start=0,end=bytes.length){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),out=[];
 for(let i=start;i+8<=end;){
  let size=view.getUint32(i),header=8;const type=boxType(bytes,i+4);
  if(size===1){if(i+16>end)break;size=Number(view.getBigUint64(i+8));header=16}
  if(size===0)size=end-i;
  if(!Number.isSafeInteger(size)||size<header||i+size>end)break;
  out.push({type,start:i+header,end:i+size});i+=size;
 }
 return out;
}
async function inspectMp4(blob){
 // Locate the actual movie metadata, without scanning large media payloads.
 let offset=0,moov=null;
 for(let count=0;offset+8<=blob.size&&count<10000;count++){
  const header=new Uint8Array(await blob.slice(offset,offset+16).arrayBuffer()),view=new DataView(header.buffer);
  let length=view.getUint32(0),skip=8;const type=boxType(header,4);
  if(length===1){if(header.length<16)break;length=Number(view.getBigUint64(8));skip=16}
  if(length===0)length=blob.size-offset;
  if(!Number.isSafeInteger(length)||length<skip||offset+length>blob.size)break;
  if(type==='moov'){
   if(length>16*1024*1024)break;
   moov=new Uint8Array(await blob.slice(offset+skip,offset+length).arrayBuffer());break;
  }
  offset+=length;
 }
 if(!moov)return false;
 const child=(parent,type)=>boxes(moov,parent.start,parent.end).find(b=>b.type===type);
 let avc=false,aac=false;
 for(const track of boxes(moov).filter(b=>b.type==='trak')){
  const mdia=child(track,'mdia');if(!mdia)continue;
  const hdlr=child(mdia,'hdlr'),minf=child(mdia,'minf'),stbl=minf&&child(minf,'stbl'),stsd=stbl&&child(stbl,'stsd');
  if(!hdlr||hdlr.start+12>hdlr.end||!stsd||stsd.start+8>stsd.end)continue;
  const handler=boxType(moov,hdlr.start+8),samples=boxes(moov,stsd.start+8,stsd.end);
  if(handler==='vide'&&samples.some(b=>['avc1','avc3'].includes(b.type)))avc=true;
  if(handler==='soun'&&samples.some(b=>b.type==='mp4a')){
   // MPEG-4 Audio sample entry (AAC): require the decoder configuration
   // descriptor and an AAC-family object type, not a string in media data.
   for(const sample of samples.filter(b=>b.type==='mp4a')){
    if(sample.start+28>sample.end)continue;
    const version=(moov[sample.start+8]<<8)|moov[sample.start+9],offset=sample.start+(version===1?44:version===2?64:28);
    const entries=boxes(moov,offset,sample.end),wave=entries.find(b=>b.type==='wave');
    const es=entries.find(b=>b.type==='esds')||(wave&&child(wave,'esds'));
    if(!es)continue;
    const descriptor=(i,limit)=>{
     const type=moov[i++];let n=0,ended=false;
     for(let q=0;q<4&&i<limit;q++){const c=moov[i++];n=n*128+(c&127);if(!(c&128)){ended=true;break}}
     return ended&&i+n<=limit?{type,start:i,end:i+n}:null;
    };
    for(let i=es.start+4;i+3<es.end;i++){
     if(moov[i]!==4)continue;const d=descriptor(i,es.end);
     if(!d||d.end-d.start<13||(moov[d.start+1]>>2)!==5)continue;
     const object=moov[d.start];
     if([0x66,0x67,0x68].includes(object)){aac=true;continue}
     if(object!==0x40)continue;
     for(let j=d.start+13;j+2<d.end;){
      const specific=descriptor(j,d.end);if(!specific||specific.end<=j)break;j=specific.end;
      if(specific.type!==5||specific.end-specific.start<2)continue;
      let audioType=moov[specific.start]>>3;
      if(audioType===31)audioType=32+((moov[specific.start]&7)<<3)+(moov[specific.start+1]>>5);
      if([1,2,3,4,5,6,17,19,20,23,29,39].includes(audioType))aac=true;
     }
    }
   }
  }
 }
 return avc&&aac;
}
async function blobFormat(blob,requested){
 const head=new Uint8Array(await blob.slice(0,Math.min(blob.size,256*1024)).arrayBuffer());
 // Trust the actual container and stream metadata, not just the requested
 // MIME: Chromium can accept a request while selecting a different codec.
 if(head.length>=4&&head[0]===0x1a&&head[1]===0x45&&head[2]===0xdf&&head[3]===0xa3){
  const metadata=new TextDecoder('latin1').decode(head);
  if(!/V_(?:VP8|VP9|AV1)/.test(metadata)||!/A_(?:OPUS|VORBIS)/.test(metadata))throw new VideoFormatError('No se han confirmado las pistas de vídeo y audio WebM.');
  return {ext:'webm',label:'WebM · alternativa del navegador',mime:'video/webm'};
 }
 if(head.length>=8&&['ftyp','moov','free','wide','mdat'].includes(boxType(head,4))){
  if(!await inspectMp4(blob))throw new VideoFormatError('El archivo MP4 no confirma vídeo H.264 y audio AAC.');
  return {ext:'mp4',label:'MP4 · H.264 + AAC',mime:'video/mp4'};
 }
 throw new VideoFormatError('El codificador devolvió un formato de vídeo no identificado.');
}
function checkAbort(signal){if(signal.aborted)throw new DOMException('Exportación cancelada','AbortError')}
function abortable(promise,signal){
 checkAbort(signal);
 return new Promise((resolve,reject)=>{
  const cancel=()=>{signal.removeEventListener('abort',cancel);reject(new DOMException('Exportación cancelada','AbortError'))};
  signal.addEventListener('abort',cancel,{once:true});
  Promise.resolve(promise).then(value=>{signal.removeEventListener('abort',cancel);resolve(value)},error=>{signal.removeEventListener('abort',cancel);reject(error)});
 });
}
function imageFromSvg(svg,crop,width,height,signal){
 checkAbort(signal);
 const copy=svg.cloneNode(true);copy.setAttribute('viewBox',[crop.x,crop.y,crop.w,crop.h].join(' '));
 const scale=Math.min(width/crop.w,height/crop.h);
 copy.setAttribute('width',String(Math.max(1,Math.round(crop.w*scale))));copy.setAttribute('height',String(Math.max(1,Math.round(crop.h*scale))));
 const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml;charset=utf-8'}));
 return new Promise((resolve,reject)=>{
  const image=new Image(),finish=()=>{URL.revokeObjectURL(url);signal.removeEventListener('abort',cancel);image.onload=image.onerror=null;},cancel=()=>{finish();reject(new DOMException('Exportación cancelada','AbortError'))};
  image.onload=()=>{finish();resolve({image})};image.onerror=()=>{finish();reject(Error('No se pudo rasterizar el SVG nativo de MuseScore.'))};
  signal.addEventListener('abort',cancel,{once:true});image.src=url;
 });
}
async function prepareStaff(bridge,model,panel,options,signal,progress){
 const layout=await abortable(bridge.staff(model,Math.min(panel.w*.85,Math.max(300,panel.h*3.1)),options),signal);checkAbort(signal);
 if(!staffHasTiming(layout,model.notes))throw Error('No se han podido verificar todos los ataques en el SVG de MuseScore. Desactiva Partitura para exportar sin cursor aproximado.');
 const frames=[];let pixels=0;
 for(const [i,sys] of layout.systems.entries()){
  const scale=Math.min(panel.w/sys.crop.w,panel.h/sys.crop.h);
  pixels+=Math.max(1,sys.crop.w*scale)*Math.max(1,sys.crop.h*scale);
  if(pixels>48000000)throw Error('La partitura requiere demasiada memoria para esta resolución. Prueba 720p o desactiva Partitura.');
  frames.push(await imageFromSvg(layout.pages[sys.page],sys.crop,panel.w,panel.h,signal));
  progress(.05+.13*(i+1)/layout.systems.length,'Preparando los sistemas nativos de MuseScore…');
 }
 return {...layout,frames,pages:null};
}
async function recordVideo({bridge,canvas,context,model,timeline,render,signal,progress}){
 const g=canvas.getContext('2d',{alpha:false}),width=canvas.width;
 if(!g||typeof canvas.captureStream!=='function'||typeof root.MediaRecorder!=='function'||typeof context.createMediaStreamDestination!=='function')throw Error('La exportación de vídeo no está disponible en este navegador. Prueba Safari actualizado, Chrome o Edge.');
 drawFrame(g,canvas,render,0);
 const picture=canvas.captureStream(FPS),destination=context.createMediaStreamDestination(),stream=new MediaStream([...picture.getVideoTracks(),...destination.stream.getAudioTracks()]);
 const nodes=new Set();let timer=0,frame=0,warmFrame=0,recorder=null,visibility=null,stateChange=null,abortHandler=null,start=0,lastPaint=0,guard=0,i=0,silence=null,silenceGain=null;
 const videoTrack=picture.getVideoTracks()[0],emitFrame=()=>{try{videoTrack?.requestFrame?.()}catch{}};
 try{
  // Some browser encoders wait for *both* audio samples and video frames
  // before emitting start. The silent continuous source supplies samples
  // during the title and tail without introducing any audible signal.
  silence=typeof context.createConstantSource==='function'?context.createConstantSource():context.createOscillator();
  silenceGain=context.createGain();silenceGain.gain.value=0;
  silence.connect(silenceGain);silenceGain.connect(destination);silence.start();
  emitFrame();
  await new Promise(resolve=>{let raf=0;const end=()=>{clearTimeout(wait);cancelAnimationFrame(raf);resolve()};const wait=setTimeout(end,150);raf=requestAnimationFrame(end)});
  checkAbort(signal);if(document.hidden)throw Error('Mantén Práctica visible mientras se crea el vídeo.');
  const created=createRecorder(stream,root.MediaRecorder,Math.max(canvas.width,canvas.height)===1920?1080:720,render.options.codec);recorder=created.recorder;
  const chunks=[];
  const blob=await new Promise((resolve,reject)=>{
   let finished=false,why=null,started=false;
   const fail=e=>{if(finished)return;why=e;finished=true;clearInterval(timer);clearTimeout(guard);cancelAnimationFrame(frame);cancelAnimationFrame(warmFrame);try{if(recorder.state!=='inactive')recorder.stop()}catch{}reject(e)};
   const stop=()=>{if(finished)return;finished=true;clearInterval(timer);clearTimeout(guard);cancelAnimationFrame(frame);cancelAnimationFrame(warmFrame);try{recorder.stop();guard=setTimeout(()=>reject(Error('El codificador no terminó de guardar el vídeo.')),15000)}catch(e){reject(e)}};
   abortHandler=()=>fail(new DOMException('Exportación cancelada','AbortError'));signal.addEventListener('abort',abortHandler,{once:true});
   visibility=()=>{if(document.hidden)fail(Error('La exportación se ha interrumpido al ocultar la página. Mantén la pantalla encendida y vuelve a intentarlo.'))};
   stateChange=()=>{if(context.state!=='running')fail(Error('El sistema ha suspendido el audio. Vuelve a exportar con Práctica en primer plano.'))};
   document.addEventListener('visibilitychange',visibility);context.addEventListener?.('statechange',stateChange);
   recorder.onerror=e=>fail(Error(e.error?.message||'Se ha producido un error al codificar el vídeo.'));
   recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
   recorder.onstop=()=>{clearTimeout(guard);if(why)return;const type=recorder.mimeType||created.mime;if(!chunks.length){reject(Error('El navegador no ha generado datos de vídeo.'));return}resolve(new Blob(chunks,{type}));};
   function schedule(){
    if(finished||!started)return;const now=context.currentTime;
    while(i<timeline.events.length&&start+LEAD+timeline.events[i].on<now+1){
     const e=timeline.events[i++],when=start+LEAD+e.on;
     if(when<now-.065){fail(Error('El dispositivo no ha podido mantener el reloj de audio. Prueba una resolución inferior.'));return}
     const voice=bridge.play(context,destination,model.timbre,e.note.midi+model.transpose,when,Math.max(.005,e.end-e.on),e);
     if(!voice){fail(Error('No se ha podido reproducir una muestra del instrumento.'));return}
     nodes.add(voice);const ended=voice.o.onended;voice.o.onended=()=>{try{ended?.()}finally{nodes.delete(voice)}};
    }
   }
   function paint(){
    if(finished)return;const elapsed=context.currentTime-start;
    if(elapsed>=timeline.total){drawFrame(g,canvas,render,timeline.total);emitFrame();stop();return}
    if(elapsed-lastPaint>.45&&lastPaint>0){fail(Error('El dispositivo no ha podido mantener la continuidad del vídeo. Reduce la resolución o cierra otras aplicaciones.'));return}
    if(elapsed-lastPaint>=1/FPS-.004||lastPaint===0){
     lastPaint=elapsed;drawFrame(g,canvas,render,Math.max(0,elapsed));emitFrame();schedule();
     progress(.2+.8*clamp(elapsed/timeline.total,0,1),'Grabando vídeo en tiempo real · '+timeText(elapsed)+' / '+timeText(timeline.total));
    }
    frame=requestAnimationFrame(paint);
   }
   function warmup(){
    if(finished||started)return;
    drawFrame(g,canvas,render,0);emitFrame();
    warmFrame=requestAnimationFrame(warmup);
   }
   recorder.onstart=()=>{
    if(finished||started)return;clearTimeout(guard);cancelAnimationFrame(warmFrame);
    // Keep the title/musical origin anchored to the recorder start request,
    // not the later asynchronous notification. This avoids leading padding.
    const delay=context.currentTime-start;
    if(delay>=LEAD-1){fail(Error('El codificador ha tardado demasiado en iniciar. Prueba otra resolución o navegador.'));return}
    started=true;lastPaint=0;schedule();timer=setInterval(schedule,80);frame=requestAnimationFrame(paint);
   };
   try{
    checkAbort(signal);
    start=context.currentTime;
    recorder.start(1000);
    warmup();
    guard=setTimeout(()=>fail(Error('El navegador no ha iniciado la grabación.')),10000)
   }catch(e){fail(e)}
  });
  const format=await blobFormat(blob,created.mime);
  return {blob,format};
 }finally{
  clearInterval(timer);clearTimeout(guard);cancelAnimationFrame(frame);cancelAnimationFrame(warmFrame);if(abortHandler)signal.removeEventListener('abort',abortHandler);if(visibility)document.removeEventListener('visibilitychange',visibility);if(stateChange)context.removeEventListener?.('statechange',stateChange);
  if(recorder&&recorder.state!=='inactive')try{recorder.stop()}catch{}
  for(const n of nodes)try{n.o.stop()}catch{}
  try{silence?.stop()}catch{}try{silence?.disconnect();silenceGain?.disconnect()}catch{}
  for(const track of stream.getTracks())track.stop();try{destination.disconnect()}catch{}
 }
}
async function recordPreferred(args,notify=()=>{}){
 const {render,signal,context,progress}=args,requested=render.options.codec;
 const available=mimeCandidates(root.MediaRecorder),canWebm=available.some(t=>t.includes('webm')),canMp4=available.some(t=>t.includes('mp4'));
 const attempt=(codec,timeline=args.timeline,p=progress)=>recordVideo({...args,timeline,render:{...render,options:{...render.options,codec}},progress:p});
 if(requested==='webm')return attempt('webm');
 if(!canMp4){if(!canWebm)throw Error('No hay un codificador compatible.');notify('MP4 no disponible en este navegador. Se creará un WebM.');return attempt('webm')}
 // A short, silent codec probe avoids wasting the entire piece if the
 // implementation accepts MP4 but encodes incompatible sound/video.
 progress(.18,'Comprobando que el navegador genera MP4 con H.264 y AAC…');
 try{
  const probe=await attempt('mp4',{events:[],total:1.0},()=>{});checkAbort(signal);
  if(probe.format.ext!=='mp4')throw new VideoFormatError('La prueba no ha generado un MP4 compatible.');
 }catch(error){
  if(signal.aborted||context.state!=='running'||document.hidden||!canWebm)throw error;
  notify('MP4 no compatible. Se grabará la pieza una sola vez en WebM.');
  progress(.18,'Preparando el formato alternativo WebM…');return attempt('webm');
 }
 try{
  const result=await attempt('mp4');checkAbort(signal);
  // A real WebM returned in spite of the MP4 request already contains
  // the complete piece; save it honestly rather than recording it twice.
  if(result.format.ext==='webm')notify('El navegador ha generado WebM en lugar de MP4.');
  return result;
 }catch(error){
  if(error?.name!=='VideoFormatError'||signal.aborted||context.state!=='running'||document.hidden||!canWebm)throw error;
  notify('El MP4 final no es compatible. Se descarta y se vuelve a grabar en WebM.');
  progress(.18,'Reintentando únicamente en WebM…');return attempt('webm');
 }
}
function timeText(seconds){const s=Math.max(0,Math.round(seconds));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
function fileStem(s){return String(s||'Practica').trim().replace(/[\\/:*?"<>|\x00-\x1f]/g,'-').replace(/\s+/g,' ').slice(0,100)||'Practica'}
function setup(){
 const bridge=root.PracticaVideoBridge;if(!bridge||document.getElementById('videoExportDialog'))return;
 const $=id=>document.getElementById(id),button=(id,text)=>{const b=document.createElement('button');b.type='button';b.id=id;b.className='button secondary';b.textContent=text;return b};
 const lib=$('sheetExportVideo')||button('sheetExportVideo','Exportar vídeo'),player=$('playerExportVideo')||button('playerExportVideo','Exportar vídeo y MIDI');
 if(!lib.isConnected)$('sheetListen')?.after(lib);if(!player.isConnected)$('playerOptionsDone')?.before(player);
 const dialog=document.createElement('dialog');dialog.id='videoExportDialog';dialog.setAttribute('aria-labelledby','videoExportTitle');
 dialog.innerHTML=`<header class="video-export-header"><div><div class="overline">REPRODUCTOR · EXPORTACIÓN LOCAL</div><h2 id="videoExportTitle">Exportar vídeo y MIDI</h2></div><button id="videoExportClose" class="icon" type="button" aria-label="Cerrar exportación">×</button></header>
 <p id="videoExportPiece" class="video-export-piece"></p>
 <form id="videoExportForm">
 <fieldset><legend>Qué quieres mostrar</legend><div class="video-checks"><label><input id="videoScore" type="checkbox" checked> Partitura nativa MuseScore</label><label><input id="videoCascade" type="checkbox" checked> Barras</label><label><input id="videoKeyboard" type="checkbox" checked> Teclado</label></div><div class="video-checks video-aids"><label><input id="videoNames" type="checkbox"> Nombres de notas</label><label><input id="videoFingers" type="checkbox"> Digitaciones escritas</label><label><input id="videoKeyNames" type="checkbox"> Nombres de teclas</label></div></fieldset>
 <div class="video-export-grid"><label>Formato de pantalla<select id="videoAspect"><option value="landscape">Horizontal · 16:9</option><option value="portrait">Vertical · 9:16</option></select></label><label>Resolución<select id="videoQuality"><option value="720">HD · 720p</option><option value="1080">Full HD · 1080p</option></select></label><label>Codificación<select id="videoCodec"><option value="auto">Automático · MP4 preferido</option><option value="webm">WebM · alternativa</option></select></label></div>
 <fieldset><legend>Velocidad</legend><div class="video-export-grid"><label>Tempo<select id="videoTempoMode"><option value="original">Original de la partitura</option><option value="custom">Personalizado</option></select></label><label>BPM de referencia<input type="number" id="videoBpm" min="15" max="350" step="0.1" inputmode="decimal"></label></div><small>Los cambios de velocidad escritos se conservan proporcionalmente.</small></fieldset>
 <div class="video-export-grid"><label>Título<input id="videoTitleInput" maxlength="160" required></label><label>Subtítulo<input id="videoSubtitle" maxlength="160"></label><label>Autor<input id="videoComposer" maxlength="100"></label><label>Intérprete<input id="videoPerformer" maxlength="100"></label></div>
 <p class="video-export-note">El vídeo incluye 5 s de presentación y 5 s de fundido final. El MIDI sincronizado conserva tempo, ataques, intensidad y pedal registrado cuando está disponible. Se procesa en este dispositivo; no se graba el micrófono ni se incluyen los controles. Mantén la app abierta y la pantalla encendida durante la grabación. MP4 si es compatible; si no, WebM.</p>
 <p id="videoEstimate" class="video-export-estimate" role="status"></p><p id="videoWarnings" class="small muted"></p>
 <button type="submit" class="button primary wide" id="videoExportStart">Crear vídeo y MIDI</button></form>
 <section id="videoWork" hidden><p id="videoRetryNotice" class="small muted" role="status" hidden></p><div class="video-progress-label"><strong id="videoProgressText" aria-live="polite">Preparando…</strong><span id="videoPercent">0%</span></div><progress id="videoProgress" max="1" value="0"></progress><canvas id="videoCanvas" aria-label="Vista de la exportación" hidden></canvas><button type="button" class="button secondary wide" id="videoCancel">Cancelar</button></section>
 <section id="videoResult" hidden><strong>Exportación lista</strong><p id="videoResultInfo" class="small muted"></p><div class="video-export-grid"><button id="videoSave" class="button primary" type="button">Guardar vídeo</button><button id="videoSaveMidi" class="button secondary" type="button">Guardar MIDI</button></div><button id="videoShare" type="button" class="button secondary wide" hidden>Compartir archivos…</button><button id="videoAgain" type="button" class="button plain wide">Otra exportación</button></section>
 <p id="videoError" class="video-export-error" role="alert" hidden></p>`;
 document.body.append(dialog);
 let selection=null,model=null,busy=false,abort=null,result=null;
 const showError=text=>{$('videoError').hidden=!text;$('videoError').textContent=text||''};
 const options=()=>({score:$('videoScore').checked,cascade:$('videoCascade').checked,keyboard:$('videoKeyboard').checked,names:$('videoNames').checked,fingerings:$('videoFingers').checked,keyNames:$('videoKeyNames').checked,aspect:$('videoAspect').value,codec:$('videoCodec').value,resolution:Number($('videoQuality').value),bpm:$('videoTempoMode').value==='original'?selection.tempo.bpm:Number($('videoBpm').value)});
 function refresh(){
  if(!selection)return;const opts=options();$('videoBpm').disabled=$('videoTempoMode').value==='original';
  if($('videoBpm').disabled)$('videoBpm').value=String(Math.round(selection.tempo.bpm*10)/10);
  const end=model?.endBeat??selection.track.notes.reduce((a,n)=>Math.max(a,n.beat+n.duration),0),seconds=scaledClock(selection.tempo,opts.bpm).secAt(end)+LEAD+TAIL,d=dimensions(opts.aspect,opts.resolution);
  $('videoEstimate').textContent='Duración estimada: '+timeText(seconds)+' · '+d.width+' × '+d.height+' · '+FPS+' fps';
  $('videoKeyNames').disabled=!opts.keyboard;$('videoFingers').disabled=!opts.score&&!opts.cascade;$('videoNames').disabled=!opts.score&&!opts.cascade;
 }
 function resetResult(){result=null;$('videoResult').hidden=true;$('videoWork').hidden=true;$('videoExportForm').hidden=false;showError('')}
 function open(origin){
  if(busy)return;
  try{selection=bridge.selection(origin)}catch(e){bridge.tell(e.message);return}
  model=null;resetResult();
  $('videoExportPiece').textContent=selection.title;
  $('videoTitleInput').value=selection.title;$('videoSubtitle').value=selection.subtitle;$('videoComposer').value=selection.composer;$('videoPerformer').value=selection.performer;
  $('videoScore').checked=true;$('videoCascade').checked=selection.instrument==='piano'||selection.instrument==='voice';$('videoKeyboard').checked=selection.instrument==='piano';
  $('videoNames').checked=selection.preferred.names;$('videoFingers').checked=selection.preferred.fingerings;$('videoKeyNames').checked=selection.preferred.keyNames;
  $('videoTempoMode').value=Math.abs(selection.defaultBpm-selection.tempo.bpm)>.05?'custom':'original';$('videoBpm').value=String(Math.round(selection.defaultBpm*10)/10);
  $('videoWarnings').textContent=(selection.warnings||[]).filter(s=>/repeticiones|adorno|microtonal|transposiciones/i.test(s)).slice(0,4).join(' ');
  refresh();dialog.showModal();
 }
 lib.onclick=()=>open('sheet');player.onclick=()=>{$('playerOptionsDialog').close();open('player')};
 $('videoExportForm').addEventListener('input',refresh);
 $('videoExportClose').onclick=()=>{if(busy){abort?.abort();return}dialog.close()};
 dialog.addEventListener('cancel',e=>{if(busy){e.preventDefault();abort?.abort()}});
 dialog.addEventListener('close',()=>{if(!busy){selection=null;model=null;result=null}});
 $('videoCancel').onclick=()=>abort?.abort();
 $('videoAgain').onclick=()=>{resetResult();refresh()};
 function progress(value,caption){$('videoProgress').value=value;const percent=Math.round(value*100);if($('videoPercent').textContent!==percent+'%')$('videoPercent').textContent=percent+'%';if($('videoProgressText').textContent!==caption)$('videoProgressText').textContent=caption}
 $('videoExportForm').onsubmit=async e=>{
  e.preventDefault();if(busy||!selection)return;showError('');
  const opts=options();if(!opts.score&&!opts.cascade&&!opts.keyboard){showError('Selecciona al menos una vista.');return}
  if(!Number.isFinite(opts.bpm)||opts.bpm<15||opts.bpm>350){showError('El tempo debe estar entre 15 y 350 BPM.');return}
  const Audio=root.AudioContext||root.webkitAudioContext;
  if(!Audio||!root.MediaRecorder||!HTMLCanvasElement.prototype.captureStream){showError('Este navegador no puede crear vídeo con audio. Usa Safari actualizado, Chrome o Edge.');return}
  if(!mimeCandidates(root.MediaRecorder).some(t=>opts.codec==='webm'?t.includes('webm'):true)){showError('Este navegador no admite el formato de vídeo seleccionado.');return}
  busy=true;let context;try{context=new Audio();await context.resume()}catch(e){busy=false;showError('No se pudo activar el audio para exportar.');context?.close?.();return}
  abort=new AbortController();const signal=abort.signal;
  $('videoRetryNotice').hidden=true;$('videoRetryNotice').textContent='';$('videoExportForm').hidden=true;$('videoWork').hidden=false;$('videoResult').hidden=true;$('videoCanvas').hidden=true;progress(0,'Preparando la exportación…');
  let wake=null;try{
   // Prevent sleeping when the device/browser offers a wake lock. No lock is
   // assumed; the user-facing warning remains visible in every browser.
   if(navigator.wakeLock?.request)try{wake=await navigator.wakeLock.request('screen')}catch{}
   model=await abortable(bridge.source(selection),signal);checkAbort(signal);
   const meta={title:$('videoTitleInput').value.trim(),subtitle:$('videoSubtitle').value.trim(),composer:$('videoComposer').value.trim(),performer:$('videoPerformer').value.trim()};
   Object.assign(model,meta,{maxDuration:model.notes.reduce((a,n)=>Math.max(a,n.duration),0)});
   const timeline=prepareTimeline(model,opts.bpm);
   const maximum=opts.resolution===1080?300:600;
   if(timeline.total>maximum)throw Error('Por memoria, esta resolución admite hasta '+Math.floor(maximum/60)+' minutos. Prueba 720p o una pieza más breve.');
   const dims=dimensions(opts.aspect,opts.resolution),canvas=$('videoCanvas');canvas.width=dims.width;canvas.height=dims.height;
   const layout=panels(canvas.width,canvas.height,opts,model,bridge.keyRange);
   const midi=makeMidi(model,timeline);
   progress(.04,'Cargando las muestras reales del instrumento…');
   if(!await abortable(bridge.prepare(context,model.timbre),signal))throw Error('No se han podido cargar las muestras reales del instrumento. Inténtalo otra vez con conexión.');
   checkAbort(signal);
   const staff=opts.score?await prepareStaff(bridge,model,layout.score,opts,signal,progress):null;
   checkAbort(signal);
   $('videoCanvas').hidden=false;
   const render={meta,options:opts,model,layout,staff,timeline,maxSeconds:timeline.events.reduce((a,n)=>Math.max(a,n.keyEnd-n.on),0)};
   if(context.state!=='running')await abortable(context.resume(),signal);if(context.state!=='running')throw Error('El navegador ha suspendido el audio. Vuelve a intentarlo en primer plano.');
   const recorded=await recordPreferred({bridge,canvas,context,model,timeline,render,signal,progress},message=>{$('videoRetryNotice').textContent=message;$('videoRetryNotice').hidden=false;});checkAbort(signal);
   const stem=fileStem(meta.title),videoFile=new File([recorded.blob],stem+' '+opts.resolution+'p.'+recorded.format.ext,{type:recorded.format.mime}),midiFile=new File([midi.bytes],stem+' sincronizado.mid',{type:'audio/midi'});
   result={video:videoFile,midi:midiFile};
   $('videoResultInfo').textContent=recorded.format.label+' · '+dims.width+' × '+dims.height+' · '+(videoFile.size/1048576).toFixed(1)+' MB · MIDI con 5 s al inicio y al final'+(midi.sustainFolded?' · '+midi.sustainFolded+' notas con sostenido en duración (sin controlador original disponible)':'')+'.';
   try{$('videoShare').hidden=!(navigator.share&&navigator.canShare?.({files:[videoFile,midiFile]}))}catch{$('videoShare').hidden=true}
   progress(1,'Exportación terminada');$('videoWork').hidden=true;$('videoResult').hidden=false;
  }catch(error){resetResult();showError(signal.aborted?'Exportación cancelada. No se ha guardado ningún archivo.':error.message||'No se ha podido crear el vídeo.');}
  finally{busy=false;abort=null;try{await wake?.release()}catch{}try{await context.close()}catch{}}
 };
 function save(file){
  if(!file)return;const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),120000);
 }
 $('videoSave').onclick=()=>save(result?.video);
 $('videoSaveMidi').onclick=()=>save(result?.midi);
 $('videoShare').onclick=async()=>{if(!result)return;try{await navigator.share({files:[result.video,result.midi],title:selection?.title||'Práctica'})}catch(e){if(e.name!=='AbortError')showError('No se han podido compartir los archivos; utiliza Guardar vídeo y Guardar MIDI.')}};
 addEventListener('pagehide',()=>abort?.abort());
}
const api=Object.freeze({dimensions,scaledClock,prepareTimeline,makeMidi,keyLayout,panels,nativeCursor,staffHasTiming,mimeCandidates,blobFormat,drawFrame,pulseLines,color,LEAD,TAIL,PPQ});
if(typeof module==='object'&&module.exports)module.exports=api;else{root.PracticaVideoExport=api;const startWhenReady=()=>Promise.resolve(root.PracticaAppReady).then(setup);if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',startWhenReady,{once:true});else startWhenReady()}
})(typeof globalThis==='object'?globalThis:this);
