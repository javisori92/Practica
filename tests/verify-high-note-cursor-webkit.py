from pathlib import Path
from playwright.sync_api import sync_playwright
import tempfile,sys
xml='''<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>QA cursor</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff></note><note><pitch><step>C</step><octave>7</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><stem>up</stem><staff>1</staff></note><note><rest/><duration>8</duration><voice>1</voice><type>half</type><staff>1</staff></note><backup><duration>16</duration></backup><note><rest measure="yes"/><duration>16</duration><voice>2</voice><staff>2</staff></note></measure></part></score-partwise>'''
path=Path(tempfile.gettempdir())/'qa-high-note.musicxml';path.write_text(xml)
def info(pg,selector):
 return pg.locator(selector).evaluate("""c=>{const box=c.getBoundingClientRect(),css=getComputedStyle(c,'::before'),svg=c.parentElement.querySelector('svg'),notes=[...svg.querySelectorAll('path.Note')].map(n=>{const b=n.getBoundingClientRect();return {x:(b.left+b.right)/2,top:b.top}});return {triangle:parseFloat(css.top),top:box.top+parseFloat(css.top),bottom:box.top+parseFloat(css.top)+parseFloat(css.borderTopWidth),x:(box.left+box.right)/2,notes,viewport:document.getElementById(c.classList.contains('vertical-cursor')?'engravedVertical':'engravedScore').getBoundingClientRect().top,svg:svg.getBoundingClientRect().top}}""")
with sync_playwright() as p:
 b=p.webkit.launch(headless=True)
 for w,h in [(414,896),(896,414),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=2,has_touch=True,is_mobile=True)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8796/',wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA cursor');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('[data-page="library"]').click();pg.locator('#files').set_input_files(str(path));pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible')
  pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(state='visible',timeout=30000)
  pg.locator('#engravedImage svg').wait_for(timeout=40000)
  normal=info(pg,'#engravedCursor');print(w,'normal',normal,flush=True)
  high=pg.locator('#engravedImage svg path.Note').last
  high.click()
  pg.wait_for_timeout(500)
  raised=info(pg,'#engravedCursor');print(w,'high',raised,flush=True)
  # Exact note cursor must not touch the high note. Verify also its x here,
  # otherwise a false pass could simply indicate failed selection.
  assert abs(raised['x']-raised['notes'][-1]['x'])<=10,raised
  assert raised['bottom']<=raised['notes'][-1]['top']-2,raised
  assert raised['top']>=raised['viewport'],raised
  pg.locator('#studioMore').click()
  pg.locator('#engravedMotion').select_option('systems')
  pg.locator('#studioOptionsDone').click()
  pg.locator('#engravedVertical .vertical-cursor').wait_for(timeout=40000)
  pg.locator('#engravedVertical .engraved-vsystem .Note').last.click()
  pg.wait_for_timeout(300)
  sy=info(pg,'#engravedVertical .vertical-cursor')
  print(w,'system high',sy,flush=True)
  assert abs(sy['x']-sy['notes'][-1]['x'])<=10 and sy['bottom']<=sy['notes'][-1]['top']-2,sy
  assert sy['top']>=sy['viewport'],sy
  assert not errors,errors
  pg.close()
 b.close()
