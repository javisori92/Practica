"""Named interval additions; ordinary transport, atomic chord copy and full ties."""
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
 page.wait_for_function('window.PracticaEditorWorkspace&&window.PracticaVoiceTrack');page.evaluate('PracticaEditorReady()');page.wait_for_function('!!window.PulsoPianoEditor')
def core(page):
 page.evaluate(r"""xml=>{const a=PulsoPianoEditor,s=a.parse(xml),m=s.measure(0),before=s.measures.flatMap(m=>m.notes.map(n=>[m.index,n.at,n.duration,n.staff,n.voice,n.midi].join(':')));
 const chosen=m.notes.filter(n=>n.at===0&&n.staff===1).map(e=>({m,e}));a.duplicateOctaveBatch(s,chosen,12);let f=a.parse(a.serialize(s));const after=f.measures.flatMap(m=>m.notes.map(n=>[m.index,n.at,n.duration,n.staff,n.voice,n.midi].join(':')));if(before.some(k=>!after.includes(k)))throw Error('originals changed');if(f.measure(0).notes.filter(n=>n.at===0&&n.staff===1).map(n=>n.midi).sort().join()!=='60,64,72,76')throw Error('chord');let previous=a.serialize(f),failed=false;try{a.duplicateOctaveBatch(f,f.measure(0).notes.filter(n=>n.at===0&&[60,64].includes(n.midi)).map(e=>({m:f.measure(0),e})),12)}catch{failed=true;}if(!failed||a.serialize(f)!==previous)throw Error('collision not atomic');
 const tie=f.measure(0).notes.find(n=>n.ties.includes('start'));a.duplicateOctaveBatch(f,[{m:f.measure(0),e:tie}],12);f=a.parse(a.serialize(f));let copied=f.measures.flatMap(m=>m.notes.filter(n=>n.midi===81));if(copied.length!==2||!copied[0].ties.includes('start')||!copied[1].ties.includes('stop'))throw Error('tie');const rendered=a.draftPlayback(f).notes.filter(n=>n.midi===81);if(rendered.length!==1||rendered[0].beat!==3||rendered[0].end!==5)throw Error('tie reattack');
 // Another polyphonic instrument uses the same one-staff MusicXML chord
 const one=xml.replace('Piano','Guitar').replace('Piano','Guitar').replace('<midi-program>1</midi-program>','<midi-program>25</midi-program>').replace('<staves>2</staves>','<staves>1</staves>').replace('<clef number="2"><sign>F</sign><line>4</line></clef>','').replace(/<backup>.*?<\/backup><note><pitch><step>G<\/step><octave>3<\/octave><\/pitch><duration>4<\/duration><voice>2<\/voice><type>quarter<\/type><staff>2<\/staff><\/note><forward><duration>12<\/duration><\/forward>/,'');
 const g=a.parse(one,{mono:true,polyStaff:true}),e=g.measure(0).notes[0];a.duplicateOctaveBatch(g,[{m:g.measure(0),e}],-12);if(!a.parse(a.serialize(g),{mono:true,polyStaff:true}).measure(0).notes.some(n=>n.midi===48&&n.at===0&&n.chord))throw Error('polyphonic instrument');
 // Every available generic interval matches both scale degree and sounding distance, up and down.
 const steps=['C','D','E','F','G','A','B'];for(const direction of [1,-1])for(const [id,label,degree,distance] of a.ADD_INTERVALS){const q=a.parse(xml),mm=q.measure(2),src=mm.notes.find(n=>!n.rest);const idx=src.pitch.octave*7+steps.indexOf(src.pitch.step)+direction*(degree-1),target=q.measure(2);if(!distance){const before=a.serialize(q);let failed=false;try{a.addIntervalBatch(q,[{m:mm,e:src}],direction,id)}catch{failed=true}if(!failed||a.serialize(q)!==before)throw Error('diminished second not atomic');continue;}a.addIntervalBatch(q,[{m:mm,e:src}],direction,id);const after=a.parse(a.serialize(q)).measure(2).notes,added=after.find(n=>n.chord);if(after.length!==2||!after.some(n=>n.midi===src.midi)||added.midi!==src.midi+direction*distance||added.pitch.step!==steps[((idx%7)+7)%7]||added.pitch.octave!==Math.floor(idx/7)||added.staff!==src.staff||added.voice!==src.voice||added.duration!==src.duration)throw Error('incorrect interval '+id+' '+direction);}
 const q=a.parse(xml),m0=q.measure(0),c=m0.notes.find(n=>n.midi===60);c.node.setAttribute('data-practica-hand','2');a.addIntervalBatch(q,[{m:m0,e:c}],1,'3m');let q2=a.parse(a.serialize(q));const flat=q2.measure(0).notes.find(n=>n.midi===63);if(flat.pitch.step!=='E'||flat.pitch.alter!==-1||a.barHand(flat)!==2||!flat.chord)throw Error('minor third spelling or assigned hand');
 a.addIntervalBatch(q2,[{m:q2.measure(0),e:q2.measure(0).notes.find(n=>n.midi===60)}],1,'4A');q2=a.parse(a.serialize(q2));const old=a.serialize(q2);let collision=false;try{a.addIntervalBatch(q2,[{m:q2.measure(0),e:q2.measure(0).notes.find(n=>n.midi===60)}],1,'5d')}catch{collision=true;}if(!collision||a.serialize(q2)!==old)throw Error('enharmonic collision');
 let tied=a.parse(xml);const e0=tied.measure(0).notes.find(n=>n.ties.includes('start'));a.addIntervalBatch(tied,[{m:tied.measure(0),e:e0}],1,'3m');tied=a.parse(a.serialize(tied));const sustained=a.draftPlayback(tied).notes.filter(n=>n.midi===72);if(sustained.length!==1||sustained[0].beat!==3||sustained[0].end!==5)throw Error('interval tie reattack');
 // Chromatic mode has tonal spelling (not a forced generic interval), both directions,
 // and retains the original note. A zero semitone interval is refused.
 for(const fifths of [-3,2])for(const direction of [1,-1]){const q=a.parse(xml.replace('<fifths>0</fifths>','<fifths>'+fifths+'</fifths>')),m=q.measure(2),src=m.notes[0];a.addIntervalBatch(q,[{m,e:src}],direction,3);const f=a.parse(a.serialize(q)),added=f.measure(2).notes.find(n=>n.chord),correct=a.spellMidi(src.midi+3*direction,fifths);if(!added||JSON.stringify(added.pitch)!==JSON.stringify(correct)||!f.measure(2).notes.some(n=>n.midi===src.midi))throw Error('chromatic mode');}
 const zero=a.parse(xml),beforeZero=a.serialize(zero);let zeroError=false;try{a.addIntervalBatch(zero,[{m:zero.measure(2),e:zero.measure(2).notes[0]}],1,0)}catch{zeroError=true;}if(!zeroError||a.serialize(zero)!==beforeZero)throw Error('zero semitone not atomic');
 const bad=a.parse(xml.replace('<step>D</step><octave>4</octave>','<step>C</step><octave>8</octave>')),beforeBad=a.serialize(bad);let rejected=false;try{a.addIntervalBatch(bad,[{m:bad.measure(2),e:bad.measure(2).notes[0]}],1,'8P')}catch{rejected=true;}if(!rejected||a.serialize(bad)!==beforeBad)throw Error('out of range is not atomic');
 }""",xml)
 print('PASS all 66 named interval/direction combinations (including ninth/tenth and zero-distance guard), both chromatic directions, assigned hand, enharmonic collision rollback, full tie without reattack; polyphonic guitar and range limits',flush=True)
 page.evaluate(r"""async xml=>{const a=PulsoPianoEditor,source=a.parse(xml),m=source.measure(0),e=m.notes.find(n=>n.midi===60);a.addIntervalBatch(source,[{m,e}],1,'3m');const edited=a.parse(a.serialize(source));a.fixAccidentals(edited,0);const expected=a.serialize(edited);if(!window.WebMscore){const el=document.createElement('script');el.src='engraving/v1.2.1/webmscore.js';await new Promise((ok,err)=>{el.onload=ok;el.onerror=err;document.head.append(el)});}
 const enc=new TextEncoder(),native=await WebMscore.load('musicxml',enc.encode(expected));try{const raw=await native.saveXml(),d=new DOMParser().parseFromString(typeof raw==='string'?raw:new TextDecoder().decode(raw),'application/xml'),measure=d.querySelector('part > measure'),pitches=[...measure.querySelectorAll('note > pitch')].map(p=>[p.querySelector('step').textContent,Number(p.querySelector('alter')?.textContent||0),p.querySelector('octave').textContent].join(':'));if(!pitches.includes('C:0:4')||!pitches.includes('E:0:4')||!pitches.includes('E:-1:4')||d.querySelectorAll('note > pitch').length!==source.measures.flatMap(m=>m.notes).filter(n=>!n.rest).length+1)throw Error('Native score lost interval pitch or original notes');const svg=await native.saveSvg(0,true);if(!new DOMParser().parseFromString(svg,'image/svg+xml').querySelector('path.Note'))throw Error('Native engraving did not render');}finally{native.destroy(false)}
 }""",xml)
 print('PASS native MuseScore written pitches: C, E and added E-flat; complete notation and SVG',flush=True)
def geometry(d,group):
 g=group.bounding_box();q=d.bounding_box();assert g['x']>=q['x']-1 and g['x']+g['width']<=q['x']+q['width']+1,(g,q)
 for button in group.locator('button').all():
  if button.is_visible():
   b=button.bounding_box();assert b['x']>=q['x']-1 and b['x']+b['width']<=q['x']+q['width']+1,(b,q)
def normal(page,vp):
 page.evaluate("x=>{window.qa=PulsoPianoEditor.open({xml:x,onSave:async()=>{}})}",xml)
 d=page.locator('.pse-piano-dialog[open]');d.wait_for();g=d.locator('.pse-piano-grid')
 group=d.locator('.pse-transpose');add=d.locator('.pse-add-interval');assert not group.is_visible() and not add.is_visible()
 n=g.locator('[data-measure="0"][data-pitch="60"]').first;n.scroll_into_view_if_needed();n.click();group.wait_for();add.wait_for()
 group.scroll_into_view_if_needed();geometry(d,group);group.click();panel=d.get_by_role('dialog',name='Transportar',exact=True);panel.wait_for();assert not panel.get_by_role('button',name='Aplicar intervalo',exact=True).count();assert not panel.get_by_role('button',name='Duplicar una octava arriba',exact=True).count();assert panel.get_by_role('button',name='Transportar selección').is_visible()
 panel.get_by_role('button',name='Cerrar',exact=True).click();add.scroll_into_view_if_needed();geometry(d,add);add.click();panel=d.get_by_role('dialog',name='Añadir intervalo',exact=True);panel.wait_for();size=panel.get_by_role('listbox',name='Intervalo');quality=panel.get_by_role('listbox',name='Calidad');size.focus();size.press('ArrowDown');quality.focus();quality.press('ArrowUp');assert panel.locator('.pse-interval-preview').inner_text()=='Tercera menor · 3 semitonos';panel.get_by_role('button',name='↑ Ascendente').click();panel.get_by_role('button',name='Añadir',exact=True).click()
 assert g.locator('[data-measure="0"][data-pitch="60"]').count()==1 and g.locator('[data-measure="0"][data-pitch="63"]').count()==1
 assert g.locator('[data-measure="0"][data-pitch="64"]').count()==1
 d.get_by_role('button',name='Deshacer',exact=True).click();assert g.locator('[data-measure="0"][data-pitch="63"]').count()==0
 n=g.locator('[data-measure="0"][data-pitch="60"]').first;n.click();add.scroll_into_view_if_needed();add.click();panel=d.get_by_role('dialog',name='Añadir intervalo',exact=True);panel.get_by_role('button',name='↓ Descendente').click();size=panel.get_by_role('listbox',name='Intervalo');size.focus()
 for _ in range(6):size.press('ArrowDown')
 quality=panel.get_by_role('listbox',name='Calidad');assert [x.inner_text() for x in quality.get_by_role('option').all()]==['disminuida','justa','aumentada'];assert panel.locator('.pse-interval-preview').inner_text()=='Octava justa · 12 semitonos';panel.get_by_role('button',name='Añadir',exact=True).click();assert g.locator('[data-measure="0"][data-pitch="48"]').count()==1 and g.locator('[data-measure="0"][data-pitch="60"]').count()==1
 d.get_by_role('button',name='Deshacer',exact=True).click();assert g.locator('[data-measure="0"][data-pitch="48"]').count()==0
 n=g.locator('[data-measure="0"][data-pitch="60"]').first;n.click();add.scroll_into_view_if_needed();add.click();panel=d.get_by_role('dialog',name='Añadir intervalo',exact=True);size=panel.get_by_role('listbox',name='Intervalo');quality=panel.get_by_role('listbox',name='Calidad');quality.focus();quality.press('Home');assert panel.get_by_role('button',name='Añadir',exact=True).is_disabled();assert 'unísono' in panel.locator('.pse-interval-warning').inner_text();size.focus();size.press('End');quality.focus();quality.press('ArrowDown');assert panel.locator('.pse-interval-preview').inner_text()=='Décima menor · 15 semitonos';panel.get_by_role('button',name='Añadir',exact=True).click();assert g.locator('[data-measure="0"][data-pitch="75"]').count()==1
 d.get_by_role('button',name='Deshacer',exact=True).click();assert g.locator('[data-measure="0"][data-pitch="75"]').count()==0
 n=g.locator('[data-measure="0"][data-pitch="60"]').first;n.click();add.scroll_into_view_if_needed();add.click();panel=d.get_by_role('dialog',name='Añadir intervalo',exact=True);size=panel.get_by_role('listbox',name='Intervalo');size.hover();page.mouse.wheel(0,7*36);page.wait_for_function("document.querySelector('.pse-interval-wheel[aria-label=Intervalo] [aria-selected=true]').textContent==='Novena'");assert panel.locator('.pse-interval-preview').inner_text()=='Novena mayor · 14 semitonos';panel.get_by_role('button',name='Añadir',exact=True).click();assert g.locator('[data-measure="0"][data-pitch="74"]').count()==1
 d.get_by_role('button',name='Deshacer',exact=True).click();assert g.locator('[data-measure="0"][data-pitch="74"]').count()==0
 n=g.locator('[data-measure="0"][data-pitch="60"]').first;n.click();add.scroll_into_view_if_needed();add.click();panel=d.get_by_role('dialog',name='Añadir intervalo',exact=True);panel.get_by_role('button',name='Por semitonos').click();amount=panel.get_by_role('spinbutton',name='Número de semitonos');assert amount.is_visible() and not panel.get_by_role('listbox',name='Intervalo').is_visible();amount.fill('0');assert panel.get_by_role('button',name='Añadir',exact=True).is_disabled();amount.fill('6');panel.get_by_role('button',name='↓ Descendente').click();panel.get_by_role('button',name='Añadir',exact=True).click();assert g.locator('[data-measure="0"][data-pitch="54"]').count()==1 and g.locator('[data-measure="0"][data-pitch="60"]').count()==1
 d.get_by_role('button',name='Deshacer',exact=True).click();assert g.locator('[data-measure="0"][data-pitch="54"]').count()==0
 n=g.locator('[data-measure="0"][data-pitch="60"]').first;n.click();group.scroll_into_view_if_needed();group.click();d.get_by_role('button',name='Subir una octava',exact=True).click()
 assert g.locator('[data-measure="0"][data-pitch="60"]').count()==0 and g.locator('[data-measure="0"][data-pitch="72"]').count()==1
 print('PASS separate Transportar and Añadir intervalo (both directions, undo, original notes)',vp,flush=True)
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
 for vp in ({'width':1440,'height':900},{'width':390,'height':844},{'width':844,'height':390},{'width':1024,'height':768}):
  for test in (normal,arcade):
   p=b.new_page(viewport=vp,service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
   start(p)
   if vp['width']>1000 and test==normal:core(p)
   test(p,vp);assert not errors,errors;p.close()
 b.close()
server.shutdown()
