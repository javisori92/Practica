/* Práctica: local polyphonic piano microphone using Google Magenta's Onsets and
 * Frames (@magenta/music 1.23.1, Apache-2.0).
 * Model: https://github.com/magenta/magenta-js/tree/master/music/src/transcription
 * Checkpoint: official quantized uni model, no audio is uploaded.
 * Rolling-window inference is not sample-perfect real-time MIDI.
 */
(function(root){
  'use strict';
  const LIB='piano-model/magentamusic-1.23.1.js';
  const CHECKPOINT='https://storage.googleapis.com/magentadata/js/checkpoints/transcription/onsets_frames_uni_q2';
  const RATE=16000;
  let modelPromise,modelQueue=Promise.resolve();
  const noop=()=>{};
  function loadScript(){
    if(root.mm?.OnsetsAndFrames)return Promise.resolve(root.mm);
    return new Promise((resolve,reject)=>{
      const s=root.document.createElement('script');s.src=new URL(LIB,root.document.baseURI).href;s.async=true;
      const timer=setTimeout(()=>failed(new Error('Se agotó el tiempo de carga de Magenta.')),45000);
      function failed(e){clearTimeout(timer);s.remove();reject(e);}
      s.onload=()=>{clearTimeout(timer);root.mm?.OnsetsAndFrames?resolve(root.mm):failed(new Error('El motor Onsets and Frames no está disponible.'))};
      s.onerror=()=>failed(new Error('No se pudo descargar Magenta. Revisa la conexión.'));
      root.document.head.appendChild(s);
    });
  }
  function loadModel(){
    if(!modelPromise)modelPromise=(async()=>{
      const mm=await loadScript();
      const model=new mm.OnsetsAndFrames(CHECKPOINT);
      try{
        let timer;
        const initialization=model.initialize();
        const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Se agotó el tiempo de descarga de los pesos.')),120000);});
        try{await Promise.race([initialization,deadline]);return model;}
        catch(e){initialization.then(()=>model.dispose?.(),noop);throw e;}
        finally{clearTimeout(timer);}
      }
      catch(e){model.dispose?.();throw new Error('No se pudieron cargar los pesos de Onsets and Frames. '+(e?.message||''));}
    })().catch(e=>{modelPromise=null;throw e;});
    return modelPromise;
  }
  function supportsAttackOnly(model){
    return typeof model?.processBatches==='function' &&
      typeof model?.onsetsCnn?.predict==='function' &&
      typeof model?.onsetsRnn?.predict==='function';
  }
  async function transcribeAttackOnly(model,buffer,fast=true){
    if(!fast||!supportsAttackOnly(model))return model.transcribeFromAudioBuffer(buffer,1);
    const original=model.processBatches, hadOwn=Object.prototype.hasOwnProperty.call(model,'processBatches');
    model.processBatches=function(batch,chunkLength,totalFrames,batchSize){
      if(batch?.shape?.[0]!==1)return original.apply(this,arguments);
      // The unmodified Magenta note-sequence converter creates note-on
      // events from the onset tensor; supplying the same tensor as frame
      // probability yields the same attacks but intentionally short releases.
      // Single-note Solo notas never grades note duration or velocity.
      const cnn=this.onsetsCnn.predict(batch.expandDims(-1),batchSize);
      const raw=this.onsetsRnn.predict(cnn,this.chunkLength);cnn.dispose();
      const onset=raw.squeeze();
      return [onset.clone(),onset,onset.mul(0).add(64).toInt()];
    };
    try{return await model.transcribeFromAudioBuffer(buffer,1);}
    catch(e){
      // A newer package or incompatible tensor backend should keep working
      // through the original, slower, fully supported inference path.
      model.processBatches=original;
      return await model.transcribeFromAudioBuffer(buffer,1);
    }finally{
      if(hadOwn)model.processBatches=original;else delete model.processBatches;
    }
  }
  // Weighted average over the source interval avoids most decimation aliasing
  // (the piano's fundamental range fits in the 16 kHz model's half-band).
  function resample(a,src,target=RATE){
    if(src===target)return new Float32Array(a);
    const scale=src/target,n=Math.floor(a.length/scale),out=new Float32Array(n);
    for(let i=0;i<n;i++){
      const lo=i*scale,hi=(i+1)*scale;let j=Math.floor(lo),sum=0;
      for(;j<hi;j++)sum+=(a[j]||0)*Math.max(0,Math.min(j+1,hi)-Math.max(j,lo));
      out[i]=sum/scale;
    }
    return out;
  }
  function reconciler(on,off){
    let committed=-Infinity;
    const active=new Map(),recent=new Map();
    function feed(sequence,start,cutoff,windowEnd,final=false,attackOnly=false){
      if(!(cutoff>=committed))return;
      const old=committed,events=[];
      const groups=new Map();
      for(const n of sequence?.notes||[]){
        if(!Number.isInteger(n.pitch)||n.pitch<21||n.pitch>108||!Number.isFinite(n.startTime)||!Number.isFinite(n.endTime)||n.endTime<=n.startTime)continue;
        const x={pitch:n.pitch,start:n.startTime+start,end:n.endTime+start};
        if(!groups.has(x.pitch))groups.set(x.pitch,[]);
        groups.get(x.pitch).push(x);
      }
      for(const [pitch,list] of groups)list.sort((a,b)=>a.start-b.start);
      const pitches=new Set([...groups.keys(),...active.keys()]);
      for(const pitch of pitches){
        let held=active.get(pitch),previousInWindow=null;
        for(const n of groups.get(pitch)||[]){
          if(n.start>cutoff+1e-8)break;
          const prior=recent.get(pitch);
          // The boundary tolerance handles 32 ms quantization/re-estimation;
          // it does not suppress valid rapid re-attacks outside this small gap.
          const distinct=previousInWindow&&n.start>previousInWindow.start+.016&&n.start>=previousInWindow.end-.016&&n.start>old+1e-8;
          previousInWindow=n;
          const observedEnd=!attackOnly&&n.end<windowEnd-.032;
          const same=held&&!distinct&&Math.abs(n.start-held.start)<.055;
          const continuation=held&&!distinct&&n.start<=Math.max(start+.075,held.start+.035)&&n.end>held.start;
          const eligible=n.start>old-.045 && (distinct||!(prior!=null&&Math.abs(prior-n.start)<.055));
          if(same||continuation){held.end=n.end;held.seen=true;held.observedEnd=observedEnd;continue;}
          if(!eligible)continue;
          if(held){events.push({type:'off',pitch,t:Math.max(held.start,Math.min(held.end,n.start)),evidence:held.observedEnd&&held.end<=n.start?'acoustic':'unknown'});active.delete(pitch);}
          held={start:n.start,end:n.end,seen:true,observedEnd};active.set(pitch,held);recent.set(pitch,n.start);
          events.push({type:'on',pitch,t:n.start});
          if(n.end<=cutoff-.018){events.push({type:'off',pitch,t:n.end,evidence:observedEnd?'acoustic':'unknown'});active.delete(pitch);held=null;}
        }
        if(held){
          // A note truncated at a window edge must wait for more context.
          const shouldEnd=final || (held.seen&&held.end<=cutoff-.018&&held.end<windowEnd-.032) ||
             (!held.seen&&held.end<=cutoff);
          if(shouldEnd){events.push({type:'off',pitch,t:Math.max(held.start,Math.min(held.end,cutoff)),evidence:held.observedEnd&&held.end<=cutoff-.018?'acoustic':'unknown'});active.delete(pitch);}
          else held.seen=false;
        }
      }
      committed=cutoff;
      events.sort((a,b)=>a.t-b.t||(a.type==='off'?-1:1)-(b.type==='off'?-1:1)||a.pitch-b.pitch);
      for(const e of events){
        // A release may be inferred after another pitch's attack. Preserve
        // its true timestamp; global clamping would artificially prolong it.
        (e.type==='on'?on:off)(e.pitch,Math.max(0,e.t),e.type==='off'?{evidence:e.evidence||'unknown',reason:'model-frame'}:undefined);
      }
      for(const [p,t] of recent)if(t<cutoff-1.6&&!active.has(p))recent.delete(p);
    }
    function close(t){
      for(const [p,n] of active)off(p,Math.max(t,n.start),{evidence:'unknown',reason:'capture-ended'});
      active.clear();recent.clear();
    }
    return {feed,close};
  }
  function createMic({audioContext,onNoteOn=noop,onNoteOff=noop,onReading=noop,onError=noop,onStatus=noop,modelLoader=loadModel,strategy='guided',requiresHold=()=>false,sensitivity=50,adaptive=false}={}){
    if(!audioContext)throw new TypeError('Se necesita un contexto de audio.');
    const a=audioContext,rate=a.sampleRate;
    const value=typeof sensitivity==='number'&&Number.isFinite(sensitivity)?Math.max(0,Math.min(150,Math.round(sensitivity))):50;
    const gain=Math.pow(4,(value-50)/50);
    let attackGate=.014/gain,releaseGate=.009/gain;const adapt=adaptive&&root.PracticaAdaptiveMic?.create(attackGate,{min:.0002,max:.055});
    if(!['guided','deferred'].includes(strategy))throw new Error('Estrategia de piano desconocida.');
    let serial=0,pending=null,stream=null,source=null,processor=null,mute=null,model=null,releaseAudioSession=null;
    let base=null,lastChunkAt=null,latency=0,infer=null,flushTask=null,busy=false,capturing=false,fail=false;
    const listeners=[];let tracker=reconciler(onNoteOn,onNoteOff);
    let preRoll=new Float32Array(0),clip=null,clipAt=0,clipLastAttack=0,clipLastLevel=0,clipRequiresHold=false,armed=true,silent=0,recorded=[],recordedLength=0,nativeCount=0;
    const MAX_RECORD_SECONDS=600;
    const yieldUI=()=>new Promise(resolve=>setTimeout(resolve,0));
    function cleanupCapture(){
      capturing=false;
      if(processor)processor.onaudioprocess=null;
      for(const [t,f] of listeners.splice(0))t.removeEventListener('ended',f);
      for(const n of [source,processor,mute])try{n?.disconnect()}catch{}
      source=processor=mute=null;
      if(stream)for(const t of stream.getTracks())t.stop();
      stream=null;releaseAudioSession?.();releaseAudioSession=null;
    }
    function clear(){
      base=null;lastChunkAt=null;
      preRoll=new Float32Array(0);clip=null;clipAt=clipLastAttack=clipLastLevel=0;clipRequiresHold=false;armed=true;silent=0;recorded=[];recordedLength=0;nativeCount=0;
    }
    function stop(){
      ++serial;pending=null;flushTask=null;cleanupCapture();
      tracker.close(a.currentTime);clear();onStatus('stopped');
    }
    function abort(e){
      if(fail)return;fail=true;stop();onError(e);
    }
    function append(a,b){const x=new Float32Array(a.length+b.length);x.set(a);x.set(b,a.length);return x;}
    function rms(a){let x=0;for(let i=0;i<a.length;i++)x+=a[i]*a[i];return Math.sqrt(x/a.length);}
    async function transcribeClip(raw,src,start,target,token,final,requireHold=false){
      const samples=src===RATE?raw:resample(raw,src);
      const buffer=a.createBuffer(1,Math.max(2048,samples.length),RATE);
      const channel=buffer.getChannelData(0);
      // Adjust only the model input, not source audio or timing. Preserve the
      // baseline exactly at 50%; limit boost before clipping a loud chord.
      let scale=gain;
      if(adaptive){
        // Reference model level from actual non-silent blocks; scale only the
        // analysis buffer, never the microphone waveform or event times.
        const block=Math.max(1,Math.round(RATE*.04)),levels=[];let peak=0;
        for(let i=0;i<samples.length;i+=block){let sum=0,count=0;for(let j=i;j<Math.min(i+block,samples.length);j++){const v=samples[j];sum+=v*v;count++;peak=Math.max(peak,Math.abs(v))}const r=Math.sqrt(sum/Math.max(1,count));if(r>=Math.max(.00015,(adapt?.gate||attackGate)*.4))levels.push(r)}
        levels.sort((a,b)=>a-b);const ref=levels[Math.floor(levels.length*.75)];
        if(ref>0)scale=Math.max(.35,Math.min(16,.055/ref));
        if(peak>0)scale=Math.min(scale,.97/peak);
      }
      if(!adaptive&&gain>1){let peak=0;for(const sample of samples)peak=Math.max(peak,Math.abs(sample));if(peak>0)scale=Math.min(gain,1/peak);}
      if(scale===1)channel.set(samples);
      else for(let i=0;i<samples.length;i++)channel[i]=samples[i]*scale;
      const before=root.performance.now();
      await yieldUI();
      if(token!==serial)return;
      // The onset-only shortcut produces artificial release times. For
      // guided chords use the existing full frames model to estimate overlap.
      const attackOnly=strategy==='guided'&&!requireHold;
      const run=modelQueue.then(()=>token===serial?transcribeAttackOnly(model,buffer,attackOnly):null);
      modelQueue=run.catch(noop);
      const ns=await run;
      const elapsed=(root.performance.now()-before)/1000;
      if(token!==serial||!ns)return;
      tracker.feed(ns,start,target,start+samples.length/RATE,final,attackOnly);
      latency=elapsed;
    }
    function launchGuided(token,raw,start,requireHold=clipRequiresHold){
      busy=true;armed=false;silent=0;clip=null;preRoll=new Float32Array(0);
      onStatus('processing',{strategy:'guided'});
      infer=transcribeClip(raw,rate,start,start+raw.length/rate,token,true,requireHold)
       .catch(e=>{if(token===serial)abort(e);})
       .finally(()=>{busy=false;infer=null;lastChunkAt=null;if(token===serial&&capturing)onStatus('release',{strategy:'guided',latency});});
    }
    function capture(event,token){
      if(token!==serial||!capturing)return;
      const chunk=event.inputBuffer.getChannelData(0),t=a.currentTime;
      if(strategy==='deferred'){
        if(lastChunkAt!==null&&t-lastChunkAt>.5){abort(Error('El audio se ha interrumpido. Vuelve a iniciar la práctica.'));return;}
        if(base===null)base=Math.max(0,t-chunk.length/rate);
        lastChunkAt=t;
        if(nativeCount+chunk.length>MAX_RECORD_SECONDS*rate){abort(Error('La grabación de piano ha superado los 10 minutos.'));return;}
        // Preserve the total number of 16kHz samples across native block
        // boundaries so recorded duration does not drift on 44.1/48kHz.
        const newNative=nativeCount+chunk.length,nextLen=Math.round(newNative*RATE/rate);
        const size=nextLen-recordedLength;
        if(size>0){const data=resample(chunk,chunk.length/size*RATE);
          const exact=new Float32Array(size);exact.set(data.subarray(0,size));if(data.length<size)exact.fill(chunk[chunk.length-1],data.length);
          recorded.push(exact);recordedLength+=size;}
        nativeCount=newNative;return;
      }
      // CPU-only browsers can still take time to recognize polyphonic attacks.
      // In guided mode the learner plays a note/chord when told, then
      // waits; audio arriving while inference owns the thread is not graded.
      if(busy)return;
      const level=rms(chunk);
      if(adapt){attackGate=adapt.update(level,{pitched:!!clip,active:!!clip||!armed,dt:chunk.length/rate});releaseGate=attackGate*.64;}
      if(!armed){if(level<releaseGate)silent+=chunk.length/rate;else silent=0;if(silent>=.085){armed=true;preRoll=new Float32Array(0);onStatus('listening',{strategy:'guided',latency});}return;}
      if(clip){
        // A new audible attack near the end of the short window can be the
        // final finger of a rolled chord. Give it at least 125 ms of lookahead
        // instead of truncating the transient; cap at the original 760 ms.
        if(level>=attackGate&&(clipLastLevel<releaseGate||level>=Math.max(clipLastLevel*1.24,clipLastLevel+.007/gain)))
          clipLastAttack=clip.length;
        clipLastLevel=level;
        clip=append(clip,chunk);
        const fast=supportsAttackOnly(model);
        const windowReady=clipRequiresHold?clip.length>=.65*rate&&clip.length-clipLastAttack>=.18*rate:fast&&clip.length>=.45*rate&&clip.length-clipLastAttack>=.125*rate;
        if(windowReady||clip.length>=(clipRequiresHold?1.0:.76)*rate)launchGuided(token,clip,clipAt);
        return;
      }
      if(level>=attackGate){
        clipLastAttack=preRoll.length;clipLastLevel=level;clipRequiresHold=!!requiresHold();
        clip=append(preRoll,chunk);clipAt=Math.max(0,t-clip.length/rate);
      }else{
        preRoll=append(preRoll,chunk);
        if(preRoll.length>.12*rate)preRoll=preRoll.slice(preRoll.length-Math.floor(.12*rate));
      }
    }
    function start(){
      if(capturing)return Promise.resolve();
      if(pending)return pending;
      const devices=root.navigator?.mediaDevices;
      if(!devices?.getUserMedia)return Promise.reject(Error('El micrófono necesita HTTPS y permiso de audio.'));
      const token=++serial;fail=false;clear();tracker=reconciler(onNoteOn,onNoteOff);releaseAudioSession=root.PracticaOutput?.beginCapture()||null;
      onStatus('loading',{strategy});
      // Resume both permission and audio inside the original activation; model
      // fetching is a concurrent operation, not a transfer of audio.
      let started;try{started=a.state==='running'?null:a.resume()}catch(e){cleanupCapture();return Promise.reject(e)}
      const resume=Promise.resolve(started).then(()=>null,e=>e);
      const modelReady=Promise.resolve().then(modelLoader).then(m=>({m}),e=>({e}));
      const task=(async()=>{
        let local;
        try{
          local=await devices.getUserMedia({audio:{channelCount:{ideal:1},echoCancellation:{ideal:false},noiseSuppression:{ideal:false},autoGainControl:{ideal:false}},video:false});
          if(token!==serial)return;
          stream=local;local=null;
          const ready=await modelReady;
          if(token!==serial)return;
          if(ready.e)throw ready.e;
          const er=await resume;if(er)throw er;
          await modelQueue;if(token!==serial)return;
          if(!stream?.getAudioTracks().some(t=>t.readyState!=='ended'))throw Error('El micrófono no está disponible.');
          model=ready.m;
          source=a.createMediaStreamSource(stream);processor=a.createScriptProcessor(2048,1,1);mute=a.createGain();mute.gain.value=0;
          processor.onaudioprocess=e=>capture(e,token);
          source.connect(processor);processor.connect(mute);mute.connect(a.destination);
          for(const tr of stream.getAudioTracks()){
            const f=()=>{if(token===serial)abort(Error('Se ha desconectado el micrófono.'));};tr.addEventListener('ended',f);listeners.push([tr,f]);
          }
          capturing=true;onStatus('listening',{strategy});onReading({midi:null,cents:null,confidence:0,polyphonic:true});
        }catch(e){if(token!==serial)return;cleanupCapture();throw e;}
        finally{if(local)for(const t of local.getTracks())t.stop();}
      })();
      pending=task;task.then(()=>{if(pending===task)pending=null;},()=>{if(pending===task)pending=null;});return task;
    }
    function flush(cutoff){
      if(flushTask)return flushTask;
      const token=serial;cleanupCapture();onStatus('processing',{strategy,progress:0});
      flushTask=(async()=>{
        await infer;
        if(token!==serial||!model)return;
        if(strategy==='guided'){
          if(clip?.length>=.15*rate){
            const available=Number.isFinite(cutoff)?Math.max(0,Math.floor((cutoff-clipAt)*rate)):clip.length;
            const raw=clip.slice(0,Math.min(clip.length,available));
            if(raw.length>=.15*rate)await transcribeClip(raw,rate,clipAt,clipAt+raw.length/rate,token,true,clipRequiresHold);
          }
          if(token===serial){tracker.close(a.currentTime);clear();onStatus('finished',{strategy,progress:1});}
          return;
        }
        if(base===null)return;
        const end=Math.max(0,Math.min(recordedLength,Number.isFinite(cutoff)?Math.round((cutoff-base)*RATE):recordedLength));
        // Copy only one bounded overlapping inference window. Old blocks
        // are released as we advance: never duplicate the whole recording.
        const block=Math.round(3.0*RATE),left=Math.round(.72*RATE),look=Math.round(.20*RATE);
        let cursor=0,first=0,firstAt=0;
        function readWindow(start,stop){
          while(first<recorded.length&&firstAt+recorded[first].length<=start){
            firstAt+=recorded[first].length;recorded[first++]=null;
          }
          const out=new Float32Array(stop-start);let at=firstAt;
          for(let index=first;index<recorded.length&&at<stop;index++){
            const data=recorded[index],lo=Math.max(start,at),hi=Math.min(stop,at+data.length);
            if(hi>lo)out.set(data.subarray(lo-at,hi-at),lo-start);
            at+=data.length;
          }
          return out;
        }
        while(cursor<end&&token===serial){
          const next=Math.min(end,cursor+block),start=Math.max(0,cursor-left),stop=Math.min(end,next+look);
          await transcribeClip(readWindow(start,stop),RATE,base+start/RATE,base+next/RATE,token,next===end);
          if(token!==serial)return;
          cursor=next;onStatus('processing',{strategy,progress:cursor/end,latency});
          await yieldUI();
        }
        if(token===serial){tracker.close(base+end/RATE);clear();onStatus('finished',{strategy,progress:1});}
      })();
      return flushTask;
    }
    return {start,stop,flush,recordingStream:()=>stream,rawDynamics:()=>false,latencySeconds:()=>latency};
  }
  root.PianoPolyphonic={createMic,loadModel,_reconciler:reconciler,_resample:resample,_transcribeAttackOnly:transcribeAttackOnly,_supportsAttackOnly:supportsAttackOnly,checkpoint:CHECKPOINT};
})(typeof window==='object'?window:globalThis);
