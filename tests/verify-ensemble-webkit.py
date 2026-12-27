"""Synthetic XML/MIDI through the public app import and source selection."""
import sys
from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA conjunto</work-title></work><part-list>
<score-part id="A"><part-name>Flauta</part-name><score-instrument id="A-i"><instrument-name>Flute</instrument-name></score-instrument><midi-instrument id="A-i"><midi-channel>1</midi-channel><midi-program>74</midi-program></midi-instrument></score-part>
<score-part id="B"><part-name>Violín</part-name><score-instrument id="B-i"><instrument-name>Violin</instrument-name></score-instrument><midi-instrument id="B-i"><midi-channel>2</midi-channel><midi-program>41</midi-program></midi-instrument></score-part>
<score-part id="P1"><part-name>Piano I</part-name><score-instrument id="P1-i"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-i"><midi-channel>3</midi-channel><midi-program>1</midi-program></midi-instrument></score-part>
<score-part id="P2"><part-name>Piano II</part-name><score-instrument id="P2-i"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P2-i"><midi-channel>4</midi-channel><midi-program>1</midi-program></midi-instrument></score-part>
<score-part id="D"><part-name>Percusión</part-name><score-instrument id="D-k"><instrument-name>Kick</instrument-name></score-instrument><score-instrument id="D-u"><instrument-name>Unknown drum</instrument-name></score-instrument><midi-instrument id="D-k"><midi-channel>10</midi-channel><midi-unpitched>37</midi-unpitched></midi-instrument><midi-instrument id="D-u"><midi-channel>10</midi-channel></midi-instrument></score-part></part-list>'''
def attrs(piano=False):
 return '<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>'+('<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' if piano else '<clef><sign>G</sign><line>2</line></clef>')+'</attributes>'
def note(step,oct,staff=1,inst=None):
 return f'<note><pitch><step>{step}</step><octave>{oct}</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>{staff}</staff>'+ (f'<instrument id="{inst}"/>' if inst else '')+'</note>'
for name,step in [('A','C'),('B','G')]:
 xml+=f'<part id="{name}"><measure number="1">'+attrs()+note(step,4,inst=name+'-i')*4+'</measure></part>'
for name,step in [('P1','D'),('P2','F')]:
 xml+=f'<part id="{name}"><measure number="1">'+attrs(True)+note(step,5,1,name+'-i')*4+'<backup><duration>4</duration></backup>'+note(step,3,2,name+'-i')*4+'</measure></part>'
# A dedicated non-transposing reference melody; never a backing track.
xml=xml.replace('</part-list>','<score-part id="V"><part-name>Voice</part-name><score-instrument id="V-i"><instrument-name>Voice</instrument-name></score-instrument></score-part></part-list>')
xml+='<part id="V"><measure number="1">'+attrs()+''.join(note(step,oct,inst='V-i') for step,oct in [('A',5),('C',6),('A',5),('C',6)])+'</measure></part>'
xml+='<part id="D"><measure number="1">'+attrs()+''.join(f'<note><unpitched><display-step>E</display-step><display-octave>4</display-octave></unpitched><duration>1</duration><instrument id="{i}"/><voice>1</voice><type>quarter</type></note>' for i in ['D-k','D-u']*2)+'</measure></part></score-partwise>'
fixture=Path(tempfile.gettempdir())/'qa-multi-source.musicxml';fixture.write_text(xml)
with sync_playwright() as p:
 b=p.webkit.launch()
 for w,h in [(414,896),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=True,is_mobile=True)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(fixture))
  principal=pg.locator('.ensemble-source-dialog');principal.wait_for(timeout=30000);assert 'Voice' in principal.locator('select option:checked').inner_text();principal.get_by_role('button',name='Usar pista seleccionada').click()
  pg.locator('#scoreMetadataDialog').wait_for(timeout=30000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=30000)
  pg.locator('#sheetPractice').click();pg.locator('#track').wait_for(timeout=30000)
  opts=pg.locator('#track option').all_text_contents();print('parts',w,h,opts,flush=True)
  assert len(opts)==9 and 'Piano II · Ambas manos' in opts and 'Voice' in opts and 'Flauta' in opts and 'Violín' in opts,opts
  pg.locator('#track').select_option(label='Piano II · Ambas manos')
  pg.locator('#viewOptions [data-view=staff]').click();pg.locator('#engravedImage svg').wait_for(timeout=45000)
  r=pg.evaluate("""()=>{const svg=document.querySelector('#engravedImage svg');return {parts:svg.querySelectorAll('.StaffLines').length,notes:svg.querySelectorAll('.Note').length}}""");print('native',r,flush=True)
  assert r['parts']>=10 and r['parts']%10==0 and r['notes']==8,r
  pg.locator('#track').select_option(label='Piano II · Mano izquierda')
  pg.locator('#lessonAdvanced > summary').click();pg.locator('#ensembleMixPanel summary').click()
  rows=pg.locator('#ensembleMixRows .ensemble-row');assert rows.count()>=5
  assert any('Voice' in row for row in rows.all_inner_texts()) # a real selected original track is still available in the normal mixer
  mute=pg.get_by_role('checkbox',name='Silenciar Flauta');mute.check()
  vol=pg.get_by_role('slider',name='Volumen Violín');vol.evaluate("e=>{e.value=42;e.dispatchEvent(new Event('input',{bubbles:true}))}")
  assert vol.input_value()=='42';pg.locator('#accompChoice').check()
  assert pg.locator('#ensembleMixPanel').is_visible()
  pg.locator('#navHome').click();pg.locator('#homePage [data-flow=player]').click()
  pg.locator('#pieces [data-piece]').filter(has_text='QA conjunto').click()
  chooser=pg.locator('.ensemble-source-dialog');chooser.wait_for(timeout=30000)
  chooser.locator('select').select_option(label='Piano II · Mano izquierda');chooser.get_by_role('button',name='Continuar').click()
  pg.locator('#playerPlay').wait_for(timeout=30000)
  pg.locator('#playerOptions').click()
  if not pg.locator('#ensembleMixPanel').evaluate('n=>n.open'):pg.locator('#ensembleMixPanel summary').click()
  assert pg.get_by_role('checkbox',name='Silenciar Flauta').is_checked()
  assert pg.get_by_role('slider',name='Volumen Violín').input_value()=='42'
  pg.locator('#playerOptionsDone').click();pg.locator('#playerPlay').click()
  pg.wait_for_function("document.body.classList.contains('listening')",timeout=12000)
  pg.wait_for_timeout(250);pg.locator('#playerStop').click();pg.locator('#exitFocus').click();pg.wait_for_timeout(60);pg.locator('#sessionConfirmApply').click() if pg.locator('#sessionConfirm').is_visible() else None
  pg.locator('#catalogBack').click();pg.locator('#homePage [data-flow=arcade],#homeArcade').first.click()
  pg.locator('#pieces [data-piece]').filter(has_text='QA conjunto').click()
  pg.locator('#arcadeIntroTitle').wait_for(timeout=30000)
  assert not pg.locator('.ensemble-source-dialog').is_visible()
  details=pg.locator('#arcadeDetails').inner_text();print('arcade',details,flush=True)
  assert '4 notas' in details and 'La5–Do6' in details,details
  assert not errors,errors;print('PASS',w,h,flush=True);pg.close()
 b.close()
