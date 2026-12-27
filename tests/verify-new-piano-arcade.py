"""Actual editor entry, note tools, workspace parts, draft save and five viewport sizes."""
import sys,tempfile,threading,http.server,functools,shutil,re
from pathlib import Path
from playwright.sync_api import sync_playwright
s=Path('dist/index.html').read_text();i=s.index('globalThis.PulsoImport=')
parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
j=s.index('function validMeter(v)');clock=s[s.rfind('(function(root)',0,j):s.index('</script>',s.index('root.PulsoTimeline=',j))]
styles=''.join(re.findall(r'<style[^>]*>(.*?)</style>',s,flags=re.S))
files=['score-editor.css','editor-workspace.css','editor-tracks.css','arcade-sequencer.css','arcade-sequencer.js','piano-arcade.js','voice-track.js','piano-score-editor.js','score-editor.js','editor-workspace.js','score-files.js','omr-review.js']
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+styles+'</style>'+''.join(f'<link rel="stylesheet" href="{f}">' for f in files if f.endswith('.css'))+'<div id="homeLibraryActions"></div><script>'+parser+'</script><script>'+clock+'</script><script>window.saved=null;window.PulsoScanBridge={selectedInstrument:()=>"piano",instruments:()=>[],saveEdited:async(x,t)=>{saved=x},saveImportedDraft:async(x,t)=>{saved=x},openEditable:async f=>({xml:await f.text(),initialTitle:"Prueba"}),tell:t=>{window.msg=t}};</script>'+''.join(f'<script src="{f}"></script>' for f in files if f.endswith('.js'))
def note(step,octave,dur=1,staff=1):
 return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>{dur}</duration><voice>{staff}</voice><staff>{staff}</staff><type>{"whole" if dur==4 else "quarter"}</type></note>'
def part(id,pattern,staves=1):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>'+('<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' if staves==2 else '<clef><sign>G</sign><line>2</line></clef>')+'</attributes>'
 return f'<part id="{id}">'+''.join(f'<measure number="{i+1}">'+(attrs if not i else '')+pattern+'</measure>' for i in range(4))+'</part>'
def score(two=False):
 a=part('P1',note('C',4)+note('D',4)+note('E',4)+note('F',4)+'<backup><duration>4</duration></backup>'+note('G',5,4).replace('<voice>1</voice>','<voice>2</voice>')+'<backup><duration>4</duration></backup>'+note('G',3,4,2).replace('<voice>2</voice>','<voice>3</voice>'),2)
 b=part('P2',note('G',4)+note('A',4)+note('B',4)+note('C',5))
 return '<score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part>'+('<score-part id="P2"><part-name>Flute</part-name></score-part>' if two else '')+'</part-list>'+a+(b if two else '')+'</score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html);(root/'piano.musicxml').write_text(score());(root/'ensemble.musicxml').write_text(score(True))
 for f in files:shutil.copyfile(Path('dist')/f,root/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox'])

 for w,h in [(390,844),(844,390),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=w<1100);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(url)
  # Start from the real blank score picker and verify that the guide action is
  # disabled until a pitched right-hand note exists.
  pg.locator('#scoreFilesOpen').click();pg.locator('#scoreFilesNew').click();pg.get_by_role('button',name='Crear y editar').click()
  d=pg.locator('.pse-piano-dialog[open]');d.wait_for(timeout=6000)
  d.locator('.pse-roll-advanced>summary').click();gen=d.get_by_role('button',name='Generar pista Arcade');assert gen.is_disabled()
  d.locator('.pse-roll-advanced>summary').click()
  # Add a new C4 with the double-click gesture in Bars.
  grid=d.locator('.pse-piano-grid')
  grid.evaluate("""e=>{const svg=e.querySelector('.pse-roll-timeline'),row=Number(svg.getAttribute('height'))/89;e.scrollTop=(108-60)*row-e.clientHeight/2;e.scrollLeft=0}""")
  pg.wait_for_timeout(30)
  v=grid.locator('.pse-roll-timeline');r=v.bounding_box();row=float(v.get_attribute('height'))/89
  pg.mouse.dblclick(r['x']+8,r['y']+(108-60)*row+row/2)
  d.locator('.pse-roll-advanced>summary').click()
  assert gen.is_enabled(),d.inner_text()
  gen.click();arc=pg.locator('.as-dialog[open]');arc.wait_for(timeout=6000)
  assert arc.locator('.as-note.as-arc').count()==1
  assert '12 blancas' in arc.inner_text(),arc.inner_text()
  arc.get_by_role('button',name='Aplicar pista Arcade').click()
  ew=pg.locator('.ew-dialog[open]');ew.wait_for(timeout=6000)
  assert pg.locator('.pse-piano-dialog[open]').count()==0
  assert pg.evaluate('saved===null')
  ew.locator('.ew-head .ew-primary').click();pg.wait_for_function('saved!==null')
  result=pg.evaluate("""async()=>{const p=await PulsoImport.read(new File([saved],'saved.musicxml'));const c=PracticaVoiceTrack.readMetadata(saved,p);return {pitches:PracticaVoiceTrack.choices(p).find(r=>r.id===c.trackId).t.notes.map(n=>n.midi),parts:new DOMParser().parseFromString(saved,'application/xml').querySelectorAll('part').length}}""")
  assert result=={'pitches':[60],'parts':2},result
  pg.evaluate('saved=null');pg.locator('#scoreFilesOpen').click()
  with pg.expect_file_chooser() as fc:pg.locator('#scoreFilesChoose').click()
  fc.value.set_files(str(root/'piano.musicxml'))
  d=pg.locator('.pse-piano-dialog[open]');d.wait_for(timeout=6000);d.locator('.pse-roll-advanced>summary').click();d.get_by_role('button',name='Generar pista Arcade').click()
  arc=pg.locator('.as-dialog[open]');arc.wait_for(timeout=6000);arc.get_by_role('button',name='Aplicar pista Arcade').click()
  ew=pg.locator('.ew-dialog[open]');ew.wait_for(timeout=6000);ew.locator('.ew-head .ew-primary').click();pg.wait_for_function('saved!==null')
  result=pg.evaluate("""async()=>{const p=await PulsoImport.read(new File([saved],'saved.musicxml'));const c=PracticaVoiceTrack.readMetadata(saved,p);return {pitches:PracticaVoiceTrack.choices(p).find(r=>r.id===c.trackId).t.notes.map(n=>n.midi),source:new DOMParser().parseFromString(saved,'application/xml').querySelectorAll('part[id=P1] note').length}}""")
  assert result=={'pitches':[79]*4,'source':24},result
  assert not errors,errors;print('PASS',w,h,'blank creation, optional Arcade, top voice across both RH voices, preserved source, apply without premature save',flush=True);pg.close()
 b.close();server.shutdown()
