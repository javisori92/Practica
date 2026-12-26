from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox','--disable-dev-shm-usage'])
 for w,h in [(320,568),(414,896),(1024,768),(1366,768)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1200,accept_downloads=True);errs=[];p.on('pageerror',lambda e: errs.append(str(e)))
  p.goto(sys.argv[1].rstrip('/')+'/lab/score-bench.html');p.locator('#simulate').click();assert p.locator('#metrics strong').first.inner_text()=='100%';p.locator('#matrix').click();assert '27/27 máximos' in p.locator('#message').inner_text();assert '27/27' in p.locator('#message').inner_text();assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1');
  with p.expect_download() as d:p.locator('#export').click()
  assert d.value.suggested_filename.endswith('.json')
  p.locator('#level').select_option('notes');p.locator('#fixture').select_option('chord');p.locator('#simulate').click();assert p.locator('#metrics strong').first.inner_text()=='100%';
  if w==414:
   p.locator('#record').click();p.wait_for_function("document.querySelector('#recordStatus').textContent.includes('Grupo 1')",timeout=8000)
   for midi in [60,64,67,60,65,69]:p.locator(f'#keys [data-midi="{midi}"]').click()
   p.wait_for_function("document.querySelector('#recordStatus').textContent.includes('Prueba terminada')",timeout=8000)
   assert p.locator('#metrics strong').first.inner_text()=='100%',p.locator('#message').inner_text()
  assert not errs,errs;print('PASS bench',w,h,flush=True);p.close()
 p=b.new_page(viewport={'width':414,'height':896});errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(sys.argv[1]);p.wait_for_function('window.PulsoScore && typeof PulsoScore.grade==="function"');p.locator('input[name=name]').fill('QA evaluación');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click();p.locator('#homePage').wait_for();assert not errors,errors;print('PASS score global + homepage',flush=True);b.close()
