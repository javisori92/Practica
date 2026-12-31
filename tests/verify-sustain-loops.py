"""Check or print the MS Basic v1 loop calibration. Run with Chromium, dist and optionally --generate."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys,json,statistics,math
site=Path(sys.argv[2])
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
http.server.ThreadingHTTPServer.request_queue_size=100
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(site)))
threading.Thread(target=s.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{s.server_port}/'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(service_workers='block');p.on('pageerror',lambda e: print('ERR',str(e)[:160]))
 p.goto(url)
 p.wait_for_function('window.PulsoTimbres&&window.PracticaOutput')
 data={}
 for key in ['alto-sax','flute','violin','clarinet','trumpet','cello','tuba','recorder','ocarina','tenor-sax','trombone','oboe','bassoon','french-horn','piccolo','organ']:
  roots=[int(k) for k in json.load(open(site/('sounds/msbasic-v1/'+key+'.json')))['samples']]
  row=p.evaluate("""async ([key,roots])=>{
   const rate=32000,t=PulsoTimbres,vs=[64,100],slot=rate*1.35;
   const a=new OfflineAudioContext(2,slot*(roots.length*vs.length*2+1),rate),test=[];
   await t.prepareScore(a,[key],{ensemble:true});await t.analysisReady(a,[key],15000);
   for(const midi of roots)for(const velocity of vs){
    const sample=slot*2*test.length;
    const src=at=>t.play(a,midi,at,1.30,'guide',false,{sampleVelocity:velocity,gain:1},a.destination,key).o;
    const initial=src(sample/rate),alt=src((sample+slot)/rate);
    if(!initial.loop||!alt.loop||initial.playbackRate.value!==1)throw Error('Missing loop '+key+' '+midi);
    const actual=alt.loopEnd;
    const hz=440*2**((midi-69)/12);
    initial.loopEnd=.4+Math.max(2,Math.floor(Math.min(.64,initial.buffer.duration-.51)*hz))/hz;
    const buf=initial.buffer,r=buf.sampleRate,si=Math.floor(initial.loopStart*r),ei=Math.floor(initial.loopEnd*r),w=Math.ceil(r*.005);
    const ch=Array.from({length:buf.numberOfChannels},(_,c)=>buf.getChannelData(c));
    const diff=k=>{let sum=0,base=0;for(const x of ch)for(let f=-w;f<w;f++){const l=x[si+f],h=x[k+f];sum+=(l-h)**2;base+=(l*l+h*h)*.5}return Math.sqrt(sum/Math.max(1e-14,base))};
    const raw=diff(ei);let best=Infinity,idx=ei;
    const maxAdjust=Math.round(.020*r);
    for(let i=ei-maxAdjust;i<=ei+maxAdjust;i++){
     let zd=0,base=0;
     for(const x of ch){
       const left=x[i-1]-x[i-2],right=x[si+1]-x[si];
       zd+=(x[i-1]-x[si]+.5*(left+right))**2+(left-right)**2*.2;
       for(let j=-16;j<=16;j++)base+=(x[i+j+1]-x[i+j])**2+(x[si+j+1]-x[si+j])**2;
     }
     const z=diff(i)+.08*Math.sqrt(zd/(base/66+1e-14));if(z<best){best=z;idx=i}
    }
    alt.loopEnd=idx/r;
    test.push({actual,midi,velocity,raw,best:diff(idx),amount:(idx-ei)/r*1000,sample,orig:initial.loopEnd,alt:alt.loopEnd});
   }
   const output=await a.startRendering();
   const channels=[output.getChannelData(0),output.getChannelData(1)];
   function jump(at){
    let sig=0,base=0,n=0;
    for(const x of channels){
      for(let f=-Math.round(rate*.01);f<Math.round(rate*.01);f++){const i=at+f,step=(x[i]-x[i-1])**2;
       if(f>=-2&&f<=2)sig=Math.max(sig,step);else {base+=step;n++;}
      }
    }
    return Math.sqrt(sig/(base/n+1e-14));
   }
   for(const e of test){
    e.rawJump=jump(e.sample+Math.round(e.orig*rate));
    e.newJump=jump(e.sample+slot+Math.round(e.alt*rate));
    let err=0;
    for(const x of channels)for(let i=e.sample;i<e.sample+Math.round(.96*rate);i++)err=Math.max(err,Math.abs(x[i]-x[i+slot]));
    e.err=err;
   }
   return test;
  }""",[key,roots])
  data[key]=row
  def st(l):return [round(f(l),3) for f in (statistics.median,max)] if l else []
  if '--generate' not in sys.argv:
   for e in row:assert abs(e['actual']-e['alt'])<1e-7,(key,e)
  print(key,len(row),'jump',st([x['rawJump'] for x in row]),'->',st([x['newJump'] for x in row]),'beforeloop diff',max(x['err'] for x in row),flush=True)
 if '--generate' in sys.argv:
  table={}
  for k,rows in data.items():
   table[k]={}
   for r in rows:table[k].setdefault(r['midi'],[]).append(round(r['alt']*32000))
  print('TABLE',json.dumps(table,separators=(',',':')))
 allnotes=sum(data.values(),[])
 print('Total',len(allnotes))
 for metric in ['raw','best','rawJump','newJump']:
  arr=[n[metric] for n in allnotes];print(metric,st(arr),'>5',sum(x>5 for x in arr),'>10',sum(x>10 for x in arr))

 assert statistics.median(n['best'] for n in allnotes)<.5*statistics.median(n['raw'] for n in allnotes)
 assert max(n['err'] for n in allnotes)<.00001
