"""Synthetic XML/MIDI through the public app import and source selection."""
import sys
from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA pianista</work-title></work><part-list>
<score-part id="A"><part-name>Clarinete</part-name><score-instrument id="A-i"><instrument-name>Clarinet</instrument-name></score-instrument><midi-instrument id="A-i"><midi-channel>1</midi-channel><midi-program>72</midi-program></midi-instrument></score-part>
<score-part id="B"><part-name>Violín</part-name><score-instrument id="B-i"><instrument-name>Violin</instrument-name></score-instrument><midi-instrument id="B-i"><midi-channel>2</midi-channel><midi-program>41</midi-program></midi-instrument></score-part>
<score-part id="P1"><part-name>Piano I</part-name><score-instrument id="P1-i"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-i"><midi-channel>3</midi-channel><midi-program>1</midi-program></midi-instrument></score-part>
<score-part id="P2"><part-name>Piano II</part-name><score-instrument id="P2-i"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P2-i"><midi-channel>4</midi-channel><midi-program>1</midi-program></midi-instrument></score-part>
<score-part id="D"><part-name>Percusión</part-name><score-instrument id="D-k"><instrument-name>Kick</instrument-name></score-instrument><score-instrument id="D-u"><instrument-name>Unknown drum</instrument-name></score-instrument><midi-instrument id="D-k"><midi-channel>10</midi-channel><midi-unpitched>37</midi-unpitched></midi-instrument><midi-instrument id="D-u"><midi-channel>10</midi-channel></midi-instrument></score-part></part-list>'''
def attrs(piano=False):
 return '<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>'+('<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' if piano else '<clef><sign>G</sign><line>2</line></clef>')+'</attributes>'
def note(step,oct,staff=1,inst=None):
 return f'<note><pitch><step>{step}</step><octave>{oct}</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>{staff}</staff>'+ (f'<instrument id="{inst}"/>' if inst else '')+'</note>'
for name,step in [('A','D')]:
 xml+=f'<part id="{name}"><measure number="1">'+attrs().replace('</attributes>','<transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose></attributes>')+note(step,4,inst=name+'-i')*4+'</measure></part>'
for name,step in [('P1','D'),('P2','F')]:
 xml+=f'<part id="{name}"><measure number="1">'+attrs(True)+note(step,5,1,name+'-i')*4+'<backup><duration>4</duration></backup>'+note(step,3,2,name+'-i')*4+'</measure></part>'
xml+='<part id="D"><measure number="1">'+attrs()+''.join(f'<note><unpitched><display-step>E</display-step><display-octave>4</display-octave></unpitched><duration>1</duration><instrument id="{i}"/><voice>1</voice><type>quarter</type></note>' for i in ['D-k','D-u']*2)+'</measure></part></score-partwise>'
import re
for pid in ['B','D']:
 xml=re.sub(r'<score-part id="'+pid+r'">.*?</score-part>','',xml)
 xml=re.sub(r'<part id="'+pid+r'">.*?</part>','',xml)
fixture=Path(tempfile.gettempdir())/'qa-pianist-role.musicxml';fixture.write_text(xml)

with sync_playwright() as p:
 b=p.webkit.launch()
 for w,h in [(414,896),(896,414),(1024,768),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1200,is_mobile=w<1200)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(fixture))
  pg.locator('#scoreMetadataDialog').wait_for(timeout=30000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=30000);pg.get_by_role('button',name='Cerrar partitura').click();pg.locator('#catalogBack').click()
  for mode in ['lesson','recital']:
   pg.locator('#homePage [data-flow='+mode+']').click()
   if w==1366 and mode=='lesson':
    pg.locator('[data-library-view=list]').click();row=pg.locator('#libraryListRows [data-piece]').filter(has_text='QA pianista')
    assert 'Pianista acompañante disponible' in row.inner_text()
    pg.locator('[data-library-view=cards]').click()
   card=pg.locator('#pieces [data-piece]').filter(has_text='QA pianista')
   assert 'Pianista acompañante disponible' in card.inner_text();card.click()
   panel=pg.locator('#pianistRolePanel');panel.wait_for(timeout=30000)
   box=panel.bounding_box();assert box['x']>=0 and box['x']+box['width']<=w+2,box
   choices=pg.locator('#track option').all_text_contents()
   assert len(choices)==6,choices
   pg.locator('#track').select_option(label='Piano II · Mano izquierda')
   role=pg.locator('#pianistRoleChoice')
   assert not role.is_checked() and not pg.locator('#accompChoice').is_checked()
   role.check()
   assert pg.locator('#track option:checked').inner_text()=='Piano II · Mano izquierda'
   assert pg.locator('#accompChoice').is_checked()
   assert 'una mano' in pg.locator('#pianistRoleHint').inner_text()
   if not pg.locator('#lessonAdvanced').evaluate('d=>d.open'):pg.locator('#lessonAdvanced > summary').click()
   if not pg.locator('#ensembleMixPanel').evaluate('d=>d.open'):pg.locator('#ensembleMixPanel summary').click()
   assert pg.get_by_role('slider',name='Volumen Clarinete').is_visible()
   pg.locator('#accompChoice').uncheck();assert not pg.locator('#accompChoice').is_checked()
   role.uncheck();assert not pg.locator('#accompChoice').is_checked()
   role.check();assert pg.locator('#accompChoice').is_checked()
   # Hook existing audio planner (no audio files). Assert exact source and
   # concert pitch of the transposing soloist, not scored piano tracks.
   pg.evaluate("""()=>{const A=window.PracticaAccompaniment;window.qaPianistPlans=[];window.PracticaAccompaniment={...A,prepare:(...args)=>{const e=A.prepare(...args);window.qaPianistPlans.push(e);return e;}}}""")
   pg.locator('#viewOptions [data-view=roll]').click()
   pg.locator('#setupStart').click()
   pg.locator('#scoreIntroStart').wait_for(timeout=30000);pg.locator('#scoreIntroStart').click()
   pg.wait_for_function("document.body.classList.contains('live-session')",timeout=12000)
   plans=pg.evaluate("()=>qaPianistPlans.filter(p=>p.length).at(-1)")
   solo=[e for e in plans if e['timbre']=='clarinet']
   assert len(solo)==4 and all(e['midi']==60 for e in solo),solo
   assert not any(e['midi']==53 and e['timbre']=='piano' for e in plans),plans # selected F3 left excluded
   print('PASS',mode,w,h,'clarinet backing',len(solo),'events',len(plans),flush=True)
   pg.locator('#exitFocus').click();pg.wait_for_timeout(60);pg.locator('#sessionConfirmApply').click() if pg.locator('#sessionConfirm').is_visible() else None
   pg.locator('#navHome').click()
  pg.locator('#homePage [data-flow=player]').click();pg.locator('#pieces [data-piece]').filter(has_text='QA pianista').click()
  chooser=pg.locator('.ensemble-source-dialog');chooser.wait_for(timeout=30000);chooser.get_by_role('button',name='Continuar').click()
  pg.locator('#playerPlay').wait_for(timeout=30000);assert not pg.locator('#pianistRolePanel').is_visible()
  assert not errors,errors;pg.close()
 b.close()
