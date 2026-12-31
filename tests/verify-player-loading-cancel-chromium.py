"""Cancellation, failure/retry, stale callbacks and native-media pause during load.
Uses a controlled synthetic offline MIDI renderer and the actual WAV worker/UI.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,threading,http.server,functools
site=Path(os.environ.get('PRACTICA_QA_SITE',str(Path(__file__).resolve().parents[1]/'dist')))
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('PRACTICA_CHROMIUM_PATH'),args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':844,'height':390})
 errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
 p.goto('http://127.0.0.1:'+str(server.server_port)+'/simple-player.css')
 p.set_content('<!doctype html><meta charset="utf-8"><body></body>')
 for f in ('simple-player.css','karaoke.css'):p.add_style_tag(url=f)
 for f in ('audio-output.js','karaoke.js','simple-player.js'):p.add_script_tag(url=f)
 p.evaluate("""()=>{document.documentElement.style.cssText='--ink:#221b35;--muted:#665e79;--bg:#f6f5fb;--paper:white;--soft:#ece8f3;--accent:#6745cf;--tint:#eee8ff';
 const Native=Audio;window.Audio=class extends Native {constructor(){super();window.probe=this}};
 window.handlers={};Object.defineProperty(navigator,'mediaSession',{configurable:true,value:{setActionHandler(k,f){handlers[k]=f},setPositionState(){}}});
 window.counts={};window.gates={};
 window.PracticaMSBasic={renderMidiPCM:async(model,duration,valid,report)=>{
  const id=model.id,n=counts[id]=(counts[id]||0)+1;
  report('bank',.2);
  if((id===1||id===4||id===6)&&n===1)await new Promise(r=>gates[id]=r);
  // A deliberately late report from a previous song must not reach UI.
  report('render',.9);
  if(!valid())return;
  if(id===3&&n===1)throw Error('Fallo QA');
  report('bank',1);report('render',.5);report('render',1);
  const a=Float32Array.from({length:32000*8},(_,i)=>.08*Math.sin(i*.057));
  return {numberOfChannels:1,length:a.length,getChannelData:()=>a};
 }};
 window.openQA=(ids,user)=>PracticaSimple.open({user,list:ids.map(id=>({id,title:'QA canción '+id,arcadeMidiNative:true})),
 prepare:async s=>({nativeMidi:{id:s.id},analysisKey:'qa'+s.id,duration:8}),
 duration:()=>8,favorites:()=>[],remember(){},close(){}});
 openQA([1,2,3,4],'qa');
 window.observe=()=>{window.logs=[];window.observer?.disconnect();const panel=document.querySelector('.sp-loading');observer=new MutationObserver(()=>{if(!panel.hidden){const r=panel.getBoundingClientRect();logs.push({title:document.querySelector('.sp-info strong').textContent,n:parseInt(panel.querySelector('strong').textContent),phase:panel.querySelector('.sp-loading-phase').textContent,onscreen:r.top>=0&&r.bottom<=innerHeight+1&&r.left>=0&&r.right<=innerWidth+1,ready:probe.readyState})}});observer.observe(panel,{subtree:true,attributes:true,childList:true,characterData:true})};
 }""")
 def choose(id,reset=True):
  p.locator('#simplePlayer input[type=search]').fill('QA canción '+str(id))
  if reset:p.evaluate('observe()')
  p.locator('.sp-song').first.click()
 def playing():
  p.wait_for_function("!probe.paused&&probe.currentTime>0&&document.querySelector('.sp-loading').hidden")
 choose(1);p.wait_for_function('!!gates[1]')
 assert p.locator('.sp-loading').is_visible()
 assert 'Cargando audio' in p.locator('.sp-loading').inner_text()
 # Switch while renderer is still working. A's final messages are stale.
 choose(2);p.evaluate('gates[1]()');playing()
 log=p.evaluate('logs');assert log and log[-1]['n']==100 and all(r['title']=='QA canción 2' for r in log),log
 assert all(log[i]['n']<=log[i+1]['n'] for i in range(len(log)-1)),log
 assert all(r['onscreen'] for r in log),log
 assert all(r['ready']>=2 for r in log if r['n']==100),log
 print('Switch and stale callbacks',log,flush=True)
 choose(3);p.wait_for_function("document.querySelector('.sp-status').textContent==='Fallo QA'")
 assert p.locator('.sp-loading').is_hidden() and p.locator('.sp-status').is_visible()
 choose(3);playing();assert p.evaluate('counts[3]')==2
 print('Error and retry passed',flush=True)
 choose(4);p.wait_for_function('!!gates[4]');p.evaluate('handlers.pause()')
 assert p.locator('.sp-loading').is_hidden() and 'Carga cancelada' in p.locator('.sp-status').inner_text()
 p.evaluate('gates[4]()')
 p.get_by_role('button',name='Reproducir',exact=True).click()
 playing();assert p.evaluate('counts[4]')==2
 print('Native media pause cancels loading; retry passed',flush=True)
 # Adopt a real in-progress prefetch without starting a second render. Its
 # already-completed bank progress is reflected immediately, not reset.
 p.locator('#simplePlayer header button').first.click();p.locator('#simplePlayer').wait_for(state='detached')
 p.evaluate("openQA([5,6],'qa-prefetch')")
 p.locator('.sp-song').first.click()
 p.wait_for_function('!!gates[6]&&!probe.paused&&probe.currentTime>0')
 p.evaluate('observe()');p.get_by_role('button',name='Siguiente').click()
 p.wait_for_function("!document.querySelector('.sp-loading').hidden&&parseInt(document.querySelector('.sp-loading strong').textContent)>9")
 assert p.evaluate("document.querySelector('.sp-loading-phase').textContent==='Cargando MS Basic'")
 p.evaluate('gates[6]()');playing()
 log=p.evaluate('logs');assert log and log[-1]['n']==100 and all(r['title']=='QA canción 6' for r in log),log
 assert all(log[i]['n']<=log[i+1]['n'] for i in range(len(log)-1)),log
 assert p.evaluate('counts[6]')==1
 print('Foreground adopts exact prefetch progress with one render',log[0],flush=True)
 assert not errors,errors
 b.close()
server.shutdown()
