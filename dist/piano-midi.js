'use strict';
(function(root){
  const supported=()=>typeof root.navigator?.requestMIDIAccess==='function';
  let request=null;
  function access(){
    if(!supported())return Promise.reject(new Error('Este navegador no admite Web MIDI. Prueba Chrome o Edge en el ordenador, o selecciona otra entrada.'));
    if(!request)request=root.navigator.requestMIDIAccess({sysex:false}).catch(e=>{request=null;throw e;});
    return request;
  }
  function devices(a){return Array.from(a.inputs.values()).filter(p=>p.state!=='disconnected').map(p=>({id:p.id,name:p.name||p.manufacturer||'Teclado MIDI'}));}
  async function listInputs(){return devices(await access());}
  function createInput({audioContext,deviceId,onNoteOn,onNoteOff,onControlChange,onDisconnect}){
    let stopped=false,opened=false,a,port,ownsPort=false;
    const pressed=new Map(),pedals=new Set();
    function clock(event){
      const perf=root.performance.now(), now=audioContext?.currentTime??perf/1000;
      const at=event?.receivedTime??event?.timeStamp;
      return Number.isFinite(at)&&at>=0&&Math.abs(at-perf)<60000?now+(at-perf)/1000:now;
    }
    function release(tag,t,velocity=null){
      const m=pressed.get(tag);if(m===undefined)return;pressed.delete(tag);onNoteOff?.(m,t,tag,velocity);
    }
    function handle(e){
      if(stopped||!opened)return;
      const [status,m,v]=e.data||[];
      if(!Number.isInteger(status)||!Number.isInteger(m)||!Number.isInteger(v)||m<0||m>127||v<0||v>127)return;
      const channel=status&15,type=status&240,tag='midi:'+channel+':'+m,t=clock(e);
      if(type===144&&v>0){
        release(tag,t);if(stopped)return;
        pressed.set(tag,m);onNoteOn?.(m,t,tag,v);
      }else if(type===128||type===144&&v===0)release(tag,t,v);
      else if(type===176){
        onControlChange?.(channel,m,v,t);
        // Sustain affects acoustic ringing, not the physical key release used to evaluate notated duration.
        if(m===64){if(v>=64)pedals.add(channel);else pedals.delete(channel);}
        if(m===120||m===123){for(const k of [...pressed.keys()])if(k.startsWith('midi:'+channel+':'))release(k,t);pedals.delete(channel);}
        if(m===121)pedals.delete(channel);
      }
    }
    function detach(){
      opened=false;port?.removeEventListener('midimessage',handle);a?.removeEventListener('statechange',changed);
      pressed.clear();pedals.clear();
    }
    function changed(){
      if(stopped)return;
      if(port?.state==='disconnected'||(opened&&port?.connection==='closed')){
        stop();onDisconnect?.();
      }
    }
    function closeOwned(){if(ownsPort&&port){ownsPort=false;Promise.resolve(port.close?.()).catch(()=>{});}}
    function stop(){if(stopped)return;stopped=true;detach();closeOwned();}
    async function start(){
      a=await access();if(stopped)return null;
      const list=devices(a);
      if(!list.length)throw new Error('No se ha encontrado ningún teclado MIDI conectado. Conéctalo por USB y vuelve a intentarlo.');
      const selected=deviceId?list.find(d=>d.id===deviceId):list[0];
      if(!selected)throw new Error('El teclado MIDI seleccionado ya no está conectado. Actualiza la lista de teclados.');
      port=a.inputs.get(selected.id);
      if(!port||port.state==='disconnected')throw new Error('El teclado MIDI ya no está conectado.');
      const wasOpen=port.connection==='open';
      await port.open?.();ownsPort=!wasOpen;
      if(stopped){closeOwned();return null;}
      if(port.state==='disconnected')throw new Error('El teclado MIDI se ha desconectado.');
      opened=true;
      port.addEventListener('midimessage',handle);a.addEventListener('statechange',changed);
      return selected;
    }
    return {start,stop,isPressed:m=>[...pressed.values()].includes(m),pedalDown:channel=>pedals.has(channel)};
  }
  const api={supported,listInputs,createInput};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.PianoMIDI=api;
})(typeof globalThis==='object'?globalThis:window);
