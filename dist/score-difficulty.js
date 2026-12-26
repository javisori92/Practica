/* Repertoire and Arcade difficulty, revision 3: explainable musical heuristics,
 * never a certification or a scoring modifier. Length is measured separately.
 */
(function(root){
'use strict';
const VERSION=3,KEY='pulso.v1.pieces',LEVELS=Object.freeze(['Muy fácil','Fácil','Intermedia','Difícil','Experta']),DURATIONS=Object.freeze(['Corta','Media','Larga']);
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n)),finite=Number.isFinite,EPS=1e-5;
const level=v=>v==='Intermedio'?'Intermedia':v==='Avanzado'?'Difícil':v==='Experto'?'Experta':LEVELS.includes(v)?v:null;
const manual=p=>p?.difficultyMode==='manual'||p?.difficultySource==='manual'||p?.difficultyManual===true||p?.manualDifficulty===true||typeof p?.difficultyOverride==='string'||typeof p?.diffOverride==='string';
const manualLevel=p=>manual(p)?level(p.difficultyOverride)||level(p.diffOverride)||level(p.diff):null;
const q=(xs,f)=>{if(!xs.length)return 0;const a=xs.slice().sort((a,b)=>a-b),i=(a.length-1)*f,j=Math.floor(i);return a[j]+((a[j+1]??a[j])-a[j])*(i-j)};
const ramp=(x,low,high)=>clamp((x-low)/(high-low));
const validTrack=t=>object(t)&&Array.isArray(t.notes)&&t.notes.every(n=>object(n)&&finite(n.beat)&&n.beat>=0&&finite(n.duration)&&n.duration>0&&Number.isInteger(n.midi)&&n.midi>=0&&n.midi<=127);
function tempoClock(p,t={}){
 const changes=new Map([[0,finite(t.bpm)&&t.bpm>=5?t.bpm:finite(p.bpm)&&p.bpm>=5?p.bpm:120]]);
 for(const e of (Array.isArray(t.tempi)&&t.tempi.length?t.tempi:p.tempi)||[])if(finite(e?.beat)&&e.beat>=0&&finite(e.value)&&e.value>=5&&e.value<=1000)changes.set(e.beat,e.value);
 const tempos=[...changes].sort((a,b)=>a[0]-b[0]).map(([beat,bpm])=>({beat,bpm,sec:0}));
 for(let i=1;i<tempos.length;i++)tempos[i].sec=tempos[i-1].sec+(tempos[i].beat-tempos[i-1].beat)*60/tempos[i-1].bpm;
 function at(beat){let a=0,b=tempos.length;while(a+1<b){const m=(a+b)>>>1;if(tempos[m].beat<=beat)a=m;else b=m}const t=tempos[a];return t.sec+(beat-t.beat)*60/t.bpm;}
 return {tempos,secAt:at};
}
function meterClock(p,t={}){
 const changes=new Map([[0,Array.isArray(t.meter)?t.meter:Array.isArray(p.meter)?p.meter:[4,4]]]);
 for(const x of (Array.isArray(t.meters)&&t.meters.length?t.meters:p.meters)||[])if(finite(x?.beat)&&x.beat>=0&&Array.isArray(x.value)&&x.value[0]>0&&x.value[1]>0)changes.set(x.beat,x.value);
 const meters=[...changes].sort((a,b)=>a[0]-b[0]);const written=(p.notation?.measureStarts||[]).filter(finite).sort((a,b)=>a-b);
 const last=(a,x,key)=>{let l=0,h=a.length;while(l<h){const mid=(l+h)>>>1;if(key(a[mid])<=x+EPS)l=mid+1;else h=mid}return l-1};
 return beat=>{const i=Math.max(0,last(meters,beat,x=>x[0])),m=meters[i],unit=4/m[1][1],length=unit*m[1][0],wi=last(written,beat,x=>x),start=wi>=0?Math.max(m[0],written[wi]):m[0]+Math.floor((beat-m[0]+EPS)/length)*length;return {start,end:Math.min(written[wi+1]??Infinity,meters[i+1]?.[0]??Infinity,start+length),unit};};
}
function groupNotes(notes,clock){const rows=notes.slice().sort((a,b)=>a.beat-b.beat||a.midi-b.midi),groups=[];
 for(const n of rows){let g=groups.at(-1);if(!g||Math.abs(g.beat-n.beat)>EPS){g={beat:n.beat,at:clock.secAt(n.beat),notes:[]};groups.push(g)}if(!g.notes.some(x=>x.midi===n.midi))g.notes.push(n);}
 for(const g of groups){g.pitches=g.notes.map(n=>n.midi);g.top=Math.max(...g.pitches);g.end=Math.max(...g.notes.map(n=>clock.secAt(n.beat+n.duration)));}return groups;}
function metrics(notes,clock,meterAt,{polyphonic=false,independence=0,tempoChange=null}={}){
 const groups=groupNotes(notes,clock),gaps=[],leaps=[],repeats=[],subdivisions=[],sync=[],irregular=[],chords=[],spans=[],densities=[],bars=new Map();let w=0;
 for(let i=0;i<groups.length;i++){
  const g=groups[i],m=meterAt(g.beat),pulse=m.unit||1,phase=(g.beat-m.start)/pulse,nearest=Math.round(phase),off=Math.abs(phase-nearest)>.045;
  const syncopated=off&&g.notes.some(n=>n.beat+n.duration>m.start+(Math.floor(phase)+1)*pulse+EPS);sync.push(syncopated?1:0);
  const local=g.notes.map(n=>n.duration);const shortest=Math.min(...local);let split=shortest;
  if(i){const prev=groups[i-1],dt=g.at-prev.at,db=g.beat-prev.beat;if(dt>EPS&&dt<=2.5){gaps.push(dt);split=Math.min(split,db);leaps.push(Math.abs(g.top-prev.top)*clamp(.65/Math.max(.15,dt),.45,1.3));if(g.pitches.some(p=>prev.pitches.includes(p)))repeats.push(ramp(1/dt,2.4,8));}}
  subdivisions.push(split<=.125+EPS?1:split<=.25+EPS?.66:split<=.5+EPS?.30:0);
  // A persistent non-binary written subdivision (e.g. thirds/fifths) is a
  // rhythmic complexity cue. A lone off-grid MIDI event is not a tuplet.
  const odd=x=>x>EPS&&Math.abs(x*8-Math.round(x*8))>.026;
  irregular.push(g.notes.some(n=>n.tuplet||n.timeModification)||odd(g.beat-m.start)&&odd(split)?1:0);
  chords.push(ramp(g.pitches.length,1,5));spans.push(g.pitches.length>1?ramp(Math.max(...g.pitches)-Math.min(...g.pitches),5,16):0);
  while(w<i&&g.at-groups[w].at>=1-EPS)w++;densities.push(i-w+1);
  const bkey=Math.round(m.start*1e5);let b=bars.get(bkey);if(!b)bars.set(bkey,b={count:0,seconds:Math.max(.25,clock.secAt(m.end)-clock.secAt(m.start))});b.count++;
 }
 const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;
 const robustPeak=(arr,p=.85)=>.78*q(arr,p)+.22*q(arr,1);
 const speed=gaps.length?ramp(1/Math.max(.055,q(gaps,.20)),1.1,10):0;
 const density=clamp(.65*ramp(robustPeak(densities,.85),1.2,9)+.35*ramp(robustPeak([...bars.values()].map(b=>b.count/b.seconds),.80),1.0,8));
 const jump=ramp(robustPeak(leaps,.8),2.5,15);
 const repeat=clamp(.7*robustPeak(repeats,.8)+.3*avg(repeats)*Math.min(1,repeats.length/Math.max(1,gaps.length)*2));
 const subdivision=clamp(.75*robustPeak(subdivisions,.85)+.25*avg(subdivisions));
 const rhythmic=clamp(.56*ramp(avg(sync),.04,.42)+.44*ramp(avg(irregular),.08,.38));
 const chord=polyphonic?clamp(.55*robustPeak(chords,.85)+.45*robustPeak(spans,.85)):0;
 const tempos=clock.tempos||[],bpms=tempos.map(a=>a.bpm),tempo=tempoChange??(bpms.length>1?ramp(Math.log2(Math.max(...bpms)/Math.min(...bpms)),.10,.85):0);
 const features={speed,density,jump,repeat,subdivision,rhythmic,chord,independence,tempo};
 const weights={speed:.23,density:.14,jump:.14,repeat:.08,subdivision:.11,rhythmic:.09,chord:polyphonic?.13:0,independence:polyphonic?.05:0,tempo:.03};
 const total=Object.keys(weights).reduce((a,k)=>a+weights[k],0),weighted=Object.keys(weights).reduce((a,k)=>a+weights[k]*features[k],0)/total;
 const peaks=Object.values(features).sort((a,b)=>b-a); // difficult sustained passage can determine a piece.
 const value=clamp(.68*weighted+.23*peaks[0]+.09*peaks[1]);
 return {score:value,features,events:groups.length};
}
function playableGroups(p){
 const tracks=p.tracks.filter(t=>validTrack(t)&&t.notes.length&&!t.reduction&&!t.pianoHand&&!t.compositeTrack&&!t.playbackOnly);
 const groups=new Map();
 for(const [i,t] of tracks.entries()){
  // XML voices belonging to one part can be independent. Unrelated ensemble
  // instruments are NOT combined into an impossible one-player chord.
  const named=/(mano derecha|right hand|mano izquierda|left hand)/i.test(t.name||'');
  const key=t.xmlPart?'xml:'+t.xmlPart:t.pianoGroupId?'piano:'+t.pianoGroupId:named?'named-piano':'track:'+i;
  if(!groups.has(key))groups.set(key,[]);groups.get(key).push(t);
 }
 return [...groups.values()];
}
function independence(part,clock){
 if(part.length<2)return 0;const groups=part.map(t=>groupNotes(t.notes,clock));let total=0,asynchronous=0;
 const union=groups.flatMap((rows,i)=>rows.map(g=>({...g,voice:i}))).sort((a,b)=>a.at-b.at);const active=new Map();
 for(let i=0;i<union.length;){const g=union[i],batch=[];let j=i;while(j<union.length&&Math.abs(union[j].at-g.at)<EPS)batch.push(union[j++]);for(const x of batch){total++;if([...active].some(([v,end])=>v!==x.voice&&end>x.at+.025&&!batch.some(y=>y.voice===v)))asynchronous++;}for(const x of batch)active.set(x.voice,x.end);i=j;}
 return ramp(asynchronous/Math.max(1,total),.12,.62);
}
// Hand load is distinct from a busy melodic passage: a sustained chord is
// one attack, while an Alberti bass or repeated moving eighths are many.
function simultaneousHandLoad(hands,clock){
 const entries=[...hands.entries()].filter(([,rows])=>rows.length),list=entries.map(([,rows])=>groupNotes(rows,clock));
 if(list.length!==2)return null; // Only a known two-staff part, never unrelated ensemble instruments.
 const start=0,end=Math.max(...list.map(g=>g.reduce((m,x)=>Math.max(m,x.end),0))),length=Math.max(1,end-start);
 const bins=Math.max(1,Math.ceil(length/2));
 function profile(gs){
  const count=new Map(),moving=new Map(),gaps=[],lowQ=[],highQ=[];let first=0,loHead=0,hiHead=0;let chordTime=0,quarterTime=0,eighthTime=0,sixteenthTime=0,wideEighthTime=0,wideSixteenthTime=0;
  const loc=g=>Math.round(q(g.pitches,.5)),bin=t=>Math.min(bins-1,Math.max(0,Math.floor((t-start)/2)));
  for(let i=0;i<gs.length;i++){
   const g=gs[i],k=bin(g.at);count.set(k,(count.get(k)||0)+1);
   // A recurring wide pattern can be an ascending/descending broken
   // chord with small adjacent intervals. Measure attack-position span
   // within a moving four-quarter-note phrase, not simultaneous chord span.
   while(first<i&&g.beat-gs[first].beat>4+EPS)first++;
   const pitch=loc(g);while(lowQ.length>loHead&&lowQ.at(-1).pitch>=pitch)lowQ.pop();while(highQ.length>hiHead&&highQ.at(-1).pitch<=pitch)highQ.pop();lowQ.push({i,pitch});highQ.push({i,pitch});while(lowQ[loHead].i<first)loHead++;while(highQ[hiHead].i<first)hiHead++;
   const span=highQ[hiHead].pitch-lowQ[loHead].pitch,step=i+1<gs.length?gs[i+1].beat-g.beat:Math.min(...g.notes.map(n=>n.duration));
   const written=Math.min(step,Math.min(...g.notes.map(n=>n.duration)));
   const seconds=Math.min(Math.max(0,g.end-g.at),i+1<gs.length?Math.max(0,gs[i+1].at-g.at):Infinity);
   if(g.pitches.length>1&&written>=1.8)chordTime+=seconds;
   if(written<=1+EPS)quarterTime+=seconds;
   if(written<=.5+EPS)eighthTime+=seconds;
   if(written<=.25+EPS)sixteenthTime+=seconds;
   if(written<=.5+EPS&&span>12)wideEighthTime+=seconds;
   if(written<=.25+EPS&&span>12)wideSixteenthTime+=seconds;
   if(i){const prev=gs[i-1],dt=g.at-prev.at,d=Math.abs(loc(g)-loc(prev));if(dt>EPS&&dt<=1.5){gaps.push(dt);moving.set(k,(moving.get(k)||0)+ramp(d,2,12)*ramp(1/dt,.8,4));}}
  }
  const recurring=[...count].reduce((n,[k,c])=>n+Math.min(1,c/4),0)/bins;
  const rate=gs.length/length,activeSpeed=ramp(rate,.55,4.6),motion=ramp([...moving.values()].reduce((a,b)=>a+b,0)/length,.08,2.1);
  const load=clamp(.65*activeSpeed+.35*motion)*(.65+.35*recurring),quick=ramp(q(gaps,.25)>0?1/q(gaps,.25):0,1.3,7);
  // Coverage is fraction of performed score time, so incidental
  // ornaments or one unusual bar do not trigger the pedagogical anchors.
  const sustainedChord=clamp(chordTime/length),quarter=clamp(quarterTime/length),eighth=clamp(eighthTime/length),sixteenth=clamp(sixteenthTime/length),wideEighth=clamp(wideEighthTime/length),wideSixteenth=clamp(wideSixteenthTime/length);
  return {count,rate,recurring,activeSpeed,motion,load,quick,sustainedChord,quarter,eighth,sixteenth,wideEighth,wideSixteenth};
 }
 const a=profile(list[0]),b=profile(list[1]);
 // Both hands must attack locally, not merely hold a preceding note.
 let simultaneous=0;for(const [k,c] of a.count)simultaneous+=Math.min(1,c/4, (b.count.get(k)||0)/4);
 const joint=simultaneous/bins;
 // Within an active window, independent attacks add control demands;
 // aligned rapid attacks also matter rather than being treated as free.
 let matched=0,j=0;for(const g of list[0]){while(j<list[1].length&&list[1][j].at<g.at-.055)j++;if(j<list[1].length&&Math.abs(list[1][j].at-g.at)<=.055){matched++;j++;}}
 const independent=1-2*matched/Math.max(1,list[0].length+list[1].length);
 const closeFraction=(from,to)=>{let j=0,close=0;for(const g of from){while(j<to.length&&to[j].at<g.at-.35)j++;if(j<to.length&&Math.abs(to[j].at-g.at)<=.35)close++;}return close/Math.max(1,from.length);};
 const proximity=Math.sqrt(closeFraction(list[0],list[1])*closeFraction(list[1],list[0]));
 const coord=clamp(joint*proximity*(.72+.28*independent));
 const profiles=[a,b].map(({count,...x},i)=>({staff:String(entries[i][0]),...x}));
 const left=profiles.find(p=>p.staff==='2'||p.staff==='left'),right=profiles.find(p=>p.staff==='1'||p.staff==='right');
 // Pedagogical anchor for the written bass accompaniment at normal
 // tempos; it grades recurring texture, never an isolated figure. Very
 // slow tempi or isolated patterns lower the anchor continuously.
 const l=left||null, speedFactor=l?ramp(l.rate,.45,3.2):0;
 const chordAnchor=l?.sustainedChord||0,beatAnchor=l?Math.max(l.quarter*.7,l.eighth):0,arpeggioAnchor=l?.wideEighth||0,virtuosoAnchor=l?.wideSixteenth||0;
 const anchor=l?Math.max(.15*ramp(chordAnchor,.12,.55),.36*ramp(beatAnchor,.1,.64)*(.8+.2*speedFactor),.52*ramp(arpeggioAnchor,.1,.62)*(.45+.55*speedFactor),.72*ramp(virtuosoAnchor,.12,.62)*(.35+.65*speedFactor)):0;
 return {hands:profiles,anchor,leftActivity:left?.load??0,rightActivity:right?.load??0,joint,coord,independence:joint*independent,bilateral:Math.min(a.load,b.load),motion:Math.max(a.motion,b.motion)};
}
// For an identified monophonic source, the written interval and range are
// clues to technique, not guarantees about individual fingering or vocal range.
function monophonicLoad(p,part,rows,clock){
 const gs=groupNotes(rows,clock);if(gs.some(g=>g.notes.length>1))return null;
 const first=part[0],tag=(first.xmlPart?(p.layoutInfo||[]).find(x=>x.xmlPart===first.xmlPart&&x.instrumentTag)?.instrumentTag:null)||p.scanInst||first.soundInstrument||'';
 const declared=String(tag).toLowerCase(),name=String(first.name||'').toLowerCase();
 const brass=/^(trumpet|trombone|horn|tuba|euphonium|cornet|flugelhorn|trompeta|trombón|trompa|bombardino|corneta)$/.test(declared)||/\b(trumpet|trombone|trompeta|trompa|tuba|bombardino)\b/.test(name);
 const voice=/^(voice|vocal|voz|soprano|alto|tenor|bass voice|baritone)$/.test(declared)||/\b(voice|voz|soprano|baritone|barítono|canto)\b/.test(name);
 const gaps=[],durations=[],jumps=[];for(let i=0;i<gs.length;i++){const g=gs[i];durations.push(g.notes[0].duration);if(i){const prev=gs[i-1],dt=g.at-prev.at,db=g.beat-prev.beat;if(dt>EPS&&dt<=2.5){gaps.push(db);jumps.push(ramp(Math.abs(g.top-prev.top),3,14)*ramp(1/dt,.7,4));}}}
 // Alternation between fractional and larger figures; using beat duration
 // avoids counting a tempo change itself as irregular rhythm.
 const variation=xs=>{let total=0;for(let i=1;i<xs.length;i++){const a=xs[i-1],b=xs[i];if(a<=EPS||b<=EPS)continue;total+=ramp(Math.abs(Math.log2(a/b)),.15,1.3)*(Math.min(a,b)<=.5+EPS?1:.35)}return clamp(total/Math.max(1,xs.length-1));};
 const rhythmVar=Math.max(variation(gaps),variation(durations));
 const leaps=clamp(.65*q(jumps,.8)+.35*(jumps.reduce((a,b)=>a+b,0)/Math.max(1,jumps.length)));
 const pitches=gs.map(g=>g.top),range=ramp(q(pitches,.95)-q(pitches,.05),9,25);
 const extra=.07*rhythmVar+(brass?.12*leaps:0)+(voice?.10*leaps+.08*range:0);
 return {rhythmVar,brassLeap:brass?leaps:0,vocalRange:voice?range:0,vocalLeap:voice?leaps:0,extra};
}
function label(score){return LEVELS[score<.125?0:score<.29?1:score<.47?2:score<.68?3:4]}
function durationLabel(sec){return sec<60?'Corta':sec<=180?'Media':'Larga'}
function duration(p){if(!object(p)||!Array.isArray(p.tracks))return null;let end=0;
 for(const t of [...p.tracks,...(p.playbackOnlyTracks||[])].filter(validTrack)){const clock=tempoClock(p,t),maxBeat=Math.max(finite(p.notation?.end)?p.notation.end:0,finite(t.endBeat)?t.endBeat:0,t.notes.reduce((m,n)=>Math.max(m,n.beat+n.duration),0));end=Math.max(end,clock.secAt(maxBeat));}
 return end>0&&finite(end)?{seconds:end,label:durationLabel(end)}:null;
}
function analyze(p){
 if(!object(p)||!Array.isArray(p.tracks)||!p.tracks.length||!p.tracks.every(validTrack))return null;
 const parts=playableGroups(p);if(!parts.length)return null;let result=null;
 for(const part of parts){const clock=tempoClock(p,part[0]),meter=meterClock(p,part[0]),ind=independence(part,clock);
  // Score each known staff separately for span; then account for independent
  // attacks between voices/hands as a separate feature.
  const hands=new Map();for(const t of part){const key=String(t.xmlStaff??(/mano izquierda|left hand/i.test(t.name||'')?'left':/mano derecha|right hand/i.test(t.name||'')?'right':'all'));if(!hands.has(key))hands.set(key,[]);hands.get(key).push(...t.notes);}
  const loads=simultaneousHandLoad(hands,clock);let best=null;
  for(const rows of hands.values()){const polyphonic=part.length>1||groupNotes(rows,clock).some(g=>g.notes.length>1);let m=metrics(rows,clock,meter,{polyphonic,independence:loads?0:ind});if(!polyphonic){const mono=monophonicLoad(p,part,rows,clock);if(mono){const {extra,...features}=mono;m={...m,score:clamp(m.score+extra),features:{...m.features,...features}};}}if(!best||m.score>best.score)best=m;}
  if(loads&&best){const burden=clamp(.12*loads.bilateral+.10*loads.coord+.07*loads.motion*loads.joint+.035*loads.leftActivity+.015*loads.rightActivity);best={...best,score:clamp(Math.max(best.score+burden,loads.anchor)),features:{...best.features,independence:loads.independence,handActivity:loads.bilateral,leftActivity:loads.leftActivity,rightActivity:loads.rightActivity,coordination:loads.coord,handMotion:loads.motion,leftTexture:loads.anchor},handLoad:loads};}
  if(best&&(!result||best.score>result.score))result=best;
 }
 const d=duration(p);return result?{...result,difficulty:label(result.score),duration:d}:null;
}
function arcade(chart,p=null,track=null){
 if(!chart?.notes?.length||!chart.clock?.beatAt||!chart.clock?.secAt)return null;
 const notes=chart.notes.filter(n=>finite(n.at)&&finite(n.end)&&n.end>n.at&&Number.isInteger(n.midi)).map(n=>({midi:n.midi,beat:chart.clock.beatAt(n.at),duration:chart.clock.beatAt(n.end)-chart.clock.beatAt(n.at)}));if(!notes.length)return null;
 const estimatedMeter=b=>{const pulse=chart.clock.pulseAt?.(b);const unit=pulse?.unit||1,count=pulse?.count||4,start=b-(b%unit)-((pulse?.index||0)*unit);return {start,end:start+unit*count,unit};};
 const bpms=notes.map(n=>chart.clock.bpmAt?.(n.beat)||chart.clock.bpm||120),lo=bpms.reduce((a,b)=>Math.min(a,b),Infinity),hi=bpms.reduce((a,b)=>Math.max(a,b),0),tempoChange=ramp(Math.log2(hi/lo),.10,.85);const m=metrics(notes,chart.clock,p?meterClock(p,track||{}):estimatedMeter,{polyphonic:false,tempoChange});return {...m,difficulty:label(m.score),duration:{seconds:chart.duration,label:durationLabel(chart.duration)}};
}
function classify(p){return analyze(p)?.difficulty??null}
function fields(p){
 const override=manualLevel(p);if(override)return {diff:override,difficultyOverride:override,difficultyRuleVersion:VERSION};
 const diff=classify(p);if(diff===null||manual(p)||Number.isSafeInteger(p.difficultyRuleVersion)&&p.difficultyRuleVersion>VERSION)return {};
 return {diff,difficultyRuleVersion:VERSION};
}
function stamp(p){return Object.assign(p,fields(p))}
function setSelection(p,selection,{factory=null}={}){
 if(selection==='auto'){
  for(const k of ['difficultyMode','difficultySource','difficultyManual','manualDifficulty','difficultyOverride','diffOverride'])delete p[k];
  if(factory){p.diff=level(factory)||factory;return p;}
  delete p.difficultyRuleVersion;return stamp(p);
 }
 const requested=level(selection);if(!requested)throw Error('Nivel de dificultad no válido.');p.difficultyOverride=requested;p.diff=requested;p.difficultyRuleVersion=VERSION;return p;
}
function migrateCatalog(catalog){
 if(!Array.isArray(catalog))throw Error('El catálogo local no tiene un formato válido.');
 let migrated=0,labelsChanged=0,skipped=0;
 const next=catalog.map(p=>{
  if(!object(p)||Number.isSafeInteger(p.difficultyRuleVersion)&&p.difficultyRuleVersion>=VERSION){skipped++;return p}
  if(p.factoryDifficulty||manual(p)&&p.difficultyRuleVersion===2){skipped++;return p;}
  const update=fields(p);if(!Object.hasOwn(update,'diff')){skipped++;return p;}
  migrated++;if(p.diff!==update.diff)labelsChanged++;return {...p,...update};
 });
 return {catalog:migrated?next:catalog,migrated,labelsChanged,skipped};
}
function migrateStorage(storage,key=KEY){
 let raw=null,catalog=null;
 try{
  if(!storage)return {catalog:null,migrated:0,labelsChanged:0,error:'No hay almacenamiento local disponible.'};
  raw=storage.getItem(key);if(raw===null)return {catalog:null,migrated:0,labelsChanged:0};
  catalog=JSON.parse(raw);const result=migrateCatalog(catalog);if(!result.migrated)return result;
  const next=JSON.stringify(result.catalog);if(storage.getItem(key)!==raw)throw Error('El catálogo cambió durante la actualización. Se volverá a intentar al abrir la aplicación.');
  storage.setItem(key,next);return result;
 }catch(e){return {catalog:Array.isArray(catalog)?catalog:null,migrated:0,labelsChanged:0,error:e?.message||'No se pudo actualizar la dificultad del catálogo.'}}
}
const api=Object.freeze({VERSION,KEY,LEVELS,DURATIONS,level,manualLevel,classify,analyze,duration,durationLabel,arcade,fields,stamp,setSelection,migrateCatalog,migrateStorage});
if(typeof module==='object'&&module.exports)module.exports=api;else root.PracticaDifficulty=api;
})(globalThis);
