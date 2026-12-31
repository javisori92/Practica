"""Use Práctica's real profile/import/library/Arcade entry with original fixtures.
Only audio preparation is inert to avoid sound bank downloads/device timing.
Usage: python verify-arcade-keyboard-entry.py CHROMIUM SITE_DIST OVERRIDE_DIST
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
import sys,tempfile,threading,http.server,functools
exe=sys.argv[1];site=Path(sys.argv[2]).resolve();candidate=Path(sys.argv[3]).resolve()
class Server(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def translate_path(self,path):
  p=urlparse(path).path.lstrip('/')
  if p in ['piano-arcade.js','piano-arcade.css']:return str(candidate/p)
  return super().translate_path(path)
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Server,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
init='''()=>{let mod;Object.defineProperty(window,'PracticaArcade',{configurable:true,get:()=>mod,set:v=>{mod=v;const mount=v.mount;v.mount=opts=>{const ctx={state:'running',currentTime:0,resume(){this.state='running';return Promise.resolve()},suspend(){this.state='suspended';return Promise.resolve()}};return mount({...opts,getAudio:()=>ctx,prepare:async()=>{},prepareVolume:()=>{},endVolume:()=>{},cancelPreparation:()=>{},sound:()=>null,release:()=>{},stopSound:()=>{},plan:()=>[],outputTime:a=>a.currentTime});};}});}'''
def score(title,pitches):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
 notes=''.join(f'<note><pitch><step>{s}</step><octave>{o}</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>' for s,o in pitches)+ '<backup><duration>4</duration></backup><note><pitch><step>C</step><octave>3</octave></pitch><duration>4</duration><voice>2</voice><type>whole</type><staff>2</staff></note>'
 return f'<score-partwise version="4.0"><work><work-title>{title}</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1">{attrs}<direction><sound tempo="92"/></direction>{notes}</measure></part></score-partwise>'
with tempfile.TemporaryDirectory() as td,sync_playwright() as pw:
 f=[]
 for name,pitches in [('QA estrecha',[('C',4),('E',4),('G',4),('D',4)]),('QA amplia',[('C',4),('E',5),('G',5),('D',4)])]:
  path=Path(td)/(name+'.musicxml');path.write_text(score(name,pitches));f.append((name,path))
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 for w,h,kind in [(414,896,'phone'),(1180,820,'tablet'),(1440,900,'desktop')]:
  ua=None if kind=='desktop' else 'Mozilla/5.0 ('+('iPhone; CPU iPhone OS' if kind=='phone' else 'iPad; CPU OS')+' 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'
  page=b.new_page(viewport={'width':w,'height':h},screen={'width':w,'height':h},has_touch=kind!='desktop',is_mobile=kind!='desktop',device_scale_factor=2 if kind=='phone' else 1,user_agent=ua,service_workers='block');errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_default_timeout(30000);page.add_init_script('('+init+')()')
  page.goto(url);page.locator('input[name=name]').fill('QA Geometry');page.locator('select[name=instrument]').select_option('piano');page.get_by_role('button',name='Crear usuario').click()
  page.wait_for_timeout(600)
  if page.locator('#pianoSoundWelcomeKeep').is_visible():page.locator('#pianoSoundWelcomeKeep').click()
  for name,path in f:
   page.locator('#homePage [data-page=library]').click();page.locator('#files').set_input_files(str(path));page.locator('#scoreMetadataDialog').wait_for(timeout=60000);page.locator('#scoreMetadataSave').click();page.locator('#sheetViewer').wait_for(timeout=60000);page.locator('#sheetViewer').evaluate('d=>d.close()');page.locator('#homeBrand').click()
  heights=[];widths=[]
  for name,path in f:
   page.locator('#homeArcade').click()
   page.locator('#pieces [data-piece],#libraryListRows [data-piece]').filter(has_text=name).first.click();page.locator('#arcadeDialog').wait_for();page.locator('#arcadeStart').click();page.locator('#tuneBegin').click();page.wait_for_function("arcadeDialog.dataset.mode==='playing'")
   v=page.evaluate("()=>{const k=arcadeKeyboard.getBoundingClientRect(),white=arcadeKeyboard.querySelector('.white').getBoundingClientRect(),black=arcadeKeyboard.querySelector('.black').getBoundingClientRect();return {width:k.width,height:k.height,white: white.width,whiteHeight:white.height,blackHeight:black.height,keys:arcadeKeyboard.querySelectorAll('.white').length,flanks:document.querySelectorAll('.arcade-inactive-key').length}}")
   heights.append(v['height']);widths.append(v['white']);assert abs(v['blackHeight']/v['whiteHeight']-.62)<.015,v
   if kind=='phone':assert v['keys']==12 and v['flanks']==0 and abs(v['height']-w/12*4.3)<1,v
   print('actual entry',kind,name,v,flush=True)
   page.locator('#arcadeExit').click();page.locator('#arcadeConfirm').wait_for();page.locator('#arcadeConfirmApply').click();page.locator('#arcadeDialog').wait_for(state='hidden')
  assert max(heights)-min(heights)<1 and max(widths)-min(widths)<1,(kind,heights,widths)
  # User-facing path may have unrelated unavailable external services, but
  # the geometry and invocation must not raise a page error.
  assert not errors,errors;page.close()
 b.close();server.shutdown()
