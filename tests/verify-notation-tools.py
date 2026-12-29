"""Standard MusicXML notation edits, exact native score interactions, synthetic isolated notes."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
attrs='<attributes><divisions>16</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
def note(p,o,d,v,s,typ='quarter'):
 return f'<note><pitch><step>{p}</step><octave>{o}</octave></pitch><duration>{d}</duration><voice>{v}</voice><type>{typ}</type><staff>{s}</staff></note>'
def fwd(t):return f'<forward><duration>{t}</duration></forward>'
def info(i):return f'<score-part id="P{i}"><part-name>Piano {i}</part-name><score-instrument id="I{i}"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I{i}"><midi-channel>{i}</midi-channel><midi-program>1</midi-program></midi-instrument></score-part>'
def part(i):return f'<part id="P{i}">'+''.join(f'<measure number="{j+1}">'+(attrs if j==0 else '')+note('C' if j%2==0 else 'D',4,16,1,1)+note('E',4,16,1,1)+fwd(32)+'<backup><duration>64</duration></backup>'+note('G',3,64,5,2,'whole')+'</measure>' for j in range(4))+'</part>'
def score(parts):return '<score-partwise version="4.0"><work><work-title>Test notation</work-title></work><part-list>'+''.join(info(i) for i in parts)+'</part-list>'+''.join(part(i) for i in parts)+'</score-partwise>'
xml=score([1]);multi=score([1,2])
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(90000)
 p.locator('input[name=name]').fill('QA Notation');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
 if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
 p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor')
 results=p.evaluate(r'''async ({xml,multi})=>{
 const a=PulsoPianoEditor,s=a.parse(xml),n=s.measures.flatMap(m=>m.notes.filter(x=>!x.rest).map(x=>[m.index,x.staff,x.voice,x.at,x.duration,x.midi]));
 const e1=s.measure(0).notes[0],e2=s.measure(0).notes[1],e3=s.measure(1).notes[0];
 a.applyArticulation(s,[e1,e2],'staccato');a.applyArticulation(s,[e1,e2],'accent');a.applyArticulation(s,[e3],'tenuto');a.applySlur(s,[e2,e3]);a.applyDynamic(s,e1,'p');a.applyHairpin(s,1,2,1,'crescendo');
 const out=a.serialize(s),read=a.parse(out),next=read.measures.flatMap(m=>m.notes.filter(x=>!x.rest).map(x=>[m.index,x.staff,x.voice,x.at,x.duration,x.midi]));
 let blocked=false;try{a.applyHairpin(s,2,3,1,'diminuendo')}catch{blocked=true;}
 const imported=await PulsoImport.read(new File([out],'test.musicxml')),expr=imported.tracks.flatMap(t=>t.notes||[]).filter(n=>n.expr);
 let structural=a.editWrittenBoundary(multi,{kind:'double-bar',boundary:1});structural=a.editWrittenBoundary(structural,{kind:'system-break',boundary:2});structural=PracticaNavigationEdit.edit(structural,{kind:'repeat',start:2,end:3,times:2});
 const d=new DOMParser().parseFromString(structural,'application/xml');
 return {same:JSON.stringify(n)===JSON.stringify(next),blocked,slurs:(out.match(/<slur /g)||[]).length,accents:(out.match(/<accent\/>/g)||[]).length,staccato:(out.match(/<staccato\/>/g)||[]).length,wedges:(out.match(/<wedge /g)||[]).length,tenuto:(out.match(/<tenuto\/>/g)||[]).length,expr:expr.map(n=>n.expr),bars:d.querySelectorAll('bar-style').length,systems:d.querySelectorAll('print[new-system="yes"]').length,repeats:d.querySelectorAll('repeat').length};
 }''',{'xml':xml,'multi':multi})
 assert results['same'] and results['blocked'] and results['slurs']==2 and results['accents']==2 and results['staccato']==2 and results['wedges']==2 and results['tenuto']==1,results
 assert results['bars']==6 and results['systems']==2 and results['repeats']==4,results
 assert any(e.get('staccato') for e in results['expr']) and any(e.get('accent') for e in results['expr']) and any(e.get('wedge') for e in results['expr']) and any(e.get('tenuto') for e in results['expr']),results
 print('PASS standard marks, exact note events, protected original hairpin, playback import, double bar, synchronized system break and repeats',flush=True)
 faithful=p.evaluate('''async x=>{const layout=await PulsoEngrave.draftLayout(x,true),plain=PulsoEngrave.draftContinuous(layout).svg,interactive=PulsoEngrave.draftContinuous(layout,()=>{}).svg;return plain.getAttribute('viewBox')===interactive.getAttribute('viewBox')&&JSON.stringify([...plain.querySelectorAll('path')].map(e=>e.getAttribute('d')))===JSON.stringify([...interactive.querySelectorAll('path')].map(e=>e.getAttribute('d')))}''',xml)
 assert faithful
 print('PASS untouched native engraving geometry before/after interactive overlays',flush=True)
 p.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.qaSaved=v}})',xml)
 d=p.locator('.pse-piano-dialog[open]');d.wait_for()
 d.locator('.pse-workspace-views').get_by_role('button',name='Partitura').click()
 host=d.locator('.pse-native-staff');d.locator('.pse-native-staff:not([aria-busy]) .editor-native-hit').first.wait_for()
 marks=host.locator('.editor-native-hit');print('Native note hits',marks.count(),flush=True)
 assert marks.count()>=8
 p.set_default_timeout(10000)
 tools=d.locator('.pse-notation-tools');tools.get_by_role('button',name='Varias notas').click()
 first=marks.nth(0);first.click();marks.nth(2).click()
 assert host.locator('.editor-native-hit[aria-pressed="true"]').count()==2
 p.screenshot(path='/tmp/p178-desktop-notation.png');tools.get_by_role('button',name='Acento',exact=True).click()
 d.locator('.pse-native-staff:not([aria-busy]) .editor-native-hit').first.wait_for()
 tools.get_by_role('button',name='Staccato',exact=True).click()
 d.locator('.pse-native-staff:not([aria-busy]) .editor-native-hit').first.wait_for()
 tools.get_by_role('button',name='Tenuto',exact=True).click();d.locator('.pse-native-staff:not([aria-busy]) .editor-native-hit').first.wait_for()
 tools.get_by_role('button',name='Ligadura de expresión').click()
 d.locator('.pse-native-staff:not([aria-busy]) .editor-native-hit').first.wait_for()
 # Clear previous selection, select one note and apply dynamic.
 tools.get_by_role('button',name='Varias notas').click();marks.nth(0).click()
 tools.get_by_role('combobox',name='Matiz de intensidad').select_option('mf')
 d.locator('.pse-native-staff:not([aria-busy]) .editor-native-hit').first.wait_for()
 tools.get_by_role('button',name='Compases',exact=True).click()
 host.locator('[data-editor-measure="1"]').click();host.locator('[data-editor-measure="2"]').click()
 tools.get_by_role('button',name='Crescendo',exact=True).click();d.locator('.pse-native-staff:not([aria-busy]) .editor-native-hit').first.wait_for()
 # Selecting exact engraved barline and Enter creates a system break.
 line=host.locator('[data-editor-barline="2"]');line.scroll_into_view_if_needed();line.focus();p.keyboard.press('Enter')
 d.locator('.pse-native-staff:not([aria-busy]) .editor-native-hit').first.wait_for()
 p.wait_for_timeout(300)
 line=host.locator('[data-editor-barline="1"]');line.focus();p.keyboard.press('Space')
 tools.get_by_role('button',name='Doble barra').click();d.locator('.pse-native-staff:not([aria-busy]) .editor-native-hit').first.wait_for()
 p.wait_for_timeout(250)
 d.locator('.pse-primary[aria-label^="Guardar"]').click();p.wait_for_function("window.qaSaved?.xml")
 saved=p.evaluate('()=>window.qaSaved.xml')
 for mark in ['<accent','<staccato','<tenuto','<slur','<mf','<wedge','new-system="yes"','light-light']:
  assert mark in saved,(mark,saved[:2000])
 assert not errors,errors
 print('PASS native view multi-selection, articulations, slur, dynamic, range hairpin, barline selection, Enter system break and saved output',flush=True)
 # True ensemble workspace: one repeat pair and break in every original part.
 p.goto(f'http://127.0.0.1:{server.server_port}/');p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor')
 p.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.qaSaved=v}})',multi)
 d=p.locator('.pse-piano-dialog[open]');d.wait_for()
 d.locator('.pse-workspace-views').get_by_role('button',name='Partitura').click()
 host=d.locator('.pse-native-staff');d.locator('.pse-native-staff:not([aria-busy]) .editor-native-hit').first.wait_for(timeout=90000);tools=d.locator('.pse-notation-tools')
 # Start at boundary 1, complete at boundary 3. No incomplete repeats written.
 host.locator('[data-editor-barline="1"]').focus();p.keyboard.press('Space');tools.get_by_role('button',name='Inicio repetición').click()
 host.locator('[data-editor-barline="3"]').focus();p.keyboard.press('Space');tools.get_by_role('button',name='Fin repetición').click()
 p.wait_for_function("!document.querySelector('.pse-piano-dialog').hasAttribute('data-saving')")
 d.locator('.pse-native-staff:not([aria-busy]) .editor-native-hit').first.wait_for(timeout=90000)
 host.locator('[data-editor-barline="2"]').focus();p.keyboard.press('Enter')
 p.wait_for_function("!document.querySelector('.pse-piano-dialog').hasAttribute('data-saving')")
 d.locator('.pse-native-staff:not([aria-busy]) .editor-native-hit').first.wait_for(timeout=90000)
 tools.get_by_role('button',name='Deshacer notación').click()
 p.wait_for_function("!document.querySelector('.pse-piano-dialog').hasAttribute('data-saving')")
 d.locator('.pse-native-staff:not([aria-busy]) .editor-native-hit').first.wait_for(timeout=90000)
 tools.get_by_role('button',name='Rehacer notación').click()
 p.wait_for_function("!document.querySelector('.pse-piano-dialog').hasAttribute('data-saving')")
 d.locator('.pse-native-staff:not([aria-busy]) .editor-native-hit').first.wait_for(timeout=90000)
 d.locator('.pse-primary[aria-label^="Guardar"]').click();p.wait_for_function("window.qaSaved?.xml")
 counts=p.evaluate("()=>{const doc=new DOMParser().parseFromString(qaSaved.xml,'application/xml');return [...doc.querySelectorAll('part')].map(p=>[p.querySelectorAll('repeat[direction=forward]').length,p.querySelectorAll('repeat[direction=backward]').length,p.querySelectorAll('print[new-system=yes]').length])}")
 assert counts==[[1,1,1],[1,1,1]],counts
 assert not errors,errors
 print('PASS actual synchronized ensemble repeat pair, system break, one undo/redo and saved two-part document',flush=True)
 # Mobile toolbar must stay compact, and direct Bars button remains available.
 mobile=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block');mobile.set_default_timeout(90000)
 mobile.goto(f'http://127.0.0.1:{server.server_port}/');mobile.locator('input[name=name]').fill('Mobile');mobile.locator('select[name=instrument]').select_option('piano');mobile.get_by_role('button',name='Crear usuario').click()
 if mobile.locator('#pianoSoundWelcomeKeep').is_visible():mobile.locator('#pianoSoundWelcomeKeep').click()
 mobile.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor')
 mobile.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async()=>{}})',xml)
 d=mobile.locator('.pse-piano-dialog[open]');d.wait_for()
 if d.locator('.pse-workspace-views').is_visible():d.locator('.pse-workspace-views').get_by_role('button',name='Partitura').click()
 else:d.locator('.pse-roll-advanced > summary').click();d.locator('.pse-preview-compact').click()
 host=d.locator('.pse-native-staff');d.locator('.pse-native-staff:not([aria-busy]) .editor-native-hit').first.wait_for()
 tools=d.locator('.pse-notation-tools');tools.get_by_role('button',name='Varias notas').click();host.locator('.editor-native-hit').nth(0).tap();host.locator('.editor-native-hit').nth(2).tap()
 assert host.locator('.editor-native-hit[aria-pressed=true]').count()==2
 assert tools.is_visible() and host.is_visible()
 bounds=tools.bounding_box();assert bounds['width']<=390 and bounds['height']<=150,bounds
 mobile.screenshot(path='/tmp/p178-mobile-notation.png')
 # Single-note context shows Matiz fully, with no octave controls.
 tools.get_by_role('button',name='Varias notas').click();host.locator('.editor-native-hit').nth(0).tap()
 dynamic=tools.get_by_role('combobox',name='Matiz de intensidad');assert dynamic.is_visible()
 db=dynamic.bounding_box();assert db['x']>=0 and db['x']+db['width']<=390 and db['y']+db['height']<=tools.bounding_box()['y']+tools.bounding_box()['height'],db
 assert not d.locator('.pse-lower-head').is_visible()
 mobile.screenshot(path='/tmp/p178-mobile-notation-single.png')
 if tools.get_by_role('button',name='Volver a barras del piano').is_visible():tools.get_by_role('button',name='Volver a barras del piano').click()
 else:d.locator('.pse-workspace-views').get_by_role('button',name='Barras',exact=True).click()
 assert d.locator('.pse-piano-grid').is_visible()
 print('PASS mobile notation controls and direct bars return',flush=True)
 b.close()
server.shutdown()
