"""Actual compatible-bank player, old compact samples and default browser autoplay.
No SF3 download is allowed in compatible mode. Use only a synthetic score.
args: CHROME QA_DIR"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,threading,http.server,functools,time
site=Path(sys.argv[2])
# Three distinct instrument registers to exercise listening and keyboard focus.
programs=[0,56,73]
score='<score-partwise version="4.0"><work><work-title>QA compatible</work-title></work><part-list>'+''.join(f'<score-part id="P{i+1}"><part-name>Instrumento {i+1}</part-name><score-instrument id="I{i+1}"><instrument-name>Instrumento {i+1}</instrument-name></score-instrument><midi-instrument id="I{i+1}"><midi-channel>{i+1 if i<9 else i+2}</midi-channel><midi-program>{p+1}</midi-program></midi-instrument></score-part>' for i,p in enumerate(programs))+'</part-list>'
for i,p in enumerate(programs):
 score+=f'<part id="P{i+1}">'+''.join(f'<measure number="{j+1}">'+('<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' if j==0 else '')+f'<note><pitch><step>C</step><octave>{2+2*i}</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note></measure>' for j in range(8))+'</part>'
score+='</score-partwise>'
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
http.server.ThreadingHTTPServer.request_queue_size=64;server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(844,390),(1180,820)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',service_workers='block');errors=[];sf3=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  pg.route('https://raw.githubusercontent.com/musescore/MuseScore/**',lambda route:(sf3.append(route.request.url),route.abort()))
  pg.goto(f'http://127.0.0.1:{server.server_port}/');pg.set_default_timeout(30000)
  pg.locator('input[name=name]').fill('QA compatible');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.wait_for_function('window.playerQA')
  pg.locator('#pianoSoundWelcomeKeep').click()
  assert pg.evaluate('PulsoTimbres.engineMode')=='compatible'
  assert pg.evaluate('PulsoTimbres.compatibleKey("baritone-sax")')=='tenor-sax'
  assert pg.evaluate('PulsoTimbres.compatibleKey("gm-26")')=='guitar'
  assert pg.evaluate('PulsoTimbres.compatibleKey("bank-1-gm-59")')=='trumpet'
  pg.evaluate('x=>playerQA.seed(x)',score)
  pg.locator('#homePage [data-flow=player]').click();pg.locator('#pieces [data-piece]').filter(has_text='QA compatible').click();pg.wait_for_function('playerQA.state().all')
  pg.evaluate('playerQA.setView("roll")')
  pg.evaluate("""()=>{Object.defineProperty(navigator,'wakeLock',{value:{request:async()=>{window.locked=true;return {addEventListener(){},release:async()=>window.locked=false}}}})}""")
  pg.locator('#playerOptions').click()
  print(w,h,pg.locator('#playerOptionsDialog').evaluate('d=>[d.clientWidth,d.scrollWidth,d.clientHeight,d.scrollHeight]'))
  pg.locator('#listenMode').select_option('some')
  checks=pg.locator('#listenList input')
  assert checks.count()==3
  checks.first.uncheck();checks.last.uncheck()
  pg.locator('#focusPart').select_option("P1")
  print('keyboard',pg.locator('#keyboard').evaluate('el=>el.childElementCount'))
  pg.locator('#listenBackground').check();pg.locator('#listenAwake').check()
  for mode in ['flow','blocks','systems','roll']:
   pg.locator('#listenView').select_option(mode)
   assert pg.evaluate('playerQA.state().view')==('roll' if mode=='roll' else 'staff')
   if mode!='roll':assert pg.locator('#engravedMotion').input_value()==mode
  pg.locator('#playerOptionsDone').click()
  pg.locator('#playerPlay').click();pg.wait_for_function('playerQA.state().playing')
  pg.wait_for_timeout(500)
  print('events',pg.evaluate('playerQA.state().events'),errors)
  assert pg.evaluate('playerQA.state().events===8 && window.locked')
  pg.evaluate("""()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))}""")
  pg.wait_for_timeout(400);assert pg.evaluate('playerQA.state().playing')
  pg.evaluate("""()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))}""")
  pg.locator('#playerOptions').click();pg.locator('#listenMode').select_option('all')
  pg.wait_for_function('playerQA.state().events===24')
  pg.locator('#playerOptionsClose').click();pg.locator('#playerPlay').click()
  assert pg.evaluate('!window.locked') and not errors,errors
  pg.close()
