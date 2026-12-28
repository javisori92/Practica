"""Pre-practice bars preview keyboard proportion only; actual setup flow."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
def note(p,o,staff):return f'<note><pitch><step>{p}</step><octave>{o}</octave></pitch><duration>4</duration><voice>{staff}</voice><type>quarter</type><staff>{staff}</staff></note>'
attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
xml='<score-partwise version="4.0"><work><work-title>QA teclado</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'+''.join(f'<measure number="{i}">'+(attrs if i==1 else '')+note('C',6,1)+'<forward><duration>12</duration></forward><backup><duration>16</duration></backup>'+note('C',3,2)+'<forward><duration>12</duration></forward></measure>' for i in range(1,5))+'</part></score-partwise>'
def start(page):
 # QA only: inject a hook into the application's local closure; never shipped.
 html=(base/'index.html').read_text();marker='})();\n</script>\n<script src="install-app.js'
 hook="""window.__qaPreview={async open(xml){const p=await PulsoImport.read(new File([xml],'qa.musicxml'));pieces=[p];flowMode='lesson';instrumentId='piano';input='touch';view='roll';safeSet('showKeyNames',true);selectPiece(p.id,p);go('practice');},focus(on){setFocus(on);},fit(){fitKeyboardLabels();},setMode(mode){flowMode=mode;document.body.dataset.flow=mode;fitKeyboardLabels();}};"""
 assert marker in html
 page.route(f'http://127.0.0.1:{server.server_port}/',lambda route:route.fulfill(content_type='text/html',body=html.replace(marker,hook+marker,1)))
 page.goto(f'http://127.0.0.1:{server.server_port}/');page.set_default_timeout(12000)
 page.locator('input[name=name]').fill('QA Preview');page.locator('select[name=instrument]').select_option('piano');page.get_by_role('button',name='Crear usuario').click()
 if page.locator('#pianoSoundWelcomeKeep').is_visible():page.locator('#pianoSoundWelcomeKeep').click()
 page.wait_for_function('window.__qaPreview')
def measure(page):
 return page.evaluate("""()=>{const bars=document.querySelector('#canvasBox'),k=document.querySelector('#keyboard'),white=[...k.querySelectorAll('.pkey.white')],w=white.find(z=>!z.classList.contains('has-key-finger')&&z.querySelector('.key-name')),b=k.querySelector('.pkey.black'),a=w.getBoundingClientRect(),black=b.getBoundingClientRect(),label=w.querySelector('.key-name').getBoundingClientRect(),font=parseFloat(getComputedStyle(w.querySelector('.key-name')).fontSize);return {keys:k.getBoundingClientRect().height,bars:bars.getBoundingClientRect().height,whites:white.length,whiteWidth:a.width,nameFont:font,centerDelta:(label.top+label.height/2)-(black.bottom+a.bottom)/2,raw:parseFloat(k.style.getPropertyValue('--piano-height-resolved')),keyboardVisible:!!k.offsetWidth,focus:document.body.classList.contains('focus-mode'),mode:document.body.dataset.flow}}""")
def test(page,vp):
 page.evaluate("x=>__qaPreview.open(x)",xml);page.wait_for_timeout(300)
 page.locator('#setupStart').wait_for()
 a=measure(page);ratio=a['keys']/(a['keys']+a['bars'])
 print(vp,'preview',a,ratio,flush=True)
 if '--baseline' not in sys.argv:
  assert .24<=ratio<=.34,(a,ratio)
  assert abs(a['centerDelta'])<2 and a['nameFont']>=4,a
 # Active practice keeps original resolved height.
 page.evaluate("()=>{__qaPreview.focus(true);__qaPreview.fit()}");page.wait_for_timeout(200)
 focused=measure(page);assert focused['focus'] and abs(focused['keys']-focused['raw'])<2,focused
 page.evaluate("()=>{__qaPreview.focus(false);__qaPreview.fit()}");page.wait_for_timeout(100)
 b=measure(page);assert abs(b['keys']-a['keys'])<2 and abs(b['bars']-a['bars'])<2,(a,b)
 # Same geometry does not accidentally apply to recital preview.
 page.evaluate("()=>__qaPreview.setMode('recital')");page.wait_for_timeout(100);r=measure(page);assert abs(r['keys']-r['raw'])<2,r
 page.evaluate("()=>__qaPreview.setMode('lesson')");page.wait_for_timeout(100)
 page.locator('#canvasBox').scroll_into_view_if_needed();page.screenshot(path='/tmp/p178-preview-'+str(vp['width'])+'.png')
 print('PASS preview only, restored focus/recital, labels centered',vp,flush=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for vp in ({'width':1440,'height':900},{'width':1180,'height':820},{'width':820,'height':1180},{'width':390,'height':844},{'width':844,'height':390}):
  p=b.new_page(viewport=vp,has_touch=vp['width']==390,service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  start(p);test(p,vp);assert not errors,errors;p.close()
 b.close()
server.shutdown()
