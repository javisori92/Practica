"""Category form, real file import/edit, metadata-preserving export/import. Original synthetic notes only."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,sys,tempfile
URL,EXE=sys.argv[1:3]
fixture=Path('/tmp/qa-categoria.musicxml')
fixture.write_text("""<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA categoría</work-title></work><identification><creator type="composer">Autor QA</creator></identification><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><note><pitch><step>D</step><octave>4</octave></pitch><duration>2</duration><type>half</type></note><note><pitch><step>G</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note><note><pitch><step>E</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note></measure></part></score-partwise>""")
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=EXE,args=['--no-sandbox'])
 for i,(w,h) in enumerate([(320,568),(390,844),(844,390),(1024,768),(1366,768)]):
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300,accept_downloads=True,color_scheme='dark' if i%2 else 'light')
  pg.set_default_timeout(15000);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  pg.goto(URL,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA categoría');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#homePage [data-page=library]').click()
  # Make a book in the real library; metadata should offer it without mixing it with category.
  pg.locator('#libraryListOptions').click();pg.locator('#libraryManagement summary').click()
  pg.get_by_role('button',name='+ Libro',exact=True).click();folder=pg.locator('.library-folder-dialog')
  folder.get_by_label('Nombre',exact=True).fill('Método QA');folder.get_by_role('button',name='Guardar',exact=True).click()
  book=pg.evaluate('PracticaLibraryFolders.current()');pg.locator('#libraryListOptionsDone').click()
  # Real add-file picker.
  pg.locator('#addScoreOpen').click()
  with pg.expect_file_chooser() as event:pg.locator('#addScoreDialog').get_by_role('button',name='Importar archivo',exact=False).click()
  event.value.set_files(str(fixture))
  d=pg.locator('#scoreMetadataDialog');d.wait_for(timeout=30000)
  assert pg.evaluate('document.activeElement.id')=='scoreMetadataHeading'
  category=d.locator('#scoreMetadataCategory');film=d.locator('#scoreMetadataFilm');style=d.locator('#scoreMetadataStyle');game=d.locator('#scoreMetadataGame')
  assert category.evaluate('e=>e.tagName')=='SELECT' and category.input_value()=='none'
  assert not game.is_visible() and not film.is_visible() and not style.is_visible() and not d.locator('#scoreMetadataLegacyType').is_visible()
  assert d.get_by_label('Carpeta / libro').input_value()==book
  d.locator('#scoreMetadataSubtitle').fill('Subtítulo real QA')
  category.select_option('soundtrack');assert film.is_visible() and not style.is_visible();film.fill('Película sintética QA')
  category.select_option('classical');assert not film.is_visible() and style.is_visible() and 'Periodo' in style.locator('xpath=..').inner_text();style.fill('Romanticismo')
  category.select_option('soundtrack');assert film.input_value()=='Película sintética QA' and not style.is_visible()
  category.select_option('videogames');assert game.is_visible() and not film.is_visible() and not style.is_visible();game.fill('Videojuego sintético QA')
  category.select_option('soundtrack');assert not game.is_visible() and film.is_visible()
  d.get_by_label('Número de lección (0: automático)').fill('3')
  d.get_by_label('Descripción / objetivos de la lección').fill('Respiración y coordinación QA')
  # Sheet geometry and fixed controls before and after scroll.
  def geom():
   return d.evaluate("""d=>{const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,b:r.bottom}};let s=d.querySelector('.score-meta-scroll');return {dialog:box(d),header:box(d.querySelector('header')),footer:box(d.querySelector('footer')),scroll:box(s),max:s.scrollHeight-s.clientHeight,pageY:scrollY,pageW:document.documentElement.scrollWidth,targets:[...d.querySelectorAll('input,select,textarea,button')].filter(e=>e.getClientRects().length&&!e.closest('[hidden]')).map(e=>({label:e.id||e.textContent.trim(),...box(e)}))}}""")
  before=geom();d.locator('.score-meta-scroll').evaluate('e=>e.scrollTop=e.scrollHeight');after=geom()
  assert before['dialog']['x']>=-1 and before['dialog']['b']<=h+1 and before['pageW']<=w+2,before
  assert before['header']==after['header'] and before['footer']==after['footer'] and before['pageY']==after['pageY'],(before,after)
  assert before['scroll']['h']>=60 and all(t['w']>=47.5 and t['h']>=47.5 for t in before['targets']),before
  d.locator('#scoreMetadataSave').click();sheet=pg.locator('#sheetViewer');sheet.wait_for(timeout=30000)
  assert sheet.locator('#sheetSubtitle').inner_text()=='Subtítulo real QA'
  assert sheet.locator('#sheetOrigin').inner_text()=='De la película Película sintética QA'
  pid=pg.evaluate("JSON.parse(localStorage.getItem('pulso.v1.pieces'))[0].id")
  def org():return pg.evaluate('(id)=>PracticaLibraryFolders.idMeta(id)',pid)
  def wait_category(value):pg.wait_for_function('([id,value])=>PracticaLibraryFolders.idMeta(id).category===value',arg=[pid,value])
  m=org();assert m['category']=='soundtrack' and m['film']=='Película sintética QA' and m['style']=='Romanticismo' and m['folder']==book and m['order']==3 and m['description']=='Respiración y coordinación QA',m
  # Change category on the same saved piece; hidden film and subtitle survive.
  sheet.locator('#sheetEditMenu').click();sheet.locator('#sheetEditMetadata').click();d.wait_for()
  category.select_option('classical');assert style.input_value()=='Romanticismo' and not film.is_visible();d.locator('#scoreMetadataSave').click();d.wait_for(state='hidden')
  wait_category('classical');assert sheet.locator('#sheetOrigin').is_hidden() and sheet.locator('#sheetSubtitle').inner_text()=='Subtítulo real QA'
  assert org()['film']=='Película sintética QA' and org()['category']=='classical'
  sheet.locator('#sheetEditMenu').click();sheet.locator('#sheetEditMetadata').click();d.wait_for()
  category.select_option('soundtrack');assert film.input_value()=='Película sintética QA';d.locator('#scoreMetadataSave').click();d.wait_for(state='hidden')
  wait_category('soundtrack');assert sheet.locator('#sheetOrigin').is_visible()
  sheet.locator('#sheetEditMenu').click();sheet.locator('#sheetEditMetadata').click();d.wait_for()
  category.select_option('videogames');assert game.input_value()=='Videojuego sintético QA' and not film.is_visible()
  d.locator('#scoreMetadataSave').click();d.wait_for(state='hidden')
  wait_category('videogames');assert sheet.locator('#sheetOrigin').inner_text()=='Del videojuego Videojuego sintético QA'
  assert sheet.locator('#sheetSubtitle').inner_text()=='Subtítulo real QA'
  assert org()['film']=='Película sintética QA' and org()['game']=='Videojuego sintético QA'
  sheet.get_by_role('button',name='Cerrar partitura').click()
  pg.locator('#search').fill('Videojuegos');assert pg.locator('#pieces [data-piece="'+pid+'"]').is_visible()
  assert 'Del videojuego Videojuego sintético QA' in pg.locator('#pieces [data-piece="'+pid+'"]').inner_text()
  pg.locator('[data-library-view=list]').click();assert 'Del videojuego Videojuego sintético QA' in pg.locator('#libraryListRows [data-piece="'+pid+'"]').inner_text()
  pg.locator('#search').fill('Videojuego sintético QA');assert pg.locator('#libraryListRows [data-piece="'+pid+'"]').is_visible()
  pg.locator('#search').fill('')
  # Convert the fixture to an old, mixed organization entry and verify preservation.
  pg.evaluate("""id=>{const data=PracticaLibraryFolders.state(),m=data.pieces[id];delete m.category;m.type='Vals de salón';m.style='Estilo anterior QA';m.film='Película antigua QA';PracticaLibraryFolders.store().restore(data)}""",pid)
  pg.locator('#libraryListRows [data-piece="'+pid+'"]').click();sheet.wait_for()
  sheet.locator('#sheetEditMenu').click();sheet.locator('#sheetEditMetadata').click();d.wait_for()
  assert category.input_value()=='legacy' and d.locator('#scoreMetadataLegacyType').input_value()=='Vals de salón' and not film.is_visible()
  assert style.input_value()=='Estilo anterior QA';category.select_option('classical');d.locator('#scoreMetadataSave').click();d.wait_for(state='hidden')
  wait_category('classical');m=org();assert m['category']=='classical' and m['type']=='Vals de salón' and m['style']=='Estilo anterior QA' and m['film']=='Película antigua QA',m
  if w==390:
   sheet.locator('#sheetEditMenu').click();sheet.locator('#sheetEditMetadata').click();d.wait_for();category.select_option('videogames');d.locator('#scoreMetadataSave').click();d.wait_for(state='hidden')
   wait_category('videogames');sheet.locator('#sheetShareMenu').click()
   with pg.expect_download(timeout=20000) as event:sheet.get_by_role('button',name='Exportar lección').click()
   portable=json.loads(Path(event.value.path()).read_text());m=portable['lessons'][0]['meta']
   assert m['category']=='videogames' and m['game']=='Videojuego sintético QA' and m['type']=='Vals de salón' and m['film']=='Película antigua QA' and m['subtitle']=='Subtítulo real QA'
   out=Path('/tmp/qa-category.practica-libro');out.write_text(json.dumps(portable))
   sheet.get_by_role('button',name='Cerrar partitura').click()
   pg.locator('#files').set_input_files(str(out))
   pg.wait_for_function("()=>JSON.parse(localStorage.getItem('pulso.v1.pieces')).length===2",timeout=30000)
   assert any(k!=pid and m.get('category')=='videogames' and m['game']=='Videojuego sintético QA' and m['film']=='Película antigua QA' for k,m in pg.evaluate('PracticaLibraryFolders.state().pieces').items())
   # Export/import a real selected batch as a new independent copy.
   pg.locator('#libraryListOptions').click();pg.locator('#libraryResetFilters').click()
   pg.locator('.library-options-batch summary').click();pg.locator('#libraryBatchToggle').click()
   pg.locator('#libraryListRows [data-batch-piece="'+pid+'"]').click();pg.locator('#libraryListOptions').click()
   with pg.expect_download(timeout=20000) as event:pg.locator('#libraryBatchExport').click()
   batch=json.loads(Path(event.value.path()).read_text())
   assert batch['format']=='practica-partituras' and batch['lessons'][0]['meta']['category']=='videogames' and batch['lessons'][0]['meta']['game']=='Videojuego sintético QA' and batch['lessons'][0]['meta']['type']=='Vals de salón'
   batchFile=Path('/tmp/qa-category.practica-partituras');batchFile.write_text(json.dumps(batch))
   pg.locator('#libraryListOptionsDone').click()
   pg.locator('input[aria-label="Importar lote de partituras"]').set_input_files(str(batchFile))
   review=pg.locator('#batchScoreDialog');review.wait_for(timeout=30000)
   review.locator('input[type=checkbox]').first.check();review.get_by_role('button',name='Importar selección').click()
   pg.wait_for_function("()=>JSON.parse(localStorage.getItem('pulso.v1.pieces')).length===3",timeout=30000)
   assert sum(m.get('category')=='videogames' and m['game']=='Videojuego sintético QA' and m['film']=='Película antigua QA' for m in pg.evaluate('PracticaLibraryFolders.state().pieces').values())==3
   # Profile backup includes complete organization metadata without changing score IDs.
   pg.locator('#catalogBack').click();pg.locator('#usersTrigger').click()
   pg.locator('#usersDialog').get_by_role('button',name='Editar y gestionar a QA categoría').click()
   pg.locator('#usersDialog').get_by_role('button',name='Exportar copia de QA categoría').click()
   with pg.expect_download() as e:pg.locator('#usersDialog').get_by_role('link',name='Descargar copia JSON').click()
   backup=json.loads(Path(e.value.path()).read_text());assert backup['libraryOrganization']['pieces'][pid]['category']=='videogames' and backup['libraryOrganization']['pieces'][pid]['game']=='Videojuego sintético QA'
  assert not errors,errors
  print('PASS',w,h,'native category, conditional fields, book/lesson, file import/edit, metadata preservation, card/list/search and fixed controls',flush=True)
  pg.close()
 b.close()
