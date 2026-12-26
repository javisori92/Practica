from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
xml='<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>QA dinámica aislada</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>120</per-minute></metronome></direction-type><sound tempo="120"/></direction><direction><direction-type><dynamics><p/></dynamics></direction-type><staff>1</staff></direction><note><pitch><step>A</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff><notations><articulations><staccato/></articulations></notations></note><direction><direction-type><dynamics><f/></dynamics></direction-type><staff>1</staff></direction><note><pitch><step>A</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff><notations><articulations><tenuto/></articulations></notations></note><note><rest/><duration>8</duration><voice>1</voice><type>half</type><staff>1</staff></note><backup><duration>16</duration></backup><note><rest measure="yes"/><duration>16</duration><voice>2</voice><staff>2</staff></note></measure></part></score-partwise>'
xml=xml.replace('<note><pitch><step>A</step>', '<direction><direction-type><pedal type="start"/></direction-type><staff>1</staff></direction><note><pitch><step>A</step>',1).replace('<note><rest/><duration>8','<direction><direction-type><pedal type="stop"/></direction-type><staff>1</staff></direction><note><rest/><duration>8',1)
p=Path("/tmp/qa-midi-output.musicxml");p.write_text(xml)

mock="""window.qaMidi={messages:[]};const port={id:'mock',name:'Piano QA',state:'connected',connection:'closed',open(){this.connection='open';return Promise.resolve(this)},close(){this.connection='closed';return Promise.resolve(this)},clear(){qaMidi.messages.push(['clear'])},send(data,time){qaMidi.messages.push([Array.from(data),time])}};window.qaMidi.port=port;Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({outputs:new Map([['mock',port]]),addEventListener(){}}),configurable:true});"""
with sync_playwright() as pw:
 browser=pw.webkit.launch()
 for mock_enabled in [False,True]:
  pg=browser.new_page(viewport={'width':414,'height':896},device_scale_factor=2,has_touch=True,is_mobile=True)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  if mock_enabled:pg.add_init_script(mock)
  else:pg.add_init_script("Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined,configurable:true})")
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA MIDI');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#micSettingsOpen').click();pg.locator('#settingsTab-sound').click()
  section=pg.locator('#settingsPane-sound')
  scan=section.get_by_role('button',name='Buscar salidas MIDI')
  select=section.get_by_label('Dispositivo de salida MIDI')
  assert select.input_value()==''
  if mock_enabled:
   scan.click();select.locator('option[value=mock]').wait_for(state='attached');select.select_option('mock');pg.wait_for_function("document.querySelector('#settingsPane-sound select[aria-label=\"Dispositivo de salida MIDI\"]').value==='mock'")
  else:
   assert scan.is_disabled() and select.is_disabled()
   assert 'no admite salida Web MIDI' in section.inner_text()
  pg.locator('#micSettingsCancel').click()
  pg.locator('[data-page="library"]').click()
  pg.locator('#files').set_input_files(str(p));pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible')
  pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(state='visible',timeout=30000)
  pg.locator('#playerPlay').click();pg.wait_for_timeout(3000)
  assert not errors,errors
  if mock_enabled:
   messages=pg.evaluate('qaMidi.messages');notes=[x for x in messages if isinstance(x[0],list) and x[0][0] in [128,144]]
   assert len(notes)==4,notes
   assert notes[0][0][2]<notes[2][0][2],notes
   assert abs(notes[2][1]-notes[0][1]-500)<65,notes
   assert any(x[0]=='clear' for x in messages),messages
   assert messages[-1][0]==[176,120,0],messages
   assert any(x[0]==[176,64,127] for x in messages),messages
   pg.evaluate('qaMidi.messages=[]')
   pg.locator('#playerPlay').click();pg.wait_for_timeout(300)
   pg.locator('#playerSeek').evaluate("(el)=>{el.value='600';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}")
   pg.wait_for_timeout(2200)
   seeklog=pg.evaluate('qaMidi.messages')
   assert any(x[0]=='clear' for x in seeklog) and seeklog[-1][0]==[176,120,0],seeklog
   assert any(x[0]==[176,64,0] for x in seeklog),seeklog
   print('PASS mocked Web MIDI real UI player, velocities, timing and final panic',notes,flush=True)
  else: print('PASS unsupported WebKit settings, playback works with internal fallback',flush=True)
  pg.close()
 browser.close()
