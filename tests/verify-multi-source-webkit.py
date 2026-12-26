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
xml+='<part id="D"><measure number="1">'+attrs()+''.join(f'<note><unpitched><display-step>E</display-step><display-octave>4</display-octave></unpitched><duration>1</duration><instrument id="{i}"/><voice>1</voice><type>quarter</type></note>' for i in ['D-k','D-u']*2)+'</measure></part></score-partwise>'
fixture=Path(tempfile.gettempdir())/'qa-multi-source.musicxml';fixture.write_text(xml)
with sync_playwright() as p:
 b=p.webkit.launch()
 for w,h in [(414,896),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=True,is_mobile=True)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('voice')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  r=pg.evaluate("""async x=>{const p=await PulsoImport.read(new File([x],'qa.musicxml'));return {rev:p.playbackRevision,tracks:p.tracks.filter(t=>!t.compositeTrack).map(t=>({name:t.name,id:t.sourceTrackId,sound:t.soundInstrument,program:t.notes[0].playback.program,channel:t.notes[0].playback.midiChannel})),drums:p.playbackOnlyTracks.map(t=>t.notes.map(n=>n.midi)),pianos:p.pianoSourceGroups,notes:p.tracks.map(t=>t.notes.map(n=>n.midi)),warnings:p.warnings}}""",xml)
  print('metadata',w,h,r,flush=True)
  assert r['rev']==2 and len(r['tracks'])==6 and len(r['pianos'])==2 and r['drums']==[[36,36],[None,None]],r
  assert [t['program'] for t in r['tracks'][:2]]==[73,40] and [t['sound'] for t in r['tracks'][:2]]==['flute','violin']
  assert all(len(set(g['right']+g['left']))==2 for g in r['pianos']) and set(r['pianos'][0]['right']+r['pianos'][0]['left']).isdisjoint(r['pianos'][1]['right']+r['pianos'][1]['left'])
  assert not any(36 in n for n in r['notes']),'percussion not scored'
  pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(fixture))
  pg.locator('#scoreMetadataDialog').wait_for(timeout=30000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=30000)
  pg.locator('#sheetPractice').click();pg.locator('#track').wait_for(timeout=30000)
  options=pg.locator('#track option').all_text_contents()
  print('voice options',options,flush=True)
  assert len(options)==6 and any('Flauta' in x for x in options) and any('Violín' in x for x in options),options
  pg.locator('#track').select_option(label=next(x for x in options if 'Violín' in x))
  print('selected',pg.locator('#track').input_value(),pg.locator('#reductionNotice').text_content(),pg.locator('#accompPanel').is_visible(),pg.locator('#accompPanel').evaluate('n=>n.hidden'),flush=True)
  assert 'Violín' in pg.locator('#reductionNotice').text_content() and not pg.locator('#accompPanel').evaluate('n=>n.hidden')
  assert not errors,errors
  print('PASS',w,h,flush=True);pg.close()
 b.close()
