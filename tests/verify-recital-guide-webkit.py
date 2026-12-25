"""Guide available before practice and recital, paused and stopped, then hidden during performance."""
import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser=p.webkit.launch()
    for w,h in [(390,844),(844,390),(1024,768),(1366,768)]:
        pg=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300)
        pg.set_default_timeout(12000);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
        pg.goto(sys.argv[1],wait_until='domcontentloaded')
        pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano')
        with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
        for flow in ['lesson','recital']:
            pg.locator('#homePage [data-flow='+flow+']').click()
            pg.locator('#pieces [data-piece=demo]').click()
            guide=pg.locator('#guide');guide.wait_for()
            assert guide.evaluate("n=>getComputedStyle(n).visibility")=='visible'
            assert guide.evaluate("n=>!!n.closest('.stage-top')")
            guide.click()
            pg.wait_for_function("document.body.classList.contains('listening')")
            pg.wait_for_timeout(500)
            guide.click()
            assert guide.get_attribute('aria-label')=='Continuar guía'
            assert pg.locator('#guideStop').is_visible()
            old=pg.locator('#scoreProgress').inner_text();pg.wait_for_timeout(300)
            assert pg.locator('#scoreProgress').inner_text()==old
            guide.click()
            pg.wait_for_function("document.body.classList.contains('listening')")
            pg.locator('#guideStop').click()
            assert guide.get_attribute('aria-label')=='Escuchar guía'
            assert not pg.locator('#guideStop').is_visible()
            if flow=='recital':
                pg.locator('#setupStart').click()
                # Handle the normal score intro before the count-in.
                pg.wait_for_timeout(200)
                pg.locator('#scoreIntroStart').click()
                pg.wait_for_function("document.body.classList.contains('live-session')")
                assert guide.evaluate('n=>n.hidden')
                assert pg.locator('#guideStop').evaluate('n=>n.hidden')
                # The guide is omitted from the active recital transport.
                assert not pg.locator('#guide').is_visible()
            else:
                pg.locator('#navHome').click()
        assert not errors,errors
        print('PASS',w,h,flush=True)
        pg.close()
    browser.close()
