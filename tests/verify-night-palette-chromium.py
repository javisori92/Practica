"""Dark theme: visible text contrast + actual resume and navigation. Synthetic profile only."""
from playwright.sync_api import sync_playwright
import sys
exe=sys.argv[2] if len(sys.argv)>2 else '/tmp/pw-review/chromium/chrome-linux/headless_shell'
contrast=r"""root=>{const rgb=s=>{const n=s.match(/[\d.]+/g);return n?n.map(Number):[0,0,0,0]}; const lin=x=>(x/=255)<=.04045?x/12.92:((x+.055)/1.055)**2.4;const lum=a=>.2126*lin(a[0])+.7152*lin(a[1])+.0722*lin(a[2]); const bg=e=>{for(let n=e;n;n=n.parentElement){const s=getComputedStyle(n),c=rgb(s.backgroundColor);if(s.backgroundImage!=='none')return null;if(c.length===3||(c[3]??1)>.98)return c;}return [17,28,48]};return [...root.querySelectorAll('*')].filter(e=>e.getClientRects().length&&e.childNodes.length&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&!e.closest('svg,canvas,#sheetPages,.engraved,.pse-staff')&&getComputedStyle(e).visibility!=='hidden'&&!e.closest('[hidden]')).flatMap(e=>{const b=bg(e);if(!b)return [];const s=getComputedStyle(e),c=rgb(s.color),ratio=(Math.max(lum(b),lum(c))+.05)/(Math.min(lum(b),lum(c))+.05);return ratio<4.4?[{id:e.id,cls:String(e.className),text:e.textContent.trim().slice(0,55),ratio:Math.round(ratio*100)/100,fg:s.color,bg:b}]:[]})}"""
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 for w,h in [(390,844),(844,390),(1024,768),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1200,is_mobile=w<1200,color_scheme='dark')
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA noche');pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.wait_for_timeout(150)
  assert pg.evaluate("document.documentElement.dataset.appearance")=='dark'
  def inspect(selector,label):
   result=pg.locator(selector).evaluate(contrast)
   print(w,h,label,result,flush=True)
   assert not result,(w,h,label,result)
   return result
  inspect('#homePage','inicio')
  pg.locator('#newLesson').click();pg.locator('#pieces [data-piece=demo]').click();pg.locator('#setupStart').click()
  pg.locator('#scoreIntroStart').click();pg.wait_for_function("document.body.classList.contains('live-session')")
  pg.locator('#exitFocus').click();pg.wait_for_timeout(60);pg.locator('#sessionConfirmApply').click() if pg.locator('#sessionConfirm').is_visible() else None;pg.locator('#navHome').click()
  assert pg.locator('#resumeLessonTitle').inner_text()=='Primeros pasos'
  assert pg.locator('#homeResumeInfo').is_visible()
  assert not pg.locator('#homeResumeInfo').evaluate(contrast)
  pg.locator('#resumeLesson').click();pg.locator('#scoreIntroStart').wait_for();pg.locator('#scoreIntroCancel').click()
  if pg.locator('#exitFocus').is_visible():pg.locator('#exitFocus').click();pg.wait_for_timeout(60);pg.locator('#sessionConfirmApply').click() if pg.locator('#sessionConfirm').is_visible() else None
  pg.locator('#navHome').click()
  pg.locator('#micSettingsOpen').click()
  inspect('#micSettingsDialog','ajustes')
  assert not pg.locator('#micSettingsDialog .settings-tab:visible').first.evaluate(contrast)
  for id in ['entry','sound','reading','piano','sync','appearance','backup']:
   tab=pg.locator('#settingsTab-'+id)
   if tab.count() and tab.is_visible():
    tab.click();inspect('#micSettingsDialog','ajustes '+id)
    if w<=600 and pg.locator('#settingsBack').is_visible():pg.locator('#settingsBack').click()
  pg.locator('#micSettingsClose').click()
  pg.locator('#homePage [data-page="library"]').click();inspect('#library','tarjetas')
  pg.locator('[data-library-view="list"]').click();inspect('#library','lista')
  pg.locator('#libraryListOptions').click();inspect('#libraryListOptionsDialog','opciones');pg.locator('#libraryListOptionsDone').click()
  pg.locator('#catalogBack').click();pg.locator('#homePage [data-page="ranking"]').click();inspect('#rankingPage','ranking')
  pg.locator('#rankingPage [data-back="home"]').click()
  pg.locator('#usersTrigger').click();inspect('#usersDialog','usuarios')
  assert not errors,errors
  pg.close()
 b.close()
