/* Evaluation laboratory. Exercises are original, basic test sequences, not repertoire. */
const n=(midi,time,duration,expr)=>({midi,time,duration,...(expr?{expr}:{})});
export const FIXTURES=Object.freeze({
 melody:{title:'Melodía · negras y corcheas',beatSeconds:.6,notes:[n(60,0,.6),n(62,.6,.3),n(64,.9,.3),n(65,1.2,.6),n(67,1.8,1.2)]},
 chord:{title:'Acordes · dos y tres notas',beatSeconds:.6,notes:[n(60,0,.6),n(64,0,.6),n(67,.6,.6),n(60,1.2,1.2),n(65,1.2,1.2),n(69,1.2,1.2)]},
 repeated:{title:'Repeticiones y articulaciones',beatSeconds:.6,notes:[n(60,0,.6,{legato:true}),n(60,.6,.6,{staccato:true}),n(62,1.2,.6,{tenuto:true}),n(64,1.8,.3),n(65,2.1,.3),n(67,2.4,.6)]}
});
const modes=new Set(['touch','midi','mic']),levels=new Set(['notes','rhythm','pulse']),difficulties=new Set(['flexible','balanced','expert']);
export function validateEvents(rows,expected=false){
 if(!Array.isArray(rows)||!rows.length&&expected||rows.length>2000)throw Error('Introduce un array válido de hasta 2.000 notas.');
 return rows.map((r,i)=>{
  if(!r||!Number.isInteger(r.midi)||r.midi<21||r.midi>108||!Number.isFinite(r.time)||r.time<-.5||r.time>60||!(r.duration===null&&!expected||Number.isFinite(r.duration)&&r.duration>=0&&r.duration<=60)||expected&&(r.time<0||r.duration===0||r.time+r.duration>60))throw Error(`Nota ${i+1}: altura MIDI 21–108, tiempo y duración en segundos (máximo 60).`);
  const o={midi:r.midi,time:r.time,duration:r.duration};
  if(r.duration===null)o.durationEvidence='unknown';
  if(r.durationEvidence==='unknown'||r.durationEvidence==='acoustic-piano'||r.durationEvidence==='held-at-end')o.durationEvidence=r.durationEvidence;
  if(Number.isFinite(r.cents)&&Math.abs(r.cents)<=1200)o.cents=r.cents;
  if(r.expr&&typeof r.expr==='object')o.expr=Object.fromEntries(['staccato','staccatissimo','tenuto','legato','tied'].filter(k=>r.expr[k]===true).map(k=>[k,true]));
  if(Number.isInteger(r.group)&&r.group>=0&&r.group<2000)o.group=r.group;
  if(typeof r.voiceKey==='string'&&r.voiceKey.length<40)o.voiceKey=r.voiceKey;
  return o;
 }).sort((a,b)=>a.time-b.time||a.midi-b.midi);
}
export function idealEvents(expected,mode){
 const times=[...new Set(expected.map(n=>n.time))].sort((a,b)=>a-b);return expected.map((r,i)=>{
  let duration=r.duration;if(r.expr?.staccato&&!r.expr?.tied)duration*=.45;
  else if(r.expr?.legato&&!r.expr?.tied)duration=Math.max(.001,duration-.012);
  else if(expected.some((next,j)=>j>i&&next.midi===r.midi&&Math.abs(next.time-r.time-r.duration)<.001))duration=Math.max(.001,duration-.012);
  const {expr,voiceKey,...rest}=r;
  return {...rest,duration,group:times.indexOf(r.time),...(mode==='mic'?{durationEvidence:'acoustic-piano',cents:0}:{})};
 });
}
export function scenario(expected,kind,mode){
 const a=idealEvents(expected,mode);
 if(kind==='ideal')return a;
 if(kind==='omit')return a.filter((_,i)=>i!==Math.floor(a.length/2));
 if(kind==='extra')return [...a,{midi:61,time:.01,duration:.10,group:0}].sort((a,b)=>a.time-b.time);
 if(kind==='late')return a.map(r=>({...r,time:r.time+.18}));
 if(kind==='short')return a.map(r=>({...r,duration:r.duration*.18}));
 if(kind==='unknown')return a.map(r=>({...r,duration:null,durationEvidence:'unknown'}));
 throw Error('Escenario desconocido.');
}
export function evaluate(score,expected,actual,config){
 if(!score?.grade||!modes.has(config.mode)||!levels.has(config.level)||!difficulties.has(config.difficulty)||!Number.isFinite(config.beatSeconds)||config.beatSeconds<.12||config.beatSeconds>4)throw Error('Configuración de evaluación no válida.');
 const e=validateEvents(expected,true),a=validateEvents(actual);
 if(config.level==='notes'&&a.some(n=>!Number.isInteger(n.group)))throw Error('Solo notas necesita el grupo de intento (group, número desde 0) en cada evento.');
 return score.grade(e,a,{mode:config.mode,level:config.level,beatSeconds:config.beatSeconds,firstAttempt:config.level==='notes',polyphonic:config.mode!=='touch',fixedRhythm:true,recoverLate:true,timingDifficulty:config.difficulty,detailAlignment:true});
}
export function spread(values){
 const a=values.filter(Number.isFinite).sort((a,b)=>a-b); if(!a.length)return {n:0,median:null,p95:null};
 return {n:a.length,median:(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2,p95:a[Math.max(0,Math.ceil(a.length*.95)-1)]};
}
export function summary(rows){
 const a=rows.map(r=>r.total).filter(Number.isFinite),n=a.length;
 return {n,maximum:n?Math.max(...a):null,average:n?a.reduce((s,v)=>s+v,0)/n:null,mastered:n?a.filter(v=>v>=95).length:null,perfect:n?a.filter(v=>v===100).length:null};
}
