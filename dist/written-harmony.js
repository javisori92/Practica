/* Written MusicXML chord symbols only. Original generic patterns, not score inference. */
(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;else root.PracticaWrittenHarmony=api;})(typeof globalThis==='object'?globalThis:this,()=>{
'use strict';
const EPS=1e-7,steps={C:0,D:2,E:4,F:5,G:7,A:9,B:11},mods=['sustained','half','quarter','arpeggio','ballad','waltz','pop'];
const labels={sustained:'Redonda / por compás',half:'Blancas',quarter:'Negras',arpeggio:'Arpegio',ballad:'Balada',waltz:'Vals',pop:'Pop'};
const kinds={major:[0,4,7],minor:[0,3,7],augmented:[0,4,8],diminished:[0,3,6],dominant:[0,4,7,10],'major-seventh':[0,4,7,11],'minor-seventh':[0,3,7,10],'diminished-seventh':[0,3,6,9],'augmented-seventh':[0,4,8,10],'half-diminished':[0,3,6,10],'major-minor':[0,3,7,11],'major-sixth':[0,4,7,9],'minor-sixth':[0,3,7,9],'dominant-ninth':[0,4,7,10,14],'major-ninth':[0,4,7,11,14],'minor-ninth':[0,3,7,10,14],'dominant-11th':[0,4,7,10,14,17],'major-11th':[0,4,7,11,14,17],'minor-11th':[0,3,7,10,14,17],'dominant-13th':[0,4,7,10,14,17,21],'major-13th':[0,4,7,11,14,17,21],'minor-13th':[0,3,7,10,14,17,21],'suspended-second':[0,2,7],'suspended-fourth':[0,5,7],power:[0,7]};
const kids=(n,k)=>[...(n?.children||[])].filter(x=>x.localName===k),child=(n,k)=>kids(n,k)[0],text=(n,k)=>child(n,k)?.textContent?.trim()||'',num=(n,k,def=0)=>text(n,k)===''?def:Number(text(n,k)),mod=n=>((n%12)+12)%12;
function chord(el,transpose=0){
 const k=text(el,'kind');if(k==='none')return {cancel:true};
 const r=child(el,'root'),step=text(r,'root-step'),alter=num(r,'root-alter');
 if(!Object.hasOwn(kinds,k)||kids(el,'root').length!==1||kids(el,'kind').length!==1||kids(el,'numeral').length||!Object.hasOwn(steps,step)||!Number.isInteger(alter)||Math.abs(alter)>2||!Number.isInteger(transpose))return {unsupported:true};
 const intervals=[...kinds[k]],base=[0,2,4,5,7,9,11];
 for(const degree of kids(el,'degree')){const v=num(degree,'degree-value'),a=num(degree,'degree-alter'),t=text(degree,'degree-type');if(!Number.isInteger(v)||v<2||v>13||!Number.isInteger(a)||Math.abs(a)>2||!['add','alter','subtract'].includes(t))return {unsupported:true};
  const natural=base[(v-1)%7]+12*Math.floor((v-1)/7),pitch=natural+a,match=intervals.findIndex(n=>Math.abs(n-natural)<=1);
  if(t==='add')intervals.push(pitch);else if(match<0)return {unsupported:true};else if(t==='alter')intervals[match]=pitch;else intervals.splice(match,1);
 }
 return {root:mod(steps[step]+alter+transpose),pcs:[...new Set(intervals.map(mod))].sort((a,b)=>a-b),kind:k};
}
function read(doc,starts,end){
 if(doc?.documentElement?.localName!=='score-partwise'||!Array.isArray(starts)||!starts.length||!Number.isFinite(end))return [];
 const byTime=new Map();let total=0;
 for(const part of kids(doc.documentElement,'part')){let div=1,transpose=0;const measures=kids(part,'measure');if(measures.length!==starts.length)continue;
  for(const [i,m] of measures.entries()){let at=0;
   for(const node of m.children){if(node.localName==='attributes'){const d=num(node,'divisions',div);if(d>0)div=d;const t=child(node,'transpose');if(t)transpose=num(t,'chromatic')+12*num(t,'octave-change');}
    else if(node.localName==='note'&&!child(node,'chord')&&!child(node,'grace'))at+=num(node,'duration')/div;
    else if(node.localName==='backup'||node.localName==='forward')at+=(node.localName==='backup'?-1:1)*num(node,'duration')/div;
    else if(node.localName==='harmony'){if(++total>5000)return [];const offset=num(node,'offset')/div,b=starts[i]+at+offset;if(!Number.isFinite(b)||b<starts[i]-EPS||b>(starts[i+1]??end)+EPS)continue;
      const c=chord(node,transpose),key=Math.round(b*1e7),old=byTime.get(key);if(!old)byTime.set(key,{beat:b,...c});else if(old.root!==c.root||old.cancel!==c.cancel||old.unsupported!==c.unsupported||String(old.pcs)!==String(c.pcs))byTime.set(key,{beat:b,unsupported:true});}
   }
  }
 }
 return [...byTime.values()].filter(c=>c.beat<end-EPS).sort((a,b)=>a.beat-b.beat);
}
// Use the original authored chord entering each non-adjacent visit.
// A return to a measure with no explicit chord restores its inherited written
// harmony rather than leaking the chord at the end of the prior pass.
function expand(chords,route){if(!route?.visits?.length)return chords;const out=[];for(const [i,v] of route.visits.entries()){const explicit=chords.filter(c=>c.beat>=v.from-EPS&&c.beat<v.to-EPS);if(i&&v.index!==route.visits[i-1].index+1&&!explicit.some(c=>Math.abs(c.beat-v.from)<EPS)){const inherited=chords.filter(c=>c.beat<v.from-EPS).at(-1);out.push({...inherited||{cancel:true},beat:v.at});}for(const c of explicit)out.push({...c,beat:v.at+c.beat-v.from});}return out;}
function union(notes,end){const rows=notes.filter(n=>Number.isFinite(n.beat)&&Number.isFinite(n.duration)&&n.duration>0).map(n=>[Math.max(0,n.beat),Math.min(end,n.beat+n.duration)]).filter(([a,b])=>b>a+EPS).sort((a,b)=>a[0]-b[0]),out=[];for(const p of rows){const o=out.at(-1);if(o&&p[0]<=o[1]+EPS)o[1]=Math.max(o[1],p[1]);else out.push(p);}return out;}
function voicing(c,ceiling,prev=[]){
 const hi=Math.min(67,Math.floor(ceiling)-1);let best=null;
 for(let bass=hi-2;bass>=33;bass--){if(mod(bass)!==c.root||bass>52)continue;const upper=[];for(const pc of c.pcs.filter(p=>p!==0)){let x=hi;while(x>bass&&mod(x)!==mod(c.root+pc))x--;if(x>bass)upper.push(x);}
  upper.sort((a,b)=>a-b);while(upper.length>4)upper.splice(upper.length-2,1);
  const notes=[bass,...upper],score=upper.length*35-Math.abs(bass-43)*.9-(notes.at(-1)-bass>19?5:0)-upper.reduce((s,n,i)=>s+(prev.length?Math.min(...prev.map(v=>Math.abs(n-v))):Math.abs(n-57))*.18,0);if(!best||score>best.score)best={score,notes};
 }
 return best?.notes||[];
}
function prefs(raw){const valid={};if(!raw||typeof raw!=='object'||Array.isArray(raw))return valid;for(const [id,p] of Object.entries(raw).slice(-200)){if(!id||id.length>512||['__proto__','constructor','prototype'].includes(id)||!p||!mods.includes(p.style)||!Number.isInteger(p.volume)||p.volume<0||p.volume>100||typeof p.enabled!=='boolean')continue;valid[id]={enabled:p.enabled,style:p.style,volume:p.volume};}return valid;}
function setting(raw){return {enabled:raw?.enabled===true,style:mods.includes(raw?.style)?raw.style:'sustained',volume:Number.isInteger(raw?.volume)&&raw.volume>=0&&raw.volume<=100?raw.volume:42};}
function generate({chords,starts,end,sounding,melody,meters=[],meter=[4,4],style='sustained',volume=42,offset=0,limit=Infinity}){
 if(!chords?.some(c=>Number.isInteger(c.root))||!starts?.length||!(end>0)||!mods.includes(style)||volume<=0)return [];
 const active=union(sounding,end),out=[];let ci=0,prev=[],ch=null;
 const chordAt=b=>{while(ci<chords.length&&chords[ci].beat<=b+EPS)ch=chords[ci++];return ch;};
 const notes=melody.filter(n=>Number.isInteger(n.midi)&&n.duration>0).sort((a,b)=>a.beat-b.beat);let mi=0,si=0;
 function emit(c,a,b,type,step){
  while(si<active.length&&active[si][1]<=a+EPS)si++;
  for(let j=si;j<active.length&&active[j][0]<b-EPS;j++){
   const lo=Math.max(a,active[j][0],offset),hi=Math.min(b,active[j][1],limit);if(hi<=lo+EPS)continue;
   while(mi<notes.length&&notes[mi].beat+notes[mi].duration<=lo+EPS)mi++;
   let ceiling=128;for(let i=mi;i<notes.length&&notes[i].beat<hi-EPS;i++)if(notes[i].beat+notes[i].duration>lo+EPS)ceiling=Math.min(ceiling,notes[i].midi);
   const v=voicing(c,ceiling,prev);if(!v.length)continue;prev=v;
   const selected=type==='bass'?[v[0]]:type==='arp'?[v[step%v.length]]:v;
   for(const m of selected){if(out.length>=40000)throw Error('Acompañamiento armonizado demasiado extenso.');out.push({midi:m,beat:lo-offset,duration:hi-lo,timbre:'piano',harmonized:true,ensemble:true,trackId:'written-harmony',volume,mixVolume:volume,velocity:type==='bass'?66:59,playback:{velocity:type==='bass'?66:59}});}
  }
 }
 for(const [i,start] of starts.entries()){
  const finish=starts[i+1]??end;if(finish<=offset||start>=limit){chordAt(finish-EPS);continue;}
  const m=meters.filter(x=>x.beat<=start+EPS).at(-1),den=Number(m?.denom||m?.denominator||m?.meter?.[1]||m?.value?.[1]||meter[1])||4,unit=4/den;
  const split=[start,...chords.filter(c=>c.beat>start+EPS&&c.beat<finish-EPS).map(c=>c.beat),finish];
  for(let j=0;j<split.length-1;j++){const a=split[j],b=split[j+1],c=chordAt(a);if(!Number.isInteger(c?.root))continue;
   if(style==='sustained'){emit(c,a,b,'all',0);continue;}
   const step=style==='half'?2:style==='quarter'?1:style==='arpeggio'?Math.min(.5,unit):style==='waltz'?unit:style==='ballad'?unit:Math.min(.5,unit),n=Math.ceil((b-a)/step-EPS);
   for(let k=0;k<n;k++){const x=a+k*step,y=Math.min(b,x+step),pos=Math.round((x-start)/step),kind=style==='arpeggio'?'arp':style==='waltz'?(pos%3===0?'bass':'upper'):style==='ballad'?(pos%2===0?'bass':'upper'):style==='pop'?(pos%4===0?'bass':pos%2===0?'upper':'all'):'all';emit(c,x,y,kind,k);}
  }
 }
 return out.sort((a,b)=>a.beat-b.beat||a.midi-b.midi);
}
return Object.freeze({mods,labels,chord,read,expand,voicing,generate,prefs,setting});
});
