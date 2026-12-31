"""Actual Arcade lobby, synthetic arpeggio, piano backing and opt-out; no repertoire/audio export."""
from playwright.sync_api import sync_playwright
import sys
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA acorde y pedal</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><note><pitch><step>C</step><octave>5</octave></pitch><duration>16</duration><voice>1</voice><type>whole</type><staff>1</staff></note><backup><duration>16</duration></backup>'''
for name in 'CEG':
    xml+=f'<note><pitch><step>{name}</step><octave>3</octave></pitch><duration>2</duration><voice>2</voice><type>eighth</type><staff>2</staff></note>'
xml+='<note><rest/><duration>10</duration><voice>2</voice><type>half</type><dot/><staff>2</staff></note></measure></part></score-partwise>'
with sync_playwright() as p:
    browser=p.webkit.launch()
    for w,h in [(414,896),(1024,768)]:
        pg=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=True,is_mobile=True)
        pg.set_default_timeout(12000)
        pg.goto(sys.argv[1],wait_until='domcontentloaded')
        pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano')
        with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
        pg.locator('#homePage [data-page=library]').click()
        pg.locator('#files').set_input_files({'name':'QA.musicxml','mimeType':'application/xml','buffer':xml.encode()})
        pg.locator('#scoreMetadataDialog').wait_for(timeout=30000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=30000)
        pg.locator('#sheetViewer').evaluate('d=>d.close()');pg.locator('#homeBrand').click();pg.locator('#homeArcade').click()
        select=lambda:pg.locator('#pieces [data-piece]').filter(has_text='QA acorde y pedal').click()
        select()
        pg.locator('#arcadeLobbyRules summary').click()
        control=pg.locator('#arcadeExpressiveBacking');assert control.is_checked() and control.is_visible()
        pg.evaluate("""()=>{window.qaBacking=[];const old=PulsoTimbres.play;PulsoTimbres.play=function(...args){if(args[4]==='guide')qaBacking.push({midi:args[1],d:args[3],source:args[8],expression:args[6]});return old.apply(this,args)}}""")
        pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000)
        pg.wait_for_function('qaBacking.length>=3',timeout=20000)
        wet=pg.evaluate('qaBacking.slice(0,3)');pg.locator('#arcadeExit').click();pg.locator('#arcadeConfirmApply').click();pg.locator('#arcadeDialog').wait_for(state='hidden')
        select();pg.locator('#arcadeLobbyRules summary').click();control.uncheck();pg.evaluate('qaBacking=[]');pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000)
        pg.wait_for_function('qaBacking.length>=3',timeout=20000)
        dry=pg.evaluate('qaBacking.slice(0,3)');pg.locator('#arcadeExit').click();pg.locator('#arcadeConfirmApply').click()
        assert [x['midi'] for x in wet]==[x['midi'] for x in dry]==[48,52,55],(wet,dry)
        assert all(x['source']=='piano' for x in wet)
        for a,b in zip(wet,dry):
            assert abs(a['expression']['on']-b['expression']['on'])<1e-8
            assert abs(a['expression']['keyEnd']-b['expression']['keyEnd'])<1e-8
            assert abs(a['expression']['gain']-b['expression']['gain']*.8)<1e-8
        assert wet[0]['expression']['end']>dry[0]['expression']['end']+.1
        print('PASS',w,h,'backing notes, onset, keyEnd and timbre identical; tail and gain expressive; checkbox opt-out',flush=True)
        pg.close()
    browser.close()
