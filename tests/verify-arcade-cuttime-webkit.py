"""Actual import of cut-time pickup; verify three scheduled half-note clicks."""
import sys,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA anacrusa C partida</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="0" implicit="yes"><attributes><divisions>4</divisions><time symbol="cut"><beats>2</beats><beat-type>2</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction><direction-type><metronome><beat-unit>half</beat-unit><per-minute>60</per-minute></metronome></direction-type><sound tempo="120"/></direction><note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><voice>1</voice><type>half</type></note></measure><measure number="1"><note><pitch><step>G</step><octave>4</octave></pitch><duration>8</duration><voice>1</voice><type>half</type></note><note><pitch><step>E</step><octave>4</octave></pitch><duration>8</duration><voice>1</voice><type>half</type></note></measure></part></score-partwise>'''
init="""window.qaClicks=[];const C=window.AudioContext||window.webkitAudioContext,old=C.prototype.createOscillator;C.prototype.createOscillator=function(...args){const o=old.apply(this,args),start=o.start;o.start=function(...args){if(o.frequency.value===2350||o.frequency.value===2900)qaClicks.push({at:args[0],hz:o.frequency.value});return start.apply(this,args)};return o};"""
with tempfile.TemporaryDirectory() as temp,sync_playwright() as p:
    path=Path(temp)/'cuttime.musicxml';path.write_text(xml)
    browser=p.webkit.launch()
    pg=browser.new_page(viewport={'width':414,'height':896},device_scale_factor=2,has_touch=True,is_mobile=True)
    pg.set_default_timeout(12000);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
    pg.add_init_script(init);pg.goto(sys.argv[1],wait_until='domcontentloaded')
    pg.locator('input[name=name]').fill('QA C partida');pg.locator('select[name=instrument]').select_option('piano')
    with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
    pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(path));pg.locator('#scoreMetadataDialog').wait_for(timeout=30000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=30000)
    pg.locator('#sheetViewer').evaluate('d=>d.close()');pg.locator('#homeBrand').click();pg.locator('#homeArcade').click()
    pg.locator('#pieces [data-piece]').filter(has_text='QA anacrusa C partida').click();pg.locator('#arcadeDialog').wait_for()
    assert 'AR6-' not in pg.locator('#arcadeLobby').inner_text() and pg.locator('#arcadeCode').count()==0
    pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000);pg.locator('#arcadeGame').wait_for(timeout=15000)
    pg.wait_for_function('qaClicks.length>=3',timeout=8000)
    clicks=pg.evaluate('qaClicks')
    assert len(clicks)==3,clicks
    assert [c['hz'] for c in clicks]==[2900,2350,2900],clicks
    assert all(abs(clicks[i+1]['at']-clicks[i]['at']-1)<.01 for i in [0,1]),clicks
    assert not errors,errors
    pg.locator('#arcadeExit').click();pg.locator('#arcadeConfirmApply').click();pg.locator('#arcadeDialog').wait_for(state='hidden')
    print('PASS cut-time half-note pickup: 3 half-note count-in pulses, strong/weak/strong, 1s spacing',clicks,flush=True)
    browser.close()
