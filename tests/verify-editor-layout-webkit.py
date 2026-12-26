"""Responsive editor disclosure and inspector; uses an empty local synthetic draft."""
import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.webkit.launch()
 for w,h in [(414,896),(896,414),(1180,820)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=True,is_mobile=True)
  pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#scoreFilesOpen').click();pg.locator('#scoreFilesNew').click();pg.locator('#scoreFilesName').fill('QA');pg.get_by_role('button',name='Crear y editar').click();editor=pg.locator('.pse-piano-dialog[open]');editor.wait_for()
  v=pg.evaluate("""()=>{let e=document.querySelector('.pse-piano-dialog'),a=e.querySelector('.pse-roll-advanced'),s=e.querySelector('.pse-roll-inspector'),g=e.querySelector('.pse-piano-grid'),b=e.querySelector('.pse-body'),r=g.getBoundingClientRect();return {w:e.clientWidth,scroll:e.scrollWidth,bodyW:b.clientWidth,bodyScroll:b.scrollWidth,advanced:a.open,inspector:s.open,grid:[r.x,r.y,r.width,r.height,r.bottom]}}""")
  print(w,h,v,flush=True)
  assert v['w']>=v['scroll']-1 and v['bodyW']>=v['bodyScroll']-1 and not v['advanced']
  editor.locator('.pse-roll-advanced summary').click()
  assert editor.get_by_label('Rejilla irregular').is_visible()
  editor.get_by_role('button',name='Cambios').click()
  assert editor.get_by_label('Compás desde aquí').is_visible()
  assert editor.locator('.pse-roll-inspector').evaluate('n=>n.open')
  pg.close()
 b.close()
