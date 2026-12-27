"""Synthetic MusicXML pickup: actual import and automatic mapping with existing editor."""
import sys,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
url=sys.argv[1]
exe=sys.argv[2] if len(sys.argv)>2 else None
pitches=[65,67,65,60,62,64,64,65,64,65,67,64,76,64,67,71,83,79,83,83,84,83,79,84,72,69,81,79,71,81,71,79,84,72,81,71,77,84,67,77]
names=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']
def note(m):
 n=names[m%12]; alter='<alter>1</alter>' if '#' in n else ''
 return f'<note><pitch><step>{n[0]}</step>{alter}<octave>{m//12-1}</octave></pitch><duration>1</duration><type>quarter</type></note>'
attrs='<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><direction><sound tempo="120"/></direction>'
def measure(n,chunk,preamble='',implicit=False):
 return f'<measure number="{n}"'+(' implicit="yes"' if implicit else '')+'>'+preamble+''.join(note(m) for m in chunk)+'</measure>'
xml='<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA anacrusa métrica</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">'
xml+=measure(0,pitches[:1],attrs,True)
for i in range(1,len(pitches),4):
 chunk=pitches[i:i+4];xml+=measure(1+(i-1)//4,chunk,implicit=len(chunk)!=4)
xml+='</part></score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 f=Path(tmp)/'synthetic-pickup.musicxml';f.write_text(xml)
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(1024,768)]:
  ua='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'
  pg=b.new_page(viewport={'width':w,'height':h},screen={'width':w,'height':h},has_touch=True,is_mobile=True,user_agent=ua,service_workers='block');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.set_default_timeout(30000)
  def hook(route):
   r=route.fetch();html=r.text();marker='})();\n</script>\n<script src="install-app.js';assert marker in html
   probe="""window.qaPickup=()=>{const p=pieces.find(p=>p.title==='QA anacrusa métrica');if(!p)return null;const full=arcadeChart(p),compact=PracticaArcade.compactChart(full);return {pickup:full.clock.pickup,starts:p.notation.measureStarts,bounds:PracticaArcade.phraseMetricBoundaries(full.clock,full.endBeat),keys:compact.notes.map(n=>n.midi),sound:compact.notes.map(n=>PracticaArcade.soundingPitch(n,n.midi)),source:full.sourceTargets.map(x=>x.beat)};};"""
   route.fulfill(response=r,body=html.replace(marker,probe+marker))
  pg.route(lambda u:u.rstrip('/')==url.rstrip('/'),hook)
  pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA Anacrusa');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(f));pg.locator('#scoreMetadataDialog').wait_for();pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for()
  state=pg.evaluate('qaPickup()');assert state['pickup']==1,state
  assert state['starts'][:6]==[0,1,5,9,13,17],state
  four=next(x for x in state['bounds'] if x['bars']==4);assert four['beat']==16 and four['downbeat']==17,four
  assert state['sound']==pitches and state['source']==list(range(len(pitches))),state
  assert state['keys'][15]-pitches[15]==0 and state['keys'][16]-pitches[16]==-12,state
  pg.locator('#sheetEditMenu').click();pg.locator('#sheetEditCompact').click();ed=pg.locator('.compact-editor-dialog');ed.wait_for()
  # Existing editor loads the new automatic layout without UI changes.
  assert 'Automática' in ed.inner_text(),ed.inner_text()
  assert ed.locator('[data-note-index="0"]').count()==1
  ed.get_by_role('button',name='Siguiente ›').click()
  assert ed.locator('[data-note-index="15"]').count()==1
  assert ed.locator('[data-note-index="16"]').count()==1
  assert state['keys'][16]==pitches[16]-12
  assert not errors,errors;pg.close()
  print(f'PASS {w}x{h}: MusicXML implicit pickup, compás 4 fourth pulse, automatic octave shift, existing editor loads automatic layout',flush=True)
 b.close()
