from playwright.sync_api import sync_playwright
from pathlib import Path
import json,base64,sys,subprocess
fixture=Path('/tmp/qa-practica-batch.practica-partituras')
subprocess.run(['node',str(Path(__file__).with_name('test-portable-batch.cjs')),str(fixture)],check=True)
manifest=json.loads(fixture.read_text())
with sync_playwright() as pw:
 b=pw.webkit.launch(headless=True)
 for w,h in [(414,896),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<600,is_mobile=w<600,accept_downloads=True)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA Lote');pg.locator('select[name=instrument]').select_option('flute');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('[data-page="library"]').click()
  pg.evaluate("()=>localStorage.setItem('pulso.v1.scores',JSON.stringify([{pieceId:'old',title:'Keep',total:42}]))")
  before=pg.evaluate("()=>localStorage.getItem('pulso.v1.scores')")
  pick=pg.locator('input[aria-label="Importar lote de partituras"]')
  d=pg.locator('#batchScoreDialog')
  pick.set_input_files(str(fixture));d.wait_for(state='visible',timeout=20000)
  assert d.locator('input:checked').count()==2
  assert pg.evaluate("()=>PracticaCatalog.store.peek()") in (None,'[]')
  d.get_by_role('button',name='Importar selección').click()
  pg.wait_for_function("()=>JSON.parse(PracticaCatalog.store.peek()||'[]').length===2",timeout=30000)
  def inspect(): return pg.evaluate("()=>({state:PracticaLibraryFolders.state(),catalog:JSON.parse(PracticaCatalog.store.peek()),scores:localStorage.getItem('pulso.v1.scores')})")
  result=inspect();assert not result['state']['folders'] and result['scores']==before,result
  assert all(m['folder'] is None for m in result['state']['pieces'].values())
  pg.locator('#search').fill('Prueba lote')
  pg.locator('#libraryListOptions').click()
  if not pg.locator('.library-options-batch').evaluate('e=>e.open'):pg.locator('.library-options-batch summary').click()
  pg.locator('#libraryBatchToggle').click()
  if not pg.locator('#libraryListOptionsDialog').is_visible():pg.locator('#libraryListOptions').click()
  if not pg.locator('.library-options-batch').evaluate('e=>e.open'):pg.locator('.library-options-batch summary').click()
  pg.locator('#libraryBatchAll').click()
  assert '2 seleccionadas' in pg.locator('#libraryBatchCount').inner_text()
  if pg.locator('#libraryListOptionsDialog').is_visible():pg.locator('#libraryListOptionsDone').click()
  pg.locator('[data-library-view="list"]').click()
  assert pg.locator('#libraryListRows [data-batch-piece][aria-pressed=true]').count()==2
  pg.locator('#libraryListOptions').click()
  if not pg.locator('.library-options-batch').evaluate('e=>e.open'):pg.locator('.library-options-batch summary').click()
  with pg.expect_download(timeout=20000) as event:pg.locator('#libraryBatchExport').click()
  if pg.locator('#libraryListOptionsDialog').is_visible():pg.locator('#libraryListOptionsDone').click()
  exported=json.loads(Path(event.value.path()).read_text())
  assert exported['format']=='practica-partituras' and len(exported['lessons'])==2 and 'book' not in exported
  assert exported['lessons'][0]['source']['bytes']==manifest['lessons'][0]['source']['bytes']
  assert exported['lessons'][0]['source']['original']==manifest['lessons'][0]['source']['original']
  assert 'scores' not in exported
  pick.set_input_files(str(fixture));d.wait_for(state='visible');assert d.locator('input:checked').count()==0
  assert d.get_by_role('button',name='Importar selección').is_disabled()
  d.get_by_role('button',name='Cancelar').click();pg.wait_for_timeout(200)
  assert inspect()==result
  pick.set_input_files(str(fixture));d.wait_for(state='visible');d.locator('input').first.check();d.get_by_role('button',name='Importar selección').click()
  pg.wait_for_function("()=>JSON.parse(PracticaCatalog.store.peek()||'[]').length===3",timeout=30000)
  result2=inspect();assert len(set(x['id'] for x in result2['catalog']))==3 and result2['scores']==before
  assert result2['catalog'][0]['title']=='Prueba lote A (2)',result2['catalog'][0]
  pick.set_input_files(str(fixture)+'.bad');pg.wait_for_timeout(1200);assert inspect()==result2 and not d.is_visible()
  assert not errors,errors
  print(f'PASS {w}x{h}: review/no prewrites, 2 independent scores, selection across cards/list, exact original download, duplicate cancel and keep-copy, corrupt package rejected, previous ranking unchanged.',flush=True)
  pg.close()
 b.close()
