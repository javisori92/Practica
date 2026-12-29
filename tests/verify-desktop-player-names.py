"""Real MuseScore engraving + continuous player, synthetic original score only."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,threading,http.server,functools,tempfile,subprocess
site=Path(tempfile.mkdtemp(prefix='practica-desktop-names-'))
subprocess.run([sys.executable,str(Path(__file__).with_name('prepare-player-qa.py')),sys.argv[2],str(site)],check=True)
index=site/'index.html';source=index.read_text()
source=source.replace('window.PulsoEngrave={','''window.PulsoEngrave={qaDesktop:()=>{const b=state?.blocks?.[selectedSystem];if(!b)return null;const p=$('engravedPaper'),o=$('engravedScore'),img=$('engravedImage'),r=p.getBoundingClientRect(),or=o.getBoundingClientRect(),k=$('keyboard').getBoundingClientRect();return {lines:b.lines.map(l=>l.y),span:(b.lines.at(-1).y-b.lines[0].y)*r.width/b.crop.w,scale:r.width/b.crop.w,measures:state.measures.map(m=>[m.x,m.sx]),ink:img.clientHeight,paperHeight:p.offsetHeight,labels:b.lanes.labels.length,omitted:b.lanes.unplacedNames.length,expected:state.measures.flatMap(m=>m.xAnchors.flatMap(a=>a.pairs||[])).filter(p=>p.note.name&&p.note.attack!==false).length,maxLabel:Math.max(0,...b.lanes.labels.map(n=>n.y+n.size*.34)),outerBottom:or.bottom,paperTop:r.top,paperBottom:r.bottom,viewport:o.clientHeight,keyboardTop:k.top,scroll:o.scrollLeft,spaced:!!state.continuousReadingReference,nav:navMeasure,focus:document.body.classList.contains('focus-mode')};},''',1)
index.write_text(source)
attrs='<attributes><divisions>8</divisions><key><fifths>0</fifths></key><time><beats>3</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
def note(step,octave,d,staff,chord=False):
 return '<note>'+('<chord/>' if chord else '')+f'<pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>{d}</duration><voice>{staff}</voice><type>{ {8:"quarter",12:"quarter",16:"half",24:"half"}[d]}</type>'+('<dot/>' if d in [12,24] else '')+f'<staff>{staff}</staff></note>'
def synth():
 prefix='<score-partwise version="4.0"><work><work-title>QA escritorio espacio</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'
 measures=[]
 for i in range(1,21):
  if i%4==1: upper=note('F',3,24,1);lower=note('D',2,24,2)+note('A',2,24,2,True)
  elif i%4==2: upper=note('B',3,8,1)+note('D',4,8,1)+note('F',4,8,1);lower=note('F',2,8,2)+note('C',3,8,2)+note('E',3,8,2)
  elif i%4==3:upper=note('A',3,24,1)+note('E',4,24,1,True);lower=note('C',2,24,2)+note('G',2,24,2,True)
  else:upper=note('F',4,12,1)+note('D',4,12,1,True)+note('E',4,12,1);lower=note('B',2,24,2)
  measures.append(f'<measure number="{i}">'+(attrs if i==1 else '')+upper+'<backup><duration>24</duration></backup>'+lower+'</measure>')
 return prefix+''.join(measures)+'</part></score-partwise>'
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(1280,720),(1440,900),(1024,600)]:
  p=b.new_page(viewport={'width':w,'height':h},service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(40000)
  p.locator('input[name=name]').fill('QA Desktop');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click();p.wait_for_function('window.playerQA')
  if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
  p.evaluate('x=>playerQA.seed(x)',synth());p.locator('#homePage [data-flow=player]').click();p.locator('#pieces [data-piece]').filter(has_text='QA escritorio espacio').click();p.evaluate('playerQA.setView("staff")')
  p.evaluate("()=>{const e=document.getElementById('engravedMotion');e.value='flow';e.dispatchEvent(new Event('change'));}")
  def ready():
   p.wait_for_function('playerQA.engraving()==="ready" && PulsoEngrave.qaDesktop()!==null',timeout=90000);p.wait_for_timeout(300)
  def toggle():
   quick=p.locator('[data-quick="noteNamesToggle"]')
   if quick.is_visible():quick.click()
   else:
    p.locator('.studio-more').click()
    p.locator('#noteNamesToggle').click()
    p.locator('#studioOptionsDone').click()
  ready();
  if p.locator('#noteNamesToggle').get_attribute('aria-pressed')=='true':toggle();ready()
  off=p.evaluate('PulsoEngrave.qaDesktop()')
  toggle();ready();p.wait_for_function('PulsoEngrave.qaDesktop().labels>0');on=p.evaluate('PulsoEngrave.qaDesktop()')
  print(w,h,'off/on',{k:off[k] for k in ['span','scale','paperHeight','viewport','paperTop','paperBottom','keyboardTop','focus']},{k:on[k] for k in ['span','scale','labels','expected','omitted','paperHeight','maxLabel','viewport','paperTop','paperBottom','keyboardTop','spaced']},flush=True)
  assert off['focus'] and on['lines']==off['lines'] and on['measures']==off['measures'] and not on['spaced']
  assert on['labels']==on['expected'] and not on['omitted']
  assert .85*off['scale']<=on['scale']<=off['scale']+.002
  assert on['paperTop']+on['maxLabel']<=on['outerBottom']+1.5,(off,on)
  assert on['paperBottom']<=on['keyboardTop']+2,(off,on)
  p.evaluate('''()=>{const e=document.getElementById('engravedScore');e.scrollLeft=e.scrollWidth*.45;e.dispatchEvent(new Event('scroll'));}''');p.wait_for_timeout(300)
  p.screenshot(path=f'/tmp/p202-desktop-{w}.png')
  toggle();ready();restored=p.evaluate('PulsoEngrave.qaDesktop()')
  assert abs(restored['scale']-off['scale'])<.002 and restored['lines']==off['lines'] and restored['measures']==off['measures']
  if w==1280:
   p.locator('#playerPlay').click();p.wait_for_function('playerQA.state().playing',timeout=30000);p.wait_for_timeout(900)
   beat=p.evaluate('playerQA.state().beat');toggle();ready()
   assert p.evaluate('playerQA.state().playing') and p.evaluate('playerQA.state().beat')>=beat
   assert p.evaluate('PulsoEngrave.qaDesktop().labels')==on['expected']
   p.locator('#playerStop').click()
  assert not errors,errors;p.close()
 b.close()
server.shutdown()
