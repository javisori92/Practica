"""Synthetic original piano exercise, real editor pedal lane, save/export/reopen.
Usage: python verify-automatic-pedal-browser.py CHROME DIST [asset_fallback]
A user's own file can independently be tested through the same editor workflow.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,http.server,functools,threading
base=Path(sys.argv[2]).resolve(); fallback=Path(sys.argv[3]).resolve() if len(sys.argv)>3 else base
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def translate_path(self,path):
  p=Path(super().translate_path(path)); return str(p if p.exists() else fallback/p.relative_to(base))
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
attrs='<attributes><divisions>4</divisions><time><beats>3</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
harmony='<harmony><root><root-step>C</root-step></root><kind>major</kind></harmony>'
def note(p,o,staff,voice):return f'<note><pitch><step>{p}</step><octave>{o}</octave></pitch><duration>2</duration><voice>{voice}</voice><type>eighth</type><staff>{staff}</staff></note>'
xml='<score-partwise version="4.0"><work><work-title>QA pedal</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'+''.join(f'<measure number="{i+1}">'+(attrs+harmony if not i else '')+''.join(note(p,5,1,1) for p in 'CEGECE')+'<backup><duration>12</duration></backup>'+('<direction><direction-type><pedal type="start"/></direction-type><staff>2</staff></direction>' if i==3 else '')+''.join(note(p,3,2,5) for p in 'CEGCEG')+('<direction><direction-type><pedal type="stop"/></direction-type><staff>2</staff></direction>' if i==3 else '')+'</measure>' for i in range(4))+'</part></score-partwise>'
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(1366,768),(390,844)]:
  pg=browser.new_page(viewport={'width':w,'height':h},has_touch=w<500,is_mobile=w<500,service_workers='block',accept_downloads=True);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)));pg.goto(f'http://127.0.0.1:{server.server_port}',wait_until='domcontentloaded');pg.wait_for_function('!!window.PulsoEngrave')
  pg.locator('input[name=name]').fill('QA pedal');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  pg.evaluate('''async x=>{if(!window.PulsoPianoEditor){const e=document.createElement('script');e.src='piano-score-editor.js';await new Promise((ok,err)=>{e.onload=ok;e.onerror=err;document.head.append(e);});}window.qaOriginal=x;window.qa=PulsoPianoEditor.open({xml:x,onSave:async v=>{window.qaSaved=v.xml;await PulsoEngrave.remember('qa-auto-pedal',{format:'musicxml',bytes:new TextEncoder().encode(v.xml)});},initialDirty:true,keepOpenAfterSave:true});window.qaOpened=qa.snapshot().xml;}''',xml)
  auto=pg.locator('[data-auto-pedal-span^="auto:0:"]').first;auto.wait_for();assert pg.locator('[data-pedal-span]').count()==1
  auto.click();pg.get_by_role('button',name='Desactivar pedal automático en este compás').click();pg.locator('[data-auto-pedal-span^="off:0:"]').wait_for();assert pg.locator('[data-auto-pedal-span^="auto:0:"]').count()==0
  state=pg.evaluate('''()=>{const x=qa.snapshot().xml,H=PracticaWrittenHarmony,P=PulsoPianoEditor,a=P.parse(x),original=P.parse(qaOpened),notes=s=>s.measures.flatMap(m=>m.notes.map(n=>[n.at,n.duration,n.midi,n.staff,n.voice])),pedal=s=>P.writtenPedalSpans(s).map(z=>[z.start,z.end]),off=H.suppressedRanges(a.doc,P.makeTimeline(a).measures.map(x=>x.start),P.makeTimeline(a).total,'P1'),spans=P.automaticPedalSpans(a);return {sameNotes:JSON.stringify(notes(a))===JSON.stringify(notes(original)),samePedal:JSON.stringify(pedal(a))===JSON.stringify(pedal(original)),off,first:spans.some(s=>s.startBeat<3),next:spans.some(s=>s.startBeat===3),clean:!H.stripAutoPedal(x).includes('data-practica-auto-pedal-off')};}''')
  assert state=={'sameNotes':True,'samePedal':True,'off':[[0,3]],'first':False,'next':True,'clean':True},state
  pg.get_by_role('button',name='Deshacer',exact=True).click();pg.locator('[data-auto-pedal-span^="auto:0:"]').wait_for();pg.get_by_role('button',name='Rehacer',exact=True).click();pg.locator('[data-auto-pedal-span^="off:0:"]').wait_for()
  pg.locator('.pse-piano-dialog[open] button.pse-primary').filter(has_text='Guardar').first.click();pg.wait_for_function('window.qaSaved');assert pg.evaluate('qaSaved.includes("data-practica-auto-pedal-off")')
  pg.evaluate("qa.element.close('saved')");pg.locator('.pse-piano-dialog[open]').wait_for(state='detached');pg.evaluate('''async ()=>{const stored=await PulsoEngrave.original('qa-auto-pedal');qa=PulsoPianoEditor.open({xml:new TextDecoder().decode(stored.bytes),onSave:async v=>{window.qaSaved=v.xml;},keepOpenAfterSave:true,initialDirty:true});}''');off=pg.locator('[data-auto-pedal-span^="off:0:"]');off.wait_for();off.click();pg.get_by_role('button',name='Restaurar pedal automático en este compás').click();pg.locator('[data-auto-pedal-span^="auto:0:"]').wait_for()
  assert not pg.evaluate('qa.snapshot().xml.includes("data-practica-auto-pedal-off")')
  structural=pg.evaluate('''x=>{const P=PulsoPianoEditor,H=PracticaWrittenHarmony,s=P.parse(x);P.setAutomaticPedalDisabled(s,0,true);const c=P.copyMeasureRange(s,0,0,'all'),a=P.editMeasureRange(s,{kind:'insert',start:1,clipboard:c}),b=P.editMeasureRange(a,{kind:'delete',start:0,end:0,scope:'all'});return [a.measures.map(m=>m.node.getAttribute(H.PEDAL_OFF)),b.measures.map(m=>m.node.getAttribute(H.PEDAL_OFF))];}''',xml)
  assert structural==[['1','1',None,None,None],['1',None,None,None]],structural
  print(f'PASS {w}x{h}: auto lane, suppression, written pedal, undo/redo, actual IDB save/reopen, restore, structural insert/delete',flush=True)
  assert not errors,errors;pg.close()
 browser.close();server.shutdown()
