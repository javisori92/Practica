"""Fresh WebKit profiles, synthetic repertoire only, no playback."""
import sys
from playwright.sync_api import sync_playwright
url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8797/'
with sync_playwright() as pw:
 b=pw.webkit.launch()
 for w,h in [(390,844),(844,390),(768,1024),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1100,is_mobile=w<1100)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(url,wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA biblioteca');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('[data-page="library"]').click()
  pg.evaluate("""()=>{const p={meter:[4,4],bpm:80,tracks:[{name:'Melodía',notes:[{midi:60,beat:0,duration:1}]}]};localStorage.setItem('pulso.v1.pieces',JSON.stringify(Array.from({length:28},(_,i)=>({...structuredClone(p),id:'qa-list-'+i,title:'Ejercicio QA '+String(i+1).padStart(2,'0'),author:'Autor de prueba',diff:i%2?'Intermedio':'Fácil'}))))}""")
  pg.reload(wait_until='domcontentloaded')
  pg.locator('[data-page="library"]').click()
  assert pg.locator('#pieces [data-piece="demo"]').is_visible()
  pg.locator('#libraryListOptions').click()
  pg.locator('#libraryManagement summary').click()
  pg.get_by_role('button',name='+ Libro',exact=True).click()
  d=pg.locator('.library-folder-dialog')
  d.get_by_label('Nombre',exact=True).fill('Método QA');d.get_by_label('Autor (opcional)',exact=True).fill('Profesor QA');d.get_by_role('button',name='Guardar',exact=True).click()
  book=pg.evaluate('PracticaLibraryFolders.current()')
  assert pg.locator('[data-collection="books"]').get_attribute('aria-pressed')=='true'
  pg.get_by_role('button',name='+ Carpeta',exact=True).click()
  d=pg.locator('.library-folder-dialog');d.get_by_label('Nombre',exact=True).fill('Unidad 1');d.get_by_role('button',name='Guardar',exact=True).click()
  child=pg.evaluate('PracticaLibraryFolders.current()')
  assert child!=book
  pg.evaluate("""child=>PracticaLibraryFolders.store().setPiece('demo',{folder:child,description:'QA',order:1})""",child)
  pg.locator('#libraryCollectionSelect').select_option('all')
  pg.locator('#libraryListOptionsDone').click()
  assert pg.locator('#pieces [data-piece="demo"]').is_visible(),'all includes filed pieces'
  pg.locator('[data-library-view="list"]').click()
  assert not pg.locator('#pieces').is_visible()
  assert pg.locator('#libraryListRows [data-piece="demo"]').is_visible()
  assert pg.locator('#libraryListRows tr').count()>30
  assert not pg.locator('#libraryListOptionsDialog').is_visible()
  geom=pg.evaluate("""()=>{const wrap=document.querySelector('#libraryListWrap'),head=document.querySelector('#libraryList th');wrap.scrollTop=180;const box=wrap.getBoundingClientRect(),hr=head.getBoundingClientRect();return {size:[wrap.clientWidth,wrap.scrollWidth],scroll:wrap.scrollTop,y:hr.top-box.top,head:hr.width,doc:[document.documentElement.clientWidth,document.documentElement.scrollWidth]}}""")
  assert geom['size'][1]<=geom['size'][0]+1 and geom['doc'][1]<=geom['doc'][0]+1 and geom['scroll']>50 and abs(geom['y'])<3 and geom['head']>=100,geom
  pg.locator('#search').fill('Método QA')
  assert pg.locator('#libraryListRows tr').count()==1
  assert pg.locator('#libraryListRows [data-piece="demo"]').is_visible()
  pg.locator('#libraryListRows [data-favorite="demo"]').click()
  pg.locator('#search').fill('')
  pg.locator('#libraryListOptions').click()
  pg.locator('#libraryCollectionSelect').select_option('favorites')
  assert pg.locator('#libraryListRows tr').count()==1
  assert pg.locator('#libraryListRows [data-favorite="demo"]').get_attribute('aria-pressed')=='true'
  pg.locator('#libraryCollectionSelect').select_option('books')
  assert pg.locator('#libraryListRows tr').count()==0
  pg.locator('.folder-grid button').filter(has_text='Método QA').click()
  pg.locator('.folder-grid button').filter(has_text='Unidad 1').click()
  assert pg.locator('#libraryListRows [data-piece="demo"]').is_visible()
  pg.locator('#libraryDifficultySelect').select_option('Intermedia');assert pg.locator('#libraryListRows tr').count()==0
  pg.locator('#libraryDifficultySelect').select_option('all');assert pg.locator('#libraryListRows tr').count()==1
  pg.locator('#libraryCollectionSelect').select_option('folders')
  pg.locator('.folder-grid button').filter(has_text='Método QA').click()
  pg.locator('.folder-grid button').filter(has_text='Unidad 1').click()
  assert pg.locator('#libraryListRows [data-piece="demo"]').is_visible()
  pg.locator('#libraryListOptionsDone').click()
  pg.locator('[data-library-view="cards"]').click()
  assert pg.locator('#pieces [data-piece="demo"]').is_visible()
  pg.locator('[data-library-view="list"]').click()
  pg.reload(wait_until='domcontentloaded');pg.locator('[data-page="library"]').click()
  assert pg.locator('#libraryListWrap').is_visible()
  # Every selection mode shares list/table, collections and filters; only
  # management is hidden, and the actual piece remains selectable.
  for flow in ['lesson','recital','player']:
   pg.locator('#catalogBack').click()
   pg.locator('#homePage [data-flow="'+flow+'"]').first.click() if flow!='lesson' else pg.locator('#newLesson').click()
   pg.locator('#libraryListWrap').wait_for()
   assert not pg.locator('#libraryManagement').is_visible()
   assert pg.locator('[data-library-view="list"]').get_attribute('aria-pressed')=='true'
   pg.locator('#libraryListOptions').click()
   pg.locator('#libraryResetFilters').click()
   pg.locator('#libraryCollectionSelect').select_option('books')
   pg.locator('.folder-grid button').filter(has_text='Método QA').click()
   pg.locator('.folder-grid button').filter(has_text='Unidad 1').click()
   assert pg.locator('#libraryListRows [data-piece="demo"]').is_visible()
   pg.locator('#libraryListOptionsDone').click()
  assert not errors,errors
  print(f'PASS {w}x{h}: sticky header, no overflow, book/folder navigation, filters, favorites, persisted view, all three catalog modes. {geom}',flush=True)
  pg.close()
 b.close()
