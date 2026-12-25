from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,sys,json
xml='''<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>QA dinámica aislada</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>120</per-minute></metronome></direction-type><sound tempo="120"/></direction><direction><direction-type><dynamics><p/></dynamics></direction-type><staff>1</staff></direction><note><pitch><step>A</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff><notations><articulations><staccato/></articulations></notations></note><direction><direction-type><dynamics><f/></dynamics></direction-type><staff>1</staff></direction><note><pitch><step>A</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff><notations><articulations><tenuto/></articulations></notations></note><note><rest/><duration>8</duration><voice>1</voice><type>half</type><staff>1</staff></note><backup><duration>16</duration></backup><note><rest measure="yes"/><duration>16</duration><voice>2</voice><staff>2</staff></note></measure></part></score-partwise>'''
path=Path('/tmp/qa-dynamics.musicxml');path.write_text(xml)
# Instrument only the local test's audio method calls; do not make real device claims.
init='''
window.qaAudio={events:[], errors:[]};
addEventListener('error', e=>qaAudio.errors.push(e.message));
const A=window.AudioParam?.prototype;
if(A){for(const k of ['setValueAtTime','exponentialRampToValueAtTime']){const fn=A[k];A[k]=function(v,t){qaAudio.events.push([k,v,t]);return fn.call(this,v,t)}}}
const S=window.AudioScheduledSourceNode?.prototype;
if(S){for(const k of ['start','stop']){const fn=S[k];S[k]=function(t){qaAudio.events.push([k,t]);return fn.call(this,t)}}}
'''
with sync_playwright() as p:
 b=p.webkit.launch(headless=True)
 for w,h in [(414,896),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=2,has_touch=True,is_mobile=True)
  pg.add_init_script(init)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8796/',wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA dinámica');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('[data-page="library"]').click()
  pg.locator('#files').set_input_files(str(path));pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible')
  print(f'{w}x{h}: importado',pg.locator('#sheetTitle').inner_text(),flush=True)
  print('sheet buttons',pg.locator('#sheetViewer button:visible').all_inner_texts(),flush=True)
  pg.locator('#sheetListen').click()
  pg.locator('#playerPlay').wait_for(state='visible',timeout=30000)
  pg.locator('#playerPlay').click()
  pg.wait_for_timeout(3800)
  print(f'{w}x{h}: status',pg.locator('#status').inner_text(),'position',pg.locator('#playerPosition').inner_text(),'errors',errors,flush=True)
  out=pg.evaluate('qaAudio')
  print(json.dumps(out),flush=True)
  assert not errors,errors
  starts=[e[2] for e in out['events'] if e[0]=='setValueAtTime' and e[1]==.0001]
  stops=[e[1] for e in out['events'] if e[0]=='stop' and e[1] is not None]
  gains=[e[1] for e in out['events'] if e[0]=='exponentialRampToValueAtTime' and e[1]>.005]
  assert len(starts)>=2 and len(stops)>=2 and len(gains)>=2,(starts,stops,gains)
  assert max(gains)>1.5*min(gains),(gains)
  assert abs(starts[1]-starts[0]-.5)<.05,starts
  # The first staccato should end in half the quarter; the next tenuto lasts full quarter.
  assert abs(stops[0]-starts[0]-.25)<.055 and abs(stops[1]-starts[1]-.5)<.055,(starts,stops)
  pg.close()
 b.close()
