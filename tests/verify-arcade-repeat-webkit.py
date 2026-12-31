"""Render consecutive repeated pitches in both Arcade appearance modes."""
import sys,tempfile,base64
from pathlib import Path
from playwright.sync_api import sync_playwright
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA repetidas Arcade</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>120</per-minute></metronome></direction-type><sound tempo="120"/></direction><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type></note><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type></note><note><pitch><step>D</step><octave>4</octave></pitch><duration>8</duration><voice>1</voice><type>half</type></note></measure></part></score-partwise>'''
with tempfile.TemporaryDirectory() as temp,sync_playwright() as p:
    path=Path(temp)/'repeat.musicxml';path.write_text(xml)
    browser=p.webkit.launch()
    pg=browser.new_page(viewport={'width':414,'height':896},device_scale_factor=2,has_touch=True,is_mobile=True)
    pg.set_default_timeout(12000);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
    pg.goto(sys.argv[1],wait_until='domcontentloaded')
    pg.locator('input[name=name]').fill('QA separaciones');pg.locator('select[name=instrument]').select_option('piano')
    with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
    pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(path));pg.locator('#scoreMetadataDialog').wait_for(timeout=30000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=30000)
    pg.locator('#sheetViewer').evaluate('d=>d.close()');pg.locator('#homeBrand').click();pg.locator('#homeArcade').click()
    def choose():
        pg.locator('#pieces [data-piece]').filter(has_text='QA repetidas Arcade').click()
        pg.locator('#arcadeDialog').wait_for();assert '3 notas' in pg.locator('#arcadeDetails').inner_text()
    for intense in [True,False]:
        choose()
        fx=pg.locator('#arcadeEffects')
        if (fx.get_attribute('aria-pressed')=='true')!=intense:fx.click()
        pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000);pg.locator('#arcadeGame').wait_for(timeout=15000)
        # Within the count-in, visually inspect a column that contains two
        # adjacent repeated C notes. The black stripe must be between them.
        result=pg.evaluate("""async ()=>{const c=document.querySelector('#arcadeCanvas'),k=document.querySelector('#arcadeKeyboard [data-midi="60"]');const ctx=c.getContext('2d',{willReadFrequently:true});for(let i=0;i<80;i++){await new Promise(r=>setTimeout(r,40));if(!c.height||!k.getBoundingClientRect().width)continue;const cr=c.getBoundingClientRect(),kr=k.getBoundingClientRect(),x=Math.round((kr.x+kr.width/2-cr.x)*c.width/cr.width),col=ctx.getImageData(x,0,1,c.height).data;
            // Unique explicit black separator (#061017) bounded by bright bars.
            for(let y=10;y<c.height-10;y++){const q=y*4;if(col[q]!==6||col[q+1]!==16||col[q+2]!==23||col[q+3]!==255)continue;let e=y;while(e<c.height&&col[e*4]===6&&col[e*4+1]===16&&col[e*4+2]===23&&col[e*4+3]===255)e++;if(e-y<2||e-y>12)continue;const bright=k=>col[k*4+1]>100&&col[k*4+2]>70;let above=false,below=false;for(let j=1;j<=7;j++){above||=bright(y-j);below||=bright(e+j)}if(above&&below)return {gap:e-y,scale:c.height/cr.height,image:c.toDataURL('image/png')};y=e;}}
          return null}""")
        assert result,result
        Path('/tmp/arcade164-repeat-'+('intense' if intense else 'classic')+'.png').write_bytes(base64.b64decode(result['image'].split(',')[1]))
        print('PASS repeated gap',intense,result['gap'],result['scale'],flush=True)
        pg.locator('#arcadeExit').click();pg.locator('#arcadeConfirmApply').click();pg.locator('#arcadeDialog').wait_for(state='hidden')
    assert not errors,errors
    browser.close()
