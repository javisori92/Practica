"""Actual compatible-bank player, old compact samples and default browser autoplay.
No SF3 download is allowed in compatible mode. Use only a synthetic score.
args: CHROME QA_DIR"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,threading,http.server,functools,time
site=Path(sys.argv[2])
# Exercise all of the actual previous sample families and approximated GM programs.
programs=[0,65,66,67,56,59,57,26,32,85,73,68]
score='<score-partwise version="4.0"><work><work-title>QA compatible</work-title></work><part-list>'+''.join(f'<score-part id="P{i+1}"><part-name>Instrumento {i+1}</part-name><score-instrument id="I{i+1}"><instrument-name>Instrumento {i+1}</instrument-name></score-instrument><midi-instrument id="I{i+1}"><midi-channel>{i+1 if i<9 else i+2}</midi-channel><midi-program>{p+1}</midi-program></midi-instrument></score-part>' for i,p in enumerate(programs))+'</part-list>'
for i,p in enumerate(programs):
 score+=f'<part id="P{i+1}">'+''.join(f'<measure number="{j+1}">'+('<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' if j==0 else '')+'<note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note></measure>' for j in range(8))+'</part>'
score+='</score-partwise>'
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(1180,820)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',service_workers='block');errors=[];sf3=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  pg.route('https://raw.githubusercontent.com/musescore/MuseScore/**',lambda route:(sf3.append(route.request.url),route.abort()))
  pg.goto(f'http://127.0.0.1:{server.server_port}/');pg.set_default_timeout(30000)
  pg.locator('input[name=name]').fill('QA compatible');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.wait_for_function('window.playerQA')
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  assert pg.evaluate('PulsoTimbres.engineMode')=='compatible'
  assert pg.evaluate('PulsoTimbres.compatibleKey("baritone-sax")')=='tenor-sax'
  assert pg.evaluate('PulsoTimbres.compatibleKey("gm-26")')=='guitar'
  assert pg.evaluate('PulsoTimbres.compatibleKey("bank-1-gm-59")')=='trumpet'
  pg.evaluate('x=>playerQA.seed(x)',score)
  pg.locator('#homePage [data-flow=player]').click();pg.locator('#pieces [data-piece]').filter(has_text='QA compatible').click();pg.wait_for_function('playerQA.state().all')
  pg.evaluate('playerQA.setView("roll")')
  assert pg.evaluate('playerQA.state().colors')==len(programs)
  start=time.monotonic();pg.locator('#playerPlay').click();pg.wait_for_function('playerQA.state().playing',timeout=30000)
  elapsed=time.monotonic()-start;peak=0
  for i in range(15):
   pg.wait_for_timeout(120);st=pg.evaluate('playerQA.state()');peak=max(peak,st['meter']['peak'])
  assert st['events']==len(programs)*8 and st['playing'] and st['beat']>.5 and peak>.0001 and not st['native'],(st,peak,errors)
  assert len(sf3)==0 and not errors,(sf3,errors)
  print('PASS default compatible bank, entire ensemble, real post-limiter audio, no SF3 request',w,h,'startup',round(elapsed,2),'seconds','peak',round(peak,5),'events',st['events'],flush=True)
  pg.locator('#playerPlay').click();pg.wait_for_function('!playerQA.state().playing')
  if w==390:
   pg.locator('#playerOptions').click()
   pg.locator('#playerAudioEngineChoice').select_option('complete')
   assert pg.evaluate('PulsoTimbres.engineMode')=='complete'
   pg.locator('#playerOptionsDone').click()
   pg.locator('#playerPlay').click()
   pg.wait_for_function('playerQA.state().playing',timeout=30000)
   peak=0
   for i in range(10):
    pg.wait_for_timeout(120);st=pg.evaluate('playerQA.state()');peak=max(peak,st['meter']['peak'])
   assert len(sf3)>0 and peak>.0001 and not st['native'] and 'compatible' in st['status'],(sf3,peak,st,errors)
   print('PASS optional full-bank request fails safely; compatible audio continues',len(sf3),'peak',round(peak,5),flush=True)
   pg.locator('#playerPlay').click();pg.wait_for_function('!playerQA.state().playing')
   pg.locator('#playerOptions').click();pg.locator('#playerAudioEngineChoice').select_option('compatible');pg.locator('#playerOptionsDone').click()
   assert pg.evaluate('PulsoTimbres.engineMode')=='compatible'
  # A device-level selection is persistent; a reload must not erase the user's choice.
  pg.evaluate('PulsoTimbres.setEngineMode("complete")');pg.reload();pg.wait_for_function('window.playerQA');assert pg.evaluate('PulsoTimbres.engineMode')=='complete'
  pg.evaluate('PulsoTimbres.setEngineMode("compatible")');pg.reload();pg.wait_for_function('window.playerQA');assert pg.evaluate('PulsoTimbres.engineMode')=='compatible'
  pg.close()
 b.close()
server.shutdown()
