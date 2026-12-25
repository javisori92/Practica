"""Home alignment on real WebKit with synthetic local profiles. No music rendered."""
from playwright.sync_api import sync_playwright
import sys
def near(a,b,t=2):return abs(a-b)<=t
with sync_playwright() as pw:
    browser=pw.webkit.launch()
    cases=[(320,568,'piano'),(375,667,'voice'),(414,896,'piano'),(640,960,'flute'),(768,1024,'piano'),(820,1180,'voice'),(896,414,'piano'),(1024,768,'piano'),(1180,820,'voice'),(1366,1024,'flute'),(1366,768,'guitar'),(1920,1080,'piano')]
    for w,h,inst in cases:
        page=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<=1366,is_mobile=w<=1366)
        page.set_default_timeout(12000);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(sys.argv[1],wait_until='domcontentloaded')
        page.locator('input[name=name]').fill('QA usuario de nombre bastante largo');page.locator('select[name=instrument]').select_option(inst)
        with page.expect_navigation(wait_until='domcontentloaded'):page.get_by_role('button',name='Crear usuario').click()
        page.locator('#scoreFilesOpen').wait_for()
        def geometry():
            return page.evaluate("""()=>{const q=s=>document.querySelector(s),box=e=>{let r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}},visible=e=>e&&e.getClientRects().length&&e.getBoundingClientRect().width>0;
              const group=[...document.querySelectorAll('#homePage .home-menu-group')].map(e=>({group:box(e),head:box(e.querySelector('h3')),buttons:[...e.querySelectorAll('.ruta-nav-row')].filter(visible).map(x=>({b:box(x),text:box(x.querySelector('span')),title:box(x.querySelector('strong'))}))}));
              return {viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,hero:box(q('.ruta-hero')),lane:box(q('.ruta-lane')),space:box(q('.ruta-utility')),p:box(q('#newLesson')),r:box(q('.home-study-recital button')),logo:box(q('.top-inner .brand')),help:box(q('#help')),group,footer:box(q('footer')),resume:visible(q('#homeResumeInfo'))?box(q('#homeResumeInfo')):null,continue:visible(q('#resumeLesson'))?box(q('#resumeLesson')):null};}""")
        def verify(g):
            assert g['scroll']<=g['viewport']+1,g
            for key in ['lane','space','footer']:
                assert near(g[key]['x'],g['hero']['x']) and near(g[key]['right'],g['hero']['right']),g
            assert g['lane']['bottom']<=g['space']['y']+1,g
            assert near(g['p']['h'],g['r']['h']) and near(g['p']['w'],g['r']['w']),g
            if w>=640:
                assert near(g['p']['y'],g['r']['y']) and g['p']['right']<=g['r']['x'],g
                assert near(g['logo']['x'],g['hero']['x'],3) and near(g['help']['right'],g['hero']['right'],3),g
                for a,b in [(0,1),(2,3)]:
                    assert near(g['group'][a]['head']['y'],g['group'][b]['head']['y']) and near(g['group'][a]['group']['w'],g['group'][b]['group']['w']),g
                    assert near(g['group'][a]['buttons'][0]['b']['y'],g['group'][b]['buttons'][0]['b']['y']),g
            else:
                assert near(g['p']['x'],g['r']['x']) and g['p']['bottom']<=g['r']['y'],g
                assert all(near(x['group']['x'],g['group'][0]['group']['x']) for x in g['group']),g
            for group in g['group']:
                for item in group['buttons']:
                    b,t=item['b'],item['text']
                    assert b['h']>=44 and b['w']>=44 and b['x']>=-1 and b['right']<=w+1,g
                    assert t['x']>=b['x'] and t['right']<=b['right']+1 and t['bottom']<=b['bottom']+1,g
                if len(group['buttons'])==2 and (w>=960 or w>=800 and h<=500):
                    a,b=[x['b'] for x in group['buttons']]
                    assert near(a['y'],b['y']) and near(a['h'],b['h']) and near(a['w'],b['w']),g
        g=geometry();verify(g)
        # Exercise optional install and long resumed title in a separate layout-only fixture.
        page.evaluate("""()=>{document.querySelector('#installPractice').hidden=false;document.querySelector('#homeResumeInfo').hidden=false;document.querySelector('#resumeLesson').hidden=false;document.querySelector('#resumeLessonTitle').textContent='Ejercicio de lectura de título extraordinariamente largo que debe mantenerse dentro de la tarjeta y no desplazar las demás opciones';document.querySelector('#resumeLessonMeta').textContent='Piano · Mano derecha · Práctica completa · 95 BPM';}""")
        page.wait_for_timeout(100)
        g=geometry();verify(g)
        assert near(g['resume']['x'],g['hero']['x']) and near(g['resume']['right'],g['hero']['right']),g
        assert g['resume']['bottom']<=g['p']['y']+1 and g['continue']['h']>=44,g
        if w in [320,414,896,1024,1180,1366] and h in [568,896,414,768,820,1024]:
            page.screenshot(path=f'/tmp/home160-resume-{w}-{h}.png',full_page=True)
        assert not errors,errors
        print(f'PASS {w}x{h} {inst} fresh + resume/install layout',flush=True)
        page.close()
    browser.close()
