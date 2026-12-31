from playwright.sync_api import sync_playwright
from pathlib import Path
import os
import threading,functools,http.server,struct
root=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def handle(self):
  try:super().handle()
  except (BrokenPipeError,ConnectionResetError):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=os.environ.get('PRACTICA_QA_SITE',str(root/'dist'))));threading.Thread(target=server.serve_forever,daemon=True).start()
def note(step,octave,dur=4):
 return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>{dur}</duration><voice>1</voice><type>whole</type></note>'
def part(id, pitches, tempo=False):
 measures=[]
 for i,p in enumerate(pitches):
  attrs="<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>" if i==0 else ""
  direction=f'<direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>{120 if i==0 else 90}</per-minute></metronome></direction-type><sound tempo="{120 if i==0 else 90}"/></direction>' if tempo else ""
  measures.append(f'<measure number="{i+1}">{attrs}{direction}{note(*p)}</measure>')
 return f'<part id="{id}">'+''.join(measures)+'</part>'
xml='<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>QA viento piano</work-title></work><part-list><score-part id="P1"><part-name>Trumpet</part-name><score-instrument id="I1"><instrument-name>Trumpet</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>57</midi-program></midi-instrument></score-part><score-part id="P2"><part-name>Piano</part-name><score-instrument id="I2"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I2"><midi-channel>2</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list>'+part("P1",[("C",5),("D",5)],True)+part("P2",[("C",3),("D",3)])+'</score-partwise>'
# User-provided analog: original synthetic format-1 file, separate channels.
def vlq(n):
 r=[n&127];n>>=7
 while n:r.insert(0,(n&127)|128);n>>=7
 return bytes(r)
def trk(rows):
 body=b'';last=0
 for tick,data in rows:body+=vlq(tick-last)+bytes(data);last=tick
 return b'MTrk'+struct.pack('>I',len(body))+body
tempo=trk([(0,[0xff,0x51,3,7,161,32]),(1920,[0xff,0x51,3,10,44,43]),(3840,[0xff,0x2f,0])])
def part_midi(channel,prog,pitches):
 rows=[(0,[0xc0+channel,prog])]
 for i,m in enumerate(pitches):rows.extend([(i*1920,[0x90+channel,m,80]),((i+1)*1920,[0x80+channel,m,0])])
 rows.append((3840,[0xff,0x2f,0]));return trk(rows)
midi=b'MThd'+struct.pack('>IHHH',6,1,3,480)+tempo+part_midi(0,56,[70,72])+part_midi(1,0,[48,50])
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXE'),headless=True,args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
 p=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
 errors=[]
 p.on('pageerror',lambda e:(errors.append(str(e)),print('PAGEERROR',e,flush=True)))
 p.route('https://**',lambda route:route.abort())
 html=(root/'dist/index.html').read_text()
 start=html.index('window.PracticaAppReady=(async () => {')
 end=html.rfind('\n})();',start,html.index('<section class="guide-editor-score">'))
 assert end>start
 html=html[:end]+'\nwindow.qaEval=(expression,arg)=>eval(expression);'+html[end:]
 p.route('http://127.0.0.1:'+str(server.server_port)+'/',lambda route:route.fulfill(body=html,content_type='text/html'))
 p.goto('http://127.0.0.1:'+str(server.server_port)+'/',wait_until='domcontentloaded')
 p.wait_for_function('typeof window.qaEval === "function"')
 if p.get_by_placeholder('Tu nombre').is_visible():
  p.get_by_placeholder('Tu nombre').fill('QA Viento')
  p.locator('select:visible').last.select_option(label='Trompeta en Si♭')
  p.get_by_role('button',name='Crear usuario').click()
  p.wait_for_timeout(800)
 p.wait_for_function('typeof window.qaEval === "function"')
 ev=lambda expression:p.evaluate("arg=>qaEval(arg)",expression)
 wait=lambda expression:p.wait_for_function("arg=>qaEval(arg)",arg=expression,timeout=20000)
 print("preimport",ev("({profileInstrument,flowMode,page,available:typeof PulsoImport})"),flush=True)
 x=p.evaluate("""data=>qaEval(`(async()=>{const bytes=Uint8Array.from(arg);const f=new File([bytes],'qa.mid',{type:'audio/midi'});const x=await PulsoImport.read(f);window.qaId=x.id;await PulsoEngrave.remember(x.id,{format:'midi',bytes});pieces.push(x);window.qaSource=x;return x.tracks.map(t=>[t.name,t.soundInstrument])})()`,data)""",list(midi))
 print("imported",x,flush=True)
 ev("""(()=>{window.qaAudio=[];window.qaMic=0;window.qaStored=JSON.stringify(records);if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>{qaMic++;throw Error('mic prohibited')};PulsoTimbres.prepareScore=async()=>true;PulsoTimbres.analysisReady=async()=>null;PulsoTimbres.preload=async()=>{};PulsoTimbres.preflight=async()=>null;PulsoTimbres.estimateTone=()=>({});window.qaPlayOrig=PulsoTimbres.play;PulsoTimbres.play=(ctx,m,t,d,kind,held,e,dest,id)=>{qaAudio.push({m,t,d,kind,id});return null};})()""")
 ev("beginFlow('lesson')")
 p.locator('[data-piece="'+p.evaluate('qaId')+'"]').first.click(force=True)
 msg=p.get_by_role('button',name='Tocar con Trompeta en Si♭')
 try:msg.wait_for(state='visible',timeout=2000);msg.click()
 except:pass
 p.locator('#freeBackingMode').wait_for(state='visible',timeout=20000)
 print("available",ev("({piece:piece.title,part,rows:freeBackingRows().map(t=>[t.name,t.timbre]),view,notes:notes.map(n=>n.midi),flowMode})"),flush=True)
 p.locator('#freeBackingMode').click()
 assert p.locator('#micRequest').is_hidden()
 assert p.locator('#tempoPanel').is_visible()
 p.locator('#bpm').fill('60')
 p.locator('#bpm').dispatch_event('change')
 p.locator('#setupStart').click()
 wait('hearing?.freeBacking===true')
 print("playing",ev("({session,free:hearing.freeBacking,beat4:hearing.secAt(4),beat8:hearing.secAt(8),events:hearing.events.map(e=>({m:e.note.midi,backing:!!e.backing,on:e.on,end:e.end})),mic:qaMic})"),flush=True)
 assert ev("!session&&hearing.freeBacking&&qaMic===0&&hearing.events.length===2&&hearing.events.every(e=>e.backing&&[48,50].includes(e.note.midi))&&Math.abs(hearing.secAt(4)-4)<.001&&Math.abs(hearing.secAt(8)-9.33333)<.01")
 wait('timeBeat>.25')
 p.locator('#start').click()
 assert ev('!hearing&&guidePausedBeat>0&&session===null')
 paused=ev('guidePausedBeat')
 p.locator('#start').click()
 wait('hearing?.freeBacking')
 assert abs(ev('hearing.from')-paused)<.05
 p.locator('#stop').click()
 assert ev('!hearing&&guidePausedBeat===null&&!session&&timeBeat===0&&qaMic===0&&qaStored===JSON.stringify(records)')
 p.locator('#exitFocus').click()
 p.locator('[data-pract-mode="notes"]').click()
 assert p.locator('#micRequest').is_visible()
 assert not errors,errors
 print('PASS free backing, only piano, tempo curve, pause/resume/stop, no mic, no score',flush=True)
 b.close()
