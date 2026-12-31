/* Adaptive performance controls: one source of truth per action, with direct
   shortcuts whenever the actual toolbar has room and the original dialogs
   retained as the fallback. No audio, score or input state is owned here. */
(function(root){
 'use strict';
 function fitGroups(space,groups,gap=4){
  let used=0,count=0;const kept=[];
  for(const group of groups){const width=group.reduce((sum,w)=>sum+w,0)+gap*(group.length-1+(count?1:0));if(used+width>space+.01){kept.push(false);continue;}used+=width;count+=group.length;kept.push(true);}
  return kept;
 }
 if(typeof module==='object'&&module.exports){module.exports={fitGroups};return;}
 function setup(){
 const byId=id=>document.getElementById(id);
 const strip=document.createElement('div');strip.className='adaptive-shortcuts';strip.hidden=true;strip.setAttribute('role','group');strip.setAttribute('aria-label','Ajustes rápidos');
 const map=new Map();let frame=0;let layoutHost=null,lastOrder='';
 const sourceVisible=id=>{const el=byId(id);return !!el&&!el.hidden;};
 const isStaff=()=>document.body.dataset.pianoView!=='roll';
 const isPiano=()=>document.body.dataset.instrument==='piano';
 const isPlayer=()=>document.body.dataset.flow==='player';
 const context=()=>document.body.dataset.page==='practice'&&document.body.classList.contains('focus-mode');
 // Keep user-facing text independent of the source's compact glyphs, but
 // preserve its action, enabled state, value and accessible toggle state.
 const controls=[
  {id:'noteNamesToggle',text:'Do',label:'Nombres de notas',show:()=>isPiano()&&sourceVisible('noteNamesToggle')},
  {id:'fingeringsToggle',text:'1–5',label:'Digitaciones',show:()=>isStaff()&&sourceVisible('fingeringsToggle')},
  {id:'keyboardGuideToggle',text:'Teclado',label:'Teclado guía',show:()=>!isPlayer()&&isPiano()&&sourceVisible('keyboardGuideToggle')},
  {id:'rangeKeyNames',text:'Teclas',label:'Nombres en teclado',show:()=>isPiano()&&document.body.dataset.pianoKeyboard==='true'},
  {id:'engravedMotion',label:'Seguimiento de partitura',select:true,show:isStaff},
  {id:'pianoRangeOpen',text:'↔',label:'Ajustar vista de piano',show:()=>isPiano()&&sourceVisible('pianoRangeOpen'),before:()=>{const dlg=byId('studioOptionsDialog');if(dlg?.open)dlg.close();}},
  {id:'scoreZoomReset',text:'Tamaño',label:'Restablecer tamaño de partitura',show:()=>isStaff()&&Number(byId('scoreZoomRange')?.value)>0},
  {id:'playerSlower',text:'−',group:'tempo',label:'Reducir tempo',show:isPlayer},
  {id:'playerTempoReset',text:'Original',group:'tempo',label:'Restablecer tempo original',show:isPlayer},
  {id:'playerFaster',text:'+',group:'tempo',label:'Aumentar tempo',show:isPlayer},
  {id:'playerLoop',text:'A–B',label:'Repetir fragmento A–B',show:isPlayer},
  {id:'playerLoopA',text:'A',label:'Marcar inicio A',show:isPlayer},
  {id:'playerLoopB',text:'B',label:'Marcar final B',show:isPlayer},
  {id:'playerLoopReset',text:'Reset A–B',label:'Restablecer fragmento',show:isPlayer},
  {id:'engravedPrev',text:'‹',group:'systems',label:'Sistema anterior',show:()=>isStaff()&&!document.body.classList.contains('live-session')&&!isPlayer()},
  {id:'engravedNext',text:'›',group:'systems',label:'Sistema siguiente',show:()=>isStaff()&&!document.body.classList.contains('live-session')&&!isPlayer()}
 ];
 function create(c){
  const el=document.createElement(c.select?'select':'button');el.className='adaptive-quick';el.dataset.quick=c.id;el.title=c.label;el.setAttribute('aria-label',c.label);
  if(!c.select){el.type='button';el.textContent=c.text;el.addEventListener('click',()=>{const src=byId(c.id);if(!src||src.disabled)return;c.before?.();src.click();queue();});}
  else el.addEventListener('change',()=>{const src=byId(c.id);if(!src||src.disabled)return;src.value=el.value;src.dispatchEvent(new Event('change',{bubbles:true}));queue();});
  strip.append(el);map.set(c.id,el);return el;
 }
 for(const c of controls)create(c);
 strip.addEventListener('focusout',queue);
 function sync(c){
  const src=byId(c.id),el=map.get(c.id);
  if(!src||!c.show()){el.hidden=true;return false;}
  el.hidden=false;el.disabled=!!src.disabled;
  if(c.select){
   // The original controls may gain/lose supported score layouts on import.
   const signature=JSON.stringify([...src.options].map(o=>[o.value,o.textContent,o.disabled]));
   if(el.dataset.choices!==signature){el.replaceChildren(...[...src.options].map(o=>o.cloneNode(true)));el.dataset.choices=signature;}
   el.value=src.value;
  }else{
   const checked=src.type==='checkbox'?String(src.checked):src.getAttribute('aria-pressed');
   if(checked===null)el.removeAttribute('aria-pressed');else el.setAttribute('aria-pressed',checked);
   if(c.id==='playerTempoReset'){el.textContent=byId('playerTempo')?.textContent||'Original';globalThis.PracticaMusic?.paintTempo(el);}
   const title=src.getAttribute('aria-label')||src.title||c.label;
   el.setAttribute('aria-label',title);el.title=title;
  }
  return true;
 }
 function num(v){return Number.parseFloat(v)||0;}
 function footprint(el){
  const b=el.getBoundingClientRect();if(!b.width||!b.height)return 0;const style=getComputedStyle(el);
  if(style.display==='none'||style.position==='absolute'||style.position==='fixed')return 0;
  return b.width+num(style.marginLeft)+num(style.marginRight);
 }
 function getHost(){return isPiano()?byId('pianoToolbar'):document.querySelector('.transport');}
 function rememberFocusIfHidden(el){if(el.hidden&&document.activeElement===el){const target=byId('studioMore');if(target&&!target.hidden)target.focus({preventScroll:true});}}
 function layout(){
  frame=0;syncFallback();const host=getHost();
  if(!context()||!host){strip.hidden=true;return;}
  if(layoutHost!==host||strip.parentElement!==host){host.append(strip);layoutHost=host;}
  // The narrow portrait player has a purpose-built second row; avoid
  // introducing any third row or displacing its seek/transport buttons.
  const compactPlayer=isPlayer()&&matchMedia('(max-width:600px) and (orientation:portrait)').matches;
  // Never unmount or hide a focused native select while the OS menu is open.
  if(compactPlayer||!host.clientWidth){strip.hidden=true;return;}
  if(document.activeElement?.tagName==='SELECT'&&strip.contains(document.activeElement))return;
  const style=getComputedStyle(host),gap=num(style.columnGap)||4;
  const siblings=[...host.children].filter(e=>e!==strip).map(footprint).filter(w=>w>0);
  const room=host.clientWidth-num(style.paddingLeft)-num(style.paddingRight)-siblings.reduce((sum,w)=>sum+w,0)-gap*siblings.length-3;
  if(room<30){strip.hidden=true;return;}
  strip.hidden=false;
  // Measuring actual rendered widths (not breakpoints) accounts for translated
  // labels, changed instruments, transport state and notch safe-area padding.
  const eligible=controls.filter(sync);
  // In the player the tempo trio belongs with transport; prioritise it as
  // a complete control group, ahead of lower-priority visual adjustments.
  const sorted=isPlayer()?[...eligible.filter(c=>c.group==='tempo'),...eligible.filter(c=>c.group!=='tempo')]:eligible;
  const groups=[];for(const c of sorted){const last=groups[groups.length-1];if(c.group&&last?.[0].group===c.group)last.push(c);else groups.push([c]);}
  const order=sorted.map(c=>c.id).join(' ');if(order!==lastOrder){for(const c of sorted)strip.append(map.get(c.id));lastOrder=order;}
  for(const c of sorted)map.get(c.id).hidden=false;
  const kept=fitGroups(room,groups.map(g=>g.map(c=>footprint(map.get(c.id)))),4);
  for(let i=0;i<groups.length;i++)for(const c of groups[i]){const el=map.get(c.id);el.hidden=!kept[i];rememberFocusIfHidden(el);}
  strip.hidden=!kept.some(Boolean);
 }
 function queue(){if(!frame)frame=requestAnimationFrame(layout);}
 const observer=new MutationObserver(queue);
 observer.observe(document.body,{attributes:true,attributeFilter:['class','data-page','data-flow','data-instrument','data-piano-view','data-piano-keyboard','data-input']});
 for(const c of controls){const src=byId(c.id);if(src)observer.observe(src,{attributes:true,attributeFilter:['aria-pressed','aria-label','title','hidden','disabled'],...(c.select?{childList:true,subtree:true}:{})});}
 for(const id of ['start','guide','stop','restart','metroLive','liveTempo','beatLights','instrumentPositionsToggle','guitarTabToggle','playerKeyboard','playerTransport','playerOptions']){const el=byId(id);if(el)observer.observe(el,{attributes:true,attributeFilter:['hidden','disabled','aria-pressed','aria-label']});}
 // These live controls were previously reachable only from the transport.
 // Keep a second route in the existing overflow dialog if the main rail has
 // to scroll on an unusually narrow screen. Their source owns all state.
 const fallback=document.createElement('section');fallback.className='adaptive-fallback';fallback.hidden=true;
 const heading=document.createElement('strong');heading.textContent='Interpretación';fallback.append(heading);
 const fallbackRow=document.createElement('div');fallback.append(fallbackRow);
 const fallbackButtons=['metroLive','instrumentPositionsToggle','guitarTabToggle'].map(id=>{
  const b=document.createElement('button');b.type='button';b.className='button plain';b.dataset.fallback=id;b.onclick=()=>{const src=byId(id);if(src&&!src.disabled){src.click();queue();}};fallbackRow.append(b);return [id,b];
 });
 byId('studioOptionsBody')?.append(fallback);
 function syncFallback(){let count=0;for(const [id,b] of fallbackButtons){const src=byId(id);b.hidden=!context()||!src||src.hidden;if(b.hidden)continue;count++;b.disabled=src.disabled;b.textContent=src.textContent;const pressed=src.getAttribute('aria-pressed');if(pressed===null)b.removeAttribute('aria-pressed');else b.setAttribute('aria-pressed',pressed);b.setAttribute('aria-label',src.getAttribute('aria-label')||src.textContent);}fallback.hidden=count===0;}
 const resize=typeof ResizeObserver==='function'?new ResizeObserver(queue):null;
 for(const el of [byId('pianoToolbar'),document.querySelector('.transport'),byId('playerTransport')])if(el)resize?.observe(el);
 addEventListener('resize',queue);document.addEventListener('change',e=>{if(e.target instanceof HTMLElement&&!strip.contains(e.target))queue();});
 // The canonical code synchronizes controls via click handlers and programmatic
 // value assignments; rescan after the same event, without poll timers.
 document.addEventListener('click',e=>{if(!strip.contains(e.target))queue();});
 queue();
 }
 if(root.PracticaAppReady)Promise.resolve(root.PracticaAppReady).then(setup);else setup();
})(typeof window==='object'?window:globalThis);
