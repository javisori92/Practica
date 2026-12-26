"""Synthetic editor interaction and geometry at five representative viewport sizes. Chromium, no music playback or physical input."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
url=sys.argv[1]; executable=sys.argv[2] if len(sys.argv)>2 else None
sizes=[(320,568),(390,844),(844,390),(1024,768),(1366,768)]
with sync_playwright() as pw:
 b=pw.chromium.launch(**({'executable_path':executable} if executable else {}),args=['--no-sandbox'])
 def create(pg,kind='solo',profile='piano'):
  pg.locator('#scoreFilesOpen').click();pg.locator('#scoreFilesNew').click();pg.locator('#scoreFilesName').fill('QA visual');pg.locator('#scoreFilesMeasures').fill('2')
  if profile=='piano':pg.locator('#scoreFilesLayout').select_option(kind)
  pg.get_by_role('button',name='Crear y editar').click()
 def open_user(w,h,profile='piano'):
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<600,accept_downloads=True)
  pg.set_default_timeout(12000);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)));pg.on('dialog',lambda d:d.accept())
  pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA visual');pg.locator('select[name=instrument]').select_option(profile);pg.get_by_role('button',name='Crear usuario').click();pg.locator('#scoreFilesOpen').wait_for();return pg,errors
 def geometry(ed):
  checks=ed.evaluate('''d=>{const tb=d.querySelector('.pse-roll-toolbar'),body=d.querySelector('.pse-body'),visible=[...tb.querySelectorAll('button,summary,select')].filter(e=>{const closed=e.closest('details:not([open])');return e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&(!closed||closed.querySelector('summary')?.contains(e))});const labels=visible.flatMap(e=>[...e.querySelectorAll('.pse-icon-caption,.pse-icon-short,.pse-hand-short,.pse-hand-full')]).filter(e=>e.getClientRects().length&&getComputedStyle(e).display!=='none').map(e=>({text:e.textContent,w:e.clientWidth,scroll:e.scrollWidth}));const measure=tb.querySelector('.pse-navigation select'),ctx=document.createElement('canvas').getContext('2d');ctx.font=getComputedStyle(measure).font;const measureText=ctx.measureText('Compás 160').width+24;return {toolbar:[tb.clientWidth,tb.scrollWidth,tb.getBoundingClientRect().height],body:[body.clientWidth,body.scrollWidth],labels,measure:[measure.getBoundingClientRect().width,measureText],hands:[...tb.querySelectorAll('.pse-roll-hands button')].map(e=>({name:e.getAttribute('aria-label'),visible:[...e.querySelectorAll('span')].filter(s=>getComputedStyle(s).display!=='none').map(s=>s.textContent)})),controls:visible.map(e=>({label:e.getAttribute('aria-label')||e.textContent.trim(),w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height,client:e.clientWidth,scroll:e.scrollWidth}))}}''')
  assert checks['toolbar'][1]<=checks['toolbar'][0]+2,checks
  assert checks['body'][1]<=checks['body'][0]+2,checks
  for c in checks['controls']:assert c['h']>=43.5 and c['w']>=43.5 and c['scroll']<=c['client']+2,c
  for c in checks['labels']:assert c['scroll']<=c['w']+1,c
  assert checks['measure'][0]>=checks['measure'][1],checks['measure']
  if checks['hands']:assert checks['hands'][0]['name']=='Asignar mano derecha' and checks['hands'][1]['name']=='Asignar mano izquierda' and checks['hands'][0]['visible'] in [['Derecha'],['D']] and checks['hands'][1]['visible'] in [['Izquierda'],['I']],checks['hands']
  return checks
 for w,h in sizes[int(sys.argv[3]) if len(sys.argv)>3 else 0:]:
  pg,errors=open_user(w,h);create(pg);ed=pg.locator('.pse-piano-dialog[open]');ed.wait_for();base=geometry(ed)
  assert pg.locator('.pse-editor-help').evaluate('d=>!d.open');pg.locator('.pse-editor-help').evaluate('d=>{d.open=true;d.open=false}')
  # The editor owns UI controls, not playback settings. Add and remove one
  # synthetic note using exactly the visible toolbar actions.
  add=ed.get_by_role('button',name='Añadir nota',exact=True);add.click();assert add.get_attribute('aria-pressed')=='true';ed.get_by_role('combobox',name='Figura a añadir').select_option('1');grid=ed.locator('.pse-piano-grid');grid.scroll_into_view_if_needed();box=grid.bounding_box();x=box['x']+95;y=box['y']+100;pg.mouse.click(x,y);bar=ed.locator('[data-roll-bar]');bar.wait_for();assert bar.count()==1
  add.click();assert add.get_attribute('aria-pressed')=='false';bar.first.click();ed.get_by_role('button',name='Asignar mano izquierda').click();assert ed.get_by_role('button',name='Asignar mano izquierda').get_attribute('aria-pressed')=='true';ed.get_by_role('button',name='Deshacer',exact=True).first.click();assert ed.get_by_role('button',name='Asignar mano derecha').get_attribute('aria-pressed')=='true';ed.get_by_role('button',name='Rehacer',exact=True).first.click();assert ed.get_by_role('button',name='Asignar mano izquierda').get_attribute('aria-pressed')=='true';ed.get_by_role('button',name='Borrar nota seleccionada').click();assert bar.count()==0;ed.get_by_role('button',name='Deshacer',exact=True).first.click();assert bar.count()==1
  summary=ed.locator('.pse-roll-advanced>summary');summary.click();assert ed.locator('.pse-roll-advanced').evaluate('d=>d.open');advanced=geometry(ed);ed.get_by_role('button',name='Añadir compás',exact=True).click();assert ed.get_by_role('combobox',name='Compás',exact=True).locator('option').count()==3
  ed.get_by_role('slider',name='Zoom de barras').evaluate("e=>{e.value=120;e.dispatchEvent(new Event('input',{bubbles:true}))}");assert '120%' in ed.locator('.pse-roll-zoom output').first.inner_text();ed.get_by_role('button',name='Restablecer zoom').click();ed.get_by_role('button',name='Propiedades del compás y tempo').click();assert ed.locator('.pse-piano-details').evaluate('d=>d.open');assert ed.get_by_role('combobox',name='Compás desde aquí').is_visible();assert not ed.locator('.pse-roll-advanced').evaluate('d=>d.open')
  # Exports remain separate and the MusicXML output contains the edited note.
  ed.locator('.pse-exports>summary').click();assert ed.get_by_role('button',name='MuseScore (.mscz)').is_visible();assert ed.get_by_role('button',name='HTML',exact=True).is_visible()
  with pg.expect_download() as download:ed.get_by_role('button',name='MusicXML',exact=True).click()
  content=Path(download.value.path()).read_text();assert '<note>' in content and '<staff>2</staff>' in content
  ed.locator('.pse-close').click();ed.wait_for(state='detached');assert not errors,errors
  print('PASS',w,h,'toolbar height',round(base['toolbar'][2]),'all controls ≥44px, no horizontal overflow, editing/history/hands/zoom/compás/exports',flush=True);pg.close()
 # Same controls in both grand staves, with common meter/tempo read-only.
 pg,errors=open_user(390,844);create(pg,'four');wrapper=pg.locator('.pse-four-hands[open]');wrapper.wait_for()
 for part in ['Primo','Secondo']:
  wrapper.get_by_role('button',name='Editar '+part,exact=True).click();ed=pg.locator('.pse-piano-dialog[open]');ed.wait_for();geometry(ed);ed.get_by_role('button',name='Grabar',exact=True).click();rec=pg.locator('.pse-record-dialog[open]');rec.wait_for();assert rec.get_by_role('combobox',name='Mano a grabar').count()==1;rec.get_by_role('button',name='Cerrar',exact=True).click();rec.wait_for(state='detached');ed.locator('.pse-close').click();wrapper.wait_for()
 wrapper.get_by_role('button',name='Cerrar',exact=True).click();assert not errors,errors;print('PASS four hands, both part editors and recording dialog (no capture)',flush=True);pg.close()
 pg,errors=open_user(390,844,'clarinet');create(pg,profile='clarinet');ed=pg.locator('.pse-piano-dialog[open]');ed.wait_for();geometry(ed);assert ed.locator('.pse-roll-hands').count()==0;ed.get_by_role('button',name='Grabar',exact=True).click();rec=pg.locator('.pse-record-dialog[open]');rec.wait_for();assert rec.get_by_role('combobox',name='Entrada').input_value()=='mic';rec.get_by_role('button',name='Cerrar',exact=True).click();ed.locator('.pse-close').click();assert not errors,errors;print('PASS monophonic editor and mic dialog (no mic capture)',flush=True);pg.close()
 b.close()
