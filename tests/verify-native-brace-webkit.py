from playwright.sync_api import sync_playwright
import tempfile,sys
from pathlib import Path
# Original synthetic exercise: one grand staff, repeated isolated D4/A3 notes.
fixture=Path(tempfile.gettempdir())/"qa-native-brace-synthetic.musicxml"
title="QA título largo de prueba"
composer="QA Autor"
xml=f'<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>{title}</work-title></work><identification><creator type="composer">{composer}</creator></identification><defaults><scaling><millimeters>7</millimeters><tenths>40</tenths></scaling><page-layout><page-height>2100</page-height><page-width>429</page-width><page-margins type="both"><left-margin>40</left-margin><right-margin>40</right-margin><top-margin>40</top-margin><bottom-margin>40</bottom-margin></page-margins></page-layout></defaults><credit page="1"><credit-type>title</credit-type><credit-words default-x="214" default-y="2040" justify="center" valign="top" font-size="18">{title}</credit-words></credit><credit page="1"><credit-type>composer</credit-type><credit-words default-x="389" default-y="1980" justify="right" valign="top" font-size="12">{composer}</credit-words></credit><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'
for i in range(1,17):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>' if i==1 else ''
 upper='<note><pitch><step>D</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'*4
 lower='<note><pitch><step>A</step><octave>3</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>'*4
 bar={3:'<barline location="right"><bar-style>light-light</bar-style></barline>',6:'<barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>',16:'<barline location="right"><bar-style>light-heavy</bar-style></barline>'}.get(i,'')
 xml+=f'<measure number="{i}">'+attrs+upper+'<backup><duration>4</duration></backup>'+lower+bar+'</measure>'
fixture.write_text(xml+'</part></score-partwise>')


# Compare exact native d, matrix, relative staff coordinates, and screen containment.
def shape(pg, selector):
 return pg.evaluate(r"""sel=>{const svg=document.querySelector(sel);if(!svg)return null;const v=svg.viewBox.baseVal,inside=e=>{const z=e.transform.baseVal.consolidate().matrix;return z.f>=v.y&&z.f<=v.y+v.height},braces=[...svg.querySelectorAll('path.Bracket,path.Brace')].filter(inside),b=braces[0];if(!b)return null;const m=b.transform.baseVal.consolidate().matrix,r=b.getBBox(),g=b.getBoundingClientRect();const coord=e=>e.localName==='polyline'?e.getAttribute('points').split(/[ ,]+/).map(Number):e.getAttribute('d').match(/^M ([\d.]+),([\d.]+) H/).slice(1).map(Number);const lines=[...svg.querySelectorAll('polyline.StaffLines, path')].filter(e=>e.classList.contains('StaffLines')||/^M [\d.]+,[\d.]+ H /.test(e.getAttribute('d')||'')).map(coord).filter(x=>x[1]>=v.y&&x[1]<=v.y+v.height).sort((a,b)=>a[1]-b[1]);const f=lines[0],l=lines[9],gap=lines[1][1]-f[1];return {d:b.getAttribute('d'),matrix:[m.a,m.b,m.c,m.d],relative:[m.e-f[0],m.f-f[1],l[1]-f[1]],ratios:[m.a/gap,m.d/(l[1]-f[1]),(m.e-f[0])/gap,(m.f-f[1])/(l[1]-f[1])],crop:[v.x,v.y,v.width,v.height],left:m.a*r.x+m.c*r.y+m.e,screen:[g.left,g.top,g.right,g.bottom],count:braces.length,fixed:b.getAttribute('data-native-brace')};}""",selector)
def switch(pg,mode,selector):
 pg.evaluate("(mode)=>{const e=document.getElementById('engravedMotion');e.value=mode;e.dispatchEvent(new Event('change'))}",mode)
 pg.locator(selector).first.wait_for(timeout=40000)
def seek(pg,value):
 pg.evaluate("""value=>{const e=document.getElementById('playerSeek');e.value=String(value);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}""",value)
def compare(a,b,normal=False):
 assert a['d']==b['d'],(a,b)
 if normal:assert all(abs(x-y)<.02 for x,y in zip(a['ratios'],b['ratios'])),(a,b)
 else:
  assert all(abs(x-y)<.0001 for x,y in zip(a['matrix'],b['matrix'])),(a,b)
  assert all(abs(x-y)<.02 for x,y in zip(a['relative'],b['relative'])),(a,b)
with sync_playwright() as p:
 b=p.webkit.launch(headless=True)
 for w,h in [(414,896),(896,414),(1024,768),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=2,has_touch=w<1300,is_mobile=w<1300)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8798/',wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA brace');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('[data-page="library"]').click();pg.locator('#files').set_input_files(str(fixture));pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible')
  pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(state='visible',timeout=30000)
  pg.locator('#engravedImage svg').wait_for(timeout=40000)
  flow=shape(pg,'#engravedImage svg')
  assert flow and flow['left']>=flow['crop'][0]-0.001 and flow['count']==1,flow
  assert pg.locator('#engravedFixed').is_hidden()
  switch(pg,'systems','#engravedVertical svg')
  systems=shape(pg,'#engravedVertical svg')
  assert systems and systems['count']==1,systems
  compare(flow,systems,True)
  switch(pg,'flow','#engravedImage svg')
  seek(pg,420)
  pg.locator('#engravedFixed path[data-native-brace]').wait_for(state='visible',timeout=15000)
  fixed=shape(pg,'#engravedFixed svg')
  compare(flow,fixed)
  assert fixed['left']>=0 and fixed['count']==1 and fixed['fixed']=='1',fixed
  layout=pg.evaluate("""()=>{const outer=document.getElementById('engravedScore'),cursor=document.getElementById('engravedCursor'),fixed=document.getElementById('engravedFixed'),rect=outer.getBoundingClientRect(),br=fixed.querySelector('path[data-native-brace]').getBoundingClientRect(),c=cursor.getBoundingClientRect();return {scroll:outer.scrollLeft,view:[rect.left,rect.top,rect.right,rect.bottom],brace:[br.left,br.top,br.right,br.bottom],cursor:c.left}}""")
  assert layout['scroll']>0 and layout['brace'][0]>=layout['view'][0]-1 and layout['brace'][2]<layout['cursor'],layout
  seek(pg,0);pg.locator('#engravedFixed').wait_for(state='hidden',timeout=10000)
  switch(pg,'blocks','#engravedImage svg')
  seek(pg,700)
  pg.locator('#engravedFixed path[data-native-brace]').wait_for(state='visible',timeout=15000)
  blocks=shape(pg,'#engravedFixed svg');compare(flow,blocks)
  assert not errors,errors
  print(w,h,'native first',flow['relative'],'systems',systems['relative'],'fixed',fixed['relative'],'blocks',blocks['relative'],'layout',layout,flush=True)
  pg.close()
 b.close()
