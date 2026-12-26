"""Simulated WebKit touch/mouse input, using a synthetic chord and repeated notes."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,sys
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA teclado sin asistencia</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'''
for step,alter in [('C',0),('D',1),('G',0),('E',0)]:
    xml+=f'<note><pitch><step>{step}</step><alter>{alter}</alter><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><notations><technical><fingering>2</fingering></technical></notations></note>'
xml+='</measure></part></score-partwise>'
with tempfile.TemporaryDirectory() as temp,sync_playwright() as p:
    path=Path(temp)/'keyboard.musicxml';path.write_text(xml)
    browser=p.webkit.launch()
    for w,h in [(414,896),(896,414),(1024,768),(1366,768)]:
        pg=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300)
        pg.set_default_timeout(12000);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
        pg.goto(sys.argv[1],wait_until='domcontentloaded')
        pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano')
        with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
        def settings():
            pg.locator('#micSettingsOpen').click();pg.locator('#settingsTab-piano').click()
        settings()
        assert pg.locator('#settingsKeyboardAssistance').is_checked()
        pg.locator('#settingsKeyboardAssistance').uncheck();pg.locator('#micSettingsCancel').click()
        settings();assert pg.locator('#settingsKeyboardAssistance').is_checked()
        pg.locator('#settingsKeyboardAssistance').uncheck();pg.locator('#micSettingsSave').click()
        pg.reload(wait_until='domcontentloaded');settings();assert not pg.locator('#settingsKeyboardAssistance').is_checked()
        pg.locator('#micSettingsCancel').click()
        pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(path));pg.locator('#scoreMetadataDialog').wait_for(timeout=30000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=30000);pg.locator('#sheetPractice').click();pg.locator('#setupStart').wait_for()
        pg.locator('#viewOptions [data-view=roll]').click();pg.locator('#setupStart').click();pg.locator('#scoreIntroStart').click(timeout=45000)
        pg.wait_for_function("document.body.classList.contains('live-session')")
        def no_prediction():
            assert pg.locator('#keyboard .target,#keyboard .target-left,#keyboard .target-right,#keyboard .target-both,#keyboard .key-finger').count()==0
        no_prediction()
        def play(m):
            k=pg.locator(f'#keyboard .pkey[data-midi="{m}"]')
            k.wait_for()
            box=k.bounding_box();x=box['x']+box['width']/2;y=box['y']+box['height']*.85
            before=k.evaluate('e=>getComputedStyle(e).background')
            pg.mouse.move(x,y);pg.mouse.down()
            assert k.evaluate("e=>e.classList.contains('down')") and k.evaluate('e=>getComputedStyle(e).background')!=before
            no_prediction()
            pg.mouse.up();assert not k.evaluate("e=>e.classList.contains('down')")
            no_prediction()
        play(60);play(63)
        if not pg.locator('#pianoRangeOpen').is_visible():pg.locator('#studioMore').click()
        pg.locator('#pianoRangeOpen').click()
        assert not pg.locator('#rangeKeyboardAssistance').is_checked()
        pg.locator('#rangeKeyboardAssistance').check()
        pg.wait_for_function("document.querySelector('#keyboard .pkey.target[data-midi=\"67\"]')")
        pg.locator('#rangeKeyboardAssistance').uncheck();no_prediction()
        pg.locator('#pianoRangeClose').click()
        # The independent player must still show sounding notes.
        pg.locator('#exitFocus').click();pg.wait_for_timeout(60);pg.locator('#sessionConfirmApply').click() if pg.locator('#sessionConfirm').is_visible() else None
        pg.locator('#navHome').click();pg.locator('#homePage [data-flow=player]').click()
        pg.locator('#pieces [data-piece]').filter(has_text='QA teclado sin asistencia').click()
        pg.locator('#playerPlay').wait_for();pg.locator('#playerPlay').click()
        pg.wait_for_function("document.querySelector('#keyboard .pkey.target')",timeout=12000)
        pg.locator('#playerPlay').click()
        assert not errors,errors
        print('PASS',w,h,'save/cancel/reload, white & black presses, instant toggle, player',flush=True)
        pg.close()
    browser.close()
