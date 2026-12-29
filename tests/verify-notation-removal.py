"""Actual native staff editor: contextual notation removal and volta UI, exact MusicXML."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys,xml.etree.ElementTree as ET
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
attrs='<attributes><divisions>16</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
def note(s,o,d=16,staff=1,typ='quarter',nt='',tie=''):
 return f'<note><pitch><step>{s}</step><octave>{o}</octave></pitch><duration>{d}</duration>{tie}<voice>{1 if staff==1 else 5}</voice><type>{typ}</type><staff>{staff}</staff>'+('<notations>'+nt+'</notations>' if nt else '')+'</note>'
def info(i):return f'<score-part id="P{i}"><part-name>Piano {i}</part-name><score-instrument id="I{i}"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I{i}"><midi-channel>{i}</midi-channel><midi-program>1</midi-program></midi-instrument></score-part>'
def directional(kind,staff=1,num=1):
 return f'<direction placement="below"><direction-type><wedge type="{kind}" number="{num}"/></direction-type><staff>{staff}</staff></direction>'
def part(i,marked=False):
 out=[]
 for j in range(6):
  # Imported independent slur, tie, wedge, dynamic and accent/tenuto.
  marks=marked and i==1
  before=('<direction placement="below"><direction-type><dynamics><mf/></dynamics></direction-type><direction-type><words>dolce</words></direction-type><staff>1</staff><sound dynamics="72" tempo="120"/></direction>'+directional('crescendo')) if marks and j==0 else ''
  lead=note('C',4,nt='<slur type="start" number="1"/><articulations><accent/><tenuto/></articulations>' if marks and j==0 else ('<slur type="stop" number="1"/>' if marks and j==1 else ''))
  e2=note('E',4,nt='<slur type="start" number="2"/>' if marks and j==1 else '')
  e3=note('F',4,nt='<slur type="stop" number="2"/>' if marks and j==1 else '')
  if marks and j==2:
   e2=note('E',4,nt='<tied type="start"/>',tie='<tie type="start"/>')
   e3=note('E',4,nt='<tied type="stop"/>',tie='<tie type="stop"/>')
  end=directional('stop') if marks and j==0 else ''
  lower=note('G',3,64,2,'whole',nt='<dynamics><p/></dynamics>' if marks and j==0 else '')
  out.append(f'<measure number="{j+1}">'+(attrs if j==0 else '')+before+lead+e2+e3+note('A',4)+end+'<backup><duration>64</duration></backup>'+lower+'</measure>')
 return f'<part id="P{i}">'+''.join(out)+'</part>'
def score(parts,marked=False):
 return '<score-partwise version="4.0"><work><work-title>Test remove</work-title></work><part-list>'+''.join(info(i) for i in parts)+'</part-list>'+''.join(part(i,marked) for i in parts)+'</score-partwise>'
xml=score([1],True);multi=score([1,2],True)
def ready(host,pg):
 pg.wait_for_function("!document.querySelector('.pse-piano-dialog').hasAttribute('data-saving')")
 host.locator('.editor-native-hit').first.wait_for(timeout=90000);pg.wait_for_function("!document.querySelector('.pse-native-staff').hasAttribute('aria-busy')",timeout=90000);pg.wait_for_timeout(100)
def select_note(host,label):
 q=host.get_by_role('button',name=label,exact=True).first
 q.focus();q.press('Space')
def select_remove(tools,label,kind='nota'):
 sel=tools.get_by_role('combobox',name=f'Quitar marca de {kind}',exact=True)
 sel.wait_for(timeout=10000)
 choices=sel.locator('option').all_text_contents()
 target=next((x for x in choices if x.startswith(label)),None)
 assert target is not None,choices
 sel.select_option(label=target)
def saved(pg,d):
 pg.evaluate('window.qaSaved=null')
 d.locator('.pse-primary[aria-label^="Guardar"]').click()
 pg.wait_for_function("window.qaSaved?.xml")
 return ET.fromstring(pg.evaluate('window.qaSaved.xml'))
def mrange(pg,host,tools,a,b):
 if tools.get_by_role('button',name='Compases',exact=True).get_attribute('aria-pressed')!='true':tools.get_by_role('button',name='Compases',exact=True).click()
 host.locator(f'[data-editor-measure="{a}"]').click()
 if b!=a:host.locator(f'[data-editor-measure="{b}"]').click()
def bar(pg,host,i):
 q=host.locator(f'[data-editor-barline="{i}"]');q.focus();q.press('Space')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(90000)
 p.locator('input[name=name]').fill('QA Remove');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
 if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
 p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor')
 # Test exact independent marks and note events from imported XML, then global structural edits.
 pure=p.evaluate('''({xml,multi})=>{
 const a=PulsoPianoEditor,s=a.parse(xml),n=s.measures.flatMap(m=>m.notes.map(x=>[x.staff,x.voice,x.at,x.duration,x.midi]));
 const scope={events:[s.measure(0).notes[0]]},all=a.notationRemovalMarks(s,scope).map(m=>m.label);
 for(const prefix of ['Matiz mf','Ligadura de expresión','Acento','Crescendo']){
  const mark=a.notationRemovalMarks(s,scope).find(m=>m.label.startsWith(prefix));if(!mark)throw Error(prefix+' missing');a.removeNotationMark(s,mark.id,scope);
 }
 const t={events:[s.measure(2).notes[1]]},tie=a.notationRemovalMarks(s,t).find(m=>m.kind==='tie');if(!tie)throw Error('Tie removal not found');a.removeNotationMark(s,tie.id,t);
 const out=a.serialize(s),read=a.parse(out),next=read.measures.flatMap(m=>m.notes.map(x=>[x.staff,x.voice,x.at,x.duration,x.midi]));
 let structure=a.editWrittenBoundary(multi,{kind:'double-bar',boundary:2});structure=a.editWrittenBoundary(structure,{kind:'remove-double-bar',boundary:2});
 structure=PracticaNavigationEdit.edit(structure,{kind:'repeat',start:0,end:2,times:2});
 structure=PracticaNavigationEdit.edit(structure,{kind:'volta',start:2,end:2,number:'1'});
 structure=PracticaNavigationEdit.edit(structure,{kind:'volta',start:3,end:3,number:'2'});
 const nav=PracticaNavigationEdit.list(structure),second=nav.marks.find(m=>m.kind==='volta'&&m.number==='2');
 structure=PracticaNavigationEdit.edit(structure,{removeId:second.id});
 const after=PracticaNavigationEdit.list(structure);
 const rep=after.marks.find(m=>m.kind==='repeat');structure=PracticaNavigationEdit.edit(structure,{removeId:rep.id});
 const doc=new DOMParser().parseFromString(out,'application/xml'),gd=new DOMParser().parseFromString(structure,'application/xml');
 return {same:JSON.stringify(n)===JSON.stringify(next),choices:all,left:[...doc.querySelectorAll('slur')].map(e=>e.getAttribute('number')),dynamics:[...doc.querySelectorAll('dynamics > *')].map(e=>e.localName),words:doc.querySelector('words')?.textContent,tempo:doc.querySelector('sound')?.getAttribute('tempo'),soundDynamics:doc.querySelector('sound')?.hasAttribute('dynamics'),wedge:doc.querySelectorAll('wedge').length,tie:doc.querySelectorAll('tie,tied').length,accent:doc.querySelectorAll('accent').length,tenuto:doc.querySelectorAll('tenuto').length,repeat:gd.querySelectorAll('repeat,ending,bar-style').length,afterSecond:after.marks.map(m=>m.kind+':'+m.number)};
 }''',{'xml':xml,'multi':multi})
 assert pure['same'] and pure['left']==['2','2'] and pure['dynamics']==['p'] and pure['words']=='dolce' and pure['tempo']=='120' and not pure['soundDynamics'] and pure['wedge']==pure['tie']==pure['accent']==pure['repeat']==0 and pure['tenuto']==1,pure
 assert 'volta:1' in pure['afterSecond'] and 'volta:2' not in pure['afterSecond'],pure
 print('PASS exact imported marks, unrelated notes/tempo/words preserved; synchronized cascaded repeat/volta removal',flush=True)
 # Open ordinary editor, exercise contextual removal of a written imported mark.
 p.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.qaSaved=v}})',xml)
 d=p.locator('.pse-piano-dialog[open]');d.wait_for();d.locator('.pse-workspace-views').get_by_role('button',name='Partitura').click()
 host=d.locator('.pse-native-staff');tools=d.locator('.pse-notation-tools');ready(host,p)
 select_note(host,'Seleccionar Do · compás 1')
 select_remove(tools,'Matiz mf');ready(host,p)
 select_remove(tools,'Ligadura de expresión');ready(host,p)
 select_remove(tools,'Crescendo');ready(host,p)
 select_remove(tools,'Acento');ready(host,p)
 tools.get_by_role('button',name='Deshacer notación').click();ready(host,p)
 tools.get_by_role('button',name='Rehacer notación').click();ready(host,p)
 result=saved(p,d)
 assert len(result.findall('.//mf'))==0 and len(result.findall('.//p'))==1
 assert len(result.findall('.//wedge'))==0 and len(result.findall('.//accent'))==0 and len(result.findall('.//tenuto'))==1
 assert {x.get('number') for x in result.findall('.//slur')}=={'2'}
 print('PASS real native note context, removal, one-action undo/redo and saved XML',flush=True)
 # True multipista workspace, both first and second endings, then remove.
 p.goto(f'http://127.0.0.1:{server.server_port}/');p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor')
 p.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.qaSaved=v}})',multi)
 d=p.locator('.pse-piano-dialog[open]');d.wait_for();d.locator('.pse-workspace-views').get_by_role('button',name='Partitura').click()
 host=d.locator('.pse-native-staff');tools=d.locator('.pse-notation-tools');ready(host,p)
 mrange(p,host,tools,0,2);tools.get_by_role('button',name='Repetir compases').click();ready(host,p)
 mrange(p,host,tools,2,2);tools.get_by_role('button',name='Casilla 1ª').click();ready(host,p)
 mrange(p,host,tools,3,3);tools.get_by_role('button',name='Casilla 2ª').click();ready(host,p)
 result=saved(p,d)
 for part in result.findall('part'):
  assert len(part.findall('.//repeat'))==2,ET.tostring(part)
  assert sorted(x.get('number') for x in part.findall('.//ending'))==['1','1','2','2'],ET.tostring(part)
 print('PASS direct Partitura repeat and first/second volta creation across both parts',flush=True)
 bar(p,host,4);select_remove(tools,'Casilla 2','barra');ready(host,p)
 result=saved(p,d)
 for part in result.findall('part'):assert sorted(x.get('number') for x in part.findall('.//ending'))==['1','1']
 bar(p,host,3);select_remove(tools,'Repetición','barra');ready(host,p)
 result=saved(p,d)
 assert not result.findall('.//repeat') and not result.findall('.//ending')
 bar(p,host,5);tools.get_by_role('button',name='Doble barra').click();ready(host,p)
 bar(p,host,5);select_remove(tools,'Barra doble','barra');ready(host,p)
 result=saved(p,d);assert not [e for e in result.findall('.//bar-style') if e.text=='light-light']
 print('PASS direct structural removal: second ending, associated first ending with repeat, and double bar across both parts',flush=True)
 assert not errors,errors;p.close()
 # Mobile actual contextual display without exceeding toolbar width.
 m=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block');m.set_default_timeout(90000)
 m.goto(f'http://127.0.0.1:{server.server_port}/');m.locator('input[name=name]').fill('QA Mobile');m.locator('select[name=instrument]').select_option('piano');m.get_by_role('button',name='Crear usuario').click()
 if m.locator('#pianoSoundWelcomeKeep').is_visible():m.locator('#pianoSoundWelcomeKeep').click()
 m.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor')
 m.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async()=>{}})',xml)
 d=m.locator('.pse-piano-dialog[open]');d.wait_for();d.locator('.pse-workspace-views').get_by_role('button',name='Partitura').click()
 host=d.locator('.pse-native-staff');tools=d.locator('.pse-notation-tools');ready(host,m)
 host.get_by_role('button',name='Seleccionar Do · compás 1',exact=True).first.tap()
 sel=tools.get_by_role('combobox',name='Quitar marca de nota')
 assert sel.is_visible() and sel.bounding_box()['width']<=165 and tools.bounding_box()['height']<=150
 m.screenshot(path='/tmp/p185-notation-removal-mobile.png')
 select_remove(tools,'Matiz mf');ready(host,m)
 print('PASS mobile visible contextual removal, compact toolbar and real tap selection',flush=True)
 b.close()
server.shutdown()
