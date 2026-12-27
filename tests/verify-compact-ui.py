"""Use production Editar Arcade handler and modules, with synthetic score/catalog."""
import sys,tempfile,threading,http.server,functools,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
s=Path('dist/index.html').read_text()
i=s.index('function validMeter(v)');clock=s[s.rfind('(function(root)',0,i):s.index('</script>',s.index('root.PulsoTimeline=',i))]
a=s.index('async function editCompactScore()');handler=s[a:s.index('function showSheet(id)',a)]
# Styles from the app and installed editor. Only external audio/render modules
# are omitted; the actual button handler and engine run unchanged.
styles=''.join(__import__('re').findall(r'<style[^>]*>(.*?)</style>',s,flags=__import__('re').S))
stub="""
const $=id=>document.getElementById(id);
let importingScore=false,session=null,hearing=false;
const p={id:'synthetic',author:'Partitura importada',title:'Estudio sintético',bpm:120,meter:[4,4],notation:{measureStarts:[0,4,8,12,16,20,24,28],end:32}};
const notes=Array.from({length:32},(_,i)=>({midi:[60,64,67,81,76,71,79,67,64,60,78,82,69,67,64,60][i%16],beat:i,duration:1}));
let readerPiece=p, imported=[p],store=JSON.stringify(imported);
const catalogStore={peek:()=>store,read:async()=>store};
const PracticaImports={commitCatalog:async(c,l,e,rows)=>{if(store!==e)throw Error('catalog');store=JSON.stringify(rows)}};
const arcadePlayable=p=>p, playbackNavigation=async p=>p, arcadeChart=p=>PracticaArcade.challenge(p,notes,[],PulsoTimeline.timeline(p));
const navigationVariants=new WeakMap(),arcadeClassCache=new WeakMap(),arcadeCatalogRoutes=new WeakMap(),reductionCache=new WeakMap();
const renderLibrary=()=>{},tell=m=>window.message=m;
window.testState=()=>({full:arcadeChart(p).code,compact:PracticaArcade.compactChart(arcadeChart(p)).code,map:p.arcadeCompact??null,notes:JSON.stringify(notes)});
"""
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+styles+'</style><link rel="stylesheet" href="arcade-compact-editor.css"><button id="sheetEditCompact">Editar Arcade</button><script>'+clock+'</script><script src="piano-arcade.js"></script><script src="arcade-compact-editor.js"></script><script>'+stub+handler+'</script>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html)
 for f in ['piano-arcade.js','arcade-compact-editor.js','arcade-compact-editor.css']:shutil.copyfile(Path('dist')/f,root/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox'])
 for w,h in [(320,568),(360,800),(390,844),(412,915),(844,390),(915,412),(600,960),(768,1024),(1024,768),(1280,800),(700,500),(1440,900)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=w<1100);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(url)
  before=pg.evaluate('testState()');pg.locator('#sheetEditCompact').click();ed=pg.locator('.compact-editor-dialog');ed.wait_for()
  box=ed.bounding_box();roll=ed.locator('.compact-roll-scroll').bounding_box();foot=ed.locator('.compact-editor-foot').bounding_box()
  assert box['x']>=0 and box['y']>=0 and box['x']+box['width']<=w+1 and box['y']+box['height']<=h+1,(w,h,box)
  assert roll['height']>=90 and roll['y']+roll['height']<=foot['y']+1,(w,h,roll,foot)
  assert ed.get_by_role('button',name='Guardar adaptación').is_visible()
  ed.get_by_role('button',name='Compás',exact=True).click();assert '4 notas seleccionadas' in ed.inner_text()
  ed.get_by_role('button',name='Frase',exact=True).click();assert '16 notas seleccionadas' in ed.inner_text()
  ed.get_by_role('button',name='Nota',exact=True).click();ed.locator('[data-note-index="0"]').focus();pg.keyboard.press('Enter')
  assert ed.locator('[data-note-index="0"]').get_attribute('aria-pressed')=='true';assert ed.locator('[data-note-index="0"]').evaluate('(e)=>e===document.activeElement')
  ed.get_by_role('button',name='↑ Octava').click()
  assert ed.get_by_role('button',name='Deshacer').is_enabled()
  ed.get_by_role('button',name='Deshacer').click();assert ed.get_by_role('button',name='Guardar adaptación').is_disabled()
  inspector=ed.locator('.compact-editor-inspector')
  if not inspector.evaluate('(e)=>e.open'):inspector.locator('summary').click()
  assert ed.get_by_role('button',name='Centrar franja').is_visible()
  # A whole-score shift triggers recenter, can be saved using the real handler.
  ed.get_by_role('button',name='Frase',exact=True).click();ed.get_by_label('Desde').fill('1');ed.get_by_label('Hasta').fill('8');ed.get_by_label('Hasta').press('Tab')
  ed.get_by_role('button',name='↑ Octava').click();assert ed.get_by_role('button',name='Guardar adaptación').is_enabled()
  ed.get_by_role('button',name='Guardar adaptación').click();ed.wait_for(state='detached')
  after=pg.evaluate('testState()');assert after['full']==before['full'] and after['notes']==before['notes'] and after['compact']!=before['compact'] and after['map']
  pg.locator('#sheetEditCompact').click();ed.wait_for();inspector=ed.locator('.compact-editor-inspector')
  if not inspector.evaluate('(e)=>e.open'):inspector.locator('summary').click()
  ed.get_by_role('button',name='Restablecer automática').click()
  assert ed.get_by_role('button',name='Guardar adaptación').is_enabled()
  ed.get_by_role('button',name='Guardar adaptación').click();ed.wait_for(state='detached')
  assert pg.evaluate('testState()')==before
  assert not errors,errors
  print(f'PASS {w}x{h}: roll {round(roll["height"])} px, fixed action bar, selection note/measure/phrase, keyboard focus, undo, inspector, save, independent code and automatic reset',flush=True)
  pg.close()
 b.close();server.shutdown()
