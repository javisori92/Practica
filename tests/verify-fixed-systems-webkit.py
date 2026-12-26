from playwright.sync_api import sync_playwright
import tempfile,sys
from pathlib import Path
# Original synthetic exercise: one grand staff, repeated isolated D4/A3 notes.
fixture=Path(tempfile.gettempdir())/"qa-headers-synthetic.musicxml"
title="QA título largo de prueba"
composer="QA Autor"
xml=f'<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>{title}</work-title></work><identification><creator type="composer">{composer}</creator></identification><defaults><scaling><millimeters>7</millimeters><tenths>40</tenths></scaling><page-layout><page-height>2100</page-height><page-width>429</page-width><page-margins type="both"><left-margin>40</left-margin><right-margin>40</right-margin><top-margin>40</top-margin><bottom-margin>40</bottom-margin></page-margins></page-layout></defaults><credit page="1"><credit-type>title</credit-type><credit-words default-x="214" default-y="2040" justify="center" valign="top" font-size="18">{title}</credit-words></credit><credit page="1"><credit-type>composer</credit-type><credit-words default-x="389" default-y="1980" justify="right" valign="top" font-size="12">{composer}</credit-words></credit><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'
for i in range(1,17):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>' if i==1 else ''
 upper='<note><pitch><step>D</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'*4
 lower='<note><pitch><step>A</step><octave>3</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>'*4
 bar={3:'<barline location="right"><bar-style>light-light</bar-style></barline>',6:'<barline location="right"><bar-style>light-heavy</bar-style></barline>',16:'<barline location="right"><bar-style>light-heavy</bar-style></barline>'}.get(i,'')
 xml+=f'<measure number="{i}">'+attrs+upper+'<backup><duration>4</duration></backup>'+lower+bar+'</measure>'
fixture.write_text(xml+'</part></score-partwise>')


# Explicit layout copy: no musical edits. The renderer must keep 3, 4, 5, 4 bars.
explicit=Path(tempfile.gettempdir())/'qa-systems-explicit.musicxml'
ex=fixture.read_text()
for i in [4,8,13]: ex=ex.replace(f'<measure number="{i}">',f'<measure number="{i}"><print new-system="yes"/>')
explicit.write_text(ex)
with sync_playwright() as p:
 b=p.webkit.launch(headless=True)
 for w,h in [(390,844),(1024,768),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8805/',wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('[data-page="library"]').click();pg.locator('#files').set_input_files(str(fixture));pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible')
  pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(state='visible',timeout=30000)
  pg.locator('#engravedImage svg').wait_for(timeout=40000)
  pg.locator('#studioMore').click();pg.locator('#engravedMotion').select_option('systems')
  pg.locator('#scoreSystemCount').wait_for(state='visible',timeout=60000)
  pg.locator('#scoreSystemCount').select_option('4')
  pg.wait_for_function("document.querySelectorAll('#engravedVertical .engraved-vsystem').length===4",timeout=60000)
  pg.locator('#studioOptionsDone').click()
  data=pg.evaluate("""()=>[...document.querySelectorAll('#engravedVertical .engraved-vsystem>svg')].map(svg=>{const b=svg.getAttribute('viewBox').split(' ').map(Number),r=svg.getBoundingClientRect(),lines=[...svg.querySelectorAll('polyline.StaffLines')].map(l=>l.getAttribute('points').split(/[ ,]+/).map(Number)).filter(([x,y,z,other])=>y>=b[1]&&y<=b[1]+b[3]&&x<z&&z<=b[0]+b[2]+2);return {right:Math.max(...lines.map(([x,y,z])=>r.left+(z-b[0])*r.width/b[2])),width:r.width}})""")
  print(w,h,data,errors,flush=True)
  assert len(data)==4 and max(d['right'] for d in data)-min(d['right'] for d in data)<2,data
  # Return to library; import explicit layout as distinct copy.
  pg.locator('#exitFocus').click();pg.wait_for_timeout(60);pg.locator('#sessionConfirmApply').click() if pg.locator('#sessionConfirm').is_visible() else None;pg.locator('#catalogBack').click();pg.locator('[data-page="library"]').click();pg.locator('#files').set_input_files(str(explicit))
  if pg.locator('#duplicateScoreDialog').is_visible():pg.locator('#duplicateScoreDialog button[value=keep]').click()
  else:
   try:pg.locator('#duplicateScoreDialog').wait_for(timeout=2000);pg.locator('#duplicateScoreDialog button[value=keep]').click()
   except: pass
  pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible')
  pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(state='visible',timeout=30000)
  pg.wait_for_function("document.querySelectorAll('#engravedVertical .engraved-vsystem').length===4",timeout=60000)
  pg.locator('#studioMore').click();assert not pg.locator('#scoreSystemCountControl').is_visible()
  assert not errors,errors
  print('Explicit systems preserved; selector hidden',w,h,flush=True)
  pg.close()
 b.close()
