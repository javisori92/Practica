"""Lossless cache, prompt next, lyrics and mix invalidation. Synthetic PCM only."""
from pathlib import Path
import sys,threading,http.server,functools
from playwright.sync_api import sync_playwright
site=Path(sys.argv[2])
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(site)))
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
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
   if(model.id===3&&!window.finish)await new Promise(r=>window.finish=r);
   const a=new Float32Array(32000*8);for(let i=0;i<a.length;i++)a[i]=.08*Math.sin(i*.057);
   return {numberOfChannels:2,length:a.length,getChannelData:()=>a}
  }};
  window.openQA=()=>PracticaSimple.open({user:'qa',list:[1,2,3].map(id=>({id,title:'Test '+id,arcadeMidiNative:true})),
   prepare:async s=>({nativeMidi:{id:s.id,mix},analysisKey:'qa'+s.id,duration:8}),
   duration:()=>8,favorites:()=>[],lyrics:()=>[[0,'Texto'],[2,' de prueba']],remember(){},close(){}});
  openQA();
 }""")
 p.set_default_timeout(15000)
 def play():
  p.locator('.sp-song').first.click()
  p.wait_for_function('probe.currentTime>0 && !probe.paused')
  return p.evaluate('probe.currentTime')
 play()
 p.wait_for_function('!!window.finish')
 for w,h in [(390,844),(1024,768),(1366,800),(844,390)]:
  p.set_viewport_size(dict(width=w,height=h))
  for selector in ('.sp-karaoke-toggle','.pr-karaoke'):
   box=p.locator(selector).bounding_box()
   assert box and box['y']+box['height']<=p.locator('.sp-time').bounding_box()['y']+1
 p.get_by_role('button',name='Siguiente').click()
 p.wait_for_function('probe.currentTime>0 && !probe.paused && document.querySelector(".sp-info strong").textContent==="Test 2"')
 p.evaluate('finish()')
 p.wait_for_function("async()=> (await (await caches.open('practica-listening-wav-v1')).keys()).length>=2")
 def reopen():
  p.evaluate("simplePlayer.close()")
  p.wait_for_selector('#simplePlayer',state='detached')
  p.evaluate('openQA()')
 reopen()
 p.evaluate('window.started=performance.now()')
 play()
 print('Cached click to running (ms)',p.evaluate('performance.now()-started'))
 assert p.evaluate('calls.filter(x=>x===1).length')==1
 p.evaluate('mix=2')
 reopen()
 play()
 assert p.evaluate('calls.filter(x=>x===1).length')==2
 assert not errors,errors
 print('PASS cache, mix invalidation, next during preload and lyrics')
