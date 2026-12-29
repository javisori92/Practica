"""Octave buttons, atomic same-time chord duplication, full tie-chain copying."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
def note(p,o,staff=1,chord=False,tie=None):
 return '<note>'+('<chord/>' if chord else '')+f'<pitch><step>{p}</step><octave>{o}</octave></pitch><duration>4</duration>'+('<tie type="'+tie+'"/>' if tie else '')+f'<voice>{staff}</voice><type>quarter</type><staff>{staff}</staff>'+('<notations><tied type="'+tie+'"/></notations>' if tie else '')+'</note>'
attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
partlist='<part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list>'
xml='<score-partwise version="4.0">'+partlist+'<part id="P1"><measure number="1">'+attrs+note('C',4)+note('E',4,chord=True)+'<forward><duration>8</duration></forward>'+note('A',4,tie='start')+'<backup><duration>16</duration></backup>'+note('G',3,2)+'<forward><duration>12</duration></forward></measure><measure number="2">'+note('A',4,tie='stop')+'<forward><duration>12</duration></forward></measure><measure number="3">'+note('D',4)+'<forward><duration>12</duration></forward></measure></part></score-partwise>'
def start(page):
 page.goto(f'http://127.0.0.1:{server.server_port}/');page.set_default_timeout(12000)
 page.locator('input[name=name]').fill('QA Octaves');page.locator('select[name=instrument]').select_option('piano');page.get_by_role('button',name='Crear usuario').click()
 if page.locator('#pianoSoundWelcomeKeep').is_visible():page.locator('#pianoSoundWelcomeKeep').click()
 page.wait_for_function('window.PracticaEditorWorkspace&&window.PracticaVoiceTrack')
def core(page):
 page.evaluate(r"""xml=>{const a=PulsoPianoEditor,s=a.parse(xml),m=s.measure(0),before=s.measures.flatMap(m=>m.notes.map(n=>[m.index,n.at,n.duration,n.staff,n.voice,n.midi].join(':')));
 const chosen=m.notes.filter(n=>n.at===0&&n.staff===1).map(e=>({m,e}));a.duplicateOctaveBatch(s,chosen,12);let f=a.parse(a.serialize(s));const after=f.measures.flatMap(m=>m.notes.map(n=>[m.index,n.at,n.duration,n.staff,n.voice,n.midi].join(':')));if(before.some(k=>!after.includes(k)))throw Error('originals changed');if(f.measure(0).notes.filter(n=>n.at===0&&n.staff===1).map(n=>n.midi).sort().join()!=='60,64,72,76')throw Error('chord');let previous=a.serialize(f),failed=false;try{a.duplicateOctaveBatch(f,f.measure(0).notes.filter(n=>n.at===0&&[60,64].includes(n.midi)).map(e=>({m:f.measure(0),e})),12)}catch{failed=true;}if(!failed||a.serialize(f)!==previous)throw Error('collision not atomic');
 const tie=f.measure(0).notes.find(n=>n.ties.includes('start'));a.duplicateOctaveBatch(f,[{m:f.measure(0),e:tie}],12);f=a.parse(a.serialize(f));let copied=f.measures.flatMap(m=>m.notes.filter(n=>n.midi===81));if(copied.length!==2||!copied[0].ties.includes('start')||!copied[1].ties.includes('stop'))throw Error('tie');const rendered=a.draftPlayback(f).notes.filter(n=>n.midi===81);if(rendered.length!==1||rendered[0].beat!==3||rendered[0].end!==5)throw Error('tie reattack');
 // Another polyphonic instrument uses the same one-staff MusicXML chord
 const one=xml.replace('Piano','Guitar').replace('Piano','Guitar').replace('<midi-program>1</midi-program>','<midi-program>25</midi-program>').replace('<staves>2</staves>','<staves>1</staves>').replace('<clef number="2"><sign>F</sign><line>4</line></clef>','').replace(/<backup>.*?<\/backup><note><pitch><step>G<\/step><octave>3<\/octave><\/pitch><duration>4<\/duration><voice>2<\/voice><type>quarter<\/type><staff>2<\/staff><\/note><forward><duration>12<\/duration><\/forward>/,'');
 const g=a.parse(one,{mono:true,polyStaff:true}),e=g.measure(0).notes[0];a.duplicateOctaveBatch(g,[{m:g.measure(0),e}],-12);if(!a.parse(a.serialize(g),{mono:true,polyStaff:true}).measure(0).notes.some(n=>n.midi===48&&n.at===0&&n.chord))throw Error('polyphonic instrument');
 }""",xml)
 print('PASS atomic octave chord, collision rollback, full tied octave with single attack, polyphonic guitar',flush=True)
def geometry(d,group):
 g=group.bounding_box();q=d.bounding_box();assert g['x']>=q['x']-1 and g['x']+g['width']<=q['x']+q['width']+1,(g,q)
 for button in group.locator('button').all():
  if button.is_visible():
   b=button.bounding_box();assert b['x']>=q['x']-1 and b['x']+b['width']<=q['x']+q['width']+1,(b,q)
def normal(page,vp):
 page.evaluate("x=>{window.qa=PulsoPianoEditor.open({xml:x,onSave:async()=>{}})}",xml)
 d=page.locator('.pse-piano-dialog[open]');d.wait_for();g=d.locator('.pse-piano-grid')
 group=d.locator('.pse-transpose');assert not group.is_visible()
 n=g.locator('[data-measure="0"][data-pitch="60"]').first;n.scroll_into_view_if_needed();n.click();group.wait_for()
 geometry(d,group);group.click();page.screenshot(path='/tmp/p177-octave-normal-'+str(vp['width'])+'.png')
 d.get_by_role('button',name='Duplicar una octava arriba',exact=True).click()
 assert g.locator('[data-measure="0"][data-pitch="60"]').count()==1
 assert g.locator('[data-measure="0"][data-pitch="72"]').count()==1
 d.get_by_role('button',name='Deshacer',exact=True).click();assert g.locator('[data-measure="0"][data-pitch="72"]').count()==0
 n=g.locator('[data-measure="0"][data-pitch="60"]').first;n.click();group.click();d.get_by_role('button',name='Subir una octava',exact=True).click()
 assert g.locator('[data-measure="0"][data-pitch="60"]').count()==0 and g.locator('[data-measure="0"][data-pitch="72"]').count()==1
 print('PASS normal contextual octave actions',vp,flush=True)
def arcade(page,vp):
 page.evaluate("x=>PracticaVoiceTrack.open({xml:x,startCustom:true,keepOpenAfterSave:true,onSave:async()=>{}})",xml)
 d=page.locator('.as-dialog[open]');d.wait_for();group=d.locator('.as-octave-quick');assert not group.is_visible()
 n=d.locator('.as-note.as-arc').first;n.scroll_into_view_if_needed();n.click();group.wait_for();geometry(d,group)
 assert group.locator('button').count()==3
 label=n.get_attribute('aria-label');count=d.locator('.as-note.as-arc').count();uid=n.get_attribute('data-uid')
 d.get_by_role('button',name='Subir selección una octava',exact=True).click()
 new=d.locator('.as-note[data-uid="'+uid+'"]');assert new.get_attribute('aria-label')!=label
 assert new.count()==1
 page.screenshot(path='/tmp/p177-octave-arcade-'+str(vp['width'])+'.png')
 print('PASS Arcade repeat and two octave transpositions (no duplication)',vp,flush=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for vp in ({'width':1440,'height':900},{'width':390,'height':844}):
  for test in (normal,arcade):
   p=b.new_page(viewport=vp,service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
   start(p)
   if vp['width']>1000 and test==normal:core(p)
   test(p,vp);assert not errors,errors;p.close()
 b.close()
server.shutdown()
