'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const V=require('../dist/vocal-mode.js');
const n=(midi,beat,duration=1,text,extend='',voiceKey='P:1:1')=>({midi,beat,duration,voiceKey,...(text||extend?{lyrics:[{text:text||'',verse:'1',syllabic:'single',extend}]}:{})});
const score={id:'qa-intro',tracks:[{name:'Melodía',notes:[n(60,0,2),n(64,2,2),n(62,4,1),n(60,16,1,'la'),n(64,16,1),n(62,17,1,'mi','start'),n(65,18,1),n(67,19,1,'sol'),n(69,20,1),n(72,24,1,'do'),n(65,25,1)]},{name:'Acompañamiento',notes:[n(48,0,16,null,'','P:2:1')]}]};
let saved=JSON.stringify(score);
const v=V.melody(score);
assert.deepEqual(v.notes.map(n=>n.beat),[16,17,18,19,24]);
assert.equal(v.notes[0].midi,60,'select lyric-bearing note rather than higher chord note');
assert.equal(JSON.stringify(score),saved);
assert(v.remaining.flatMap(t=>t.notes).some(n=>n.beat===0));
assert(v.remaining.flatMap(t=>t.notes).some(n=>n.beat===20));
assert(!V.activeWindow(v.notes,0,.25));assert(!V.activeWindow(v.notes,14,.25));assert(V.activeWindow(v.notes,15.9,.25));assert(V.activeWindow(v.notes,16,.25));assert(!V.activeWindow(v.notes,22,.25));assert(V.activeWindow(v.notes,24,.25));
assert.equal(V.nextVocal(v.notes,4).beat,16);assert.equal(V.nextVocal(v.notes,21).beat,24);
const phase=V.phrases(v.notes,'1',true);assert.equal(V.phraseAt(phase,0),null);assert.equal(V.phraseAt(phase,22),null);assert.equal(V.lyric(v.notes[2],'1'),null);
for(const [w,h] of [[390,560],[844,210],[768,785],[1024,544],[360,523],[800,209]]){
 let scales=[];for(const zoom of [70,100,150]){const r=V.pitchRange(v.notes,h,zoom);assert.equal(r.center,66);assert(r.span>=12+6);scales.push(r.span);}
 assert(scales[0]>=scales[1]&&scales[1]>=scales[2]);
 const render=[],arcs=[],ctx=new Proxy({measureText:s=>({width:s.length*8}),fillText(){},arc:(x,y,r)=>arcs.push({x,y,r}),fillRect:(x,y,w,h)=>render.push([x,y,w,h])},{get:(t,k)=>k in t?t[k]:()=>{},set:(t,k,v)=>(t[k]=v,true)});
 const range=V.pitchRange(v.notes,h,100);
 for(const pitch of [59.8,60,60.2])V.draw(ctx,w,h,{notes:v.notes,beat:16,zoom:100,labels:true,verse:'1',hasLyrics:true,trace:[],marks:new Map(),difficulty:'medium',guided:true,targetIndex:0,gate:{phase:'hold',progress:.55},livePitch:pitch,range});
 assert.equal(arcs.length,3);assert(arcs.every(p=>p.r>=9&&p.r<=15&&p.x>=0&&p.x<w&&p.y>=0&&p.y<h));
 assert.equal(arcs[0].x,arcs[2].x);assert(arcs[0].y>arcs[1].y&&arcs[1].y>arcs[2].y);
}
const basePitch=V.displayPitch(48,60,null,false);assert.equal(basePitch.pitch,60);assert.equal(basePitch.offset,12);
const changingTarget=V.displayPitch(48,67,basePitch.offset,false);assert.equal(changingTarget.pitch,60, 'unchanged voice stays at same visual height when target changes');
assert.equal(V.displayPitch(67,67,basePitch.offset,false).pitch,67,'actual octave change onto target updates offset');
const html=fs.readFileSync('dist/index.html','utf8');
const timing=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(m=>m[1].includes('root.PulsoTimeline=')).at(1);
const ctx={};vm.createContext(ctx);vm.runInContext(timing,ctx);
const clock=ctx.PulsoTimeline.timeline({bpm:72,meter:[4,4],notation:{measureStarts:[0,4,8,12,16,20,24],end:28}});
assert.equal(clock.leadCount,4);assert(clock.secAt(16)>13);for(let t=0;t<clock.secAt(16);t+=.2){assert(clock.beatAt(t)<16);assert.equal(V.activeWindow(v.notes,clock.beatAt(t),0),false);}
assert.equal(clock.beatAt(clock.secAt(16)),16);assert.equal(V.activeWindow(v.notes,16,0),true);
assert.match(html,/if\(s.voice&&s.level!=='notes'\)\{.*activeWindow/s);assert.match(html,/Introducción instrumental/);assert.match(html,/lyricRevision=2/);
console.log('Introducción instrumental de 4 compases, melisma explícito, silencios, cronología, escala fija y punto visible en seis tamaños.');
