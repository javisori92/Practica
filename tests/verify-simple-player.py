"""Simple player, queue, cover editing, local persistence and media transport.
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
  pg=b.new_context(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',service_workers='block').new_page();errors=[];sf3=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  pg.route('https://raw.githubusercontent.com/musescore/MuseScore/**',lambda route:(sf3.append(route.request.url),route.abort()))
  pg.goto(f'http://127.0.0.1:{server.server_port}/');pg.set_default_timeout(30000)
  pg.locator('input[name=name]').fill('QA compatible');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.wait_for_function('window.playerQA')
  pg.locator('#pianoSoundWelcomeKeep').click()
  assert pg.evaluate('PulsoTimbres.engineMode')=='compatible'
  assert pg.evaluate('PulsoTimbres.compatibleKey("baritone-sax")')=='tenor-sax'
  assert pg.evaluate('PulsoTimbres.compatibleKey("gm-26")')=='guitar'
  assert pg.evaluate('PulsoTimbres.compatibleKey("bank-1-gm-59")')=='trumpet'
  pg.evaluate('x=>playerQA.seed(x)',score)
  pg.evaluate('x=>playerQA.seed(x)',score.replace('QA compatible','QA compatible 2').replace('<step>C','<step>D'))
  pg.on('pageerror',lambda e: print('ERROR',str(e)))
  pg.locator('#homePage [data-flow=player]').click()
  pg.locator('#simpleCatalog').click()
  pg.locator('#simplePlayer input[type=search]').fill('QA compatible')
  assert pg.locator('.sp-song').count()==2
  pg.evaluate("window.firstSong=document.querySelector('.sp-song')")
  pg.locator('.sp-song').first.click()
  assert pg.evaluate("firstSong===document.querySelector('.sp-song')")
  pg.wait_for_timeout(2300)
  print(w,pg.locator('.sp-status').text_content(),pg.locator('.sp-time').text_content(),errors)

  pg.wait_for_function('document.querySelector(".sp-time input").value>0',timeout=20000)
  pg.locator('.sp-info button').click()
  pg.locator('.sp-library nav button').nth(1).click()
  assert pg.locator('.sp-song').count()==1
  pg.locator('.sp-library nav button').nth(2).click()
  assert pg.locator('.sp-song').count()==2
  if w==390:
   pg.evaluate("window.queueRow=document.querySelector('.sp-song')")
   pg.locator('.sp-art').click()
   assert pg.locator('#simplePlayer').evaluate('el=>el.classList.contains("expanded")')
   pg.locator('#simplePlayer header button').last.click()
   # Cross a track boundary with the document frozen. An ended callback
   # alone cannot advance the playhead inside track two during this time.
   pg.locator('.sp-time input').fill('980')
   pg.wait_for_timeout(70)
   session=pg.context.new_cdp_session(pg)
   session.send('Page.setWebLifecycleState',{'state':'frozen'})
   time.sleep(2)
   session.send('Page.setWebLifecycleState',{'state':'active'})
   pg.wait_for_timeout(250)
   assert pg.locator('.sp-info strong').text_content()=='QA compatible 2'
   assert pg.evaluate("queueRow===document.querySelector('.sp-song') && document.querySelectorAll('.sp-song')[1].getAttribute('aria-current')==='true'")
   assert 45<int(pg.locator('.sp-time input').input_value())<500
   print('Passed frozen transition',pg.locator('.sp-time input').input_value())
  else:pg.locator('.sp-time input').fill('980')
  pg.wait_for_function('document.querySelector(".sp-info strong").textContent==="QA compatible 2"')
  pg.wait_for_function('document.querySelector(".sp-time input").value>0')
  pg.locator('.sp-controls button').nth(2).click()
  import base64
  picture=base64.b64decode(pg.evaluate('''()=>{const c=document.createElement('canvas');c.width=800;c.height=500;const g=c.getContext('2d'),f=g.createLinearGradient(0,0,800,500);f.addColorStop(0,'red');f.addColorStop(1,'blue');g.fillStyle=f;g.fillRect(0,0,800,500);return c.toDataURL().split(',')[1]}'''))
  pg.locator('.sp-row.chosen .sp-icon').first.click()
  pg.locator('.sp-crop input[type=file]').set_input_files({'name':'test.png','mimeType':'image/png','buffer':picture})
  pg.locator('.sp-crop input[type=range]').fill('2')
  canvas=pg.locator('.sp-crop canvas')
  original=canvas.evaluate('e=>e.toDataURL()')
  box=canvas.bounding_box()
  pg.mouse.move(box['x']+80,box['y']+80);pg.mouse.down()
  pg.mouse.move(box['x']+115,box['y']+110,steps=4);pg.mouse.up()
  assert canvas.evaluate('e=>e.toDataURL()')!=original
  pg.locator('.sp-crop footer button').last.click()
  pg.wait_for_function('document.querySelector(".sp-art img").src.startsWith("data:image/jpeg")')
  pg.locator('.sp-row.chosen .sp-icon').first.click()
  pg.wait_for_function('document.querySelector(".sp-crop input[type=range]").value==="2"')
  pg.locator('.sp-crop footer button').nth(1).click()
  pg.wait_for_function('document.querySelector(".sp-art img").src.startsWith("data:image/png")')
  pg.locator('#simplePlayer header button').first.click()
  assert not errors,errors
  pg.context.close()
