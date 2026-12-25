from pathlib import Path
from playwright.sync_api import sync_playwright
import tempfile,sys
# Synthetic score, no copyrighted music/lyrics; long stand-in text creates spacing pressure.
def note(pitch,lyric=''):
 return f'<note><pitch><step>{pitch}</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff>{lyric}</note>'
text='<lyric number="1"><syllabic>single</syllabic><text>VERIFICACION_ESPACIO_XXXXXXXXXXXXXXXXXXXXXXXXXXXXX</text></lyric>'
xml='<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>QA Letra larga</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'
for i in range(1,5):
 xml+=f'<measure number="{i}">'+('<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>' if i==1 else '')+''.join(note(n,text) for n in 'CDEF')+'<backup><duration>16</duration></backup><note><rest measure="yes"/><duration>16</duration><voice>2</voice><staff>2</staff></note></measure>'
xml+='</part></score-partwise>'
path=Path(tempfile.gettempdir())/'qa-score-lyrics.musicxml';path.write_text(xml)
def svg_info(pg):
 return pg.locator('#engravedImage svg').evaluate("""s=>({l:s.querySelectorAll('[class*="Lyrics"]').length,heads:s.querySelectorAll('path.Note').length,view:s.getAttribute('viewBox'),paper:document.getElementById('engravedPaper').getBoundingClientRect().width})""")
with sync_playwright() as p:
 b=p.webkit.launch(headless=True)
 for w,h in [(414,896),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=2,has_touch=True,is_mobile=True)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8796/',wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA Letra');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('[data-page="library"]').click();pg.locator('#files').set_input_files(str(path));pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible')
  pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(state='visible',timeout=30000)
  pg.locator('#engravedImage svg').wait_for(timeout=40000)
  shown=svg_info(pg);assert shown['l']>0,shown
  pg.locator('#studioMore').click();pg.locator('#scoreLyricsToggle').click()
  pg.wait_for_function("document.getElementById('scoreLyricsToggle').getAttribute('aria-pressed')==='false' && document.querySelector('#engravedImage svg') && !document.querySelector('#engravedImage svg [class*=\"Lyrics\"]')",timeout=40000)
  hidden=svg_info(pg);assert hidden['heads']==shown['heads'],(hidden,shown)
  assert hidden['paper']<shown['paper'],(hidden,shown)
  pg.locator('#scoreLyricsToggle').click();pg.wait_for_function("document.querySelector('#engravedImage svg [class*=\"Lyrics\"]')",timeout=40000)
  assert svg_info(pg)['heads']==shown['heads']
  pg.locator('#scoreLyricsToggle').click()
  pg.wait_for_function("document.querySelector('#engravedImage svg') && !document.querySelector('#engravedImage svg [class*=\"Lyrics\"]')",timeout=40000)
  # Note names independently use synthetic spacing, its hidden glyphs do not bring back original lyrics.
  pg.locator('#studioOptionsDone').click()
  if not pg.locator('#noteNamesToggle').is_visible(): pg.locator('#studioMore').click()
  pg.locator('#noteNamesToggle').click();pg.wait_for_function("document.querySelector('#engravedImage svg') && !document.querySelector('#engravedImage svg [class*=\"Lyrics\"]')",timeout=40000)
  assert not errors,errors
  print(f'{w}x{h}: shown {shown}, hidden {hidden}, no errors',flush=True)
  pg.close()
 b.close()
