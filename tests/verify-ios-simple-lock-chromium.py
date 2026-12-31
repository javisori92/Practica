"""Native simple-player lock/play recovery with synthetic PCM; no physical iPhone claim."""
from pathlib import Path
import os,threading,http.server,functools
from playwright.sync_api import sync_playwright
site=Path(os.environ.get('PRACTICA_QA_SITE',str(Path(__file__).resolve().parents[1]/'dist')))
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(site)))
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('PRACTICA_CHROMIUM_PATH'),args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':390,'height':844})
 errors=[]
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.goto('http://127.0.0.1:'+str(server.server_port)+'/simple-player.css')
 p.set_content('<!doctype html><meta charset="utf-8"><body></body>')
 for f in ('simple-player.css','karaoke.css'):p.add_style_tag(url=f)
 for f in ('audio-output.js','karaoke.js','simple-player.js'):p.add_script_tag(url=f)
 p.evaluate("""()=>{
  const Native=Audio;window.Audio=class extends Native {constructor(){super();window.probe=this}};
  window.calls=[];window.mix=1;
  window.PracticaMSBasic={renderMidiPCM:async model=>{
   calls.push(model.id);
   
   const a=new Float32Array(32000*8);for(let i=0;i<a.length;i++)a[i]=.08*Math.sin(i*.057);
   return {numberOfChannels:2,length:a.length,getChannelData:()=>a}
  }};
  window.openQA=()=>PracticaSimple.open({user:'qa',list:[1,2,3].map(id=>({id,title:'Test '+id,arcadeMidiNative:true})),
   prepare:async s=>({nativeMidi:{id:s.id,mix},analysisKey:'qa'+s.id,duration:8}),
   duration:()=>8,favorites:()=>[],lyrics:()=>[[0,'Texto'],[2,' de prueba']],remember(){},close(){}});
  openQA();
 }""")

 p.set_default_timeout(15000)
 p.locator('.sp-song').first.click()
 p.wait_for_function('probe.currentTime>1 && !probe.paused',timeout=20000)
 p.evaluate("""()=>{const proto=HTMLMediaElement.prototype,nativePause=proto.pause,nativeLoad=proto.load;
   const paused=Object.getOwnPropertyDescriptor(proto,'paused'),time=Object.getOwnPropertyDescriptor(proto,'currentTime');
   const prev=probe.currentTime;window.frozenTime=prev;window.freeze=true;window.loads=0;
   Object.defineProperty(probe,'paused',{get:()=>freeze?false:paused.get.call(probe)});
   Object.defineProperty(probe,'currentTime',{get:()=>freeze?frozenTime:time.get.call(probe),set:v=>time.set.call(probe,v)});
   probe.pause=function(){freeze=false;return nativePause.call(this)};
   probe.load=function(){loads++;return nativeLoad.call(this)};
   Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));
   nativePause.call(probe);
   }""")
 p.wait_for_timeout(600)
 p.evaluate("()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'));}")
 p.wait_for_function("document.querySelector('.sp-status').textContent.includes('Audio interrumpido')")
 at=p.evaluate('probe.currentTime')
 assert p.evaluate('probe.paused')
 assert abs(at-p.evaluate('frozenTime'))<.15
 p.get_by_role('button',name='Reproducir',exact=True).click()
 p.wait_for_function('probe.currentTime>frozenTime+.2 && !probe.paused')
 assert p.evaluate('loads')==1
 print('Simple native media frozen clock restored',at,p.evaluate('probe.currentTime'),flush=True)
 p.get_by_role('button',name='Pausa',exact=True).click()
 at=p.evaluate('probe.currentTime')
 p.evaluate("()=>{window.originalPlay=probe.play;probe.play=()=>new Promise(()=>{})}")
 p.get_by_role('button',name='Reproducir',exact=True).click()
 p.wait_for_function("document.querySelector('.sp-status').textContent.includes('Audio interrumpido')")
 assert p.evaluate('probe.paused')
 p.evaluate("()=>{probe.play=originalPlay}")
 p.get_by_role('button',name='Reproducir',exact=True).click()
 p.wait_for_function(f'probe.currentTime>{at+.2} && !probe.paused')
 assert p.evaluate('loads')==2
 print('Simple native media pending play timeout restored',at,p.evaluate('probe.currentTime'),flush=True)
 # Healthy background audio across hidden/visible should not reload/pause.
 prev=p.evaluate('probe.currentTime')
 p.evaluate("()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));}")
 p.wait_for_timeout(1050)
 p.evaluate("()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'));}")
 p.wait_for_function(f'probe.currentTime>{prev+.6} && !probe.paused')
 assert p.evaluate('loads')==2
 assert not errors,errors
 print('Simple background healthy retained native resource',prev,p.evaluate('probe.currentTime'),flush=True)
 b.close()
