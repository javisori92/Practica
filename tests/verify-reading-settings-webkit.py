"""Reading settings round-trip, visibility by profile, actual native annotations."""
import sys
from playwright.sync_api import sync_playwright
u=sys.argv[1]
with sync_playwright() as pw:
 b=pw.webkit.launch()
 for instrument,w,h in [('piano',414,896),('flute',414,896),('piano',1024,768),('voice',414,896)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True)
  pg.set_default_timeout(12000);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(u,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA lectura');pg.locator('select[name=instrument]').select_option(instrument)
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  def reading():
   pg.locator('#micSettingsOpen').click();pg.locator('#settingsTab-reading').click()
  reading()
  assert pg.locator('#settingsKeyboardReading').is_visible()==(instrument=='piano')
  assert pg.locator('#settingsInstrumentReading').is_visible()==(instrument!='voice')
  assert pg.locator('#settingsVoiceReading').is_visible()==(instrument=='voice')
  fields=['settingsScoreNames'] if instrument!='voice' else []
  if instrument=='piano':fields+=['settingsKeyNames','settingsKeyStaff']
  for f in fields:assert not pg.locator('#'+f).is_checked();pg.locator('#'+f).check()
  if instrument!='voice':pg.locator('#settingsWrittenFingers').uncheck()
  else:pg.locator('#settingsVoiceLabels').uncheck()
  pg.locator('#micSettingsCancel').click();reading()
  for f in fields:assert not pg.locator('#'+f).is_checked();pg.locator('#'+f).check()
  if instrument!='voice':assert pg.locator('#settingsWrittenFingers').is_checked();pg.locator('#settingsWrittenFingers').uncheck()
  else:assert pg.locator('#settingsVoiceLabels').is_checked();pg.locator('#settingsVoiceLabels').uncheck()
  pg.locator('#micSettingsSave').click();pg.reload(wait_until='domcontentloaded');reading()
  for f in fields:assert pg.locator('#'+f).is_checked()
  if instrument!='voice':assert not pg.locator('#settingsWrittenFingers').is_checked()
  else:assert not pg.locator('#settingsVoiceLabels').is_checked()
  pg.locator('#micSettingsCancel').click()
  if instrument!='voice':
   pg.locator('#newLesson').click();pg.locator('#pieces [data-piece=demo]').click();pg.locator('#setupStart').wait_for()
   if instrument=='piano':pg.locator('#viewOptions [data-view=staff]').click()
   pg.wait_for_function("document.querySelector('#engravedScore .note-name, #engravedVertical .note-name')",timeout=60000)
   if instrument=='piano':assert pg.locator('#keyboard').evaluate("e=>e.classList.contains('show-key-names')")
  assert not errors,errors
  print('PASS',instrument,w,h,'reading settings save/cancel/reload and annotations',flush=True)
  pg.close()
 b.close()
