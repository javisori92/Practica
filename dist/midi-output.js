/* Optional Web MIDI playback. Input, scoring, touch audio and exports are separate. */
(function(root,factory){
 const api=factory(root);
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.PracticaMIDIOutput=api;
})(typeof globalThis==='undefined'?this:globalThis,function(root){
 'use strict';
 const supported=()=>typeof root.navigator?.requestMIDIAccess==='function';
 const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
 const velocity=v=>Math.round(clamp(Number.isFinite(v)?v:80,1,127));
 function createRouter({request=()=>root.navigator.requestMIDIAccess({sysex:false}),clock=()=>root.performance.now(),onChange=()=>{}}={}){
  let access=null,port=null,selected='',state='internal',reason='',epoch=0,active=null;
  const connected=p=>p&&p.state!=='disconnected'&&p.connection!=='closed';
  const devices=()=>Array.from(access?.outputs?.values()||[]).filter(p=>p.state!=='disconnected').map(p=>({id:p.id,name:p.name||p.manufacturer||'Piano MIDI'}));
  const snapshot=()=>({selected,state,reason,devices:devices()});
  const notify=()=>{try{onChange(snapshot())}catch{}};
  function panic(p){
   if(!p)return;
   try{p.clear()}catch{}
   // Only the playback channel is touched; no input listener is ever installed.
   for(const cc of [64,123,120])try{p.send([0xb0,cc,0],clock())}catch{}
  }
  function stop(){
   if(active){panic(active.port);active=null;}
  }
  function lose(msg){
   stop();port=null;selected='';state='internal';reason=msg;notify();
  }
  function changed(){
   if(port&&!connected(port))lose('Salida MIDI desconectada. Las siguientes notas usarán el sonido interno. Conecta de nuevo para otra reproducción.');
   else notify();
  }
  async function scan(){
   if(!access){
    try{access=await request();access.addEventListener?.('statechange',changed)}
    catch(e){reason='No se pudo acceder a MIDI. Revisa el permiso del navegador.';notify();throw e}
   }
   reason=devices().length?'':'No hay salidas MIDI conectadas.';notify();return devices();
  }
  async function select(id){
   const token=++epoch;
   stop();const previous=port;port=null;selected='';state='internal';reason='';
   if(previous)try{await previous.close?.()}catch{}
   if(token!==epoch)return false;
   if(!id){notify();return true}
   try{
    if(!access)await scan();
    const p=access.outputs.get(id);
    if(!p||p.state==='disconnected')throw Error('disconnected');
    await p.open?.();
    if(token!==epoch){try{await p.close?.()}catch{}return false}
    if(!connected(p))throw Error('disconnected');
    port=p;selected=id;state='midi';reason='';panic(p);notify();return true;
   }catch{if(token===epoch)lose('No se pudo abrir la salida MIDI. Se mantiene el sonido interno.');return false}
  }
  function begin(context){
   stop();
   if(state!=='midi'||!connected(port)||!context)return null;
   const session={port,closed:false};
   active=session;
   function send(data,time){
    if(session.closed||active!==session)return false;
    if(!connected(session.port)){lose('Salida MIDI desconectada. Se mantiene el sonido interno.');return false}
    // Convert AudioContext's scheduled time to the performance clock at each send.
    const ms=Math.max(clock(),clock()+(time-context.currentTime)*1000);
    try{session.port.send(data,ms);return true}catch{lose('Error en la salida MIDI. Se mantiene el sonido interno.');return false}
   }
   return {
    note(m,on,off,v){
     if(!Number.isInteger(m)||m<0||m>127||!Number.isFinite(on)||!Number.isFinite(off)||off<=on)return false;
     on=Math.max(context.currentTime,on);
     if(off<=on)return false;
     return send([0x90,m,velocity(v)],on)&&send([0x80,m,0],off);
    },
    pedal(value,at){return send([0xb0,64,Math.round(clamp(Number(value)||0,0,127))],at)},
    stop(){session.closed=true;if(active===session)stop()}
   };
  }
  function reset(){
   ++epoch;stop();const old=port;port=null;selected='';state='internal';reason='';
   try{Promise.resolve(old?.close?.()).catch(()=>{})}catch{}
   notify();
  }
  return {scan,select,begin,stop,reset,snapshot};
 }
 // A sustain extension in the existing playback plan is explicit source pedal
 // information. Merge overlapping extensions, release before the next interval.
 function pedalPlan(events,from,to){
  const intervals=(events||[]).filter(e=>Number.isFinite(e.keyEnd)&&e.end>e.keyEnd+.001&&e.end>from).map(e=>[Math.max(from,e.keyEnd-.002),Math.min(to,e.end)]).filter(x=>x[1]>x[0]).sort((a,b)=>a[0]-b[0]);
  const merged=[];
  for(const x of intervals){const last=merged.at(-1);if(last&&x[0]<=last[1])last[1]=Math.max(last[1],x[1]);else merged.push(x);}
  return merged.flatMap(([on,off])=>[{at:on,value:127},{at:off,value:0}]);
 }
 function controllerPlan(controllers,secAt,offset,from,to){
  const events=(controllers||[]).filter(d=>Number.isFinite(d.beat)&&Number.isFinite(d.value)).map(d=>({at:secAt(d.beat-offset),value:Math.round(clamp(d.value,0,127))})).filter(d=>Number.isFinite(d.at)).sort((a,b)=>a.at-b.at);
  if(!events.length)return null;
  let previous=0;const out=[];
  for(const d of events){if(d.at<from){previous=d.value;continue}if(d.at>=to)break;out.push(d);}
  if(previous&&(!out.length||out[0].at>from))out.unshift({at:from,value:previous});
  out.push({at:to,value:0});return out;
 }
 function mount({containers,busy=()=>false,message=()=>{}}){
  const entries=[];
  const router=createRouter({onChange:s=>{render(s);if(s.reason&&/desconectada|Error/.test(s.reason))message(s.reason)}});
  function render(s=router.snapshot()){
   for(const x of entries){
    x.select.replaceChildren(new Option('Sonido interno',''),...s.devices.map(d=>new Option(d.name,d.id)));
    x.select.value=s.selected;
    x.select.disabled=!supported()||busy();x.scan.disabled=!supported()||busy();
    x.hint.textContent=!supported()?'Este navegador no admite salida Web MIDI. Usa el sonido interno o prueba Chrome/Edge en el ordenador.':s.reason||(s.state==='midi'?'Salida MIDI conectada · canal 1. El volumen se controla en el piano.':'Selecciona una salida conectada. Por defecto se usa el sonido interno.');
   }
  }
  for(const parent of containers.filter(Boolean)){
   const box=root.document.createElement('section');box.className='score-reading-settings';
   box.innerHTML='<h3 class="settings-section-title">Salida de reproducción</h3><label>Dispositivo de sonido <select aria-label="Dispositivo de salida MIDI"></select></label><div><button type="button" class="button secondary">Buscar salidas MIDI</button></div><p class="small muted" role="status"></p><p class="small muted">En el reproductor y acompañamiento. El metrónomo, tu teclado y Arcade mantienen su sonido habitual. Evita MIDI Thru si el piano devuelve las notas al ordenador.</p>';
   const x={select:box.querySelector('select'),scan:box.querySelector('button'),hint:box.querySelector('[role=status]')};
   x.select.onchange=async()=>{if(busy()){render();return}await router.select(x.select.value);render()};
   x.scan.onclick=async()=>{if(busy())return;try{await router.scan()}catch{}render()};
   entries.push(x);parent.append(box);
  }
  render();
  return {router,render};
 }
 return Object.freeze({supported,createRouter,pedalPlan,controllerPlan,mount});
});
