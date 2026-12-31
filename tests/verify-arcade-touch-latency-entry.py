"""Actual Práctica settings -> imported original score -> Arcade touch route.
Audio is inert, CDP contacts are real; the stored preference callback is real.
Usage: python verify-arcade-touch-latency-entry.py CHROMIUM BASE_DIST OVERRIDE_DIST
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
import sys,tempfile,threading,http.server,functools
exe,site,candidate=sys.argv[1:4];site=Path(site).resolve();candidate=Path(candidate).resolve()
class Server(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def translate_path(self,path):
  p=urlparse(path).path.lstrip('/')
  if p in ['index.html','piano-arcade.js'] or not p:return str(candidate/(p or 'index.html'))
  return super().translate_path(path)
 def do_GET(self):
  if urlparse(self.path).path=='/piano-arcade.js':
   source=(candidate/'piano-arcade.js').read_text();marker=' function updateRecordHud(points){';assert marker in source
   source=source.replace(marker," window.latencyQA.state=()=>game?.states;window.latencyQA.start=()=>start;window.latencyQA.offset=()=>touchOffsetMs;window.latencyQA.presses=()=>[...presses];\n"+marker).encode()
   self.send_response(200);self.send_header('Content-Type','application/javascript');self.send_header('Content-Length',str(len(source)));self.end_headers();self.wfile.write(source);return
  super().do_GET()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Server,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
init='''()=>{window.latencyQA={now:100,reads:[]};let mod;Object.defineProperty(window,'PracticaArcade',{configurable:true,get:()=>mod,set:v=>{mod=v;const mount=v.mount;v.mount=opts=>{const ctx={state:'running',get currentTime(){return latencyQA.now},resume(){this.state='running';return Promise.resolve()},suspend(){this.state='suspended';return Promise.resolve()}};return mount({...opts,readTouchLatency:()=>{const v=opts.readTouchLatency?.()??0;latencyQA.reads.push(v);return v},getAudio:()=>ctx,prepare:async()=>{},prepareVolume:()=>{},endVolume:()=>{},cancelPreparation:()=>{},sound:()=>null,release:()=>{},stopSound:()=>{},plan:()=>[],outputTime:a=>a.currentTime});};}});}'''
notes=''.join(f'<note><pitch><step>{s}</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>' for s in ['C','E','G','D'])+'<backup><duration>4</duration></backup><note><pitch><step>C</step><octave>3</octave></pitch><duration>4</duration><voice>2</voice><type>whole</type><staff>2</staff></note>'
xml=f'<score-partwise version="4.0"><work><work-title>QA Calibración Arcade</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><direction><sound tempo="60"/></direction>{notes}</measure></part></score-partwise>'
with tempfile.TemporaryDirectory() as td,sync_playwright() as pw:
 f=Path(td)/'qa.musicxml';f.write_text(xml);b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio']);page=b.new_page(viewport={'width':414,'height':896},screen={'width':414,'height':896},has_touch=True,is_mobile=True,device_scale_factor=2,user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',service_workers='block');errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_default_timeout(30000);page.add_init_script('('+init+')()');page.goto(url)
 page.locator('input[name=name]').fill('QA Latency');page.locator('select[name=instrument]').select_option('piano');page.get_by_role('button',name='Crear usuario').click();page.wait_for_timeout(600)
 if page.locator('#pianoSoundWelcomeKeep').is_visible():page.locator('#pianoSoundWelcomeKeep').click()
 page.locator('#homePage [data-page=library]').click();page.locator('#files').set_input_files(str(f));page.locator('#scoreMetadataDialog').wait_for(timeout=60000);page.locator('#scoreMetadataSave').click();page.locator('#sheetViewer').wait_for(timeout=60000);page.locator('#sheetViewer').evaluate('d=>d.close()');page.locator('#homeBrand').click()
 cdp=page.context.new_cdp_session(page)
 for enabled,expected in [(True,150),(False,0)]:
  page.locator('#micSettingsOpen').click();page.locator('[data-settings-tab=sync]').click();page.locator('#touchLatencyManual').set_checked(enabled)
  if enabled:page.locator('#touchLatency').evaluate("e=>{e.value='150';e.dispatchEvent(new Event('input',{bubbles:true}))}")
  assert page.locator('#touchLatency').input_value()=='150'
  page.locator('#micSettingsSave').click();page.locator('#micSettingsDialog').wait_for(state='hidden')
  page.locator('#homeArcade').click();page.locator('#pieces [data-piece],#libraryListRows [data-piece]').filter(has_text='QA Calibración Arcade').first.click();page.locator('#arcadeDialog').wait_for();page.locator('#arcadeStart').click();page.locator('#tuneBegin').click();page.wait_for_function("arcadeDialog.dataset.mode==='playing'");assert page.evaluate('latencyQA.offset()')==expected and page.evaluate('latencyQA.reads.at(-1)')==expected
  r=page.locator('#arcadeKeyboard [data-midi="60"]').bounding_box();point={'x':r['x']+r['width']/2,'y':r['y']+r['height']*.85,'id':1,'radiusX':3,'radiusY':3,'force':1}
  page.evaluate('latencyQA.now=latencyQA.start()+.15');cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[point]});assert abs(page.evaluate('latencyQA.state()[0].attack')-(.15-expected/1000))<1e-8
  assert page.locator('#arcadeKeyboard [data-midi="60"]').evaluate("e=>e.classList.contains('is-held')")
  page.evaluate('latencyQA.now=latencyQA.start()+.95');cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});assert page.evaluate('latencyQA.presses().length===0') and page.evaluate('latencyQA.state()[0].status')=='good'
  print('PASS actual UI saved setting',enabled,expected,page.evaluate('({attack:latencyQA.state()[0].attack,status:latencyQA.state()[0].status,duration:latencyQA.state()[0].durationCredit})'),flush=True)
  page.locator('#arcadeExit').click();page.locator('#arcadeConfirm').wait_for();page.locator('#arcadeConfirmApply').click();page.locator('#arcadeDialog').wait_for(state='hidden');page.locator('#homePage').wait_for(state='visible')
 assert page.evaluate('latencyQA.reads')==[150,0] and not errors,errors;page.close();b.close();server.shutdown()
