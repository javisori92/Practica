"""Actual practice flow, synthetic isolated notes, preloaded contextual clefs."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,sys
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA claves contextuales</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'''
def note(step,octave,staff):
    return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>1</duration><voice>{staff}</voice><type>quarter</type><staff>{staff}</staff></note>'
def rest(d,staff):
    return f'<note><rest/><duration>{d}</duration><voice>{staff}</voice><type>{"half" if d==2 else "quarter"}</type><staff>{staff}</staff></note>'
xml+=note('G',3,1)+note('A',3,1)+rest(2,1)+'<backup><duration>4</duration></backup>'+rest(2,2)+note('B',3,2)+note('A',3,2)+'</measure><measure number="2">'+note('G',3,1)+rest(1,1)+'<attributes><clef number="1"><sign>F</sign><line>4</line></clef></attributes>'+note('C',4,1)+note('D',4,1)+'<backup><duration>4</duration></backup>'+rest(2,2)+rest(2,2)+'</measure></part></score-partwise>'
fixture=Path(tempfile.gettempdir())/'qa-context-key-staff.musicxml';fixture.write_text(xml)
with sync_playwright() as p:
    browser=p.webkit.launch()
    pg=browser.new_page(viewport={'width':1024,'height':768},device_scale_factor=1,has_touch=True,is_mobile=True)
    pg.set_default_timeout(12000);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
    pg.goto(sys.argv[1],wait_until='domcontentloaded')
    pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano')
    with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
    pg.locator('#homePage [data-page=library]').click()
    pg.locator('#files').set_input_files(str(fixture))
    pg.locator('#scoreMetadataDialog').wait_for(timeout=30000);pg.locator('#scoreMetadataSave').click()
    pg.locator('#sheetViewer').wait_for(timeout=30000);pg.locator('#sheetPractice').click()
    pg.locator('#setupStart').wait_for();pg.locator('#viewOptions [data-view=staff]').click()
    pg.locator('#engravedImage svg').wait_for(timeout=45000)
    opts=pg.locator('#track option').all_text_contents()
    def enter(role):
        pg.locator('#track').select_option(label=next(x for x in opts if role in x.lower()))
        pg.locator('#setupStart').click();pg.locator('#scoreIntroStart').click(timeout=45000)
        pg.wait_for_function("document.body.classList.contains('live-session')")
        if not pg.locator('#pianoRangeOpen').is_visible():pg.locator('#studioMore').click()
        pg.locator('#pianoRangeOpen').click()
        pg.locator('#rangeKeyStaffWrap').wait_for()
        pg.locator('#rangeKeyStaff').check()
        pg.locator('#pianoRangeDialog').evaluate('d=>d.close()')
    def clef(m):
        return pg.locator(f'#keyboard .white[data-midi="{m}"] .key-study-staff').get_attribute('data-clefs')
    def play(m):
        box=pg.locator(f'#keyboard [data-midi="{m}"]').bounding_box();assert box, m
        pg.mouse.move(box['x']+box['width']/2,box['y']+box['height']*.85);pg.mouse.down();pg.wait_for_timeout(80);pg.mouse.up();pg.wait_for_timeout(220)
    def expect(m,expected):
        pg.wait_for_function(f"document.querySelector('#keyboard .white[data-midi=\"{m}\"] .key-study-staff')?.dataset.clefs === '{expected}'")
        assert clef(m)==expected,(m,expected,clef(m))
    enter('ambas')
    expect(55,'treble');play(55);expect(55,'treble')
    play(57);expect(55,'bass');expect(59,'bass')
    play(59);expect(55,'bass')
    play(57);expect(55,'treble')
    pg.locator('#exitFocus').click();pg.wait_for_timeout(60);pg.locator('#sessionConfirmApply').click() if pg.locator('#sessionConfirm').is_visible() else None
    enter('derecha')
    expect(55,'treble');expect(60,'treble')
    play(55);play(57);play(55)
    expect(60,'bass');expect(55,'bass')
    assert not errors,errors
    print('PASS contextual boundary, real written clef change and stable right-hand preloaded labels',flush=True)
    browser.close()
