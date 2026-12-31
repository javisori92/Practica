"""Check cold offline timbres, live on-demand velocity layers and instrument coverage."""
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
  const t=PulsoTimbres,roots=[52,56,60,64,68],levels=[52,88,112];
  const a=new OfflineAudioContext(2,32000,32000);
  t.fallbackContext(a);
  const events=roots.flatMap(midi=>levels.map(velocity=>({note:{midi,timbre:'piano',playback:{velocity}}})));
  if(!await t.prepareRender(a,events))throw Error('Missing render bank');
  const distinct=(ctx,midi)=>new Set(levels.map(sampleVelocity=>t.play(ctx,midi,0,.2,'guide',false,{sampleVelocity},ctx.destination,'piano').o.buffer)).size;
  if(roots.some(midi=>distinct(a,midi)!==3))throw Error('Wrong layer');
  const keys=['piano','flute','violin','clarinet','trumpet','cello'];
  const b=new OfflineAudioContext(2,32000,32000);await t.prepareScore(b,keys,{ensemble:true});
  await t.preload(b,events.map(e=>({midi:e.note.midi,timbre:'piano',expression:e})));
  for(let i=0;i<80&&t.qualityStats(b).find(x=>x.layers.length===3)?.decoded<33;i++)await new Promise(r=>setTimeout(r,50));
  if(roots.some(midi=>distinct(b,midi)!==3)||keys.some(id=>t.activeBank(b,id)!=='msbasic'))throw Error('Lost sample');
  // Four requests across different banks should share one decoder budget.
  const proto=BaseAudioContext.prototype,decode=proto.decodeAudioData;
  let active=0,peak=0,total=0;
  proto.decodeAudioData=function(...args){
    total++;peak=Math.max(peak,++active);
    return decode.apply(this,args).finally(()=>active--);
  };
  const batch=keys.slice(1).flatMap(timbre=>[48,55,62,69].flatMap(midi=>[64,100].map(sampleVelocity=>({midi,timbre,expression:{sampleVelocity}}))));
  await t.preload(b,batch);
  for(let i=0;i<120&&active;i++)await new Promise(r=>setTimeout(r,50));
  proto.decodeAudioData=decode;
  if(total<5||active||peak>4)throw Error(JSON.stringify({total,active,peak}));
  return [t.qualityStats(a)[0].decoded,t.qualityStats(b).reduce((sum,x)=>sum+x.bytes,0),peak,total];
 }""")
 assert result[0]==15 and result[1]<=80*1024*1024,result
 print('PASS 15 distinct piano samples, six simultaneous banks, PCM bytes',result[1],'peak concurrent decoders',result[2],'of',result[3])
