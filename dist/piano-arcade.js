/* Arcade: deterministic, score-derived melody. No account/server or mutable game settings. */
(function(root,factory){const v=factory(root);if(typeof module==='object'&&module.exports)module.exports=v;else root.PracticaArcade=v})(typeof globalThis==='object'?globalThis:this,function(root){
'use strict';
const RULES='AR1',MAX_POINTS=10000,LOOK=2.8,EPS=1e-5,MIN_WHITE=27;
const black=m=>[1,3,6,8,10].includes(m%12),clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),name=m=>['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'][m%12]+(Math.floor(m/12)-1);
const valid=n=>n&&Number.isInteger(n.midi)&&n.midi>=0&&n.midi<=127&&Number.isFinite(n.beat)&&n.beat>=0&&Number.isFinite(n.duration)&&n.duration>0;
const sorted=a=>(a||[]).filter(valid).slice().sort((x,y)=>x.beat-y.beat||y.midi-x.midi||y.duration-x.duration);
function melody(right,left=[]){
 const r=sorted(right),backing=sorted(left),targets=[],sustained=[];
 for(let i=0;i<r.length;){
  let j=i+1;while(j<r.length&&r[j].beat-r[i].beat<EPS)j++;
  const group=r.slice(i,j).sort((a,b)=>b.midi-a.midi||b.duration-a.duration),top=group[0],at=top.beat;
  for(let k=sustained.length-1;k>=0;k--)if(sustained[k].beat+sustained[k].duration<=at+EPS)sustained.splice(k,1);
  // A lower attack under an already sustaining higher voice is accompaniment.
  const highestHeld=sustained.reduce((m,n)=>Math.max(m,n.midi),-1);
  if(top.midi>=highestHeld){targets.push(top);backing.push(...group.slice(1));}
  else backing.push(...group);
  sustained.push(...group);i=j;
 }
 return {targets,backing:sorted(backing)};
}
function countIn(clock){
 const full=clock.leadMeterCount*clock.leadUnit,remaining=clock.leadDuration;
 const extra=remaining<full/2-EPS?clock.leadMeterCount:0;
 return {duration:remaining+extra*clock.leadUnit,count:clock.leadCount+extra,unit:clock.leadUnit,meterCount:clock.leadMeterCount};
}
function register(targets){
 let lo=Math.min(...targets.map(n=>n.midi)),hi=Math.max(...targets.map(n=>n.midi));
 while(black(lo)&&lo>0)lo--;while(black(hi)&&hi<127)hi++;
 // Include neighbours for single-pitch pieces, not an arbitrary octave.
 while(Array.from({length:hi-lo+1},(_,i)=>lo+i).filter(m=>!black(m)).length<3){if(lo>0){lo--;while(black(lo)&&lo>0)lo--}if(hi<127){hi++;while(black(hi)&&hi<127)hi++}}
 const midis=Array.from({length:hi-lo+1},(_,i)=>lo+i),whites=midis.filter(m=>!black(m)).length;
 let wi=0;
 const keys=midis.map(m=>{const dark=black(m),w=(dark?.62:1)/whites,x=dark?wi/whites-w/2:wi++/whites;return {m,dark,x,w,c:x+w/2}});
 return {lo,hi,whites,keys};
}
function codeFor(p,targets,backing,lead,clock){
 // Hash the playable edition, not the device's import ID. Rules version keeps future ranks separate.
 const row=n=>[n.midi,Math.round(clock.secAt(n.beat)*100000),Math.round(clock.secAt(n.beat+n.duration)*100000),!!n.expr?.staccato,!!n.expr?.tied];
 const s=JSON.stringify([RULES,p.title||'',p.composer||p.author||'',lead.duration.toFixed(5),targets.map(row),backing.map(row)]);
 let a=2166136261,b=2246822519;for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619)>>>0;b=Math.imul(b^s.charCodeAt(i),3266489917)>>>0}
 return RULES+'-'+a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0');
}
function challenge(piece,right,left,clock){
 const parts=melody(right,left);
 if(!parts.targets.length)throw Error('Esta partitura no contiene una melodía utilizable en Arcade.');
 if(parts.targets.length>30000||parts.backing.length>90000)throw Error('La partitura es demasiado extensa para Arcade.');
 const lead=countIn(clock),notes=parts.targets.map((n,i)=>{const at=clock.secAt(n.beat),end=clock.secAt(n.beat+n.duration),length=end-at;
  const long=n.duration>=2-EPS||i===parts.targets.length-1,minimum=long?Math.max(length*.94,length-.05):length*.5;
  return {i,midi:n.midi,at,end,length,minimum,staccato:!!(n.expr?.staccato&&!n.expr?.tied),window:clamp(length*.33,.085,.18)};});
 const last=[parts.targets,parts.backing].reduce((end,rows)=>rows.reduce((e,n)=>Math.max(e,n.beat+n.duration),end),0);
 const written=piece.notation?.measureStarts?.at(-1);const endBeat=Math.max(last,Number.isFinite(written)?written:0),duration=clock.secAt(endBeat);
 if(!Number.isFinite(duration)||duration<=0)throw Error('No se puede calcular la duración de esta partitura.');
 return {code:codeFor(piece,parts.targets,parts.backing,lead,clock),title:piece.title||'Partitura',notes,backing:parts.backing,lead,register:register(parts.targets),duration,endBeat,bpm:clock.bpm,clock};
}
function judge(chart){
 const states=chart.notes.map(n=>({...n,status:'waiting',attack:null,quality:0})),by=new Map(),held=new Map();
 for(const n of states){if(!by.has(n.midi))by.set(n.midi,[]);by.get(n.midi).push(n);}
 let extra=0,total=0,correct=0,streak=0,best=0,missed=0,settled=0,front=0;
 function finalize(n,good){if(n.status==='good'||n.status==='miss')return;n.status=good?'good':'miss';if(good){correct++;total+=n.quality;}else missed++;while(settled<states.length&&['good','miss'].includes(states[settled].status)){if(states[settled++].status==='good'){streak++;best=Math.max(best,streak)}else streak=0;}}
 function tick(t){
  for(const n of held.values())if(n.status==='held'&&(n.staccato||t-n.attack+1e-8>=n.minimum+.045))finalize(n,true);
  while(front<states.length){const n=states[front];if(t<=n.at+n.window+.07+EPS)break;if(n.status==='waiting')finalize(n,false);front++}
 }
 function on(m,t,tag){
  if(held.has(tag))return null;
  tick(t);
  const a=by.get(m)||[];let lo=0,hi=a.length;while(lo<hi){const x=(lo+hi)>>1;if(a[x].at<t-.18-EPS)lo=x+1;else hi=x;}
  let n=null,err=Infinity;
  for(let j=lo;j<a.length&&a[j].at<=t+.18+EPS;j++){const v=a[j],d=Math.abs(v.at-t);if(v.status==='waiting'&&d<=v.window+EPS&&d<err){n=v;err=d}}
  if(!n){if(t>=0&&t<=chart.duration+.18){extra++;streak=0;}return null}
  n.attack=t;n.quality=1-.4*clamp((err-.045)/Math.max(.001,n.window-.045),0,1);n.status='held';held.set(tag,n);
  if(n.staccato)finalize(n,true);return n;
 }
 function off(tag,t){const n=held.get(tag);if(!n)return;held.delete(tag);if(n.status==='held')finalize(n,t-n.attack+1e-8>=n.minimum||n.staccato);}
 function metrics(){return {points:Math.round(MAX_POINTS*clamp((total-extra*.50)/Math.max(1,states.length),0,1)),correct,missed,extra,streak,best,count:states.length};}
 function finish(t){for(const tag of [...held.keys()])off(tag,t);for(const n of states)if(n.status==='waiting'||n.status==='held')finalize(n,false);return metrics();}
 return {states,on,off,tick,metrics,finish};
}
/* All effects are presentation only: time, scoring and hit regions are untouched.
   Use bounded particles and short local glows rather than large strobing flashes. */
const FX_LIMIT=220,FX_RINGS=18;
function arcadeEffects(random=Math.random){
 const particles=[],rings=[],awards=new Set();let last=null,emission=0,streak=0,comboUntil=-Infinity,combo=0;
 function burst(x,kind,count,force=1){
  const palette=kind==='miss'?['#ff717e','#ffad8c']:kind==='combo'?['#ffd674','#ffffff','#ffad49']:['#a8fff1','#fff','#6df9de','#72c8ff','#b99cff','#ff9bfb'];
  for(let i=0;i<count&&particles.length<FX_LIMIT;i++){
   const life=(.30+random()*.60)*Math.sqrt(force),speed=(170+random()*390)*force;
   particles.push({x:x+(random()-.5)*.032,y:-2-random()*9,vx:(random()-.5)*speed*1.9,vy:-(.55+random()*.65)*speed,life,max:life,size:1.3+random()*2.8,color:palette[Math.floor(random()*palette.length)]});
  }
 }
 function ring(x,kind,strength=1){if(rings.length>=FX_RINGS)rings.shift();rings.push({x,kind,age:0,life:kind==='combo'?.7:.45,strength})}
 function attack(x,correct){burst(x,correct?'hit':'miss',correct?24:7,correct?1.15:.6);ring(x,correct?'hit':'miss',correct?1:.6)}
 function award(i,x){if(awards.has(i))return false;awards.add(i);burst(x,'hit',35,1.4);ring(x,'hit',1.45);return true;}
 function seed(states){for(const n of states||[])if(n.status==='good')awards.add(n.i);}
 function step(t,contacts=[],comboCount=0,width=400){
  const dt=last===null?0:Math.min(.045,Math.max(0,t-last));last=t;
  for(let i=particles.length-1;i>=0;i--){const a=particles[i];a.life-=dt;if(a.life<=0){particles.splice(i,1);continue}a.x+=a.vx*dt/Math.max(1,width);a.y+=a.vy*dt;a.vy+=380*dt;a.vx*=Math.pow(.82,dt)}
  for(let i=rings.length-1;i>=0;i--){rings[i].age+=dt;if(rings[i].age>=rings[i].life)rings.splice(i,1);}
  // Emit continuously where an actually held, matched bar meets the rail.
  // The fixed cap and clamped frame delta prevent bursts after a slow frame.
  if(contacts.length){emission+=dt*115;const n=Math.min(10,Math.floor(emission));emission-=n;for(let i=0;i<n;i++){const c=contacts[i%contacts.length];burst(c.x+(random()-.5)*c.width*.7,'hit',1,.75)}}else emission=0;
  if(comboCount!==streak&&comboCount>=5&&comboCount%5===0){combo=comboCount;comboUntil=t+.86;for(const x of [.18,.5,.82]){burst(x,'combo',17,1.3);ring(x,'combo',1.8)}}
  streak=comboCount;
  return {particles,rings,combo:t<comboUntil?combo:0};
 }
 function reset(){particles.length=rings.length=0;awards.clear();last=null;emission=0;streak=combo=0;comboUntil=-Infinity;}
 return {attack,award,seed,step,reset,particles,rings};
}
function roundedBar(ctx,x,y,w,h,r){r=Math.min(r,w/2,h/2);ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();}
function neonBar(ctx,x,y,w,h,status,near){
 const colors=status==='miss'?['#a4356a','#ff9f91','#ff627c']:status==='good'?['#1b9f82','#d6fff4','#4cf7be']:status==='held'?['#1e99b0','#e6fff7','#6cfaff']:['#2264bc','#c0f7ff','#45baff'];
 const g=ctx.createLinearGradient(x,y,x+w,y);g.addColorStop(0,colors[0]);g.addColorStop(.16,colors[2]);g.addColorStop(.48,colors[1]);g.addColorStop(.68,colors[2]);g.addColorStop(1,colors[0]);
 ctx.save();roundedBar(ctx,x,y,w,h,Math.min(8,w*.17));
 if(near){ctx.lineJoin='round';ctx.lineWidth=status==='held'||status==='good'?12:6;ctx.strokeStyle=colors[2]+'26';ctx.stroke();ctx.lineWidth=4;ctx.strokeStyle=colors[2]+'69';ctx.stroke();}
 ctx.fillStyle=g;ctx.fill();ctx.lineWidth=1.2;ctx.strokeStyle=colors[1];ctx.stroke();
 // Bevel and narrow vertical highlight keep the bar visibly glass-like.
 if(h>5&&w>7){ctx.fillStyle='#ffffff4d';roundedBar(ctx,x+Math.min(4,w*.13),y+3,Math.max(1,w*.12),Math.max(1,h-6),3);ctx.fill();}
 ctx.restore();
}
function glowSprites(){
 const out={};
 for(const [kind,color] of [['hit','79,249,230'],['miss','255,100,132'],['combo','255,203,89']]){
  const c=document.createElement('canvas');c.width=c.height=96;const gctx=c.getContext('2d');if(!gctx)continue;
  const g=gctx.createRadialGradient(48,48,0,48,48,48);g.addColorStop(0,'rgba(250,255,255,.94)');g.addColorStop(.12,'rgba('+color+',.82)');g.addColorStop(.42,'rgba('+color+',.32)');g.addColorStop(1,'rgba('+color+',0)');gctx.fillStyle=g;gctx.fillRect(0,0,96,96);out[kind]=c;
 }
 return out;
}
function drawArcadeGlow(ctx,w,h,hit,contacts,fx,sprites){
 ctx.save();
 // Use small pre-rendered glow sprites: no expensive full-canvas blur or
 // additive compositing on the mobile WebKit rendering path.
 const rail=ctx.createLinearGradient(0,hit-16,0,hit+2);rail.addColorStop(0,'rgba(25,132,205,0)');rail.addColorStop(.75,'rgba(68,177,255,.18)');rail.addColorStop(1,'rgba(154,236,255,.72)');ctx.fillStyle=rail;ctx.fillRect(0,hit-16,w,18);
 for(const c of contacts){const x=c.x*w,r=Math.max(26,c.width*w*.75),y=hit-2;
  if(sprites.hit){ctx.globalAlpha=.88;ctx.drawImage(sprites.hit,x-r,y-r,r*2,r*2);ctx.globalAlpha=1;}
  ctx.strokeStyle='#e7ffff';ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(x-c.width*w*.42,hit-1);ctx.lineTo(x+c.width*w*.42,hit-1);ctx.stroke();
 }
 for(const r of fx.rings){const p=r.age/r.life,alpha=(1-p)**1.5,x=r.x*w,y=hit-1,rad=(8+p*72)*r.strength;
  ctx.globalAlpha=alpha*.85;ctx.strokeStyle=r.kind==='combo'?'#ffcf70':r.kind==='miss'?'#ff7084':'#81ffe5';ctx.lineWidth=2.5*(1-p)+.5;ctx.beginPath();ctx.ellipse(x,y,rad,Math.max(1,rad*.48),0,Math.PI,Math.PI*2);ctx.stroke();
  if(p<.44&&sprites[r.kind]){const size=rad*.78;ctx.globalAlpha=alpha*.72;ctx.drawImage(sprites[r.kind],x-size,y-size,size*2,size*2);}
 }
 // Batch the bright streaks by palette + opacity bands, reducing canvas
 // draw calls even in a dense passage. Their white tips remain distinct.
 const bands=new Map();
 for(const p of fx.particles){const alpha=Math.max(0,p.life/p.max),x=p.x*w,y=hit-4+p.y;if(y>h||x<-20||x>w+20)continue;const bin=Math.max(1,Math.ceil(alpha*4)),key=p.color+'|'+bin;if(!bands.has(key))bands.set(key,{color:p.color,alpha:bin/4,rows:[]});bands.get(key).rows.push({p,x,y});}
 for(const b of bands.values()){ctx.globalAlpha=b.alpha;ctx.strokeStyle=b.color;ctx.lineWidth=2;ctx.beginPath();for(const {p,x,y} of b.rows){ctx.moveTo(x,y);ctx.lineTo(x-p.vx*.028,y-p.vy*.028);}ctx.stroke();ctx.fillStyle='#f9ffff';ctx.beginPath();for(const {p,x,y} of b.rows)ctx.rect(x-p.size*.55,y-p.size*.55,p.size*1.1,p.size*1.1);ctx.fill();}
 ctx.restore();
 ctx.fillStyle='#f2feff';ctx.fillRect(0,hit,w,2);
}

function mount({profile,profiles,readRecords,writeRecord,getAudio,prepare,sound,release,stopSound,plan,outputTime,notify,onClose,readEffects,writeEffects}){
 if(!profile)return null;
 const d=document.createElement('dialog');d.id='arcadeDialog';d.setAttribute('aria-labelledby','arcadeTitle');
 d.innerHTML=`<header class="arcade-head"><div class="arcade-heading"><small>PIANO · MODO ARCADE</small><h2 id="arcadeTitle"></h2></div><div class="arcade-head-actions"><button id="arcadeEffects" class="button secondary arcade-fx-toggle" type="button" aria-pressed="false" aria-label="Efectos intensos" title="Activar o desactivar efectos intensos">✦ FX</button><button id="arcadeExit" class="button secondary" type="button" aria-label="Salir de Arcade">Salir</button></div></header>
 <section id="arcadeLobby" class="arcade-lobby"><div class="arcade-intro"><span class="arcade-tag">RETO DE PRECISIÓN</span><h3 id="arcadeIntroTitle"></h3><p id="arcadeDetails"></p><p>Solo toca la melodía superior. El acompañamiento suena a tempo original, aunque falles una nota. En blancas, redondas y la última nota, mantén casi todo su valor. En staccato, basta tocar a tiempo.</p><div class="arcade-rules"><span>10.000 puntos</span><span>Cortas ≥ 50 %</span><span>Sin ayudas</span></div><p class="arcade-warning" id="arcadeWarning" hidden></p><button id="arcadeStart" type="button" class="button primary">▶ Jugar</button><small id="arcadeCode"></small></div><section class="arcade-ranks"><h3>Récords de esta partitura</h3><p class="arcade-local">Clasificación de los usuarios de este dispositivo.</p><ol id="arcadeRanks"></ol></section></section>
 <section id="arcadeGame" class="arcade-game" hidden><div class="arcade-hud"><div><small>PUNTOS</small><strong id="arcadePoints">0</strong><small> / 10.000</small></div><div><small>RACHA</small><strong id="arcadeStreak">0</strong></div><span id="arcadeFeedback" aria-live="polite"></span></div><progress id="arcadeProgress" max="1" value="0" aria-label="Progreso de la partitura"></progress><div class="arcade-stage"><canvas id="arcadeCanvas" aria-label="Cascada de la melodía"></canvas><div id="arcadeCount" class="arcade-count" hidden></div><div id="arcadeCombo" class="arcade-combo" aria-hidden="true" hidden></div></div><div id="arcadeKeyboard" aria-label="Piano táctil Arcade"></div></section>
 <section id="arcadeResult" class="arcade-lobby" hidden><div class="arcade-intro"><span class="arcade-tag" id="arcadeResultLabel"></span><h3 id="arcadeFinalPoints"></h3><p id="arcadeSummary"></p><div class="arcade-result-actions"><button class="button primary" id="arcadeRetry" type="button">Volver a jugar</button><button class="button secondary" id="arcadeShare" type="button">Compartir resultado</button><button class="button plain" id="arcadeBack" type="button">Elegir otra partitura</button></div><small id="arcadeResultCode"></small></div><section class="arcade-ranks"><h3>Récords de esta partitura</h3><ol id="arcadeResultRanks"></ol></section></section>`;
 document.body.append(d);
 const $=id=>d.querySelector('#'+id),canvas=$('arcadeCanvas'),keyboard=$('arcadeKeyboard'),ctx=canvas.getContext('2d');
 let chart=null,mode='idle',audio=null,game=null,start=0,queue=[],q=0,clicks=[],ci=0,timer=0,frame=0,epoch=0,renderKeys=new Map(),presses=new Map(),nodes=[],lastHit='',result=null;
 const fmt=n=>n.toLocaleString('es-ES'),heldId=id=>'arcade:'+id;
 const fx=arcadeEffects(),sprites=glowSprites();let intense=false,lastDraw=-Infinity;
 function syncFx(value){intense=value===true;d.dataset.effects=intense?'intense':'classic';$('arcadeEffects').setAttribute('aria-pressed',String(intense));fx.reset();lastDraw=-Infinity;if(game)fx.seed(game.states);$('arcadeCombo').hidden=true;}
 function preferredFx(){const v=readEffects?.();return typeof v==='boolean'?v:!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;}
 $('arcadeEffects').onclick=()=>{const v=!intense;try{writeEffects?.(v)}catch{notify('No se pudo guardar la preferencia visual.')}syncFx(v);};
 const current=e=>outputTime(audio,e)-start;
 function show(which){mode=which;d.dataset.mode=which;$('arcadeLobby').hidden=which!=='lobby';$('arcadeGame').hidden=which!=='playing';$('arcadeResult').hidden=which!=='result';}
 function ranks(){const entries=[];for(const p of profiles()){try{const r=readRecords(p.id).find(x=>x.code===chart.code);if(r)entries.push({...r,name:p.name,id:p.id})}catch{}}
  return entries.sort((a,b)=>b.points-a.points||b.best-a.best||a.when-b.when).slice(0,20);}
 function printRanks(id){const ol=$(id);ol.replaceChildren();const rows=ranks();if(!rows.length){const li=document.createElement('li');li.textContent='Todavía no hay marcas. ¡Sé el primero!';ol.append(li);return}
  for(const [i,row] of rows.entries()){const li=document.createElement('li'),rank=document.createElement('span'),who=document.createElement('span'),pts=document.createElement('strong');rank.textContent=String(i+1);who.textContent=row.name+(row.id===profile.id?' · tú':'');pts.textContent=fmt(row.points)+' pts';li.append(rank,who,pts);ol.append(li);}
 }
 function checkWidth(){if(!chart)return false;const width=d.clientWidth||innerWidth,style=getComputedStyle($('arcadeGame')),room=width-(parseFloat(style.paddingLeft)||0)-(parseFloat(style.paddingRight)||0)-2,ok=room/chart.register.whites>=MIN_WHITE;const warning=$('arcadeWarning');warning.hidden=ok;warning.textContent=ok?'':'El registro de esta melodía necesita '+chart.register.whites+' teclas blancas. Gira el móvil o usa una pantalla mayor para jugar con precisión.';$('arcadeStart').disabled=!ok;return ok;}
 function paintKeys(){const held=new Set([...presses.values()].map(x=>x.m));for(const [m,k] of renderKeys)k.classList.toggle('is-held',held.has(m));}
 function sizeKeys(){const width=keyboard.clientWidth||d.clientWidth,white=width/chart.register.whites;keyboard.style.setProperty('--arcade-height',Math.max(68,Math.min(white*4.3,d.clientHeight*.31,200))+'px');}
 function buildKeys(){keyboard.replaceChildren();renderKeys=new Map();for(const k of chart.register.keys){const b=document.createElement('button');b.type='button';b.className='arcade-key '+(k.dark?'black':'white');b.dataset.midi=k.m;b.style.left=(k.x*100)+'%';b.style.width=(k.w*100)+'%';b.setAttribute('aria-label',name(k.m));keyboard.append(b);renderKeys.set(k.m,b);}
  sizeKeys();paintKeys();
 }
 function draw(t){if(!chart||!ctx||mode!=='playing')return;const interval=intense&&(root.devicePixelRatio>1||root.innerWidth<1100)?1/30:0;if(t-lastDraw<interval-.002)return;lastDraw=t;const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;const dpr=intense?1:Math.min(2,root.devicePixelRatio||1);if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  // The static background is a CSS gradient, so it is composited without
  // a full-size canvas readback/copy. A CSS-pixel effects layer keeps the
  // render cost independent of the phone's Retina pixel density.
  if(!intense){ctx.fillStyle='#101c2c';ctx.fillRect(0,0,w,h)}
  ctx.fillStyle=intense?'#30466b80':'#203247';for(const k of chart.register.keys)if(!k.dark)ctx.fillRect(k.x*w,0,1,h);
  const px=h/LOOK,hit=h-2,contacts=[],held=intense?new Set([...presses.values()].map(x=>x.m)):null;
  for(const n of game.states){if(n.end<t-.22)continue;if(n.at>t+LOOK+.1)break;const k=chart.register.keys.find(k=>k.m===n.midi);if(!k)continue;const y=hit-(n.end-t)*px,bottom=hit-(n.at-t)*px,top=Math.max(-8,y),height=Math.max(2,Math.min(hit+4,bottom)-top);if(height<=2&&bottom<0)continue;
   if(intense){
    const gap=Math.min(3,k.w*w*.08),x=k.x*w+gap,bw=Math.max(3,k.w*w-gap*2);
    neonBar(ctx,x,top,bw,height,n.status,Math.abs(n.at-t)<.40||n.status==='held'||n.status==='good');
    if(n.status==='good')fx.award(n.i,k.c);
    if(held.has(n.midi)&&['held','good'].includes(n.status)&&t>=n.at-.018&&t<=n.end+.018)contacts.push({x:k.c,width:k.w});
   }else{const x=k.x*w+1,bw=Math.max(3,k.w*w-2);const base=n.status==='good'?'#43d7a1':n.status==='miss'?'#e26d70':n.status==='held'?'#a7f5de':'#4cadd9';const g=ctx.createLinearGradient(x,0,x+bw,0);g.addColorStop(0,base);g.addColorStop(.52,n.status==='waiting'?'#96ddf7':base);g.addColorStop(1,base);ctx.fillStyle=g;ctx.fillRect(x,top,bw,height);ctx.fillStyle='#ffffff60';ctx.fillRect(x+1,top+1,Math.max(1,bw-2),2);}
  }
  if(intense){const state=fx.step(t,contacts,game.metrics().streak,w);drawArcadeGlow(ctx,w,h,hit,contacts,state,sprites);const combo=$('arcadeCombo');if(combo.hidden!==!state.combo)combo.hidden=!state.combo;if(state.combo&&combo.textContent!=='✦ RACHA '+state.combo+' ✦')combo.textContent='✦ RACHA '+state.combo+' ✦';}
  else{ctx.fillStyle='#e6f4ff';ctx.fillRect(0,hit,w,2);}
 }
 function feedback(t){const m=game.metrics(),points=fmt(m.points),streak=String(m.streak),progress=clamp(t/chart.duration,0,1);if($('arcadePoints').textContent!==points)$('arcadePoints').textContent=points;if($('arcadeStreak').textContent!==streak)$('arcadeStreak').textContent=streak;if(Math.abs($('arcadeProgress').value-progress)>.003||progress===1)$('arcadeProgress').value=progress;const label=m.correct+' aciertos · '+m.missed+' fallos'+(m.extra?' · '+m.extra+' extras':'');if(label!==lastHit){lastHit=label;$('arcadeFeedback').textContent=label}}
 function rememberNode(node,until){if(node)nodes.push({node,until});}
 function schedule(){if(mode!=='playing')return;const t=audio.currentTime,look=t+.45;nodes=nodes.filter(n=>n.until+1>t);
  while(ci<clicks.length&&clicks[ci].at<look){const c=clicks[ci++];if(c.at>=t-.045)rememberNode(sound(c.strong?1:0,c.at,.025,'click',null,null),c.at+.1)}
  while(q<queue.length&&start+queue[q].on<look){const e=queue[q++],at=start+e.on,end=start+e.end;if(end>t+.005)rememberNode(sound(e.note.midi,Math.max(t,at),Math.max(.01,end-Math.max(t,at)),'guide',null,e),end)}
 }
 function releaseAll(){for(const id of presses.keys())release(heldId(id));presses.clear();paintKeys()}
 function cleanup(){epoch++;clearInterval(timer);cancelAnimationFrame(frame);fx.reset();$('arcadeCombo').hidden=true;releaseAll();stopSound(nodes.map(n=>n.node));nodes=[];queue=[];}
 function stop(){cleanup();game=null;}
 function finish(){if(mode!=='playing')return;result=game.finish(chart.duration+.22);cleanup();let saved=false;
  try{const old=readRecords(profile.id).find(x=>x.code===chart.code);if(!old||result.points>old.points||result.points===old.points&&result.best>old.best){writeRecord({code:chart.code,title:chart.title.slice(0,140),points:result.points,best:result.best,when:Date.now()});saved=true}}catch{notify('No se pudo guardar la marca en este dispositivo.');}
  show('result');$('arcadeResultLabel').textContent=saved?'¡NUEVO RÉCORD!':result.points>=9500?'¡EXCELENTE!':'PARTIDA COMPLETADA';$('arcadeFinalPoints').textContent=fmt(result.points)+' / 10.000';$('arcadeSummary').textContent=result.correct+' / '+result.count+' notas correctas · '+result.missed+' fallos · '+result.extra+' pulsaciones extra · Racha '+result.best;$('arcadeResultCode').textContent='Reto '+chart.code;printRanks('arcadeResultRanks');
 }
 function loop(){if(mode!=='playing')return;const t=current();game.tick(t);draw(t);feedback(t);const countdown=$('arcadeCount'),hide=t>=0,label=t<-chart.lead.duration?'Preparados':t<0?String(Math.min(chart.lead.count,Math.max(1,Math.ceil(-t/chart.lead.unit-1e-7)))):'';if(countdown.hidden!==hide)countdown.hidden=hide;if(countdown.textContent!==label)countdown.textContent=label;
  if(t>=chart.duration+.30){finish();return}frame=requestAnimationFrame(loop);
 }
 async function startGame(){if(mode!=='lobby'&&mode!=='result')return;if(!checkWidth()){show('lobby');return}const request=++epoch;$('arcadeStart').disabled=$('arcadeRetry').disabled=true;
  try{audio=getAudio();if(!audio)throw Error('Audio no disponible.');await audio.resume();await prepare(audio);if(request!==epoch||!d.open||document.hidden)return;
   game=judge(chart);fx.reset();lastDraw=-Infinity;$('arcadeCombo').hidden=true;result=null;lastHit='';queue=plan(chart.backing,chart.clock.secAt,chart.endBeat).slice().sort((a,b)=>a.on-b.on);q=ci=0;start=audio.currentTime+.35+chart.lead.duration;clicks=Array.from({length:chart.lead.count},(_,i)=>({at:start-chart.lead.duration+i*chart.lead.unit,strong:i%chart.lead.meterCount===0}));
   // Queue the entire count-in before any layout or canvas work can delay JS.
   for(const c of clicks)rememberNode(sound(c.strong?1:0,c.at,.025,'click',null,null),c.at+.1);ci=clicks.length;
   show('playing');schedule();timer=setInterval(schedule,25);buildKeys();loop();
  }catch(e){if(request===epoch)notify(e?.message||'No se pudo iniciar Arcade.');}finally{if(request===epoch){$('arcadeStart').disabled=false;$('arcadeRetry').disabled=false;}}
 }
 function keyAt(e){return document.elementFromPoint(e.clientX,e.clientY)?.closest('#arcadeKeyboard button[data-midi]')?.dataset.midi;}
 function down(id,m,e){if(mode!=='playing'||presses.has(id))return;presses.set(id,{m});const matched=game.on(m,current(e),id);sound(m,audio.currentTime,.25,'key',heldId(id),null);if(intense){const k=chart.register.keys.find(k=>k.m===m);if(k)fx.attack(k.c,!!matched)}paintKeys();}
 function up(id,e){if(!presses.has(id))return;game?.off(id,current(e));release(heldId(id));presses.delete(id);paintKeys();}
 keyboard.addEventListener('pointerdown',e=>{if(mode!=='playing'||e.button!==0)return;const m=keyAt(e);if(m==null)return;e.preventDefault();try{keyboard.setPointerCapture(e.pointerId)}catch{}down('p'+e.pointerId,+m,e);});
 keyboard.addEventListener('pointermove',e=>{const id='p'+e.pointerId,p=presses.get(id);if(!p)return;const m=keyAt(e);if(m==null){up(id,e);return}if(+m!==p.m){up(id,e);down(id,+m,e)}});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])keyboard.addEventListener(type,e=>up('p'+e.pointerId,e));
 for(const type of ['contextmenu','selectstart','gesturestart','gesturechange','gestureend','touchstart','touchmove'])keyboard.addEventListener(type,e=>{if(mode==='playing'&&e.cancelable)e.preventDefault()},{passive:false});
 d.addEventListener('keydown',e=>{if(mode==='playing'&&e.target.matches('.arcade-key')&&(e.key===' '||e.key==='Enter')){e.preventDefault();if(!e.repeat)down('k'+e.target.dataset.midi,+e.target.dataset.midi,e)}});
 d.addEventListener('keyup',e=>{if(e.target.matches('.arcade-key')&&(e.key===' '||e.key==='Enter')){e.preventDefault();up('k'+e.target.dataset.midi,e)}});
 $('arcadeExit').onclick=()=>$('arcadeBack').click();$('arcadeBack').onclick=()=>{stop();d.close()};$('arcadeStart').onclick=$('arcadeRetry').onclick=startGame;
 $('arcadeShare').onclick=async()=>{if(!result)return;const text=chart.title+' · Arcade '+fmt(result.points)+'/10.000 puntos · Racha '+result.best+' · Reto '+chart.code;try{if(navigator.share){await navigator.share({text});return}await navigator.clipboard.writeText(text);$('arcadeResultCode').textContent='Resultado copiado · '+chart.code}catch(e){if(e?.name!=='AbortError')$('arcadeResultCode').textContent=text}};
 d.addEventListener('cancel',e=>{e.preventDefault();stop();d.close()});d.addEventListener('close',()=>{if(!d.open){stop();mode='idle';onClose?.()}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&d.open&&mode==='playing'){stop();show('lobby');checkWidth();notify('Partida interrumpida. No se guarda una marca parcial.')}});
 root.addEventListener('resize',()=>{if(!d.open)return;if(mode==='playing'){if(!checkWidth()){stop();show('lobby')}else sizeKeys()}else checkWidth()});
 function open(c){stop();chart=c;mode='idle';syncFx(preferredFx());$('arcadeTitle').textContent='Arcade';$('arcadeIntroTitle').textContent=c.title;$('arcadeDetails').textContent=Math.round(c.bpm)+' ppm de inicio · '+c.notes.length+' notas · '+name(c.register.lo)+'–'+name(c.register.hi);$('arcadeCode').textContent='Reto '+c.code+' · Reglas fijas';$('arcadeStart').disabled=$('arcadeRetry').disabled=false;show('lobby');printRanks('arcadeRanks');d.showModal();requestAnimationFrame(checkWidth);}
 return {open,active:()=>d.open};
}
return {RULES,MAX_POINTS,MIN_WHITE,melody,countIn,register,challenge,judge,arcadeEffects,FX_LIMIT,FX_RINGS,mount};
});
