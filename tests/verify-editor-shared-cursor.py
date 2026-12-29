"""One written beat from native notation to the track ruler and piano roll."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
attrs='<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
def note(p,o,d,staff):
 return f'<note><pitch><step>{p}</step><octave>{o}</octave></pitch><duration>{d}</duration><voice>{staff}</voice><type>{"whole" if d==16 else "quarter"}</type><staff>{staff}</staff></note>'
xml='<score-partwise version="4.0"><work><work-title>Test cursor</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'+''.join(f'<measure number="{i}">'+(attrs if i==1 else '')+''.join(note(n,4,4,1) for n in ('C','D','E','F'))+'<backup><duration>16</duration></backup>'+note('G',3,16,2)+'</measure>' for i in range(1,17))+'</part></score-partwise>'
def get_track(p):return p.evaluate("""()=>{const v=document.querySelector('.pse-track-cursor'),lane=v.closest('.pse-track-lane'),overview=v.closest('[data-zoom]'),step=Number(overview.dataset.zoom);return {beat:parseFloat(v.style.left)/step,scroll:overview.scrollLeft,visible:v.getBoundingClientRect().right<=overview.getBoundingClientRect().right&&v.getBoundingClientRect().left>=overview.getBoundingClientRect().left,all:[...document.querySelectorAll('.pse-track-cursor')].map(e=>parseFloat(e.style.left)/step)}}""")
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h,mob in [(390,844,True),(1180,820,True),(1440,900,False)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=mob,is_mobile=mob,service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(90000)
  p.locator('input[name=name]').fill('QA Cursor');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
  if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
  p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor')
  p.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async()=>{}})',xml)
  d=p.locator('.pse-piano-dialog[open]');d.wait_for();d.locator('.pse-workspace-views').get_by_role('button',name='Partitura').click()
  host=d.locator('.pse-native-staff');host.locator('.editor-native-hit').first.wait_for()
  def pick(label,measure,expected):
   hit=host.get_by_role('button',name=f'Seleccionar {label} · compás {measure}',exact=True)
   hit.click();p.wait_for_timeout(200)
   track=get_track(p);assert abs(track['beat']-expected)<1e-4 and all(abs(x-expected)<1e-4 for x in track['all']),(label,measure,expected,track)
   x=float(host.locator('[data-editor-cursor]').get_attribute('x1'));head=float(hit.get_attribute('cx'));assert abs(x-head)<25,(label,measure,x,head)
   print(w,h,label,measure,'track beat',track['beat'],'native',x,head,flush=True)
  pick('Mi',2,6)
  pick('Fa',12,47)
  d.locator('.pse-notation-tools').get_by_role('button',name='Varias notas').click()
  pick('Re',13,49)
  pick('Mi',10,38)
  # While the engine is busy, leave the prior complete engraving visible
  # and identify the update. A delayed render accurately exercises this
  # state without relying on the host's speed or an external recording.
  p.evaluate("()=>{const original=PulsoEngrave.draftLayout;PulsoEngrave.draftLayout=async(...args)=>{await new Promise(r=>setTimeout(r,700));return original(...args)}}")
  old=p.evaluate("()=>{const h=document.querySelector('.pse-native-staff');window.qaOldSvg=h.querySelector('svg');return {left:h.scrollLeft,top:h.scrollTop}}")
  d.locator('.pse-notation-tools').get_by_role('button',name='Acento',exact=True).click()
  assert host.get_attribute('aria-busy')=='true'
  assert d.locator('.pse-notation-hint').inner_text()=='Actualizando vista previa…'
  assert p.evaluate("()=>document.querySelector('.pse-native-staff svg')===window.qaOldSvg")
  p.wait_for_function("!document.querySelector('.pse-native-staff').hasAttribute('aria-busy')",timeout=90000)
  assert p.evaluate("()=>document.querySelector('.pse-native-staff svg')!==window.qaOldSvg")
  assert abs(get_track(p)['beat']-38)<1e-4
  assert abs(host.evaluate('e=>e.scrollLeft')-old['left'])<60,(old,host.evaluate('e=>e.scrollLeft'))
  print('PASS visible preview until replacement, status and cursor retained',w,flush=True)
  # Switching to the piano roll keeps the latest exact attack, not the
  # first selected note or the beginning of the measure.
  d.locator('.pse-workspace-views').get_by_role('button',name='Barras',exact=True).click();p.wait_for_timeout(250)
  roll=d.locator('[data-transport-cursor]');assert roll.count()
  rx=float(roll.get_attribute('x1'));q=float(d.locator('[data-measure-line="1"]').get_attribute('x1'))/4
  assert abs(rx/q-38)<1e-4,(rx,q)
  assert abs(get_track(p)['beat']-38)<1e-4
  assert not errors,errors;p.close()
 b.close()
server.shutdown()
