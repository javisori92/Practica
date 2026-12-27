"""Actual editor entry, note tools, workspace parts, draft save and five viewport sizes."""
import sys,tempfile,threading,http.server,functools,shutil,re
from pathlib import Path
from playwright.sync_api import sync_playwright
s=Path('dist/index.html').read_text();i=s.index('globalThis.PulsoImport=')
parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
styles=''.join(re.findall(r'<style[^>]*>(.*?)</style>',s,flags=re.S))
files=['score-editor.css','editor-workspace.css','editor-tracks.css','voice-track.js','piano-score-editor.js','score-editor.js','editor-workspace.js','score-files.js','omr-review.js']
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+styles+'</style>'+''.join(f'<link rel="stylesheet" href="{f}">' for f in files if f.endswith('.css'))+'<div id="homeLibraryActions"></div><script>'+parser+'</script><script>window.saved=null;window.PulsoScanBridge={selectedInstrument:()=>"piano",instruments:()=>[],saveEdited:async(x,t)=>{saved=x},saveImportedDraft:async(x,t)=>{saved=x},openEditable:async f=>({xml:await f.text(),initialTitle:"Prueba"}),tell:t=>{window.msg=t}};</script>'+''.join(f'<script src="{f}"></script>' for f in files if f.endswith('.js'))
def note(step,octave,dur=1,staff=1):
 return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>{dur}</duration><voice>{staff}</voice><staff>{staff}</staff><type>{"whole" if dur==4 else "quarter"}</type></note>'
def part(id,pattern,staves=1):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>'+('<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' if staves==2 else '<clef><sign>G</sign><line>2</line></clef>')+'</attributes>'
 return f'<part id="{id}">'+''.join(f'<measure number="{i+1}">'+(attrs if not i else '')+pattern+'</measure>' for i in range(4))+'</part>'
def score(two=False):
 a=part('P1',note('C',4)+note('D',4)+note('E',4)+note('F',4)+'<backup><duration>4</duration></backup>'+note('G',3,4,2),2)
 b=part('P2',note('G',4)+note('A',4)+note('B',4)+note('C',5))
 return '<score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part>'+('<score-part id="P2"><part-name>Flute</part-name></score-part>' if two else '')+'</part-list>'+a+(b if two else '')+'</score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html);(root/'piano.musicxml').write_text(score());(root/'ensemble.musicxml').write_text(score(True))
 for f in files:shutil.copyfile(Path('dist')/f,root/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox'])
 for w,h in [(320,568),(360,800),(390,844),(412,915),(844,390),(915,412),(600,960),(768,1024),(1024,768),(1280,800),(700,500),(1440,900)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=w<1100);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(url)
  # Existing home entry -> actual file picker -> real editor.
  pg.locator('#scoreFilesOpen').click()
  with pg.expect_file_chooser() as fc:pg.locator('#scoreFilesChoose').click()
  fc.value.set_files(str(root/'piano.musicxml'))
  d=pg.locator('.pse-piano-dialog[open]');d.wait_for(timeout=6000)
  grid=d.locator('.pse-piano-grid');box=d.bounding_box();g=grid.bounding_box();f=d.locator('.pse-workspace-footer').bounding_box();print('layout',w,h,box,g,f,flush=True)
  assert box['x']>=-1 and box['y']>=-1 and box['width']<=w+1 and box['height']<=h+1 and g['height']>=100 and g['y']+g['height']<=f['y']+1,(w,h,box,g,f)
  assert d.locator('.pse-header .pse-primary').is_visible()
  if '--screenshots' in sys.argv:pg.screenshot(path='/tmp/practica129-'+str(w)+'-roll.png')
  d.get_by_role('button',name='Seleccionar varias notas').click();d.get_by_role('button',name='Compás',exact=True).click()
  assert '5 seleccionadas' in d.inner_text()
  d.get_by_role('button',name='Copiar',exact=True).click();assert 'eventos copiados' in d.inner_text()
  d.get_by_role('button',name='Seleccionar varias notas').click()
  if w in (390,1440):
   d.locator('.pse-roll-advanced>summary').click();d.get_by_role('button',name='Añadir compás',exact=True).click()
   d.locator('.pse-roll-advanced>summary').click()
   d.get_by_role('button',name='Pegar',exact=True).click();assert 'Cambios listos para guardar' in d.inner_text(),d.inner_text()
  if not d.locator('.pse-roll-inspector').is_visible():d.get_by_role('button',name='Editar selección').click()
  assert d.locator('.pse-roll-inspector').is_visible()
  d.locator('.pse-header .pse-primary').click()
  pg.wait_for_function('saved!==null',timeout=5000)
  # Ensemble workspace and part edit, preserving untouched track.
  pg.evaluate('saved=null')
  pg.locator('#scoreFilesOpen').click()
  with pg.expect_file_chooser() as fc:pg.locator('#scoreFilesChoose').click()
  fc.value.set_files(str(root/'ensemble.musicxml'))
  ew=pg.locator('.ew-dialog[open]');ew.wait_for(timeout=6000)
  if '--screenshots' in sys.argv:pg.screenshot(path='/tmp/practica129-'+str(w)+'-tracks.png')
  assert ew.get_by_role('button',name='Piano, compás 2, 5 notas').count()==1
  ew.get_by_role('button',name='Flute, compás 2, 4 notas').click();ew.get_by_role('button',name='Editar pista').click()
  ed=pg.locator('.pse-piano-dialog[open]');ed.wait_for(timeout=6000);ed.locator('.pse-header .pse-primary').click()
  ew.wait_for(timeout=6000);ew.locator('.ew-head .ew-primary').click();pg.wait_for_function('saved!==null',timeout=6000)
  result=pg.evaluate('''()=>{const d=new DOMParser().parseFromString(saved,'application/xml');return [d.querySelectorAll('part').length,d.querySelectorAll('part[id=P1] note').length,d.querySelectorAll('part[id=P2] note').length]}''')
  assert result==[2,20,16],result
  assert not errors,errors;print('PASS',w,h,'normal entry, workspace, copy, inspector, save two tracks',flush=True);pg.close()
 b.close();server.shutdown()
