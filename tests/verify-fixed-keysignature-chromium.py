from playwright.sync_api import sync_playwright
import tempfile,sys
from pathlib import Path
# Original synthetic exercise: one grand staff, repeated isolated D4/A3 notes.
repeat_mode="--repeat" in sys.argv
fixture=Path(tempfile.gettempdir())/("qa-fixed-key-repeat.musicxml" if repeat_mode else "qa-fixed-key-synthetic.musicxml")
title="QA título largo de prueba"
composer="QA Autor"
xml=f'<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>{title}</work-title></work><identification><creator type="composer">{composer}</creator></identification><defaults><scaling><millimeters>7</millimeters><tenths>40</tenths></scaling><page-layout><page-height>2100</page-height><page-width>429</page-width><page-margins type="both"><left-margin>40</left-margin><right-margin>40</right-margin><top-margin>40</top-margin><bottom-margin>40</bottom-margin></page-margins></page-layout></defaults><credit page="1"><credit-type>title</credit-type><credit-words default-x="214" default-y="2040" justify="center" valign="top" font-size="18">{title}</credit-words></credit><credit page="1"><credit-type>composer</credit-type><credit-words default-x="389" default-y="1980" justify="right" valign="top" font-size="12">{composer}</credit-words></credit><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'
for i in range(1,17):
 attrs='<attributes><divisions>1</divisions><key><fifths>2</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>' if i==1 else {5:'<attributes><key><fifths>-3</fifths></key><time><beats>3</beats><beat-type>4</beat-type></time></attributes>',9:'<attributes><key><fifths>0</fifths></key><clef number="1"><sign>F</sign><line>4</line></clef></attributes>',13:'<attributes><key><fifths>4</fifths></key><clef number="1"><sign>G</sign><line>2</line></clef></attributes>'}.get(i,'')
 upper='<note><pitch><step>D</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'*(4 if i<5 else 3)
 lower='<note><pitch><step>A</step><octave>3</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>'*(4 if i<5 else 3)
 bar={3:'<barline location="right"><bar-style>light-light</bar-style></barline>',6:'<barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>' if repeat_mode else '<barline location="right"><bar-style>light-light</bar-style></barline>',16:'<barline location="right"><bar-style>light-heavy</bar-style></barline>'}.get(i,'')
 xml+=f'<measure number="{i}">'+attrs+upper+f'<backup><duration>{4 if i<5 else 3}</duration></backup>'+lower+bar+'</measure>'
fixture.write_text(xml+'</part></score-partwise>')
import xml.etree.ElementTree as ET
mono=ET.fromstring(fixture.read_text())
mono.find('.//part-name').text='Flauta'
mono.find('.//instrument-name').text='Flauta'
mono.find('.//midi-program').text='74'
for measure in mono.findall('.//part/measure'):
 for child in list(measure):
  if child.tag=='backup' or child.tag=='note' and child.findtext('staff')=='2':measure.remove(child)
  elif child.tag=='attributes':
   for a in list(child):
    if a.tag=='staves' or a.tag=='clef' and a.get('number')=='2':child.remove(a)
    elif a.tag=='clef':a.attrib.pop('number',None)
mono_fixture=Path(tempfile.gettempdir())/('qa-fixed-key-mono-repeat.musicxml' if repeat_mode else 'qa-fixed-key-mono.musicxml')
mono_fixture.write_bytes(ET.tostring(mono,encoding='utf-8',xml_declaration=True))




def seek(pg,value):
 pg.evaluate("""value=>{const e=document.getElementById('playerSeek');e.value=String(value);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}""",value)
def snap(pg):
 return pg.evaluate("""()=>{const out=document.querySelector('#engravedScore'),host=document.querySelector('#engravedFixed'),svg=host.querySelector('svg'),arr=e=>[...e.querySelectorAll('path.Clef,path.KeySig,path.TimeSig')].map(p=>({type:p.getAttribute('class'),m:p.getAttribute('transform'),d:p.getAttribute('d'),rect:[p.getBoundingClientRect().left,p.getBoundingClientRect().right]}));return {scroll:out.scrollLeft,hidden:host.hidden,stamp:host.dataset.stamp,fixed:svg?arr(svg):[],source:arr(document.querySelector('#engravedImage svg')),width:out.clientWidth,cursor:document.querySelector('#engravedCursor').getBoundingClientRect().left,side:out.getBoundingClientRect().left,badge:document.querySelector('#engravedMeasureBadge').innerText};}""")
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox','--mute-audio'])
 for w,h,kind in ([(390,844,'piano')] if repeat_mode else [(390,844,'piano'),(844,390,'piano'),(1024,768,'piano'),(1366,768,'piano'),(390,844,'flute'),(1366,768,'flute')]):
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300,service_workers='block')
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA armadura');pg.locator('select[name=instrument]').select_option(kind);pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('[data-page="library"]').click();pg.locator('#files').set_input_files(str(fixture if kind=='piano' else mono_fixture));pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible')
  pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(state='visible',timeout=30000)
  pg.locator('#engravedImage svg').wait_for(timeout=40000)
  pg.evaluate("""()=>{const e=document.getElementById('engravedMotion');e.value='flow';e.dispatchEvent(new Event('change'))}""")
  pg.locator('#engravedImage svg').wait_for(timeout=40000)
  expected_glyphs=set()
  for v in ([0,150,360,600,700,880] if repeat_mode else [0,150,360,600,880]):
   seek(pg,v);pg.wait_for_timeout(250)
   x=snap(pg)
   if v==0:
    assert x['hidden'],x
    source=x['source'];continue
   assert not x['hidden'],(w,h,v,x['scroll'])
   want=({150:(0,4),360:(6,4),600:(10,6),700:(14,0),880:(18,8)} if repeat_mode else {150:(0,4),360:(4,6),600:(8,0),880:(12,8)})[v]
   sig=x['fixed'];assert int(x['stamp'].split(':')[0])==want[0],(w,h,v,x['stamp'],x['badge'])
   clefs=[e for e in sig if e['type']=='Clef'];keys=[e for e in sig if e['type']=='KeySig'];times=[e for e in sig if e['type']=='TimeSig']
   staffs=2 if kind=='piano' else 1
   assert len(clefs)==staffs and len(keys)==want[1]*staffs//2 and len(times)==staffs*2,(w,h,v,len(clefs),len(keys),len(times))
   assert all(any(e['d']==src['d'] for src in source if src['type']==e['type']) for e in sig)
   expected_glyphs.update(e['d'] for e in keys)
   # Compare visible actual glyph boundaries, not transform origins.
   assert max(e['rect'][1] for e in clefs)<=min(e['rect'][0] for e in keys or times)+1,(w,h,v,'clef overlap')
   if keys:assert max(e['rect'][1] for e in keys)<=min(e['rect'][0] for e in times)+1,(w,h,v,'key overlap')
   assert min(e['rect'][0] for e in sig)>=x['side']-1 and max(e['rect'][1] for e in sig)<x['cursor']+1,(w,h,v,x['cursor'],[(e['type'],e['rect']) for e in sig])
   print('PASS',kind,w,h,v,'context',want,'badge',x['badge'],'cursor',round(x['cursor'],1),flush=True)
   if v==360:pg.screenshot(path=f'/tmp/practica-keysignature-{kind}-{w}x{h}.png')
  # Written systems must preserve inline key changes and the same engraved glyphs.
  pg.evaluate("""()=>{const e=document.getElementById('engravedMotion');e.value='systems';e.dispatchEvent(new Event('change'))}""")
  pg.locator('#engravedVertical .engraved-vsystem svg').first.wait_for(timeout=60000)
  pg.wait_for_function("document.querySelector('#engravedVertical .engraved-vsystem:last-child')?.dataset.lastMeasure==='15'",timeout=60000)
  written=pg.evaluate("""()=>[...document.querySelectorAll('#engravedVertical .engraved-vsystem')].map(e=>({first:+e.dataset.firstMeasure,last:+e.dataset.lastMeasure,keys:[...e.querySelectorAll('svg path.KeySig')].map(k=>k.getAttribute('d'))}))""")
  assert expected_glyphs.issubset({g for s in written for g in s['keys']}),(w,h,written)
  for change in (4,12):
   block=next(s for s in written if s['first']<=change<=s['last'])
   assert len(block['keys'])>0,(w,h,change,block)
  print('PASS written systems',kind,w,h,'systems',len(written),flush=True)
  assert not errors,errors
  pg.close()
 b.close()
