"""Real FluidSynth SF3 worklet and native licensed bank; synthetic isolated notes only."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import http.server,threading,functools,sys
D=Path(__file__).resolve().parents[1]/'dist'
font=Path(sys.argv[2])
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def do_GET(self):
  if self.path=='/':
   body=b'<!doctype html><meta charset="utf-8"><title>MS Basic synthetic test</title>'
   self.send_response(200);self.send_header('Content-type','text/html');self.end_headers();self.wfile.write(body)
  else:super().do_GET()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(D)))
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--autoplay-policy=no-user-gesture-required','--mute-audio'])
 p=browser.new_page();p.on('console',lambda msg:print('console:',msg.type,msg.text[:160],flush=True) if msg.type in ['error','warning'] else None)
 p.on('pageerror',lambda e:print('page error:',str(e)[:200],flush=True))
 url=f'http://127.0.0.1:{server.server_port}/'
 p.route('https://raw.githubusercontent.com/musescore/MuseScore/**',lambda route:route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/octet-stream'},path=font))
 p.goto(url)
 p.add_script_tag(url=url+'msbasic-engine.js')
 info=p.evaluate('''async()=>{const a=window.a=new AudioContext();await a.resume();const monitorCode=`class Measure extends AudioWorkletProcessor{constructor(){super();this.tests=[];this.port.onmessage=e=>this.tests.push({...e.data,peak:0});}process(inputs,outputs){const lane=inputs[0]||[];for(const t of this.tests){if(currentFrame+128>t.start&&currentFrame<t.end){const lo=Math.max(0,t.start-currentFrame),hi=Math.min(128,t.end-currentFrame);for(const data of lane)for(let i=lo;i<hi;i++)t.peak=Math.max(t.peak,Math.abs(data[i]));}if(currentFrame+128>=t.end){this.port.postMessage({id:t.id,peak:t.peak});t.done=true;}}this.tests=this.tests.filter(t=>!t.done);return true;}}registerProcessor('measure-msbasic',Measure)`;const u=URL.createObjectURL(new Blob([monitorCode],{type:'text/javascript'}));await a.audioWorklet.addModule(u);URL.revokeObjectURL(u);const out=window.out=new AudioWorkletNode(a,'measure-msbasic',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2]});out.connect(a.destination);const ok=await PracticaMSBasic.prepare(a,out)&&await PracticaMSBasic.prime(a,[0,67,26,59,85].map(program=>({bank:0,program})).concat({bank:128,program:0}));return {ok,presets:PracticaMSBasic.presets().length,actual:[0,26,32,56,57,59,65,66,67,85].map(p=>PracticaMSBasic.hasPreset(a,p)),drums:PracticaMSBasic.hasPreset(a,0,128),allGM:Array.from({length:128},(_,p)=>PracticaMSBasic.hasPreset(a,p)).every(Boolean)}}''')
 print(info,flush=True);assert info['ok'] and all(info['actual']) and info['drums'] and info['allGM'] and info['presets']>=128,info
 result=p.evaluate('''async()=>{const results=[];let serial=0;for(const [program,bank,note] of [[0,0,60],[67,0,65],[26,0,64],[59,0,60],[85,0,60],[0,128,36],[0,128,42],[0,0,60]]){const t=a.currentTime+.12,id=++serial;const measured=new Promise(resolve=>{out.port.onmessage=e=>{if(e.data.id===id)resolve(e.data.peak)}});out.port.postMessage({id,start:Math.round(t*a.sampleRate),end:Math.round((t+.28)*a.sampleRate)});const h=PracticaMSBasic.play(a,{program,bank,note,time:t,duration:.23,velocity:85,output:out,gain:0.65});if(!h)throw Error('Missing preset '+program);const peak=await measured;h.o.stop();results.push([program,bank,note,peak]);}await new Promise(r=>setTimeout(r,1600));const t=a.currentTime+.25,id=++serial,measured=new Promise(resolve=>{out.port.onmessage=e=>{if(e.data.id===id)resolve(e.data.peak)}});out.port.postMessage({id,start:Math.round(t*a.sampleRate),end:Math.round((t+.25)*a.sampleRate)});const canceled=PracticaMSBasic.play(a,{program:0,bank:0,note:60,time:t,duration:.23,velocity:85,output:out,gain:.65});canceled.o.stop();const afterCancel=await measured;return {results,afterCancel}}''')
 print(result,flush=True);assert all(x[3]>.001 for x in result['results']) and result['afterCancel']<.002,result
 print('PASS genuine SF3, distinct program/kit, audible nonzero synthetic notes, cancellable handles',flush=True)
 p.evaluate('a.close()');browser.close()
server.shutdown()
