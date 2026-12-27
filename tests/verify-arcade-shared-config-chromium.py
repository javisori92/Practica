"""Combined ensemble principal and compact manual map survive portable reimport."""
import sys,tempfile,json
from pathlib import Path
from playwright.sync_api import sync_playwright
url=sys.argv[1]
exe=sys.argv[2] if len(sys.argv)>2 else None
pitches=[('C',4),('E',4),('G',4),('C',5),('F',5),('A',5),('C',6),('C',5)]
bars=[''.join(f'<note><pitch><step>{s}</step><octave>{o}</octave></pitch><duration>1</duration><type>quarter</type></note>' for s,o in pitches[i:i+4]) for i in [0,4]]
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA Adaptación manual</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><direction><sound tempo="120"/></direction>'''+bars[0]+'</measure><measure number="2">'+bars[1]+'</measure></part></score-partwise>'
xml=xml.replace('</part-list>','<score-part id="P2"><part-name>Flute</part-name><score-instrument id="F"><instrument-name>Flute</instrument-name></score-instrument></score-part></part-list>').replace('</score-partwise>','<part id="P2"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure><measure number="2"><note><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure></part></score-partwise>')
def setup(browser,w,h):
 ua='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'
 pg=browser.new_page(viewport={'width':w,'height':h},screen={'width':w,'height':h},has_touch=True,is_mobile=True,user_agent=ua,service_workers='block',accept_downloads=True)
 errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.set_default_timeout(30000)
 def hook(route):
  r=route.fetch();html=r.text();marker='})();\n</script>\n<script src="install-app.js';assert marker in html
  probe="""window.qaCompactState=()=>{const p=pieces.find(p=>p.title==='QA Adaptación manual');if(!p)return null;const full=arcadeChart(p),compact=PracticaArcade.compactChart(full);return {map:p.arcadeCompact||null,principal:p.arcadePrincipal||null,backing:full.backing.map(n=>[n.midi,n.at??n.beat,n.duration]),full:full.code,compact:compact.code,keys:compact.notes.map(n=>n.midi),sound:compact.notes.map(n=>PracticaArcade.soundingPitch(n,n.midi)),lo:compact.register.lo,hi:compact.register.hi};};"""
  route.fulfill(response=r,body=html.replace(marker,probe+marker))
 pg.route(lambda u:u.rstrip('/')==url.rstrip('/'),hook)
 pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA Compacto');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
 if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
 pg.locator('#homePage [data-page=library]').click()
 return pg,errors
def open_editor(pg):
 pg.locator('#sheetEditMenu').click();pg.locator('#sheetEditCompact').click();ed=pg.locator('.compact-editor-dialog');ed.wait_for();return ed
def assert_saved(pg,old):
 pg.wait_for_function('qaCompactState().map !== null')
 state=pg.evaluate('qaCompactState()')
 assert state['keys']==[m+12 for m in old['keys']],state
 assert state['sound']==old['sound'] and state['full']==old['full'] and state['compact']!=old['compact'],state
 assert state['lo']==old['lo']+12 and state['hi']==old['hi']+12,state
 return state
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 f=Path(tmp)/'synthetic.musicxml';f.write_text(xml)
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844)]:
  pg,errors=setup(b,w,h);pg.locator('#files').set_input_files(str(f));chooser=pg.locator('.ensemble-source-dialog');chooser.wait_for();chooser.locator('select').select_option('0');chooser.get_by_role('button',name='Usar pista seleccionada').click();pg.locator('#scoreMetadataDialog').wait_for();pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for()
  old=pg.evaluate('qaCompactState()');assert old['map'] is None and old['principal'] is not None,old
  ed=open_editor(pg)
  assert ed.locator('.compact-roll-note').count()==len(pitches)
  assert ed.locator('.compact-roll-row.in-band').count()>=12
  i=old['keys'].index(min(old['keys']))
  ed.locator(f'[data-note-index="{i}"]').click()
  ed.get_by_role('button',name='↓ Octava').click()
  assert ed.locator('.compact-roll-note.outside').count()>0
  assert ed.get_by_role('button',name='Guardar adaptación').is_disabled()
  ed.get_by_role('button',name='Deshacer').click();assert ed.locator('.compact-roll-note.outside').count()==0
  ed.get_by_label('Selección de adaptación').select_option('phrase')
  ed.get_by_label('Desde').fill('1');ed.get_by_label('Hasta').fill('2');ed.get_by_label('Hasta').press('Tab')
  assert '8 notas seleccionadas' in ed.inner_text()
  ed.get_by_role('button',name='↑ Octava').click()
  assert ed.locator('.compact-roll-note.outside').count()==0
  ed.get_by_role('button',name='Guardar adaptación').click();ed.wait_for(state='detached')
  current=assert_saved(pg,old)
  pg.locator('#sheetShareMenu').click()
  with pg.expect_download() as downloaded:pg.get_by_role('button',name='Exportar lección').click()
  book=Path(tmp)/f'edited-{w}.practica-libro';downloaded.value.save_as(book)
  payload=json.loads(book.read_text());assert payload['lessons'][0]['meta']['arcadeCompact']==current['map'];assert payload['lessons'][0]['meta']['arcadePrincipal']==current['principal']
  # Saved manual edition remains available after reload.
  pg.reload();pg.wait_for_function("typeof qaCompactState==='function' && qaCompactState()?.map!=null")
  assert pg.evaluate('qaCompactState()')==current
  # Restore automatic and retain full chart identity.
  pg.locator('#homePage [data-page=library]').click();pg.locator('#pieces [data-piece]').filter(has_text='QA Adaptación manual').click()
  ed=open_editor(pg);ed.get_by_role('button',name='Restablecer automática').click();ed.get_by_role('button',name='Guardar adaptación').click();ed.wait_for(state='detached')
  assert pg.evaluate('qaCompactState()')==old
  assert not errors,errors;pg.close()
  fresh,ferrors=setup(b,w,h);fresh.locator('#files').set_input_files(str(book));fresh.wait_for_function("typeof qaCompactState==='function' && qaCompactState()?.map!=null",timeout=30000)
  imported=fresh.evaluate('qaCompactState()');assert imported==current,(imported,current)
  assert not ferrors,ferrors;fresh.close()
  print(f'PASS {w}x{h}: red out-of-range bars, octave shift and dynamic band, saved map, reset, exact portable import, original sounding pitches and full ranking identity',flush=True)
 b.close()
