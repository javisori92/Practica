from playwright.sync_api import sync_playwright
import tempfile,sys
from pathlib import Path
# Original synthetic exercise: one grand staff, repeated isolated D4/A3 notes.
fixture=Path(tempfile.gettempdir())/"qa-fixed-key-synthetic.musicxml"
title="QA título largo de prueba"
composer="QA Autor"
xml=f'<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>{title}</work-title></work><identification><creator type="composer">{composer}</creator></identification><defaults><scaling><millimeters>7</millimeters><tenths>40</tenths></scaling><page-layout><page-height>2100</page-height><page-width>429</page-width><page-margins type="both"><left-margin>40</left-margin><right-margin>40</right-margin><top-margin>40</top-margin><bottom-margin>40</bottom-margin></page-margins></page-layout></defaults><credit page="1"><credit-type>title</credit-type><credit-words default-x="214" default-y="2040" justify="center" valign="top" font-size="18">{title}</credit-words></credit><credit page="1"><credit-type>composer</credit-type><credit-words default-x="389" default-y="1980" justify="right" valign="top" font-size="12">{composer}</credit-words></credit><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'
for i in range(1,17):
 attrs='<attributes><divisions>1</divisions><key><fifths>2</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>' if i==1 else {5:'<attributes><key><fifths>-3</fifths></key><time><beats>3</beats><beat-type>4</beat-type></time></attributes>',9:'<attributes><key><fifths>0</fifths></key><clef number="1"><sign>F</sign><line>4</line></clef></attributes>',13:'<attributes><key><fifths>4</fifths></key><clef number="1"><sign>G</sign><line>2</line></clef></attributes>'}.get(i,'')
 upper='<note><pitch><step>D</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'*(4 if i<5 else 3)
 lower='<note><pitch><step>A</step><octave>3</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>'*(4 if i<5 else 3)
 bar={3:'<barline location="right"><bar-style>light-light</bar-style></barline>',6:'<barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>',16:'<barline location="right"><bar-style>light-heavy</bar-style></barline>'}.get(i,'')
 xml+=f'<measure number="{i}">'+attrs+upper+f'<backup><duration>{4 if i<5 else 3}</duration></backup>'+lower+bar+'</measure>'
fixture.write_text(xml+'</part></score-partwise>')
def seek(pg,value):
 pg.evaluate("""value=>{const e=document.getElementById('playerSeek');e.value=String(value);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}""",value)
def bar(pg,selector):
 return pg.evaluate(r"""sel=>{const svg=document.querySelector(sel);if(!svg)return null;const v=svg.viewBox.baseVal,points=n=>n.getAttribute('points')?.trim().split(/[ ,]+/).map(Number);const lines=[...svg.querySelectorAll('polyline.StaffLines')].map(points).filter(p=>p&&p[1]>=v.y&&p[1]<=v.y+v.height);const fixed=!lines.length;const section=fixed?[...svg.querySelectorAll('path[d^="M "]')].map(e=>e.getAttribute('d').match(/^M ([\d.]+),([\d.]+) H/)).filter(Boolean).map(m=>[+m[1],+m[2]]):lines;const min=Math.min(...section.map(p=>p[0]));const ys=[...new Set(section.filter(p=>Math.abs(p[0]-min)<1.5).map(p=>p[1]))].sort((a,b)=>a-b);const bars=[...svg.querySelectorAll('polyline.BarLine,polyline[data-native-startbar],line[data-native-startbar]')].map(n=>({p:points(n),cls:n.getAttribute('class'),stroke:n.getAttribute('stroke'),w:n.getAttribute('stroke-width'),rect:[n.getBoundingClientRect().left,n.getBoundingClientRect().right]})).filter(x=>x.p&&Math.abs(x.p[0]-min)<12);return {firstLeft:min,ys,bars,view:[v.x,v.y,v.width,v.height],brace:svg.querySelectorAll('path.Bracket,path.Brace').length,cursor:document.querySelector('#engravedCursor').getBoundingClientRect().left};}""",selector)
def switch(pg,mode,selector):
 pg.evaluate("(mode)=>{const e=document.getElementById('engravedMotion');e.value=mode;e.dispatchEvent(new Event('change'))}",mode)
 pg.locator(selector).first.wait_for(timeout=40000)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(844,390),(1024,768),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300,service_workers='block')
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA barra inicial');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('[data-page="library"]').click();pg.locator('#files').set_input_files(str(fixture));pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible')
  pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(state='visible',timeout=30000)
  pg.locator('#engravedImage svg').wait_for(timeout=40000)
  switch(pg,'flow','#engravedImage svg')
  start=bar(pg,'#engravedImage svg');assert start['brace']==1 and pg.locator('#engravedFixed').is_hidden(),start
  assert len(start['ys'])==10 and len(start['bars'])>=1,start
  native_top=min(min(x['p'][1],x['p'][3]) for x in start['bars']);native_bottom=max(max(x['p'][1],x['p'][3]) for x in start['bars'])
  for value in [150,360,600,880]:
   seek(pg,value);pg.locator('#engravedFixed svg').first.wait_for(timeout=15000);pg.wait_for_timeout(250)
   fixed=bar(pg,'#engravedFixed svg');assert len(fixed['bars'])==1 and fixed['brace']==1,(w,h,value,fixed)
   line=fixed['bars'][0];assert abs(line['p'][1]-native_top)<.01 and abs(line['p'][3]-native_bottom)<.01,(start,fixed)
   assert abs(line['p'][0]-fixed['firstLeft']-(start['bars'][0]['p'][0]-start['firstLeft']))<.01 and line['w']==start['bars'][0]['w']
   assert line['rect'][0]>=0 and line['rect'][1]<fixed['cursor'],fixed
   print('PASS fixed bar',w,h,value,line['p'],flush=True)
   if value==360:pg.screenshot(path=f'/tmp/practica-startbar-{w}x{h}.png')
  seek(pg,0);pg.locator('#engravedFixed').wait_for(state='hidden')
  switch(pg,'systems','#engravedVertical svg');system=bar(pg,'#engravedVertical svg')
  assert len(system['ys'])==10 and len(system['bars'])>=1,system
  assert len(system['bars'])==len(start['bars']),system
  print('PASS native first and systems untouched',w,h,flush=True)
  assert not errors,errors;pg.close()
 b.close()
