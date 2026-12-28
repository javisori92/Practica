"""Normal score editor: written preview with actual tempo conversion and transport UI."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]/'dist'
js=(base/'piano-score-editor.js').read_text();css=(base/'score-editor.css').read_text()+(base/'editor-workspace.css').read_text()
def note(pitch,octave,duration,voice,staff,kind='quarter',ties=''):
 return f'<note><pitch><step>{pitch}</step><octave>{octave}</octave></pitch><duration>{duration}</duration>{ties}<voice>{voice}</voice><staff>{staff}</staff><type>{kind}</type></note>'
attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
body='<measure number="1">'+attrs+'<direction><sound tempo="240"/></direction>'+note('C',4,4,1,1)+note('E',4,4,1,1)+'<direction><sound tempo="120"/></direction>'+note('G',4,8,1,1,'half','<tie type="start"/>')+'<backup><duration>16</duration></backup>'+note('C',3,16,2,2,'whole')+'</measure>'
body+='<measure number="2">'+note('G',4,4,1,1,'quarter','<tie type="stop"/>')+note('A',4,4,1,1)+note('B',4,4,1,1)+note('D',4,4,1,1)+'<backup><duration>16</duration></backup>'+note('D',3,16,2,2,'whole')+'</measure>'
xml='<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name><midi-instrument id="I1"><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'+body+'</part></score-partwise>'
stub="""window.saved=null;window.calls=[];window.stopped=[];window.banks=[];window.contexts=[];
class MockAudio{constructor(){this.anchor=performance.now()/1000;this.destination={};this.state='running';contexts.push(this)}get currentTime(){return performance.now()/1000-this.anchor}resume(){return Promise.resolve()}close(){this.closed=true;return Promise.resolve()}createGain(){return {gain:{value:0},connect(){},disconnect(){}}}}
window.AudioContext=MockAudio;window.PulsoTimbres={setContextPianoBank:(ctx,bank)=>banks.push(bank),wait:async()=>true,activeBank:()=> 'msbasic',play:(ctx,midi,at,dur,kind,hold,mix,out,timbre)=>{calls.push({midi,at,dur,timbre});return {o:{stop:()=>stopped.push(midi),disconnect(){}},v:{disconnect(){}}}}};
"""
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'\n'+stub+'</script>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html)
  vals=p.evaluate('''xml=>{const s=PulsoPianoEditor.parse(xml),p=PulsoPianoEditor.draftPlayback(s);return {marks:[p.secAt(0),p.secAt(1),p.secAt(2),p.secAt(4),p.secAt(5),p.secAt(8)],back:p.beatAt(2),note:p.notes.find(n=>n.midi===67),count:p.notes.length}}''',xml)
  assert vals['marks']==[0,.25,.5,1.5,2,3.5],vals
  assert vals['back']==5 and vals['note']['beat']==2 and vals['note']['end']==5 and vals['count']==8,vals
  # Mono instrument preview uses the written pitch transposed to sounding pitch and MS Basic timbre.
  mono_xml='<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Clarinete</part-name><midi-instrument id="I1"><midi-program>72</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef><transpose><chromatic>-2</chromatic></transpose></attributes>'+note('C',4,16,1,1,'whole')+'</measure></part></score-partwise>'
  mono_check=p.evaluate("xml=>{const s=PulsoPianoEditor.parse(xml,{mono:true}),p=PulsoPianoEditor.draftPlayback(s);return [p.timbre,p.notes[0].midi]}",mono_xml)
  assert mono_check==['clarinet',58],mono_check
  p.evaluate('(xml)=>PulsoPianoEditor.open({xml,onSave:async(x)=>{saved=x}})',xml)
  g=p.locator('.pse-piano-grid');g.wait_for();nav=p.locator('.pse-navigation')
  dims=nav.evaluate("""e=>[...e.querySelectorAll('button,select')].map(a=>{let b=a.getBoundingClientRect();return [a.getAttribute('aria-label'),b.x,b.y,b.width,b.height,b.right,b.bottom]})""")
  assert len(dims)==6 and all(0<=a[1] and 0<=a[2] and a[3]>=44 and a[4]>=(33 if h<=500 else 44) and a[5]<=w+1 and a[6]<=h+1 for a in dims), (w,h,dims)
  play=nav.get_by_role('button',name='Reproducir borrador');play.click()
  pause=nav.get_by_role('button',name='Pausar reproducción');pause.wait_for()
  p.wait_for_function('calls.length>=2');assert p.evaluate('banks')==['msbasic']
  p.wait_for_timeout(320)
  p.evaluate("window.beforeCursor=Number(document.querySelector('[data-transport-cursor]').getAttribute('x1'))")
  assert p.evaluate('beforeCursor')>0
  notes=p.evaluate("calls")
  assert {x['midi'] for x in notes} >= {48,60,64},notes
  assert all(x['timbre']=='piano' for x in notes)
  c=next(x for x in notes if x['midi']==60);e=next(x for x in notes if x['midi']==64);lh=next(x for x in notes if x['midi']==48)
  assert abs(e['at']-c['at']-.25)<.02 and abs(lh['at']-c['at'])<.01 and abs(lh['dur']-1.5)<.02,notes
  pause.click();assert play.is_visible();p.wait_for_timeout(60)
  cursor=p.evaluate("Number(document.querySelector('[data-transport-cursor]').getAttribute('x1'))")
  p.wait_for_timeout(120);assert cursor==p.evaluate("Number(document.querySelector('[data-transport-cursor]').getAttribute('x1'))")
  assert p.evaluate('stopped.length')>0
  nav.get_by_role('button',name='Compás siguiente').click();assert nav.get_by_role('combobox',name='Compás').input_value()=='1'
  play.click();p.wait_for_timeout(180);assert nav.get_by_role('button',name='Pausar reproducción').is_visible()
  nav.get_by_role('button',name='Detener reproducción').click();assert play.is_visible() and nav.get_by_role('combobox',name='Compás').input_value()=='0'
  nav.get_by_role('button',name='Compás siguiente').click();nav.get_by_role('button',name='Ir al principio').click();assert nav.get_by_role('combobox',name='Compás').input_value()=='0'
  play.click();p.wait_for_timeout(150);p.locator('.pse-piano-dialog .pse-close').click();p.wait_for_function('contexts[0].closed===true')
  assert not errors,errors;p.close()
  print('PASS score transport: MS Basic, exact timing, pause/stop/seek, cleanup',w,h,flush=True)
 b.close()
