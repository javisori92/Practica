"""Arcade-only phone orientation, rotation during a game, retained local marks."""
import sys
from playwright.sync_api import sync_playwright
u=sys.argv[1]
IPHONE='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'
ANDROID='Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36'
IPAD='Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'
with sync_playwright() as pw:
 b=pw.webkit.launch()
 for ua,portrait,landscape in [(IPHONE,(414,896),(896,414)),(ANDROID,(390,844),(844,390))]:
  pg=b.new_page(viewport={'width':landscape[0],'height':landscape[1]},has_touch=True,is_mobile=True,user_agent=ua)
  pg.set_default_timeout(12000);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(u,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA orientación');pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.evaluate("""()=>{window.qaChart=null;const old=PracticaArcade.challenge;PracticaArcade.challenge=(...a)=>{const c=old(...a);qaChart={code:c.code};return c;}}""")
  pg.locator('#homeArcade').click();assert pg.locator('#downloadMidi').count()==0
  pg.locator('#pieces [data-piece=demo]').click();pg.locator('#arcadeRotate').wait_for()
  assert pg.locator('#arcadeRotateTitle').inner_text()=='Gira el dispositivo para jugar'
  assert not pg.locator('#arcadeGame').is_visible() and not pg.locator('#arcadeLobby').is_visible()
  assert pg.locator('#arcadeStart').is_disabled() and pg.locator('#arcadeExit').is_visible()
  r=pg.locator('#arcadeRotateTitle').bounding_box();assert r['y']+r['height']<=landscape[1]
  # Seed an existing ranking for this exact challenge; it must survive a rotation.
  pg.evaluate("""()=>{const store=PracticaProfileStore.createStore(localStorage,['piano']);const p=store.current();const prefs=store.prefs(p.id,'piano');store.setPrefs(p.id,'piano',{...prefs,arcadeRecords:[{code:qaChart.code,title:'Primeros pasos',points:1234,best:1,when:Date.now()}]})}""")
  pg.set_viewport_size({'width':portrait[0],'height':portrait[1]});pg.locator('#arcadeLobby').wait_for();assert not pg.locator('#arcadeRotate').is_visible()
  # Interrupt a delayed audio preparation before any count-in is started.
  pg.evaluate("()=>{window.qaOldWait=PulsoTimbres.wait;PulsoTimbres.wait=async()=>{await new Promise(r=>setTimeout(r,900));return true}}")
  pg.locator('#arcadeStart').click()
  pg.set_viewport_size({'width':landscape[0],'height':landscape[1]});pg.locator('#arcadeRotate').wait_for()
  pg.wait_for_timeout(1100);assert not pg.locator('#arcadeGame').is_visible() and pg.locator('#arcadeDialog').get_attribute('data-mode')=='lobby'
  pg.evaluate("()=>{PulsoTimbres.wait=qaOldWait}")
  pg.set_viewport_size({'width':portrait[0],'height':portrait[1]});pg.locator('#arcadeLobby').wait_for()
  assert pg.locator('#arcadeStart').is_enabled()
  pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000);pg.locator('#arcadeGame').wait_for(timeout=15000)
  pg.set_viewport_size({'width':landscape[0],'height':landscape[1]});pg.locator('#arcadeRotate').wait_for()
  assert pg.locator('#arcadeRotateNotice').is_visible() and not pg.locator('#arcadeGame').is_visible()
  pg.wait_for_timeout(500);assert not pg.locator('#arcadeResult').is_visible()
  pg.set_viewport_size({'width':portrait[0],'height':portrait[1]});pg.locator('#arcadeInterruptedContinue').wait_for();assert pg.locator('#arcadeGame').is_visible()
  pg.locator('#arcadeInterruptedContinue').click();pg.locator('#arcadeInterrupted').wait_for(state='hidden');assert pg.locator('#arcadeRecordValue').inner_text()=='1.234'
  pg.set_viewport_size({'width':landscape[0],'height':landscape[1]});pg.locator('#arcadeRotate').wait_for()
  pg.locator('#arcadeExit').click();pg.locator('#arcadeConfirmApply').click();pg.locator('#arcadeDialog').wait_for(state='hidden');pg.locator('#homeBrand').click()
  # Main practice is unaffected in landscape.
  pg.locator('#newLesson').click();assert pg.locator('#downloadMidi').count()==0
  pg.locator('#pieces [data-piece=demo]').click();pg.locator('#setupStart').wait_for();pg.locator('#viewOptions [data-view=roll]').click();pg.locator('#setupStart').click();pg.locator('#scoreIntroStart').click(timeout=45000);pg.wait_for_function("document.body.classList.contains('live-session')")
  assert not pg.locator('#arcadeRotate').is_visible();assert not errors,errors
  pg.close();print('PASS phone',portrait,landscape,'blocked, rotate, pause, resume, preserved record, landscape practice',flush=True)
 for label,ua,touch,w,h in [('iPad',IPAD,True,1180,820),('desktop',None,False,896,414),('Android tablet','Mozilla/5.0 (Linux; Android 15; Tablet) Safari',True,1280,800)]:
  options={'viewport':{'width':w,'height':h},'has_touch':touch,'is_mobile':touch}
  if ua:options['user_agent']=ua
  pg=b.new_page(**options);pg.goto(u,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA '+label);pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#homeArcade').click();pg.locator('#pieces [data-piece=demo]').click();pg.locator('#arcadeLobby').wait_for();assert not pg.locator('#arcadeRotate').is_visible()
  pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000);pg.locator('#arcadeGame').wait_for(timeout=15000)
  pg.set_viewport_size({'width':h,'height':w});pg.wait_for_timeout(200)
  assert pg.locator('#arcadeGame').is_visible() and not pg.locator('#arcadeRotate').is_visible()
  pg.locator('#arcadeExit').click();pg.locator('#arcadeConfirmApply').click();pg.close();print('PASS',label,'both orientations',flush=True)
 b.close()
