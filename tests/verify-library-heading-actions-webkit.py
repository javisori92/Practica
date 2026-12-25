"""Fresh local profile, real navigation; no external file access or musical playback."""
import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser=p.webkit.launch()
    for w,h in [(390,844),(844,390),(1024,768),(1366,768)]:
        page=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300)
        errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
        page.goto(sys.argv[1],wait_until='domcontentloaded')
        page.locator('input[name=name]').fill('QA local');page.locator('select[name=instrument]').select_option('piano')
        with page.expect_navigation(wait_until='domcontentloaded'):page.get_by_role('button',name='Crear usuario').click()
        page.locator('[data-page=library]').click()
        add=page.get_by_role('button',name='Añadir partitura',exact=True)
        edit=page.get_by_role('button',name='Editor de partituras',exact=True)
        assert add.is_visible() and edit.is_visible()
        def geometry(catalog=False):
            data=page.evaluate("""()=>{const t=document.querySelector('#libraryTitleText'),r=t.getBoundingClientRect(),a=document.querySelector('#addScoreOpen'),e=document.querySelector('#scoreFilesOpen'),group=document.querySelector('.library-heading-row'),g=group.getBoundingClientRect(),search=document.querySelector('.library-search').getBoundingClientRect();const box=n=>{const b=n.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,right:b.right,bottom:b.bottom,cy:b.y+b.height/2,display:getComputedStyle(n).display}};return {title:box(t),add:box(a),editor:box(e),group:box(group),search:search.top,screen:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,text:[getComputedStyle(a.querySelector('span')).display,getComputedStyle(e.querySelector('span')).display]}}""")
            assert abs(data['title']['cy']-data['add']['cy'])<=1.5,data
            assert data['add']['x']>=data['title']['right']-1 and data['add']['w']>=44 and data['add']['h']>=44,data
            assert data['search']>=data['group']['bottom']-1,data
            assert data['scroll']<=data['screen']+2,data
            if catalog:
                assert data['editor']['display']=='none' and data['add']['right']<=data['group']['right']+1,data
            else:
                assert abs(data['title']['cy']-data['editor']['cy'])<=1.5,data
                assert data['editor']['x']>=data['add']['right'] and data['editor']['right']<=data['group']['right']+1 and data['editor']['w']>=44 and data['editor']['h']>=44,data
            compact=w<=600 or h<=500 and w>h
            assert (data['text'][0]=='none')==compact,data
            return data
        print(w,h,'library',geometry(),flush=True)
        assert add.get_attribute('title')=='Añadir partitura' and edit.get_attribute('title')=='Editor de partituras'
        add.click();page.locator('#addScoreDialog').wait_for()
        assert page.locator('#addScoreDialog .add-score-methods button').count()==4
        page.locator('#addScoreDialog button[aria-label=Cerrar]').click()
        edit.click();page.locator('#scoreFilesDialog').wait_for()
        page.locator('#scoreFilesNew').click();assert page.locator('#scoreFilesNewForm').is_visible()
        page.locator('#scoreFilesClose').click()
        page.locator('#catalogBack').click();page.locator('#newLesson').click()
        assert page.locator('#addScoreOpen').is_visible() and not page.locator('#scoreFilesOpen').is_visible()
        assert page.locator('#libraryTitleText').inner_text()=='Elegir partitura'
        print(w,h,'catalog',geometry(True),flush=True)
        page.locator('#addScoreOpen').click();page.locator('#addScoreDialog').wait_for()
        page.locator('#addScoreCreate').click();assert page.locator('#scoreFilesNewForm').is_visible()
        page.locator('#scoreFilesClose').click()
        assert not errors,errors
        print('PASS',w,h,flush=True)
        page.close()
    browser.close()
