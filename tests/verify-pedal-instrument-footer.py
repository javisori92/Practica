"""Pedal lane belongs to active piano part; tablet Arcade footer remains legible."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
def note(p,o,staff):return f'<note><pitch><step>{p}</step><octave>{o}</octave></pitch><duration>4</duration><voice>{staff}</voice><type>quarter</type><staff>{staff}</staff></note>'
def info(i,name,program):return f'<score-part id="P{i}"><part-name>{name}</part-name><score-instrument id="I{i}"><instrument-name>{name}</instrument-name></score-instrument><midi-instrument id="I{i}"><midi-channel>{i}</midi-channel><midi-program>{program}</midi-program></midi-instrument></score-part>'
def part(i,piano,authored=False):
 attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>'+('<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' if piano else '<clef><sign>G</sign><line>2</line></clef>')+'</attributes>'
 marks='<direction><direction-type><pedal type="start" line="yes"/></direction-type><staff>1</staff></direction><direction><direction-type><pedal type="stop" line="yes"/></direction-type><offset>8</offset><staff>1</staff></direction>' if authored else ''
 return f'<part id="P{i}">'+''.join(f'<measure number="{j}">'+(attrs+marks if j==1 else '')+note('C',4,1)+'<forward><duration>12</duration></forward>'+('<backup><duration>16</duration></backup>'+note('G',3,2)+'<forward><duration>12</duration></forward>' if piano else '')+'</measure>' for j in range(1,5))+'</part>'
def score(rows):return '<score-partwise version="4.0"><part-list>'+''.join(info(*r[:3]) for r in rows)+'</part-list>'+''.join(part(r[0],r[3],r[4]) for r in rows)+'</score-partwise>'
mixed=score([(1,'Piano',1,True,False),(2,'Flute',74,False,True),(3,'Organ',20,False,False),(4,'Piano solo',1,False,True)])
def init(p):
 p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(12000)
 p.locator('input[name=name]').fill('QA Pedal');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
 if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
 p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor')
def test(p,touch):
 p.evaluate("xml=>PracticaEditorWorkspace.open({xml,onSave:async()=>{}})",mixed)
 d=p.locator('.pse-piano-dialog[open]');d.wait_for()
 for label,expected in [('Piano · D',True),('Flute',False),('Organ',False),('Piano solo',True),('Piano · I',True)]:
  target=d.locator('.pse-track-pick').filter(has_text=label).first
  target.click()
  p.wait_for_function("({t})=>[...document.querySelectorAll('.pse-piano-dialog[open] .pse-track-pick[aria-pressed=true]')].some(b=>b.textContent.trim()===t)",arg={'t':label})
  assert d.locator('.pse-pedal-lane').count()==int(expected),(label,expected)
  print('PASS active part lane',label,expected,flush=True)
 # Selecting a non-active additional instrument must not change active pedal ownership.
 d.locator('.pse-track-pick').filter(has_text='Flute').first.click(modifiers=['Shift'])
 assert d.locator('.pse-pedal-lane').count()==1
 # No native iPad hardware; CSS viewport and touch capability used.
 p.reload();p.wait_for_function('window.PracticaVoiceTrack')
 p.evaluate("xml=>PracticaVoiceTrack.open({xml,startCustom:true,onSave:async()=>{}})",mixed)
 foot=p.locator('.as-dialog[open] .as-footer');foot.wait_for()
 dims=foot.evaluate("""e=>({height:e.getBoundingClientRect().height,readout:getComputedStyle(e.querySelector('.as-compact-info')).fontSize,controls:e.querySelector('.as-compact-controls').getBoundingClientRect().height,coarse:matchMedia('(any-pointer:coarse)').matches,bottom:e.getBoundingClientRect().bottom,vh:innerHeight})""")
 print('Footer',touch,dims,flush=True)
 assert 24<=dims['height']<=27 if touch else dims['height']>=34,dims
 assert dims['readout']=='12px',dims
 assert abs(dims['bottom']-dims['vh'])<=1,dims
with sync_playwright() as pw:
 b=pw.webkit.launch() if '--webkit' in sys.argv else pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for vp,touch in [({'width':1180,'height':820},True),({'width':820,'height':1180},True),({'width':1440,'height':900},False)]:
  p=b.new_page(viewport=vp,has_touch=touch,is_mobile=touch,service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  init(p)
  for name,prog,expected in [('Piano',1,True),('Flute',74,False),('Organ',20,False)]:
   x=score([(1,name,prog,False,True)])
   check=p.evaluate("""xml=>{const a=PulsoPianoEditor,s=a.parse(xml,{mono:true});const orig=a.writtenPedalSpans(s).length,before=a.draftPlayback(s).notes[0].end;return [orig,before,a.writtenPedalSpans(a.parse(a.serialize(s),{mono:true})).length]}""",x)
   assert check==[1,2 if expected else 1,1],(name,check)
  nonpiano_two=score([(1,'Organ',20,True,True)])
  old=p.evaluate("xml=>{const a=PulsoPianoEditor,s=a.parse(xml,{measureOnly:true});return [a.writtenPedalSpans(s).length,a.draftPlayback(s).notes[0].end]}",nonpiano_two)
  assert old==[1,2],old
  single=score([(1,'Piano',1,False,False)])
  staff=p.evaluate("xml=>{const a=PulsoPianoEditor,s=a.parse(xml,{mono:true});a.setWrittenPedal(s,0,2);return [...s.doc.querySelectorAll('direction:has(pedal) > staff')].map(e=>e.textContent)}",single)
  assert staff==['1','1'],staff
  test(p,touch);assert not errors,errors;p.close()
 b.close()
server.shutdown()
