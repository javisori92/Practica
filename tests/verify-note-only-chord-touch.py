"""Actual native contact handlers and note-only target UI, synthetic exercise."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
# Insert the synthetic fixture entry point into the app closure only in
# the localhost test response. No shipping source changes or fake input path.
HARNESS="""
window.qaBegin=()=>{
 piece={id:'qa-chord-note-mode',title:'QA acorde',bpm:120,meter:[4,4],tracks:[{name:'Piano',notes:[{midi:60,beat:0,duration:1},{midi:64,beat:0,duration:1},{midi:67,beat:0,duration:1},{midi:69,beat:1,duration:1}]}]};
 part=0;input='touch';level='notes';view='roll';flowMode='lesson';instrumentId='piano';segment='all';
 prepNotes();go('practice');setFocus(true);renderKeyboard();syncPianoHeight(true);
 getAudio=()=>null;playTone=()=>null;
 session={level:'notes',input:'touch',step:0,accepted:new Set(),actual:[],held:new Map(),start:now(),beatSeconds:.5,rollSparkQueue:[]};
 showTarget();
};
window.qaState=()=>({step:session.step,accepted:session.accepted.size,completed:session.actual.filter(e=>e.notesChordAccepted).length,native:practiceNativeTouch,actual:session.actual.map(e=>e.midi),page,input,view,flowMode,tactile:tactilePerformance(),introAwaiting,preparingIntroStart,points:pointers.size,contacts:nativeContacts.size});
"""
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def do_GET(self):
  if self.path.split('?')[0] in ('/','/index.html'):
   data=(base/'index.html').read_text().replace('function captureOn(m,t,tag,meta=null){',HARNESS+'function captureOn(m,t,tag,meta=null){',1).encode()
   self.send_response(200);self.send_header('Content-Type','text/html');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
  # Minimal local QA copies may omit unchanged assets. Prefer the actual
  # file in dist; fall back to the same unchanged local baseline asset.
  if self.path.split('?')[0]=='/piano-timing.js' and not (base/'piano-timing.js').exists():
   fallback=base.parent.parent/'practica165/dist/piano-timing.js'
   if fallback.exists():
    data=fallback.read_bytes();self.send_response(200);self.send_header('Content-Type','application/javascript');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
  return super().do_GET()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(12000)
 p.locator('input[name=name]').fill('QA Acordes');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
 if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
 p.wait_for_function("!!window.PracticaScoreFiles && typeof window.PulsoScore?.heldChord==='function'")
 p.evaluate('qaBegin()')
 k=p.locator('#keyboard');k.wait_for();k.scroll_into_view_if_needed();p.wait_for_timeout(300)
 assert p.evaluate('qaState().native')
 cdp=p.context.new_cdp_session(p)
 def point(m,i):
  r=k.locator(f'[data-midi="{m}"]').bounding_box()
  assert r
  return {'x':r['x']+r['width']/2,'y':r['y']+r['height']*.85,'id':i,'radiusX':3,'radiusY':3}
 def touch(t,pts):
  cdp.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':pts});p.wait_for_timeout(80)
 pts=[point(60,1),point(64,2),point(67,3)]
 for pt in pts:
  touch('touchStart',[pt]);touch('touchEnd',[])
  assert p.evaluate('qaState().step')==0
  assert p.evaluate('qaState().accepted')==0
 assert p.locator('#nextPill').inner_text().count('·')==2
 assert 'a la vez' in p.locator('#status').inner_text(),(p.locator('#status').inner_text(),p.evaluate('qaState()'),pts,p.evaluate("pts=>pts.map(q=>document.elementFromPoint(q.x,q.y)?.outerHTML.slice(0,200))",pts),errors)
 touch('touchStart',[pts[0]]);p.wait_for_timeout(300)
 touch('touchStart',pts[:2]);p.wait_for_timeout(200)
 assert p.evaluate('qaState().step')==0 and p.evaluate('qaState().accepted')==2
 touch('touchStart',pts)
 assert p.evaluate('qaState().step')==1
 assert p.evaluate('qaState().completed')==3
 assert p.locator('#engravedFeedback').get_attribute('data-result')=='corrected'
 touch('touchEnd',[])
 assert not errors,errors
 print('PASS native three-contact touch: sequential releases refused, staggered concurrent held chord accepted, target resumes, corrected feedback',flush=True)
 p.close();b.close()
server.shutdown()
