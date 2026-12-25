from playwright.sync_api import sync_playwright
import tempfile,sys
from pathlib import Path
# Original synthetic exercise: one grand staff, repeated isolated D4/A3 notes.
fixture=Path(tempfile.gettempdir())/"qa-headers-synthetic.musicxml"
title="QA título largo de prueba"
composer="QA Autor"
xml=f'<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>{title}</work-title></work><identification><creator type="composer">{composer}</creator></identification><defaults><scaling><millimeters>7</millimeters><tenths>40</tenths></scaling><page-layout><page-height>2100</page-height><page-width>429</page-width><page-margins type="both"><left-margin>40</left-margin><right-margin>40</right-margin><top-margin>40</top-margin><bottom-margin>40</bottom-margin></page-margins></page-layout></defaults><credit page="1"><credit-type>title</credit-type><credit-words default-x="214" default-y="2040" justify="center" valign="top" font-size="18">{title}</credit-words></credit><credit page="1"><credit-type>composer</credit-type><credit-words default-x="389" default-y="1980" justify="right" valign="top" font-size="12">{composer}</credit-words></credit><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part-list><part id="P1">'
for i in range(1,17):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>' if i==1 else ''
 upper='<note><pitch><step>D</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'*4
 lower='<note><pitch><step>A</step><octave>3</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>'*4
 bar={3:'<barline location="right"><bar-style>light-light</bar-style></barline>',6:'<barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>',16:'<barline location="right"><bar-style>light-heavy</bar-style></barline>'}.get(i,'')
 xml+=f'<measure number="{i}">'+attrs+upper+'<backup><duration>4</duration></backup>'+lower+bar+'</measure>'
fixture.write_text(xml+'</part></score-partwise>')

with sync_playwright() as p:
 b=p.webkit.launch(headless=True)
 for w,h in [(414,896),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=2,has_touch=True,is_mobile=True)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8797/',wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('[data-page="library"]').click();pg.locator('#files').set_input_files(str(fixture));pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible')
  pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(state='visible',timeout=30000)
  pg.locator('#engravedImage svg').wait_for(timeout=40000)
  pg.evaluate("()=>{const e=document.getElementById('engravedMotion');e.value='systems';e.dispatchEvent(new Event('change'))}")
  pg.locator('#engravedVertical .engraved-vheading').wait_for(state='visible',timeout=40000)
  data=pg.evaluate("""()=>{const s=document.querySelector('#engravedVertical'),heading=s.querySelector('.engraved-vheading'),svg=s.querySelector('svg'),r=heading.getBoundingClientRect(),v=s.getBoundingClientRect();return {header:heading.innerText,headers:s.querySelectorAll('.engraved-vheading').length,systems:s.children.length,bridges:[...s.children].map(c=>{const svg=c.querySelector('svg'),v=svg.getAttribute('viewBox').split(' ').map(Number);return [...svg.querySelectorAll('.practica-double-bar-bridge')].filter(e=>{const [x,y,z,end]=e.getAttribute('points').split(/[ ,]+/).map(Number);return x>=v[0]&&x<=v[0]+v[2]&&y>=v[1]&&end<=v[1]+v[3]}).length}),clip:svg.getAttribute('viewBox'),top:r.top,bottom:r.bottom,view:[v.top,v.bottom],scroll:s.scrollTop}}""")
  print(w,h,data,errors,flush=True)
  assert data['headers']==1 and 'QA Autor' in data['header'] and data['top']>=data['view'][0]-1 and data['bottom']<=data['view'][1]+1
  assert sum(data['bridges'])==2,data
  assert not errors,errors
  pg.close()
 b.close()
