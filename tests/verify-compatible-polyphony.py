"""Measure actual PCM of simultaneous short notes, with one offline channel per instrument."""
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
 names=sorted(x.stem for x in (site/'sounds/msbasic-v1').glob('*.json'))
 assert len(names)>=22
 result=p.evaluate("""async ids=>{
  const rate=32000,a=new OfflineAudioContext(ids.length,rate,rate),t=PulsoTimbres;
  const merger=a.createChannelMerger(ids.length);merger.connect(a.destination);
  await t.prepareScore(a,['piano'],{ensemble:true});
  await t.analysisReady(a,['piano'],10000);
  const six=['piano','flute','violin','clarinet','trumpet','cello'];
  await t.prepareScore(a,six,{ensemble:true});await t.analysisReady(a,six,10000);
  const missing=six.filter(id=>t.activeBank(a,id)!=='msbasic');
  await t.prepareScore(a,ids,{ensemble:true});await t.analysisReady(a,ids,10000);
  ids.forEach((id,i)=>{
   const bus=a.createGain();bus.connect(merger,0,i);
   for(const [at,kind] of [[0,'guide'],[.4,'accomp:'+id]]){
    const voice=t.play(a,64,at,.05,kind,false,{gain:1,sampleVelocity:88},bus,id);
    if(!voice?.o.buffer||t.activeBank(a,id)!=='msbasic')missing.push(id);
   }
  });
  const bytes=t.qualityStats(a).reduce((sum,b)=>sum+b.bytes,0);
  const output=await a.startRendering();
  const levels=ids.flatMap((id,i)=>[0,.4].map(at=>{
   const pcm=output.getChannelData(i).slice(at*rate,(at+.05)*rate);
   return [id,at,10*Math.log10(Math.max(1e-14,pcm.reduce((s,v)=>s+v*v,0)/pcm.length))];
  }));
  await t.prepareScore(a,['piano'],{ensemble:true});await t.analysisReady(a,['piano'],10000);
  const restored=t.qualityStats(a).some(b=>b.decoded===69);
  return {missing,bytes,levels,restored};
 }""",names)
 assert not result['missing'],result
 assert result['bytes']<=80*1024*1024 and result['restored'],result
 for instrument,start,db in result['levels']:
  assert db>-60,(instrument,start,db)
 print('PASS',len(names),'simultaneous instruments, 50 ms, guide and backing, bytes',result['bytes'],'quietest RMS dBFS',min(r[2] for r in result['levels']))
 b.close()
server.shutdown()
