from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys
xml='''<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>QA vídeo aislado</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>120</per-minute></metronome></direction-type><sound tempo="120"/></direction><direction><direction-type><dynamics><p/></dynamics></direction-type><staff>1</staff></direction><direction><direction-type><pedal type="start"/></direction-type><staff>1</staff></direction><note><pitch><step>A</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff><notations><technical><fingering>2</fingering></technical><articulations><staccato/></articulations></notations></note><direction><direction-type><pedal type="stop"/></direction-type><staff>1</staff></direction><direction><direction-type><dynamics><f/></dynamics></direction-type><staff>1</staff></direction><note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff><notations><articulations><tenuto/></articulations><technical><fingering>3</fingering></technical></notations></note><note><rest/><duration>8</duration><voice>1</voice><type>half</type><staff>1</staff></note><backup><duration>16</duration></backup><note><pitch><step>G</step><octave>3</octave></pitch><duration>8</duration><voice>2</voice><type>half</type><staff>2</staff></note><note><rest/><duration>8</duration><voice>2</voice><type>half</type><staff>2</staff></note></measure></part></score-partwise>'''.replace('</score-part-list>','')
path=Path('/tmp/qa-video-isolated.musicxml');path.write_text(xml)
with sync_playwright() as p:
 b=p.webkit.launch(headless=True)
 for w,h in [(414,896),(1024,768),(1280,720)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=2,has_touch=w<1300,is_mobile=w<1300)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8796/',wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA vídeo');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('[data-page="library"]').click();pg.locator('#files').set_input_files(str(path));pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible')
  pg.locator('#sheetExportVideo').click();pg.locator('#videoExportDialog').wait_for(state='visible')
  print(w,h,'dialog',pg.locator('#videoExportDialog').bounding_box(),'overflow',pg.locator('#videoExportDialog').evaluate('(e)=>e.scrollWidth-e.clientWidth'),flush=True)
  pg.locator('#videoNames').check();pg.locator('#videoFingers').check()
  result=pg.evaluate('''async()=>{const bridge=PracticaVideoBridge,s=bridge.selection('sheet'),m=await bridge.source(s),t=PracticaVideoExport.prepareTimeline(m,120),midi=PracticaVideoExport.makeMidi(m,t),layout=await bridge.staff(m,800,{names:true,fingerings:true});
   const native=PracticaVideoExport.staffHasTiming(layout,m.notes);const names=layout.pages.map(p=>[...p.querySelectorAll('[class*="Lyrics"]')].length),fingers=layout.pages.map(p=>[...p.querySelectorAll('[class*="Fingering"]')].length);
   return {count:m.notes.length,controllers:m.controllers,total:t.total,native,names,fingers,systems:layout.systems.length,svg:layout.pages[0].localName,midiBytes:midi.bytes.length,engine:{mr:typeof MediaRecorder,cap:typeof HTMLCanvasElement.prototype.captureStream}};
  }''')
  print(json.dumps(result), 'errors',errors,flush=True)
  assert result['native'] and result['svg']=='svg' and result['midiBytes']>50
  assert sum(result['names'])>0 and sum(result['fingers'])>0
  assert len(result['controllers'])>=2 and not errors
  pg.close()
 b.close()
