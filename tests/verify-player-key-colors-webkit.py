
"""Exercise the actual player cascade and score, including customized swapped
hand colors, a black-key unison, seek, pause and live playback."""
"""Custom hand colors, held notes across step advances, and no advance assistance."""
from playwright.sync_api import sync_playwright
from pathlib import Path
# Original two-hand synthetic exercise, including a simultaneous unison.
import tempfile,sys
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA colores de manos</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><time><beats>2</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff></note><note><pitch><step>D</step><alter>1</alter><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff></note><backup><duration>8</duration></backup><note><pitch><step>G</step><octave>3</octave></pitch><duration>4</duration><voice>2</voice><type>quarter</type><staff>2</staff></note><note><pitch><step>D</step><alter>1</alter><octave>4</octave></pitch><duration>4</duration><voice>2</voice><type>quarter</type><staff>2</staff></note></measure></part></score-partwise>'''


def test_case(b,w,h,custom,url,path):
 pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300)
 pg.set_default_timeout(12000);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
 pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA color');pg.locator('select[name=instrument]').select_option('piano')
 with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
 palette={'left':'#22d96a','right':'#186af4','other':'#d99d16'} if custom else {'left':'#54a9ff','right':'#50d49a','other':'#b49af2'}
 if custom:
  pg.locator('#micSettingsOpen').click();pg.locator('#settingsTab-piano').click()
  for k,v in palette.items():pg.locator('#cascade'+k.capitalize()).fill(v)
  pg.locator('#micSettingsSave').click()
 pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(path));pg.locator('#scoreMetadataDialog').wait_for(timeout=30000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=30000)
 pg.evaluate("document.querySelector('#sheetViewer').close()");pg.locator('#homeBrand').click();pg.locator('#homePage [data-flow=player]').click();pg.locator('#pieces [data-piece]').filter(has_text='QA colores de manos').click()
 pg.locator('#playerPlay').wait_for()
 def key(m):return pg.locator(f'#keyboard .pkey[data-midi="{m}"]')
 def rgb(he):return 'rgb('+', '.join(str(int(he[i:i+2],16)) for i in (1,3,5))+')'
 def color(m,side):
  style=key(m).evaluate("""k=>{const s=getComputedStyle(k);return [s.backgroundColor,s.backgroundImage,s.filter,k.className]}""")
  assert style[0]==rgb(palette[side]),(side,style,palette)
  assert style[1]=='none' and style[2]=='none',style
  assert 'target-'+side in style[3],style
 def seek(fraction):
  pg.locator('#playerSeek').evaluate("""(e,f)=>{e.value=Math.round(f*1000);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}""",fraction)
 def both():
  s=key(63).evaluate('k=>getComputedStyle(k).backgroundImage')
  assert rgb(palette['left']) in s and rgb(palette['right']) in s,s
 # Score view uses the same palette.
 color(55,'left');color(60,'right')
 pg.locator('#studioView').click();pg.wait_for_timeout(200)
 color(55,'left');color(60,'right')
 seek(.25);color(55,'left');color(60,'right')
 # Sample the actual canvas in the middle of the two colored bars.
 for m,side in [(55,'left'),(60,'right')]:
  data=key(m).evaluate("""k=>{const c=document.querySelector('#canvasBox canvas'),r=c.getBoundingClientRect(),q=k.getBoundingClientRect(),x=Math.round((q.x+q.width/2-r.x)*c.width/r.width),y=Math.round((r.height-20)*c.height/r.height);return [...c.getContext('2d').getImageData(x,y,1,1).data]}""")
  expected=[int(palette[side][i:i+2],16) for i in (1,3,5)]
  # Reflection and glass alpha may change intensity, never the main hue.
  assert data[:3].index(max(data[:3]))==expected.index(max(expected)),(m,side,data,expected)
 seek(.75);both()
 # Playing and pausing at the second chord retains the split color.
 pg.locator('#playerPlay').click()
 pg.wait_for_function("document.querySelector('#playerPlay').getAttribute('aria-label')==='Pausar'")
 pg.locator('#playerPlay').click();both()
 pg.locator('#studioView').click();both()
 pg.locator('#playerStop').click();color(55,'left');color(60,'right')
 pg.locator('#exitFocus').click();pg.wait_for_timeout(60);pg.locator('#sessionConfirmApply').click() if pg.locator('#sessionConfirm').is_visible() else None;pg.locator('#homeBrand').click();pg.locator('#homePage [data-flow=player]').click();pg.locator('#pieces [data-piece=demo]').click();pg.locator('#playerPlay').wait_for()
 k=pg.locator('#keyboard .pkey.target').first
 assert k.evaluate('k=>getComputedStyle(k).backgroundColor')==rgb(palette['other']),(palette,k.evaluate('k=>getComputedStyle(k).backgroundColor'))
 pg.locator('#studioView').click()
 assert k.evaluate('k=>getComputedStyle(k).backgroundColor')==rgb(palette['other'])
 assert not errors,errors
 pg.close();print('PASS',w,h,'custom' if custom else 'default','score, cascade pixels, seek, pause, unison',flush=True)
with tempfile.TemporaryDirectory() as td,sync_playwright() as pw:
 path=Path(td)/'handcolors.musicxml';path.write_text(xml)
 b=pw.webkit.launch()
 for w,h in [(414,896),(1024,768),(896,414),(1366,768)]:
  test_case(b,w,h,True,sys.argv[1],path)
 test_case(b,414,896,False,sys.argv[1],path)
 b.close()
