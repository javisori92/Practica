"""Actual app selection and player controls, synthetic score only, real local MS Basic."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,tempfile,threading,http.server,functools,time
site=Path(sys.argv[2]);font=Path(sys.argv[3])
score='<score-partwise version="4.0"><work><work-title>QA Ensemble</work-title></work><part-list><score-part id="P1"><part-name>Flute</part-name><score-instrument id="I1"><instrument-name>Flute</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>74</midi-program></midi-instrument></score-part><score-part id="P2"><part-name>Oboe</part-name><score-instrument id="I2"><instrument-name>Oboe</instrument-name></score-instrument><midi-instrument id="I2"><midi-channel>2</midi-channel><midi-program>69</midi-program></midi-instrument></score-part></part-list>'
for id,step in [('P1','C'),('P2','E')]:
 score+=f'<part id="{id}">'+''.join(f'<measure number="{i}">'+('<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' if i==1 else '')+f'<note><pitch><step>{step}</step><octave>4</octave></pitch><duration>2</duration><type>half</type></note><note><pitch><step>G</step><octave>4</octave></pitch><duration>2</duration><type>half</type></note></measure>' for i in range(1,5))+'</part>'
score+='</score-partwise>'
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h,mobile,realtime in [(390,844,True,True),(1180,820,True,False),(1440,900,False,False)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=mobile,is_mobile=mobile,user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1' if mobile else None,service_workers='block');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('console',lambda e:print('console',e.type,e.text[:170],flush=True) if e.type in ('warning','error') and '404' not in e.text else None)
  pg.route('https://raw.githubusercontent.com/musescore/MuseScore/**',lambda route:route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/octet-stream'},path=font))
  pg.goto(f'http://127.0.0.1:{server.server_port}/');pg.set_default_timeout(12000)
  pg.locator('input[name=name]').fill('QA Ensemble');pg.locator('select[name=instrument]').select_option('trumpet');pg.get_by_role('button',name='Crear usuario').click();pg.wait_for_function('window.playerQA',timeout=20000)
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  pid=pg.evaluate('x=>playerQA.seed(x)',score)
  pg.locator('#homePage [data-flow=player]').click()
  pg.locator('#pieces [data-piece]').filter(has_text='QA Ensemble').click()
  pg.wait_for_function('playerQA.state().all',timeout=20000)
  st=pg.evaluate('playerQA.state()');print('entry',w,h,st,flush=True)
  assert st['all'] and st['inst']=='piano' and st['colors']==2 and st['notes']==16 and st['source']=='Todos los instrumentos'
  assert pg.evaluate('playerQA.sourceParts()')==2
  if w==390:
   pg.evaluate('playerQA.setView("staff")');pg.evaluate("()=>{const e=document.getElementById('engravedMotion');e.value='systems';e.dispatchEvent(new Event('change'));}")
   pg.wait_for_function('playerQA.engraving()==="ready" && !document.getElementById("engravedVertical").hidden',timeout=90000)
   pg.evaluate("()=>{const e=document.getElementById('engravedMotion');e.value='flow';e.dispatchEvent(new Event('change'));}")
   pg.wait_for_function('playerQA.engraving()==="ready" && !document.getElementById("engravedScore").hidden',timeout=90000)
   print('PASS entire 2-part original source, both engraved modes',flush=True)
  pg.evaluate('playerQA.setView("roll")');assert pg.locator('#playerTrackLegend').is_visible()
  assert pg.evaluate('playerQA.clip()')['lanes']==2
  pg.evaluate('PulsoTimbres.setEngineMode("complete")');pg.evaluate('playerQA.forceNative('+('false' if realtime else 'true')+')')
  # The exact native WAV cannot apply inferred pedal/articulation. Make
  # original-only policy explicit when exercising the native route.
  pg.evaluate('v=>PracticaOutput.commit({...PracticaOutput.get(),expressive:v,pedalMode:v?"automatic":"written"})',realtime)
  pg.locator('#playerPlay').click()
  pg.wait_for_function('playerQA.state().playing',timeout=100000)
  # observe actual playback clock and real post-limiter meter, not a stub
  peak=0
  for i in range(30):
   pg.wait_for_timeout(100);st=pg.evaluate('playerQA.state()');peak=max(peak,st['meter']['peak'])
  print('playback',w,h,st,'peak',peak,flush=True)
  assert st['playing'] and st['beat']>.5 and peak>.0001,(st,peak,errors)
  if realtime:assert st['events']==16 and not st['native'],st
  else:assert st['native'],st
  pg.locator('#playerPlay').click();pg.wait_for_function('!playerQA.state().playing')
  assert not errors,errors
  pg.close()
 b.close()
server.shutdown()
