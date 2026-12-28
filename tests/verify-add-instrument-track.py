"""New instrumental tracks preserve the unsaved score and exact written timing."""
from pathlib import Path
import re,sys
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]/'dist'
doc=(base/'index.html').read_text()
scripts=[x for x in re.findall(r'<script(?:\s[^>]*)?>(.*?)</script>',doc,re.S) if 'globalThis.PulsoImport=Object.freeze' in x or 'Reproducción expresiva: conservar el reloj escrito' in x]
assert len(scripts)==2
css=''.join((base/x).read_text() for x in ['score-editor.css','editor-workspace.css'])
js='\n'.join(scripts+[(base/f).read_text() for f in ['voice-track.js','piano-score-editor.js','editor-workspace.js']])
ATTR='<attributes><divisions>8</divisions><key><fifths>1</fifths><mode>major</mode></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
MET='<direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>88</per-minute></metronome></direction-type><sound tempo="88"/></direction>'
def note(n='G',oct=4,dur=8):
    return f'<note><pitch><step>{n}</step><octave>{oct}</octave></pitch><duration>{dur}</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'
def rest(dur,staff=1):
    return f'<note><rest measure="yes"/><duration>{dur}</duration><voice>{staff}</voice><type>whole</type><staff>{staff}</staff></note>'
def fw(d):return f'<forward><duration>{d}</duration></forward>'
def score(populated=False):
    first=note() if populated else fw(8)
    return '<score-partwise version="4.0"><work><work-title>Test propio de instrumentos</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></score-part-list>'.replace('</score-part-list>','</part-list>')+'<part id="P1"><measure number="0" implicit="yes">'+ATTR+MET+first+'</measure><measure number="1">'+rest(32)+'<backup><duration>32</duration></backup>'+rest(32,2)+'</measure><measure number="2"><attributes><time><beats>3</beats><beat-type>4</beat-type></time></attributes><sound tempo="76"><offset>8</offset></sound>'+rest(24)+'<backup><duration>24</duration></backup>'+rest(24,2)+'</measure></part></score-partwise>'
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'</script>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':820,'height':1180},is_mobile=True,has_touch=True);err=[];p.on('pageerror',lambda e:err.append(str(e)));p.set_content(html)
 # All-empty draft must open without injecting dummy notes. Test real MusicXML import parser.
 out=p.evaluate('''async x=>{const a=PracticaEditorWorkspace,orig=a.project(x,'P1'),parsed=await a.readDraft(x),t=a.addTrack(x,'trumpet',parsed),again=await a.readDraft(t.xml),s=PulsoPianoEditor.parse(a.project(t.xml,t.id),{mono:true}),d=s.doc;
 const timing=s.measures.map(m=>[m.number,m.numer,m.denom,m.partial,m.total/m.div]),fifths=d.querySelector('key fifths').textContent,program=d.querySelector('midi-program').textContent,trans=PulsoPianoEditor.monoTranspose(s),piano=a.addTrack(t.xml,'piano',again),p=PulsoPianoEditor.parse(a.project(piano.xml,piano.id));
 return {empty:parsed.emptyDraft&&again.emptyDraft,tracks:again.tracks.length,timing,originalUnchanged:orig===a.project(t.xml,'P1'),fifths:+fifths,program:+program,transpose:trans,piano:p.measures.map(m=>m.notes.map(n=>n.staff)),tempi:again.tempi,childTempi:s.measures.map(m=>m.tempoMarks.map(z=>[z.at/m.div,z.bpm])),list:a.TRACK_INSTRUMENTS.map(k=>k.id)};}''',score())
 print('Model',out,flush=True)
 assert out['empty'] and out['tracks']==0 and out['originalUnchanged'] and out['transpose']==-2 and out['program']==57 and out['fifths']==3
 assert out['timing']==[['0',4,4,True,1],['1',4,4,False,4],['2',3,4,False,3]]
 assert out['piano']==[[],[1,2],[1,2]]
 assert out['tempi']==[{'beat':0,'value':88},{'beat':6,'value':76}] and out['childTempi']==[[[0,88]],[],[[1,76]]]
 # Real parser for a score which already has music.
 out2=p.evaluate('''async x=>{const a=PracticaEditorWorkspace,r=await a.readDraft(x),n=a.addTrack(x,'alto-sax',r),p=await a.readDraft(n.xml);
 return {track:r.tracks[0].notes.map(n=>[n.midi,n.beat,n.duration]),next:p.tracks[0].notes.map(n=>[n.midi,n.beat,n.duration]),ends:[r.notation.end,p.notation.end],tempi:p.tempi,trans:PulsoPianoEditor.monoTranspose(PulsoPianoEditor.parse(a.project(n.xml,n.id),{mono:true}))}}''',score(True))
 print('Existing notes',out2,flush=True);assert out2['track']==out2['next']==[[67,0,1]] and out2['ends']==[8,8] and out2['trans']==-9
 allparts=p.evaluate("""async x=>{const a=PracticaEditorWorkspace,api=PulsoPianoEditor,parsed=await a.readDraft(x),out=[];
 for(const cfg of a.TRACK_INSTRUMENTS){
  const n=a.addTrack(x,cfg.id,parsed),m=api.parse(a.project(n.xml,n.id),{mono:cfg.id!=='piano'});
  api.addNote(m.measures[1],{midi:60,staff:1,voice:'1',onset:0,duration:m.measures[1].div});
  const result=a.merge(n.xml,n.id,api.serialize(m)),p=await a.readDraft(result),track=p.tracks.find(t=>t.xmlPart===n.id&&!t.compositeTrack);
  out.push({id:cfg.id,sound:track.soundInstrument,program:track.notes[0].playback.program+1,transpose:track.transpose||0,expected:cfg.chromatic+12*cfg.octave});}
 return out}""",score())
 assert all(x['sound']==x['id'] and x['transpose']==x['expected'] for x in allparts),allparts
 print('PASS all instrument IDs map to actual importer timbres/programs and transposition',allparts,flush=True)
 p.close()
 for w,h in [(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},is_mobile=w<1300,has_touch=w<1300);err=[];p.on('pageerror',lambda e:err.append(str(e)));p.set_content(html)
  p.evaluate('(x)=>PulsoPianoEditor.open({xml:x,onSave:async(v)=>{window.saved=v.xml}})',score())
  p.locator('.pse-roll-advanced>summary').click();p.locator('button[aria-label="Añadir pista"]').click()
  dlg=p.locator('.ew-instrument-picker');dlg.wait_for();dlg.get_by_role('combobox').select_option('trumpet')
  box=dlg.bounding_box();assert box['x']>=-1 and box['x']+box['width']<=w+1 and box['y']>=-1 and box['y']+box['height']<=h+1,(w,h,box)
  dlg.get_by_role('button',name='Añadir pista').click();p.locator('.ew-dialog[open]').wait_for()
  assert p.locator('.pse-piano-dialog').count()==0
  assert p.get_by_role('button',name='Trompeta en Si♭',exact=True).get_attribute('aria-pressed')=='true'
  # Add another track and undo only that track, leaving first draft intact.
  p.get_by_role('button',name='Añadir pista').click()
  dlg=p.locator('.ew-instrument-picker');dlg.get_by_role('combobox').select_option('piano');dlg.get_by_role('button',name='Añadir pista').click()
  p.wait_for_function("document.querySelectorAll('.ew-board .ew-track-name.ew-button').length === 3")
  p.locator('.ew-dock').get_by_role('button',name='Deshacer').click()
  p.wait_for_function("document.querySelectorAll('.ew-board .ew-track-name.ew-button').length === 2")
  p.get_by_role('button',name='Trompeta en Si♭',exact=True).click()
  p.get_by_role('button',name='Editar pista').click();p.locator('.pse-piano-dialog[open]').wait_for()
  assert p.locator('.pse-piano-dialog[aria-label="Editor melódico"]').count()==1
  # Write an original note in the new part via the actual pencil/grid UI,
  # apply the child draft, then save the complete document.
  g=p.locator('.pse-piano-grid')
  p.locator('.pse-roll-add-toggle').click()
  pos=g.evaluate("""g=>{const v=g.querySelector('.pse-roll-timeline'),row=+v.getAttribute('height')/89,px=+v.getAttribute('width')/8;g.scrollLeft=0;g.scrollTop=(108-60+.5)*row+64-105;const r=v.getBoundingClientRect();return {x:r.x+Math.max(3,px*.13),y:r.y+(108-60+.5)*row}}""")
  p.mouse.click(pos['x'],pos['y']);p.wait_for_function("document.querySelector('.pse-piano-grid [data-pitch=\"60\"]')")
  p.locator('.pse-piano-dialog .pse-header .pse-primary').click()
  p.locator('.ew-dialog[open]').wait_for()
  p.locator('.ew-head .ew-primary').click();p.wait_for_function('window.saved')
  saved=p.evaluate("""()=>{const a=PracticaEditorWorkspace,parts=a.partsOf(saved),m=PulsoPianoEditor.parse(a.project(saved,parts[1].id),{mono:true});return {parts:parts.map(x=>[x.name,x.notes]),midi:m.measures[0].notes.find(n=>!n.rest)?.midi,transpose:PulsoPianoEditor.monoTranspose(m)}}""")
  assert saved=={'parts':[['Piano',0],['Trompeta en Si♭',1]],'midi':60,'transpose':-2},saved
  assert not err,err
  print('PASS UI',w,h,flush=True);p.close()
 b.close()
