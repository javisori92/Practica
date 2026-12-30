"""Workspace controls, measure navigation and help in the current editor."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
url=sys.argv[1]; executable=sys.argv[2] if len(sys.argv)>2 else None
sizes=[(320,568),(390,844),(568,320),(844,390),(1024,768),(1366,768)]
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
 for w,h in sizes:
  pg,errors=open_user(w,h);create(pg)
  ed=pg.locator('.pse-piano-dialog[open]');ed.wait_for()
  def check(loc):
   box=loc.bounding_box()
   assert box and min(box['x'],box['y'])>=-1 and box['x']+box['width']<=w+1 and box['y']+box['height']<=h+1,(w,h,box)
   assert loc.evaluate("""e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))}"""),(w,h,loc)
  for sel in ['.pse-header .pse-close','.pse-header .pse-primary','.pse-quick-nav input','.pse-roll-advanced>summary','.pse-workspace-top [aria-label="Mezclador"]']:
   check(ed.locator(sel))
  slider=ed.locator('.pse-quick-nav input')
  slider.fill(slider.get_attribute('max'))
  pg.wait_for_timeout(150)
  assert slider.get_attribute('aria-valuetext').startswith('Compás 2 de 2')
  menu=ed.locator('.pse-roll-advanced>summary')
  menu.click()
  help_button=ed.get_by_role('button',name='Ayuda y atajos')
  help_button.scroll_into_view_if_needed();check(help_button);help_button.click()
  ed.locator('.pse-editor-help[open]').wait_for()
  close=ed.get_by_role('button',name='Cerrar herramientas')
  check(close);close.click()
  assert not errors,errors
  print('PASS',w,h)
  pg.close()
