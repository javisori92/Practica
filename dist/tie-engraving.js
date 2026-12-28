/* Native engraving-only tie collision avoidance. Never writes the score or
   changes playback. Try one bounded native rerender only after overlapping
   native tie ink has been measured and mapped to an unambiguous chord. */
(function(root){
'use strict';
const EPS=1e-5, kids=(n,k)=>Array.from(n?.children||[]).filter(x=>!k||x.localName===k),child=(n,k)=>kids(n,k)[0],text=(n,k,f='')=>child(n,k)?.textContent?.trim()||f,num=(n,k,f=0)=>Number(text(n,k,String(f))),stepNames='CDEFGAB';
function curve(path){
 if(path.hasAttribute('transform'))return null;
 const d=path.getAttribute('d')||'',pattern=/^\s*M\s*[-+.\deE,\s]+C\s*[-+.\deE,\s]+C\s*[-+.\deE,\s]+Z?\s*$/;
 if(!pattern.test(d))return null;
 const a=(d.match(/[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi)||[]).map(Number);
 if(a.length!==14||a.some(n=>!Number.isFinite(n))||Math.abs(a[0]-a[12])>.01||Math.abs(a[1]-a[13])>.01||a[6]-a[0]<10||!(a[0]<=a[2]&&a[2]<=a[4]&&a[4]<=a[6]&&a[0]<=a[10]&&a[10]<=a[8]&&a[8]<=a[6]))return null;
 // Both native cubic edges, parameterized from left to right. Endpoints
 // are shared; their tapered tips are excluded from collision sampling.
 const c1=a.slice(0,8),c2=[a[0],a[1],a[10],a[11],a[8],a[9],a[6],a[7]],ys=[a[1],a[3],a[5],a[7],a[9],a[11]];
 return {path,x0:a[0],x1:a[6],y0:a[1],y1:a[7],min:Math.min(...ys),max:Math.max(...ys),c1,c2};
}
function cubic(a,b,c,d,t){const u=1-t;return u*u*u*a+3*u*u*t*b+3*u*t*t*c+t*t*t*d;}
function yAt(c,x){let lo=0,hi=1;for(let i=0;i<19;i++){const t=(lo+hi)/2;if(cubic(c[0],c[2],c[4],c[6],t)<x)lo=t;else hi=t;}return cubic(c[1],c[3],c[5],c[7],(lo+hi)/2);}
function interval(c,x){const a=yAt(c.c1,x),b=yAt(c.c2,x);return a<b?[a,b]:[b,a];}
function collision(a,b){
 if(a.max<b.min+.15||b.max<a.min+.15)return 0;
 const left=Math.max(a.x0,b.x0),right=Math.min(a.x1,b.x1),w=right-left;if(w<10||w<.18*Math.min(a.x1-a.x0,b.x1-b.x0))return 0;
 // Native tie outlines are filled curves. A sustained positive vertical
 // intersection indicates actual ink overlap, not two bounding boxes close
 // to one another. Keep endpoint contact, slurs and other symbols out.
 const n=48;let total=0,run=0,maxRun=0;
 for(let i=1;i<n;i++){const x=left+w*i/n;if(x-a.x0<2||a.x1-x<2||x-b.x0<2||b.x1-x<2)continue;const [al,ah]=interval(a,x),[bl,bh]=interval(b,x),v=Math.min(ah,bh)-Math.max(al,bl);if(v>.2){total+=v;maxRun=Math.max(maxRun,++run);}else run=0;}
 return maxRun>=2?total*w/n:0;
}
function collisions(layout){
 const result=[];let checks=0;
 for(const [page,svg] of (layout?.pages||[]).entries()){
  const paths=[...svg.querySelectorAll('path.TieSegment')];if(paths.length>2400)return null;
  const curves=paths.map(curve).filter(Boolean).sort((a,b)=>a.x0-b.x0);
  for(let i=0;i<curves.length;i++)for(let j=i+1;j<curves.length&&curves[j].x0<curves[i].x1;j++){
   if(++checks>24000)return null;
   const a=curves[i],b=curves[j],area=collision(a,b);if(area>0)result.push({a,b,page,area});
  }
 }
 return result;
}
const near=(a,b)=>Math.abs(a-b)<EPS;
function plainTie(n,type){const ties=kids(n,'tie').filter(t=>t.getAttribute('type')===type),notations=kids(n,'notations').flatMap(nt=>kids(nt,'tied')).filter(t=>t.getAttribute('type')===type);if(ties.length!==1||notations.length!==1)return null;return notations[0];}
function automatic(t){return !!t&&Array.from(t.attributes).every(a=>a.name==='type'||a.name==='number'&&a.value==='1');}
function plan(xmlText,layout,overlaps){
 if(!overlaps?.length||!layout?.horizontal||layout.systems.length!==1||!layout.exactMeasures)return null;
 const doc=new root.DOMParser().parseFromString(xmlText,'application/xml'),r=doc.documentElement;if(r.localName!=='score-partwise'||doc.querySelector('parsererror'))return null;
 // The normal piano editor renders only the selected instrument. Do not
 // guess across multi-part/condensed staff mappings or across system breaks.
 const parts=kids(r,'part');if(parts.length!==1)return null;const p=parts[0],bars=kids(p,'measure');if(bars.length!==layout.measures.length)return null;
 const count=Math.max(1,...Array.from(p.querySelectorAll('attributes > staves')).map(x=>Number(x.textContent)||1));if(count!==1&&count!==2)return null;
 const lines=layout.systems[0].lines||[];if(lines.length!==count*5)return null;
 const pairs=[],pending=new Map();let divisions=1;
 for(const [mi,bar] of bars.entries()){
  const m=layout.measures[mi];let cursor=0,last=0;
  for(const n of kids(bar)){
   if(n.localName==='attributes'){const d=num(n,'divisions',divisions);if(!Number.isSafeInteger(d)||d<1)return null;divisions=d;continue;}
   if(['backup','forward'].includes(n.localName)){cursor+=(n.localName==='backup'?-1:1)*num(n,'duration')/divisions;continue;}
   if(n.localName!=='note'||child(n,'grace'))continue;
   const duration=num(n,'duration')/divisions,onset=child(n,'chord')?last:cursor;if(!child(n,'chord')){last=cursor;cursor+=duration;}
   const pitch=child(n,'pitch'),staff=num(n,'staff',1),voice=text(n,'voice','1');if(!pitch||!Number.isInteger(staff)||staff<1||staff>count||duration<=0)continue;
   const step=stepNames.indexOf(text(pitch,'step')),octave=num(pitch,'octave',NaN),alter=num(pitch,'alter',0);if(step<0||!Number.isInteger(octave)||!Number.isFinite(alter))continue;
   const key=JSON.stringify([staff,voice,step,octave,alter,child(n,'instrument')?.getAttribute('id')||'']),at=m.beat+onset,end=at+duration,start=plainTie(n,'start'),stop=plainTie(n,'stop');
   if(stop){const prev=pending.get(key);pending.delete(key);if(prev&&prev.mi+1===mi&&near(prev.end,at)&&near(at,m.beat))pairs.push({first:prev.mi,second:mi,onset:prev.at,finish:at,staff,rank:octave*7+step,start:prev.start,stop,automatic:automatic(prev.start)&&automatic(stop)});}
   else pending.delete(key);
   if(start)pending.set(key,{mi,at,end,start});
  }
 }
 const groups=new Map();for(const a of pairs){const key=[a.first,a.second,Math.round(a.onset*1e5),a.staff].join(':');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(a);}
 function owns(g,c){
  const n=g[0],a=layout.measures[n.first],b=layout.measures[n.second];if(a.page!==c.page||b.page!==c.page||a.system!==b.system)return false;
  const seg=lines.slice((n.staff-1)*5,n.staff*5),gap=(seg[4].y-seg[0].y)/4;if(!(gap>0))return false;
  const bounds=[seg[0].y-4*gap,seg[4].y+4*gap];
  if(count>1){if(n.staff===1)bounds[1]=Math.min(bounds[1],(seg[4].y+lines[5].y)/2);else bounds[0]=Math.max(bounds[0],(lines[4].y+seg[0].y)/2);}
  const anchor=(m,beat)=>m.xAnchors?.find(x=>near(x.beat,beat))?.x;
  const x0=anchor(a,n.onset),x1=anchor(b,n.finish);if(!Number.isFinite(x0)||!Number.isFinite(x1))return false;
  return [c.a,c.b].every(t=>t.x0<b.x&&t.x1>b.x&&Math.abs(t.x0-x0)<3*gap&&Math.abs(t.x1-x1)<3*gap&&[t.y0,t.y1].every(y=>y>bounds[0]&&y<bounds[1]));
 }
 // A real native collision must have exactly one candidate written chord;
 // ambiguous groups or any explicit authored tie hint remain untouched.
 const chosen=new Set();for(const c of overlaps){const candidates=[...groups.values()].filter(g=>g.length>1&&owns(g,c));if(candidates.length===1&&candidates[0].every(a=>a.automatic))chosen.add(candidates[0]);}
 let changed=0;
 for(const group of chosen){const sorted=group.slice().sort((a,b)=>a.rank-b.rank);if(new Set(sorted.map(a=>a.rank)).size!==sorted.length)continue;
  // Put the lower ties below and upper above, splitting next to the widest
  // pitch gap (with a balanced, deterministic preference on a tie).
  const middle=Math.ceil(sorted.length/2),split=Array.from({length:sorted.length-1},(_,i)=>i+1).sort((a,b)=>(sorted[b].rank-sorted[b-1].rank)-(sorted[a].rank-sorted[a-1].rank)||Math.abs(a-middle)-Math.abs(b-middle)||a-b)[0];
  for(let i=0;i<sorted.length;i++){const dir=i<split?'under':'over';sorted[i].start.setAttribute('orientation',dir);sorted[i].stop.setAttribute('orientation',dir);}changed++;
 }
 return changed?{xml:new root.XMLSerializer().serializeToString(doc),changed}:null;
}
async function repair(xmlText,layout,rerender){
 try{
  const before=collisions(layout);if(!before?.length)return layout;
  const candidate=plan(xmlText,layout,before);if(!candidate)return layout;
  const revised=await rerender(candidate.xml),after=collisions(revised);if(!after||after.length>=before.length||!revised.exactMeasures||revised.measures.length!==layout.measures.length)return layout;
  // One bounded attempt; keep the native rendering only if actual overlapping
  // ink decreased. All note positions and semantics still come from MuseScore.
  const total=list=>list.reduce((sum,c)=>sum+c.area,0);if(total(after)>=total(before))return layout;
  return revised;
 }catch{return layout;}
}
root.PracticaTieEngraving=Object.freeze({repair,collisions,plan});
})(globalThis);
