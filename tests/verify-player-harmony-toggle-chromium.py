"""Actual import, player settings, toggle during playback and retain transport.
Synthetic chords and isolated notes; no external music."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import tempfile,sys
URL,EXE=sys.argv[1:3]
def score(chords):
    attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><direction><sound tempo="80"/></direction>'
    def note(s,o,staff):return f'<note><pitch><step>{s}</step><octave>{o}</octave></pitch><duration>4</duration><voice>{staff}</voice><type>whole</type><staff>{staff}</staff></note>'
    measures=''.join(f'<measure number="{i+1}">'+(attrs if i==0 else '')+('<harmony><root><root-step>C</root-step></root><kind>major</kind></harmony>' if chords and i==0 else '')+note('C',5,1)+'<backup><duration>4</duration></backup>'+note('C',3,2)+'</measure>' for i in range(8))
    return '<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA '+('acordes' if chords else 'sin cifrado')+'</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'+measures+'</part></score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
    files=[]
    for c in [True,False]:
        f=Path(tmp)/('chords.musicxml' if c else 'plain.musicxml');f.write_text(score(c));files.append(f)
    b=pw.chromium.launch(executable_path=EXE,args=['--no-sandbox','--mute-audio'])
    for w,h in [(390,844),(844,390),(1024,768)]:
        pg=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=w<1000,service_workers='block');pg.set_default_timeout(30000);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
        def hook(route):
            r=route.fetch();html=r.text();marker='})();\n</script>\n<script src="install-app.js'
            probe="""window.__playerHarmonyQA=()=>({on:harmonyPrefs(piece).enabled,playing:!!hearing,preparing:playerPreparing,beat:playerCurrent(),from:hearing?.from,events:hearing?.events?.filter(e=>e.backing?.harmonized).length||0,main:hearing?.events?.filter(e=>!e.backing).length||0,expression:safeGet('playerExpressive',true),available:harmonyAvailable(piece)});"""
            assert marker in html;route.fulfill(response=r,body=html.replace(marker,probe+marker))
        pg.route(lambda url:url.rstrip('/')==URL.rstrip('/'),hook)
        pg.goto(URL,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA acompañamiento');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
        pg.locator('#homePage [data-page=library]').click()
        pg.locator('#files').set_input_files(str(files[0]));pg.locator('#scoreMetadataDialog').wait_for();pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for();pg.locator('#sheetListen').click()
        pg.locator('#playerOptions').click();d=pg.locator('#playerOptionsDialog')
        harmonized=d.locator('#writtenHarmonyPanel');harmonized.wait_for();toggle=harmonized.locator('input[type=checkbox]');expr=d.locator('#playerExpressiveChoice')
        assert toggle.is_enabled() and not toggle.is_checked()
        assert harmonized.locator('select').is_hidden() and harmonized.locator('input[type=range]').is_hidden() and harmonized.locator('[data-harmony-preview]').is_hidden()
        assert pg.evaluate("document.querySelector('#writtenHarmonyPanel').compareDocumentPosition(document.querySelector('#playerLoop')) & Node.DOCUMENT_POSITION_FOLLOWING")!=0
        # The control must stay accessible even while reproduction is active.
        toggle.check();assert harmonized.locator('select').is_visible() and harmonized.locator('input[type=range]').is_visible() and harmonized.locator('[data-harmony-preview]').is_visible();harmonized.locator('select').select_option('arpeggio')
        d.locator('#playerOptionsDone').click();pg.locator('#playerPlay').click()
        pg.wait_for_function('__playerHarmonyQA().playing && __playerHarmonyQA().events>0 && __playerHarmonyQA().beat>1')
        pg.locator('#playerOptions').click();before=pg.evaluate('__playerHarmonyQA()');assert toggle.is_enabled() and toggle.is_checked()
        toggle.uncheck();pg.wait_for_function('__playerHarmonyQA().playing && __playerHarmonyQA().events===0 && __playerHarmonyQA().main>0')
        after=pg.evaluate('__playerHarmonyQA()');assert after['from']>=before['beat']-.25 and after['from']>0,(before,after)
        assert not toggle.is_checked() and toggle.is_enabled()
        assert harmonized.locator('select').is_hidden() and harmonized.locator('input[type=range]').is_hidden() and harmonized.locator('[data-harmony-preview]').is_hidden()
        toggle.check();assert harmonized.locator('select').is_visible() and harmonized.locator('select').input_value()=='arpeggio';pg.wait_for_function('__playerHarmonyQA().playing && __playerHarmonyQA().events>0')
        assert pg.evaluate('__playerHarmonyQA().from')>=after['from']
        # Existing expressive-pedal control is distinct and can likewise be switched live.
        if expr.is_enabled():
            expr.uncheck();pg.wait_for_function('__playerHarmonyQA().playing && !__playerHarmonyQA().expression && __playerHarmonyQA().events>0')
        d.locator('#playerOptionsDone').click();pg.locator('#playerStop').click();pg.locator('#playerOptions').click()
        assert toggle.is_checked() and harmonized.locator('select').input_value()=='arpeggio' and harmonized.locator('select').is_enabled()
        toggle.uncheck();d.locator('#playerOptionsDone').click()
        # A new score without authored chord symbols must not expose generated harmony.
        pg.locator('#exitFocus').click()
        # Exit may go to catalog or home, depending on entry point.
        if pg.locator('#sessionConfirmApply').is_visible():pg.locator('#sessionConfirmApply').click()
        pg.evaluate("document.querySelector('#navHome').click()")
        pg.locator('#homePage [data-page=library]').click()
        pg.locator('#files').set_input_files(str(files[1]));pg.locator('#scoreMetadataDialog').wait_for();pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for();pg.locator('#sheetListen').click();pg.locator('#playerOptions').click()
        assert not pg.evaluate('__playerHarmonyQA().available') and harmonized.is_hidden()
        d.locator('#playerOptionsDone').click()
        assert not errors,errors
        print('PASS',w,h,'live toggle, no reset, written notes retained, separate expressive control, style retained, no chord -> hidden',flush=True)
        pg.close()
    b.close()
