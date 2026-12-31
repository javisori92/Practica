"""Measure the compatible piano damper envelope and its final sample."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
site=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio','--autoplay-policy=no-user-gesture-required'])
 p=b.new_page(service_workers='block')
 p.goto(f'http://127.0.0.1:{server.server_port}/')
 p.wait_for_function('window.PulsoTimbres')
 result=p.evaluate("""async()=>{
  const t=PulsoTimbres,a=new OfflineAudioContext(2,2*32000,32000);
  t.fallbackContext(a);
  await t.prepareScore(a,['piano'],{ensemble:true});await t.analysisReady(a,['piano'],15000);
  const merger=a.createChannelMerger(2);merger.connect(a.destination);
  for(let i=0;i<2;i++){
   const bus=a.createGain();bus.connect(merger,0,i);
   const note={midi:60,duration:.5,beat:0,playback:{velocity:88,measuredVelocity:true,sustainUntil:1.6,pedalDepth:i?72:120}};
   const clock={secAt:t=>t},event=PracticaAccompaniment.harmonicPlan(PulsoPlayback.plan([note],clock.secAt,2),{clock,endBeat:2}).events[0];
   if(!event.pianoTone||event.end!==1.6)throw Error('damper');
   const n=t.play(a,60,0,1.6,'guide',false,event,bus,'piano');
   if(!n?.o?.buffer)throw Error('sample');
  }
  const b=await a.startRendering(),x=b.getChannelData(0),y=b.getChannelData(1);
  function rms(a,s,e){let n=0;for(let i=s*32000;i<e*32000;i++)n+=a[i]**2;return Math.sqrt(n/((e-s)*32000))}
  return [rms(x,.02,.1),rms(y,.02,.1),rms(x,1,1.35),rms(y,1,1.35),rms(x,1.61,2),rms(y,1.61,2)];
 }""")
 print(result)
 a,b,c,d,e,f=result
 assert a>.0001 and abs(b/a-1)<.05 and c>d*1.25>0 and max(e,f)<1e-6
