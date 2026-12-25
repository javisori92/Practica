"""Centered fluid intro width, real practice entry, cancel/start and long-text stress."""
import sys
from playwright.sync_api import sync_playwright
TITLE='Estudio de lectura musical para principiantes'
LONG='Un título intencionadamente extraordinariamente largo para comprobar que la presentación sigue siendo legible incluso en una pantalla muy estrecha'
with sync_playwright() as p:
    browser=p.webkit.launch()
    for w,h in [(414,896),(896,414),(768,1024),(1024,768),(1366,768)]:
        pg=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300)
        pg.set_default_timeout(12000);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
        pg.goto(sys.argv[1],wait_until='domcontentloaded')
        pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano')
        with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
        pg.locator('#newLesson').click();pg.locator('#pieces [data-piece=demo]').click()
        pg.locator('#setupStart').click();intro=pg.locator('#scoreIntro');intro.wait_for();pg.wait_for_timeout(250)
        def size():
            return intro.evaluate("""n=>{const c=n.querySelector('.score-intro-card'),t=n.querySelector('h2'),r=c.getBoundingClientRect(),b=t.getBoundingClientRect(),g=getComputedStyle(t),l=parseFloat(g.lineHeight),f=n.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,view:[f.width,f.height],titleWidth:b.width,titleHeight:b.height,lines:Math.round(b.height/l),client:c.clientWidth,scroll:c.scrollWidth,clientH:c.clientHeight,scrollH:c.scrollHeight}}""")
        def valid(d):
            assert abs(d['x']+d['w']/2-w/2)<=2 and abs(d['y']+d['h']/2-h/2)<=2,d
            assert d['x']>=-1 and d['right']<=w+1 and d['y']>=-1 and d['bottom']<=h+1,d
            assert d['scroll']<=d['client']+1,d
        short=size();valid(short);assert short['lines']==1
        # Test layout stress via local synthetic display strings, after real intro is open.
        intro.evaluate("(n,t)=>n.querySelector('h2').textContent=t",TITLE)
        medium=size();valid(medium)
        if w>=768: assert medium['lines']==1 and medium['w']>short['w'],medium
        else: assert medium['lines']>1,medium
        intro.evaluate("(n,t)=>n.querySelector('h2').textContent=t",LONG)
        long=size();valid(long);assert long['lines']>=2,long
        # Unbreakable text also wraps, and a long description on landscape scrolls within the card.
        intro.evaluate("n=>{n.querySelector('h2').textContent='Título'+'X'.repeat(140);const a=n.querySelector('#scoreIntroDescription');a.hidden=false;a.textContent='Descripción de prueba. '.repeat(60)}")
        huge=size();valid(huge);assert huge['lines']>1,huge
        pg.locator('#scoreIntroCancel').click();assert not intro.is_visible()
        pg.locator('#setupStart').click();intro.wait_for()
        pg.locator('#scoreIntroStart').click();pg.wait_for_function("document.body.classList.contains('live-session')")
        assert not intro.is_visible() and not errors,errors
        print('PASS',w,h,'short',short['w'],'medium',medium['w'],medium['lines'],'long',long['w'],long['lines'],flush=True)
        pg.close()
    browser.close()
