"""Appearance preferences, isolated local profiles; no musical playback."""
from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as pw:
 b=pw.webkit.launch()
 for w,h in [(414,896),(1024,768),(896,414)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=True,is_mobile=True,color_scheme='dark',reduced_motion='reduce')
  pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA visual');pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#scoreFilesOpen').wait_for()
  def state():return pg.locator('html').evaluate('e=>[e.dataset.appearance,e.dataset.appearanceText,e.dataset.appearanceContrast,e.dataset.appearanceTransparency,e.dataset.appearanceMotion]')
  assert state()==['dark','100','normal','normal','reduce'],state()
  def pane():
   pg.locator('#micSettingsOpen').click();pg.locator('#settingsTab-appearance').click();assert pg.locator('#appearanceTheme').is_visible()
  pane();pg.locator('#appearanceTheme').select_option('light');pg.locator('#micSettingsCancel').click();assert state()[0]=='dark'
  pane();assert pg.locator('#appearanceTheme').input_value()=='auto'
  pg.locator('#appearanceTheme').select_option('dark');pg.locator('#appearanceText').select_option('130');pg.locator('#appearanceContrast').select_option('high');pg.locator('#appearanceTransparency').select_option('reduce');pg.locator('#appearanceMotion').select_option('reduce');pg.locator('#micSettingsSave').click()
  pg.wait_for_function("document.documentElement.dataset.appearanceText==='130'")
  assert state()==['dark','130','high','reduce','reduce'],state()
  pg.reload(wait_until='domcontentloaded');pg.locator('#scoreFilesOpen').wait_for();assert state()==['dark','130','high','reduce','reduce']
  assert pg.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1')
  pg.screenshot(path=f'/tmp/appearance-dark-{w}-{h}.png')
  pane();pg.screenshot(path=f'/tmp/appearance-settings-{w}-{h}.png');pg.locator('#appearanceTheme').select_option('light');pg.locator('#appearanceText').select_option('200');pg.locator('#micSettingsSave').click();pg.wait_for_function("document.documentElement.dataset.appearanceText==='200'")
  assert pg.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1')
  pg.screenshot(path=f'/tmp/appearance-text-{w}-{h}.png')
  print('PASS',w,h,state(),flush=True)
  pg.close()
 b.close()
