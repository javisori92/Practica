"""QA for hand-specific piano range and manual iPad grip; synthetic exercises only."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,sys
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA pentagrama en teclas</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'''
for step in ['C','D','E','G']:
    xml+=f'<note><pitch><step>{step}</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'
xml+='<backup><duration>4</duration></backup>'
for step in ['A','C','A','C']:
    xml+=f'<note><pitch><step>{step}</step><octave>1</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>'
xml+='</measure></part></score-partwise>'
fixture=Path(tempfile.gettempdir())/'qa-key-staff.musicxml';fixture.write_text(xml)
with sync_playwright() as p:
    browser=p.webkit.launch()
    for w,h in [(1366,768),(768,1024),(1024,768),(414,896),(896,414)]:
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
        right=next(x for x in pg.locator('#track option').all_text_contents() if 'derecha' in x.lower())
        pg.locator('#track').select_option(label=right)
        pg.locator('#setupStart').click()
        pg.locator('#scoreIntroStart').click(timeout=45000)
        pg.wait_for_function("document.body.classList.contains('live-session')")
        pg.wait_for_timeout(300)
        if not pg.locator('#pianoRangeOpen').is_visible(): pg.locator('#studioMore').click()
        pg.locator('#pianoRangeOpen').click()
        def info():
            return pg.evaluate("""()=>{const q=s=>document.querySelector(s),box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}},k=q('#keyboard'),white=q('#keyboard .white[data-midi="60"]')||q('#keyboard .white'),s=white?.querySelector('.key-study-staff'),n=white?.querySelector('.key-name'),black=q('#keyboard .black');return {option:!q('#rangeKeyStaffWrap').hidden,checked:q('#rangeKeyStaff').checked,shown:k.classList.contains('show-key-staff'),names:k.classList.contains('show-key-names'),white:box(white),black:box(black),staff:s?box(s):null,name:n?box(n):null,svgs:s?.querySelectorAll('svg').length||0,whiteMidi:white.dataset.midi,styles:s?getComputedStyle(s).pointerEvents:null,native:s?.querySelectorAll('svg .native-key-clef').length||0,nativeNotes:s?.querySelectorAll('svg .native-key-note').length||0,staffPath:s?.querySelector('.native-key-clef')?.getAttribute('d')?.length||0,vectorBoxes:s?[...s.querySelectorAll('svg')].map(e=>({box:box(e),view:e.getAttribute('viewBox')})):[]}}""")
        a=info();print('default',w,h,a,flush=True)
        assert not a['shown'] and not a['checked'],a
        if w>=650 and h>=550:
            assert a['option'],a
            pg.locator('#rangeKeyStaff').check()
            pg.locator('#rangeKeyNames').check()
            pg.wait_for_timeout(200)
            b=info();print('combined',w,h,b,flush=True)
            assert b['shown'] and b['names'] and b['svgs']==1 and b['whiteMidi']=='60',b
            assert b['staff']['y']>=b['black']['bottom']-2 and b['name']['bottom']<=b['white']['bottom'] and b['staff']['bottom']<=b['name']['y']+1,b
            assert abs((b['staff']['x']+b['staff']['w']/2)-(b['white']['x']+b['white']['w']/2))<1,b
            assert pg.evaluate("()=>[...document.querySelectorAll('#keyboard .white .key-study-staff')].every(e=>e.dataset.clefs==='treble')");
            assert b['styles']=='none' and b['native']==1 and b['nativeNotes']==1 and b['staffPath']>1000,b
            for v in b['vectorBoxes']:
                _,_,vw,vh=map(float,v['view'].split());assert abs(v['box']['w']/vw-v['box']['h']/vh)<.03,v
            pg.locator('#pianoRangeDialog').evaluate('d=>d.close()')
            pg.screenshot(path='/tmp/native-key-staff-%sx%s.png'%(w,h));pg.locator('#keyboard').screenshot(path='/tmp/native-key-staff-keyboard-%sx%s.png'%(w,h))
            # preference stays on when resized to narrow keys/small screen, but display vanishes
            pg.set_viewport_size({'width':414,'height':896});pg.wait_for_timeout(400)
            c=info();assert not c['option'] and not c['shown'] and c['checked'] and c['names'],c
            pg.set_viewport_size({'width':w,'height':h});pg.wait_for_function("!document.querySelector('#rangeKeyStaffWrap').hidden && document.querySelector('#keyboard').classList.contains('show-key-staff')",timeout=5000)
            d=info();assert d['option'] and d['shown'] and d['checked'],d
        else:
            assert not a['option'],a
            pg.locator('#rangeKeyNames').check()
            b=info();assert b['names'] and not b['shown'],b
        assert not errors,errors
        print('PASS',w,h,flush=True)
        pg.close()
    browser.close()
