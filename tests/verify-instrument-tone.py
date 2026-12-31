"""Exercise sample envelopes and vibrato in Chromium without additional sources."""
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
  const instruments=['flute','clarinet','trumpet','alto-sax','violin','cello','guitar'];
  const t=PulsoTimbres,a=new OfflineAudioContext(2,32000*3,32000);
  t.fallbackContext(a);
  await t.prepareScore(a,instruments,{ensemble:true});await t.analysisReady(a,instruments,15000);
  const create=a.createBufferSource.bind(a);let voices=0,vibrato=0;
  a.createBufferSource=()=>{const n=create();voices++;
   const set=n.detune.setValueCurveAtTime.bind(n.detune);
   n.detune.setValueCurveAtTime=(...args)=>{vibrato++;return set(...args)};
   return n;
  };
  for(const key of instruments){
   const event={note:{midi:60},gain:.12,release:.045};
   if(!t.play(a,60,.2,2,'guide',false,event,a.destination,key)?.o?.buffer)throw Error(key);
  }
  const b=await a.startRendering(),x=b.getChannelData(0);
  const peak=(s,e)=>x.subarray(s*32000,e*32000).reduce((a,v)=>Math.max(a,Math.abs(v)),0);
  return [voices,vibrato,peak(0,.2),peak(.2,2.1),peak(2.22,3)];
 }""")
 print(result)
 voices,vibrato,pre,body,post=result
 assert voices==7 and vibrato==5 and pre==0 and 0<body<1 and post==0
