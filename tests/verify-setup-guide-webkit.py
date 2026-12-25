"""Fresh profiles; real app entry point, synthetic demo only."""
import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser=p.webkit.launch()
    for w,h in [(390,844),(844,390),(1024,768),(1366,768)]:
        page=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300)
        page.set_default_timeout(12000)
        errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
        page.goto(sys.argv[1],wait_until='domcontentloaded')
        page.locator('input[name=name]').fill('QA local');page.locator('select[name=instrument]').select_option('piano')
        with page.expect_navigation(wait_until='domcontentloaded'):page.get_by_role('button',name='Crear usuario').click()
        edit=page.locator('#scoreFilesOpen')
        edit.wait_for(); assert edit.evaluate("n=>!!n.closest('#homePage')"), (errors,page.locator('body').get_attribute('data-page'))
        assert not page.locator('.ruta-mobile-guide').count()
        edit.click();page.locator('#scoreFilesDialog').wait_for()
        assert page.locator('#scoreFilesNew').is_visible() and page.locator('#scoreFilesChoose').is_visible() and page.locator('#scoreFilesLibrary').is_visible()
        page.locator('#scoreFilesLibrary').click()
        assert page.locator('#addScoreOpen').is_visible() and not edit.is_visible()
        page.locator('#addScoreOpen').click();page.locator('#addScoreCreate').click()
        assert page.locator('#scoreFilesNewForm').is_visible()
        page.locator('#scoreFilesClose').click()
        for flow in ['recital','player','lesson']:
            page.locator('#catalogBack').click()
            page.locator('#homePage [data-flow='+flow+']').click()
            assert not page.locator('#addScoreOpen').is_visible() and not edit.is_visible()
        page.locator('#pieces [data-piece=demo]').click()
        page.locator('#setupStart').wait_for()
        assert not page.locator('#start').is_visible()
        assert page.locator('#entryPanel').is_visible()
        assert not page.locator('#lessonAdvanced').evaluate('n=>n.open')
        page.locator('#lessonAdvanced summary').click()
        assert page.locator('#lessonAdvanced').evaluate('n=>n.open')
        page.locator('#lessonAdvanced summary').click()
        box=page.evaluate("""()=>{const q=s=>document.querySelector(s),b=s=>{const r=q(s).getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}},visible=s=>getComputedStyle(q(s)).display!=='none';return {start:b('#setupStart'),entry:b('#entryPanel'),guide:b('#guide'),names:b('#noteNamesToggle'),guideLabel:visible('.guide-label'),namesLabel:visible('.reading-name-full'),viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}}""")
        print(w,h,box,flush=True)
        if w<=600 or w<=950 and h<=500 and w>h:
            assert page.locator('#setupQuickStart').evaluate("n=>getComputedStyle(n).position")=='fixed'
        else:
            assert box['start']['y']>=box['entry']['bottom']-1
        assert box['scroll']<=box['viewport']+2
        assert page.locator('#noteNamesToggle').evaluate("n=>n.nextElementSibling.id")=='guide'
        assert box['guide']['w']>=44 and box['guide']['h']>=44
        if w==1366:
            assert box['guideLabel'] and box['namesLabel']
        if w==390:
            assert not box['guideLabel'] and not box['namesLabel']
        if w==390:
            page.locator('#guide').click()
            page.wait_for_function("document.body.classList.contains('listening')")
            page.wait_for_timeout(1200)
            page.locator('#guide').click()
            assert page.locator('#guide').get_attribute('aria-label')=='Continuar guía'
            assert page.locator('#guideStop').is_visible()
            old=page.locator('#scoreProgress').inner_text();page.wait_for_timeout(700)
            assert page.locator('#scoreProgress').inner_text()==old
            page.locator('#guide').click()
            page.wait_for_function("document.body.classList.contains('listening')")
            page.locator('#guideStop').click()
            assert not page.locator('#guideStop').is_visible()
            assert page.locator('#guide').get_attribute('aria-label')=='Escuchar guía'
        assert not errors,errors
        print('PASS',w,h,flush=True)
        page.close()
    browser.close()
