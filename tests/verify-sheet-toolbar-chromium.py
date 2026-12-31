"""Ficha de partitura: real UI in five layouts, synthetic notation only."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
exe=sys.argv[2] if len(sys.argv)>2 else '/tmp/pw-review/chromium/chrome-linux/headless_shell'
score=Path('/tmp/qa-sheet-toolbar.musicxml')
notes=''.join('<note><pitch><step>'+step+'</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>' for step in ['C','D','E','F'])
xml='<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA Lectura de partitura con título extenso</work-title></work><identification><creator type="composer">Autor de prueba</creator></identification><part-list><score-part id="P1"><part-name>Flute</part-name><score-instrument id="I1"><instrument-name>Flute</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>74</midi-program></midi-instrument></score-part></part-list><part id="P1">'
for i in range(1,25):
 xml+=f'<measure number="{i}">'+('<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction><sound tempo="100"/></direction>' if i==1 else '')+notes+'</measure>'
score.write_text(xml+'</part></score-partwise>')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 for w,h in [(320,568),(390,844),(844,390),(768,1024),(1024,768),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1200,is_mobile=w<1200,accept_downloads=True)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('flute')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(score))
  pg.locator('#scoreMetadataDialog').wait_for(timeout=30000);pg.locator('#scoreMetadataSave').click()
  viewer=pg.locator('#sheetViewer');viewer.wait_for(timeout=30000)
  pg.locator('#sheetPages :is(svg,img)').first.wait_for(timeout=60000)
  pg.wait_for_timeout(300)
  toolbar=pg.locator('#sheetViewer .sheet-actions')
  geometry=pg.evaluate("""()=>{let v=document.getElementById('sheetViewer').getBoundingClientRect();return [...document.querySelectorAll('.sheet-actions > button:not([hidden])')].map(b=>{let r=b.getBoundingClientRect();return {id:b.id,x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,within:r.left>=v.left-1&&r.right<=v.right+1}})}""")
  print('toolbar',w,h,geometry,flush=True)
  assert len(geometry) in [4,5,6] and all(x['w']>=44 and x['h']>=44 and x['within'] for x in geometry)
  assert max(x['y'] for x in geometry)-min(x['y'] for x in geometry)<3
  labels=pg.evaluate("""()=>[...document.querySelectorAll('.sheet-actions > button:not([hidden]) span')].map(e=>({label:e.textContent,scroll:e.scrollWidth,width:e.clientWidth}))""")
  assert all(t['scroll']<=t['width']+1 for t in labels),labels
  pg.screenshot(path='/tmp/sheet-toolbar-'+str(w)+'x'+str(h)+'.png')
  # all primary actions operable, menus close on Escape with visible focus.
  pg.locator('#sheetMoreMenu').click();assert pg.locator('#sheetMoreActions').is_visible();
  if w==390:pg.screenshot(path='/tmp/sheet-toolbar-phone-edit.png')
  pg.keyboard.press('Escape')
  assert not pg.locator('#sheetMoreActions').is_visible() and viewer.is_visible()
  assert pg.evaluate("document.activeElement.id")=='sheetMoreMenu'
  pg.locator('#sheetMoreMenu').click();pg.locator('#sheetEditMetadata').click()
  pg.locator('#scoreMetadataDialog').wait_for();pg.locator('#scoreMetadataDialog button[value=cancel]').click();assert viewer.is_visible()
  pg.locator('#sheetMoreMenu').click();pg.locator('#sheetC').check()
  pg.wait_for_function("!document.getElementById('sheetPdf').hidden",timeout=30000)
  with pg.expect_download(timeout=30000) as pdf:pg.locator('#sheetPdf').click()
  assert pdf.value.path().read_bytes().startswith(b'%PDF-')
  pg.locator('#sheetMoreMenu').click();pg.locator('#sheetExportVideo').click()
  pg.locator('#videoExportDialog').wait_for();assert pg.locator('#videoExportPiece').inner_text().startswith('QA Lectura')
  pg.locator('#videoExportClose').click();assert viewer.is_visible()
  pg.locator('#sheetMoreMenu').click()
  with pg.expect_download(timeout=20000) as dl:pg.get_by_role('button',name='Exportar original',exact=True).click()
  assert dl.value.suggested_filename.endswith(('.xml','.musicxml')),dl.value.suggested_filename
  pg.locator('#sheetMoreMenu').click()
  with pg.expect_download(timeout=20000) as dl:pg.get_by_role('button',name='Exportar lección',exact=True).click()
  assert dl.value.suggested_filename.endswith('.practica-libro')
  pg.evaluate("()=>{window.qaPrintStacks=[];window.qaPrinted=0;window.print=()=>{window.qaPrinted++;window.qaPrintStacks.push(new Error().stack)}}")
  if not pg.locator('#sheetPrint').is_visible():pg.locator('#sheetMoreMenu').click()
  pg.locator('#sheetPrint').click();pg.wait_for_timeout(100);assert pg.evaluate('window.qaPrinted')==1,pg.evaluate('window.qaPrintStacks')
  pg.locator('#sheetMoreMenu').click();assert pg.locator('#sheetMoreActions').is_visible()
  assert pg.locator('#sheetDeleteScore').is_visible()
  pg.locator('#sheetDeleteScore').click();pg.locator('#deleteScoreDialog').wait_for()
  pg.locator('#deleteScoreDialog button[value=cancel]').click();assert viewer.is_visible()
  # Stretch reading zoom, restore width and retain visible page position.
  if not pg.locator('#sheetZoomPlus').is_visible():pg.locator('#sheetMoreMenu').click()
  pg.locator('#sheetZoomPlus').click();assert pg.locator('.reading-scale').inner_text()=='125 %'
  if not pg.locator('#sheetZoomFit').is_visible():pg.locator('#sheetMoreMenu').click()
  pg.locator('#sheetZoomFit').click();assert pg.locator('.reading-scale').inner_text()=='100 %'
  pg.keyboard.press('Escape');assert viewer.is_visible()
  viewer.evaluate('d=>{d.scrollTop=Math.min(500,d.scrollHeight-d.clientHeight)}')
  anchor=pg.evaluate("""()=>{const v=document.querySelector('#sheetViewer'),s=document.querySelector('.sheet-toolbar-shell').getBoundingClientRect().bottom,p=[...document.querySelector('#sheetPages').children].find(n=>n.getBoundingClientRect().bottom>s+1);return {scroll:v.scrollTop,page:p?[...p.parentElement.children].indexOf(p):-1,offset:p?p.getBoundingClientRect().top-s:0}}""")
  pg.locator('#sheetMoreMenu').click();pg.locator('#sheetReadMode').click()
  assert pg.locator('#sheetReadingToggle').is_visible() and not toolbar.is_visible() and pg.locator('#sheetPages').is_visible()
  if anchor['scroll']>50 and anchor['page']>=0:
   after=pg.evaluate("""i=>document.querySelector('#sheetPages').children[i].getBoundingClientRect().top-document.querySelector('.sheet-toolbar-shell').getBoundingClientRect().bottom""",anchor['page'])
   edge=viewer.evaluate('d=>d.scrollTop<=1 || d.scrollTop>=d.scrollHeight-d.clientHeight-1')
   assert abs(after-anchor['offset'])<=3 or edge,(anchor,after,edge)
  pg.locator('#sheetReadingToggle').click();assert toolbar.is_visible()
  pg.locator('#sheetMoreMenu').click();pg.locator('#sheetFullScreen').click()
  assert viewer.evaluate("d=>d.classList.contains('reading-full')") and not toolbar.is_visible()
  pg.locator('#sheetReadingToggle').click();pg.locator('#sheetMoreMenu').click();pg.locator('#sheetFullScreen').click()
  assert toolbar.is_visible() and not viewer.evaluate("d=>d.classList.contains('reading-full')")
  # Genuine practice/listen controls remain the original handlers.
  pg.locator('#sheetPractice').click();pg.wait_for_function("document.body.dataset.page==='practice'")
  pg.locator('#navHome').click();pg.locator('#homePage [data-page=library]').click()
  pg.locator('#pieces [data-piece]').filter(has_text='QA Lectura').click();viewer.wait_for()
  pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(timeout=30000)
  pg.locator('#exitFocus').click();pg.wait_for_timeout(60);pg.locator('#sessionConfirmApply').click() if pg.locator('#sessionConfirm').is_visible() else None
  if w==1366:
   pg.locator('#navHome').click();pg.locator('#homePage [data-page=library]').click()
   pg.locator('#pieces [data-piece]').filter(has_text='QA Lectura').click();viewer.wait_for()
   pg.locator('#scanEditSaved').wait_for(timeout=20000);pg.locator('#scanEditSaved').click()
   editor=pg.locator('dialog.pse-piano-dialog[open]');editor.wait_for(timeout=20000)
   editor.get_by_role('button',name='Cerrar editor',exact=True).click();editor.wait_for(state='hidden')
   viewer.wait_for();viewer.locator('.sheet-close').click();viewer.wait_for(state='hidden')
   pg.locator('#pieces [data-piece]').filter(has_not_text='QA Lectura').first.click();viewer.wait_for()
   pg.locator('#sheetMoreMenu').click();assert not pg.locator('#scanEditSaved').is_visible()
   pg.keyboard.press('Escape');pg.locator('#sheetMoreMenu').click();assert not pg.locator('#sheetDeleteScore').is_visible()
   pg.keyboard.press('Escape')
   pg.evaluate("()=>document.documentElement.dataset.appearance='dark'")
   pg.locator('#sheetMoreMenu').click();pg.screenshot(path='/tmp/sheet-toolbar-desktop-dark.png');pg.keyboard.press('Escape')
  assert not errors,errors
  print('PASS',w,h,flush=True)
  pg.close()
 b.close()
