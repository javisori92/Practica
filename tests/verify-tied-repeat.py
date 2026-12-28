"""Actual desktop R repeats a logical tie/chord once, preserving attacks and undo."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
attrs='<attributes><divisions>16</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
def note(p,d,kinds=(),chord=False):
 typ={16:'quarter',32:'half',64:'whole'}[d];ties=''.join(f'<tie type="{k}"/>' for k in kinds);notations='<notations>'+''.join(f'<tied type="{k}"/>' for k in kinds)+'</notations>' if kinds else ''
 return '<note>'+('<chord/>' if chord else '')+f'<pitch><step>{p}</step><octave>4</octave></pitch><duration>{d}</duration>{ties}<voice>1</voice><type>{typ}</type><staff>1</staff>{notations}</note>'
def fwd(t):return f'<forward><duration>{t}</duration></forward>' if t else ''
def fixture(chord=False,conflict=False,broken=False):
 def tones(d,k):return note('C',d,k)+(note('E',d,k,chord=True) if chord else '')
 rows=[attrs+fwd(32)+tones(32,['start']),tones(64,['stop','start']),tones(32,['stop'] if not broken else [])+fwd(32),fwd(16)+note('D',16)+fwd(32) if conflict else fwd(64),fwd(64),fwd(64),fwd(64)]
 return '<score-partwise version="4.0"><work><work-title>QA repeat ties</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'+''.join(f'<measure number="{i+1}">{r}</measure>' for i,r in enumerate(rows))+'</part></score-partwise>'
def start(p,xml):
 p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(12000)
 p.locator('input[name=name]').fill('QA tied repeat');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
 if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
 p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor')
 # Reopen actual finalized/export-like XML with real rests in destination.
 p.evaluate("x=>PracticaEditorWorkspace.open({xml:PulsoPianoEditor.fillScoreRests(x),onSave:async v=>{window.qaSaved=v}})",xml)
 d=p.locator('.pse-piano-dialog[open]');d.wait_for();return d,d.locator('.pse-piano-grid')
def inspect(p,d):
 p.evaluate('window.qaSaved=null')
 d.locator('.pse-header > .pse-primary').click();p.wait_for_function('window.qaSaved?.xml')
 return p.evaluate("""()=>{const a=PulsoPianoEditor,s=a.parse(qaSaved.xml);return {events:s.measures.flatMap(m=>m.notes.filter(n=>!n.rest).map(n=>[m.index,n.midi,n.at/m.div,n.duration/m.div,[...n.ties].sort(),n.voice,n.group.members.length])),play:a.draftPlayback(s).notes.map(n=>[n.midi,n.beat,n.end])}}""")
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for chord,conflict,broken in [(False,False,False),(True,False,False),(False,True,False),(False,False,True)]:
  p=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  d,g=start(p,fixture(chord,conflict,broken));before=inspect(p,d)
  n=g.locator('[data-measure="0"][data-pitch="60"]').first;n.scroll_into_view_if_needed();n.click()
  p.keyboard.press('r')
  after=inspect(p,d)
  if conflict or broken:
   assert before==after,(before,after)
   print('PASS atomic refusal',conflict,broken,flush=True)
  else:
   expected=[[60,2,10],[60,10,18]]+([[64,2,10],[64,10,18]] if chord else [])
   assert sorted(after['play'])==sorted(expected),(after,expected)
   assert len(after['events'])==(12 if chord else 6),after
   assert all(n[5]=='1' and n[6]==(2 if chord else 1) for n in after['events']),after
   assert [60,0,2] not in after['play']
   print('PASS R repeats full three-measure '+('chord' if chord else 'single note')+' with exact two attacks per pitch',flush=True)
   d.get_by_role('button',name='Deshacer',exact=True).click()
   assert inspect(p,d)==before
   print('PASS one-step undo',flush=True)
  assert not errors,errors;p.close()
 # Selection spans one plain note and one three-measure tied figure.
 p=b.new_page(viewport={'width':1440,'height':900},service_workers='block')
 x=fixture().replace(attrs+fwd(32),attrs+note('D',16)+fwd(16),1)
 d,g=start(p,x);before=inspect(p,d)
 d.locator('.pse-multi-toggle').click()
 for pitch in ('60','62'):
  n=g.locator('[data-measure="0"][data-pitch="'+pitch+'"]').first;n.scroll_into_view_if_needed();n.click()
 assert g.locator('[aria-pressed=true][data-note]').count()==2
 p.keyboard.press('r')
 out=inspect(p,d);assert sorted(out['play'])==sorted([[62,0,1],[60,2,10],[62,10,11],[60,12,20]]),out
 # Newly created selection has one logical tied figure and one normal note,
 # not independent attacks. Undo returns to source exactly.
 d.get_by_role('button',name='Deshacer',exact=True).click();assert inspect(p,d)==before
 print('PASS R repeats mixed selection maintaining silence and rhythm, one undo',flush=True)
 p.close()
 b.close()
server.shutdown()
