"""Lesson setup sticky start on phones; tablet/desktop/recital unaffected."""
import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser=p.webkit.launch()
    for w,h in [(414,896),(896,414),(390,844),(844,390),(1024,768),(768,1024),(1366,768)]:
        pg=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300)
        pg.set_default_timeout(12000);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
        pg.goto(sys.argv[1],wait_until='domcontentloaded')
        pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano')
        with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
        pg.locator('#newLesson').click();pg.locator('#pieces [data-piece=demo]').click()
        start=pg.locator('#setupStart');start.wait_for()
        assert not pg.locator('#start').is_visible()
        phone=w<=600 or w<=950 and h<=500 and w>h
        def snapshot():
            return pg.evaluate("""()=>{const q=s=>document.querySelector(s),b=s=>{const r=q(s).getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};return {pos:getComputedStyle(q('#setupQuickStart')).position,dock:b('#setupQuickStart'),start:b('#setupStart'),entry:b('#entryPanel'),advanced:b('#lessonAdvanced'),height:innerHeight,width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,y:scrollY,padding:getComputedStyle(q('.work')).paddingBottom}}""")
        if phone:
            before=snapshot()
            assert before['pos']=='fixed' and abs(before['dock']['bottom']-before['height'])<=1 and before['start']['h']>=44
            assert before['dock']['w']==before['width'] and before['scrollWidth']==before['width']
            pg.locator('#lessonAdvanced summary').click()
            pg.evaluate("window.scrollTo(0,document.documentElement.scrollHeight)")
            pg.wait_for_timeout(200)
            after=snapshot()
            assert after['y']>0 and abs(after['dock']['bottom']-before['dock']['bottom'])<=1
            assert after['dock']==before['dock'] and float(after['padding'].replace('px',''))>=after['dock']['h']
            # Last content not obscured when scrolling to the bottom.
            assert pg.evaluate("""()=>{const f=document.querySelector('#setupQuickStart').getBoundingClientRect();return [...document.querySelector('.work').children].filter(e=>e.id!=='setupQuickStart'&&!e.hidden&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).position!=='fixed').every(e=>e.getBoundingClientRect().bottom<=f.top+1)}""")
        else:
            before=snapshot();assert before['pos']=='static' and before['start']['y']>=before['advanced']['bottom']-1
            pg.locator('#lessonAdvanced summary').click();after=snapshot();assert after['start']['y']>=after['advanced']['bottom']-1
            pg.locator('#lessonAdvanced summary').click()
        start.click()
        pg.locator('#scoreIntroStart').click()
        pg.wait_for_function("document.body.classList.contains('live-session')")
        assert not start.is_visible()
        pg.locator('#exitFocus').click();pg.wait_for_timeout(60);pg.locator('#sessionConfirmApply').click() if pg.locator('#sessionConfirm').is_visible() else None
        assert start.is_visible()
        pg.locator('#navHome').click()
        pg.locator('#homePage [data-flow=recital]').click();pg.locator('#pieces [data-piece=demo]').click()
        assert snapshot()['pos']=='static'
        assert not errors,errors
        print('PASS',w,h,phone,flush=True)
        pg.close()
    browser.close()
