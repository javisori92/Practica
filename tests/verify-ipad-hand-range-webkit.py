"""QA for hand-specific piano range and manual iPad grip; synthetic exercises only."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,sys
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA registro por manos</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'''
for step in ['E','G','E','G']:
    xml+=f'<note><pitch><step>{step}</step><octave>5</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'
xml+='<backup><duration>4</duration></backup>'
for step in ['G','A','G','A']:
    xml+=f'<note><pitch><step>{step}</step><octave>2</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>'
xml+='</measure></part></score-partwise>'
fixture=Path(tempfile.gettempdir())/'qa-ipad-hand-register.musicxml';fixture.write_text(xml)
with sync_playwright() as p:
    browser=p.webkit.launch()
    for w,h in [(768,1024),(1024,768),(414,896),(896,414),(1366,768)]:
        pg=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300)
        pg.set_default_timeout(12000);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
        pg.goto(sys.argv[1],wait_until='domcontentloaded')
        pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano')
        with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
        pg.locator('#homePage [data-page=library]').click()
        pg.locator('#files').set_input_files(str(fixture))
        pg.locator('#scoreMetadataDialog').wait_for(timeout=30000)
        pg.locator('#scoreMetadataSave').click()
        pg.locator('#sheetViewer').wait_for(timeout=30000)
        pg.locator('#sheetPractice').click()
        pg.locator('#setupStart').wait_for()
        pg.locator('#viewOptions [data-view=staff]').click()
        pg.locator('#engravedImage svg').wait_for(timeout=45000)
        options=pg.locator('#track option').all_text_contents()
        print('options',w,h,options,flush=True)
        assert any('derecha' in x.lower() for x in options) and any('izquierda' in x.lower() for x in options) and any('ambas' in x.lower() for x in options),options
        right=next(x for x in options if 'derecha' in x.lower())
        left=next(x for x in options if 'izquierda' in x.lower())
        both=next(x for x in options if 'ambas' in x.lower())
        tablet=650<=w<=1200 and h>=550
        def snapshot():
            return pg.evaluate("""()=>{const q=s=>document.querySelector(s),b=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}},visible=e=>e&&!e.hidden&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';const k=q('#keyboard'),r=b(k),keys=[...k.querySelectorAll('.pkey[data-midi]')].map(e=>({...b(e),m:+e.dataset.midi,white:e.classList.contains('white')})),vis=keys.filter(e=>e.x>=r.x-1&&e.right<=r.right+1),deck=b(q('.play-deck'));return {auto:q('#pianoRangeAuto').checked,manual:document.body.dataset.pianoManual,tablet:document.body.dataset.pianoTabletSize,touch:navigator.maxTouchPoints,ua:navigator.userAgent,calibrated:document.body.dataset.pianoCalibrated,grip:!!visible(q('#pianoHeightGrip')),reset:!!visible(q('#pianoRangeReset')),gripColor:getComputedStyle(q('#pianoHeightGrip')).backgroundColor,feltColor:getComputedStyle(k).borderTopColor,feltWidth:getComputedStyle(k).borderTopWidth,percent:+q('#pianoHeightGrip').getAttribute('aria-valuenow'),min:Math.min(...vis.map(e=>e.m)),max:Math.max(...vis.map(e=>e.m)),white:vis.find(e=>e.white)?.w,allMin:Math.min(...keys.map(e=>e.m)),allMax:Math.max(...keys.map(e=>e.m)),keyboard:r,deck,score:b(q('#engravedScore')),available:innerHeight,viewport:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth}}""")
        def select(label):
            pg.locator('#track').select_option(label=label)
            pg.wait_for_timeout(150)
        def focus():
            pg.locator('#setupStart').click()
            pg.locator('#scoreIntroStart').click(timeout=45000)
            pg.wait_for_function("document.body.classList.contains('live-session')")
            pg.wait_for_timeout(250)
            return snapshot()
        def exit():
            pg.locator('#exitFocus').click();pg.wait_for_timeout(60);pg.locator('#sessionConfirmApply').click() if pg.locator('#sessionConfirm').is_visible() else None
            pg.locator('#setupStart').wait_for()
        def contains(s,lo,hi):
            assert s['min']<=lo<=hi<=s['max'],s
        select(right);r=focus();contains(r,76,79);exit()
        select(left);l=focus();contains(l,43,45);exit()
        assert (r['min']+r['max'])/2>(l['min']+l['max'])/2+12,(r,l)
        print('ranges',w,h,r['min'],r['max'],l['min'],l['max'],flush=True)
        if tablet:
            select(right);a=focus();print('auto snapshot',a,flush=True);assert a['auto'] and a['grip'],a
            grip=pg.locator('#pianoHeightGrip');box=grip.bounding_box();x=box['x']+box['width']/2;y=box['y']+box['height']/2
            pg.mouse.move(x,y);pg.mouse.down();pg.mouse.move(x,y-100,steps=12);pg.mouse.up();pg.wait_for_timeout(300)
            manual=snapshot();print('manual',w,h,manual,flush=True)
            assert not manual['auto'] and manual['grip'] and manual['reset'],manual
            assert manual['gripColor']=='rgb(21, 21, 21)' and manual['feltColor']=='rgb(191, 38, 62)' and manual['feltWidth']=='2px',manual
            assert manual['keyboard']['h']<=(manual['keyboard']['h']+manual['score']['h'])*2/3+2,manual
            assert manual['score']['h']>=165 and manual['score']['bottom']<=manual['keyboard']['y']+1 and manual['keyboard']['y']>manual['deck']['y'] and manual['keyboard']['bottom']<=h+1,manual
            exit();select(both);forced=focus()
            assert forced['auto'] and not forced['grip'] and not forced['reset'],forced
            contains(forced,43,79);exit();select(right)
            again=focus();assert not again['auto'] and again['percent']==manual['percent'],(manual,again)
            if w==768:
                exit();pg.reload(wait_until='domcontentloaded')
                pg.locator('#newLesson').click()
                pg.locator('#pieces [data-piece]').filter(has_text='QA registro por manos').click()
                pg.locator('#viewOptions [data-view=staff]').click()
                select(right)
                again=focus();assert not again['auto'] and again['percent']==manual['percent'],(manual,again)
            pg.locator('#pianoRangeReset').click();pg.wait_for_timeout(300)
            reset=snapshot();assert reset['auto'] and not reset['reset'],reset;exit()
            # Enter a physical ruler calibration before focus; verify measured key size.
            pg.locator('#pianoRangeOpen').click();pg.locator('#touchCalibrationEnabled').check()
            pg.locator('#touchKeyCalibration').evaluate("e=>{e.value='60';e.dispatchEvent(new Event('input',{bubbles:true}))}")
            pg.locator('#pianoRangeDialog').evaluate('d=>d.close()')
            cal=focus();assert cal['auto'] and cal['calibrated']=='true' and abs(cal['white']-60)<7,cal;exit()
        select(both);b=focus();contains(b,43,79)
        assert b['auto'] and not b['grip'] and not b['reset'],b
        assert b['scrollWidth']<=b['viewport']+1,b
        assert not errors,errors
        print('PASS',w,h,b,flush=True)
        pg.close()
    browser.close()
