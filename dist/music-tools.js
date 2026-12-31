/* Playback coordinates and transformations on disposable copies of a score. */
(function(root){
'use strict';
const signs={'𝅝':'whole','𝅗𝅥':'half','♩':'quarter','𝅘𝅥':'quarter','♪':'eighth','𝅘𝅥𝅮':'eighth','𝅘𝅥𝅯':'16th','𝅘𝅥𝅰':'32nd','𝅘𝅥𝅱':'64th'};
function paintTempo(el){
 if(!el||el.querySelector('svg.tempo-note'))return;
 const mark=el.textContent.match(/[𝅝𝅗𝅥♩𝅘𝅥♪𝅘𝅥𝅮𝅘𝅥𝅯𝅘𝅥𝅰𝅘𝅥𝅱]/u);if(!mark)return;
 const unit=signs[mark[0]],open=unit==='half'||unit==='whole',flags=['eighth','16th','32nd','64th'].indexOf(unit)+1;
 const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
 icon.setAttribute('class','tempo-note');icon.setAttribute('viewBox','0 0 19 29');icon.setAttribute('aria-hidden','true');
 icon.innerHTML='<ellipse cx="6.8" cy="23" rx="5.1" ry="3.3" transform="rotate(-22 6.8 23)" stroke="currentColor" stroke-width="1.8" fill="'+(open?'none':'currentColor')+'"/>'+
 (unit==='whole'?'':'<path d="M11.5 22V2" stroke="currentColor" stroke-width="1.9"/>')+
 Array.from({length:flags},(_,i)=>'<path d="M11 1c1 6 9 6 5 15 1-7-4-7-5-9z" fill="currentColor" transform="translate(0 '+(i*3)+')"/>').join('');
 const text=el.textContent,alt=document.createElement('span');alt.className='tempo-note-alt';alt.textContent=mark[0];
 el.replaceChildren(text.slice(0,mark.index),icon,alt,text.slice(mark.index+mark[0].length));
}
// Build one monotone Hermite path over the entire native system, not
// one curve per measure. A shared tangent at each musical column prevents
// speed jumps at barlines; the coordinates of the actual attacks are exact.
// A different reading voice gets its own path and each system is independent.
const paths=new WeakMap(),systemPaths=new WeakMap();
function makePath(columns){
 const line=[];
 for(const a of columns){
  if(!a||!Number.isFinite(a.x+a.beat))continue;
  const previous=line.at(-1);
  if(previous&&a.beat<=previous.beat){if(a.beat===previous.beat&&previous.edge&&!a.edge)line[line.length-1]={beat:a.beat,x:a.x};continue;}
  line.push({beat:a.beat,x:a.x,edge:!!a.edge});
 }
 for(let i=1;i<line.length;i++)line[i].slope=(line[i].x-line[i-1].x)/(line[i].beat-line[i-1].beat);
 for(let i=0;i<line.length;i++){
  const a=line[i],before=a.slope,after=line[i+1]?.slope;
  if(before==null||after==null){a.tangent=before??after??0;continue;}
  if(before*after<=0){a.tangent=0;continue;}
  const h0=a.beat-line[i-1].beat,h1=line[i+1].beat-a.beat,w0=2*h1+h0,w1=h1+2*h0;
  a.tangent=(w0+w1)/(w0/before+w1/after);
 }
 return line;
}
function systemPath(measures,player){
 let cache=systemPaths.get(measures);if(!cache){cache=new Map();systemPaths.set(measures,cache);}
 if(cache.has(player))return cache.get(player);
 const first=measures[0],last=measures.at(-1),cols=measures.flatMap(m=>player?m.playerCursor?.anchors||m.xAnchors||[]:m.xAnchors||[]);
 // The first/last empty beats still travel along the written staff. Never
 // interpolate to a different system or invent a notehead during silence.
 if(first&&cols[0]?.beat!==first.beat)cols.unshift({beat:first.beat,x:first.x+2,edge:true});
 if(last&&cols.at(-1)?.beat!==last.end)cols.push({beat:last.end,x:last.x+last.sx-2,edge:true});
 const line=makePath(cols);cache.set(player,line);return line;
}
function smoothX(m,beat,neighbors,fallback){
 const cols=neighbors?.anchors||m.xAnchors;
 if(!cols)return fallback;
 const wholeSystem=!!neighbors?.systemMeasures?.length;
 let line=wholeSystem?systemPath(neighbors.systemMeasures,!!neighbors.player):paths.get(cols);
 if(!line){line=makePath([neighbors?.before,...cols,neighbors?.after]);paths.set(cols,line);}
 if(line.length<2||beat<line[0].beat||beat>line.at(-1).beat)return fallback;
 let l=0,r=line.length-1;
 while(l+1<r){const i=(l+r)>>1;if(line[i].beat<=beat)l=i;else r=i;}
 const a=line[l],b=line[r],w=b.beat-a.beat,t=(beat-a.beat)/w;
 // Preserve the established local interpolation outside continuous playback
 // (editor and paginated score views do not acquire a different motion law).
 const blend=q=>q==null?b.slope:b.slope*q<=0?0:2*b.slope*q/(b.slope+q);
 const m0=wholeSystem?a.tangent:blend(a.slope),m1=wholeSystem?b.tangent:blend(line[r+1]?.slope);
 const x=a.x+(b.x-a.x)*t*t*(3-2*t)+w*t*(1-t)*((1-t)*m0-t*m1);
 return wholeSystem?Math.max(Math.min(a.x,b.x),Math.min(Math.max(a.x,b.x),x)):x;
}
const pitches='CDEFGAB',steps=[0,2,4,5,7,9,11],mod=(v,n)=>((v%n)+n)%n;
function project(bytes,{toC=false,hideLyrics=false}={}){
 if(!toC&&!hideLyrics)return bytes;
 const dom=new DOMParser().parseFromString(new TextDecoder().decode(bytes),'application/xml');
 if(dom.querySelector('parsererror'))throw Error('No se pudo leer la notación.');
 if(hideLyrics)for(const e of dom.querySelectorAll('lyric'))e.remove();
 if(toC){
  const key=Number(dom.querySelector('key fifths')?.textContent||0);
  const oct=Math.round(key*7/12),shift=12*oct-7*key,degrees=7*oct-4*key;
  for(const e of dom.querySelectorAll('key fifths'))e.textContent=String(mod(Number(e.textContent)-key+6,12)-6);
  for(const e of dom.querySelectorAll('pitch, harmony root, harmony bass')){
   if(e.closest('note')?.querySelector('unpitched'))continue;
   const prefix=e.localName==='pitch'?'':e.localName+'-',step=e.querySelector(prefix+'step');
   if(!step)continue;
   const i=pitches.indexOf(step.textContent.trim()),j=mod(i+degrees,7);
   if(i<0)continue;
   let alter=e.querySelector(prefix+'alter');
   const delta=Math.floor((i+degrees)/7),adjust=steps[i]+Number(alter?.textContent||0)+shift-12*delta-steps[j];
   step.textContent=pitches[j];step.removeAttribute('text');
   if(adjust){if(!alter){alter=dom.createElement(prefix+'alter');step.after(alter);}alter.textContent=String(adjust);}else alter?.remove();
   const octave=e.querySelector('octave');if(octave)octave.textContent=String(Number(octave.textContent)+delta);
   e.closest('note')?.querySelector('accidental')?.remove();
  }
 }
 return new TextEncoder().encode(new XMLSerializer().serializeToString(dom));
}
root.PracticaMusic=Object.freeze({paintTempo,smoothX,project});
if(root.document)document.addEventListener('DOMContentLoaded',()=>{
 for(const id of ['tempoRead','liveTempo','flowBpm','playerSpeed','playerTempo']){
  const el=document.getElementById(id);if(!el)continue;
  const refresh=()=>paintTempo(el);new MutationObserver(refresh).observe(el,{childList:true});refresh();
 }
});
})(globalThis);
