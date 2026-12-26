"""Presentation regression: isolated original demo score and local QA profiles."""
import sys
from playwright.sync_api import sync_playwright
u=sys.argv[1]
def target(pg,selector,minimum=48):
 loc=pg.locator(selector);loc.wait_for()
 r=loc.bounding_box()
 assert r and r['height']>=minimum-.6 and r['width']>=minimum-.6,(selector,r)
def bounds(pg):
 assert pg.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1')
with sync_playwright() as pw:
 b=pw.webkit.launch()
 for w,h in [(320,568),(414,896),(896,414),(1024,768),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300)
  pg.set_default_timeout(12000)
  pg.goto(u,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA audit');pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#scoreFilesOpen').wait_for()
  target(pg,'#help');bounds(pg)
  pg.locator('#homePage [data-page="library"]').click()
  if w<=600:assert not pg.locator('#navHome').is_visible()
  pg.locator('#libraryListOptions').click();target(pg,'#library .catalog-scope button[data-collection="all"]');pg.locator('#libraryListOptionsDone').click();target(pg,'#libraryViewSwitch [data-library-view="list"]');pg.locator('#libraryViewSwitch [data-library-view="list"]').click();bounds(pg)
  pg.locator('#catalogBack').click()
  pg.locator('#micSettingsOpen').click();pg.locator('#settingsTab-sound').click();target(pg,'#masterVolumeReset');target(pg,'#micSettingsSave');pg.locator('#micSettingsCancel').click()
  pg.locator('#newLesson').click()
  # List mode is shared between flows.
  pg.locator('#libraryViewSwitch [data-library-view="cards"]').click()
  pg.locator('#pieces [data-piece=demo]').click();pg.locator('#setupStart').wait_for();target(pg,'#setupStart');target(pg,'#lessonAdvanced summary')
  pg.locator('#viewOptions [data-view=roll]').click();pg.locator('#setupStart').click();pg.locator('#scoreIntroStart').click(timeout=45000);pg.wait_for_function("document.body.classList.contains('live-session')")
  target(pg,'#stop');target(pg,'#restart');bounds(pg)
  pg.locator('#exitFocus').click();pg.wait_for_timeout(60);pg.locator('#sessionConfirmApply').click() if pg.locator('#sessionConfirm').is_visible() else None;pg.locator('#homeBrand').click();pg.locator('#homePage [data-flow=player]').click();pg.locator('#pieces [data-piece=demo]').click()
  pg.locator('#playerPlay').wait_for();target(pg,'#playerPlay');target(pg,'#playerStop');bounds(pg)
  assert pg.locator('#studioMore svg').count()==1 and pg.locator('#playerOptions svg').count()==1
  assert pg.locator('#studioMore svg').inner_html()!=pg.locator('#playerOptions svg').inner_html()
  assert pg.locator('#studioView').evaluate("e=>getComputedStyle(e).color")=='rgb(243, 246, 252)'
  # Both menus still work and do not require keyboard dimension changes.
  pg.locator('#studioMore').click();pg.locator('#studioOptionsDialog').wait_for();pg.locator('#studioOptionsClose').click()
  pg.locator('#playerSpeed').click();pg.locator('#playerOptionsDialog').wait_for();pg.locator('#playerOptionsDone').click()
  print('PASS',w,h,'visible 48px controls, navigation, no overflow, distinguishable options',flush=True)
  pg.close()
 b.close()
