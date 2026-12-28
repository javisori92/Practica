"""Custom Arcade links and octave changes survive editor save/reopen.
Synthetic exercise, no protected music or audio. Test normal and Arcade entry points."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]/'dist'
s=(base/'index.html').read_text();i=s.index('globalThis.PulsoImport=')
parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
i=s.index('function validMeter(v)');clock=s[s.rfind('(function(root)',0,i):s.index('</script>',s.index('root.PulsoTimeline=',i))]
js='\n'.join((base/f).read_text() for f in ('piano-score-editor.js','piano-arcade.js','ensemble-mix.js','voice-track.js','arcade-sequencer.js','editor-workspace.js','score-files.js'))
a=s.index('function baseAccompanimentTracks(');back=s[a:s.index('// Temporary role is tied',a)]
a=s.index('function arcadeSources(p)');chart=s[a:s.index('// The catalogue shows only marks',a)]
js+='\nconst sourcePitchTranspose=(p,t)=>t.transpose||0;\n'+back+chart
css='\n'.join((base/f).read_text() for f in ('score-editor.css','editor-workspace.css','arcade-sequencer.css'))
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+parser+'\n'+clock+'\n'+js+'</script>'

def note(p,o,d,v,st):
 return f'<note><pitch><step>{p}</step><octave>{o}</octave></pitch><duration>{d}</duration><voice>{v}</voice><type>{"whole" if d==16 else "half" if d==8 else "quarter"}</type><staff>{st}</staff></note>'

def score():
 attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
 rewind='<backup><duration>16</duration></backup>'
 p='<part id="P1">'
 for i in range(10):
  # voice 1 is sustained, voice 2 begins only in the ninth measure.
  p+=f'<measure number="{i+1}">'+(attrs if i==0 else '')+note('C',5,16,1,1)+rewind+(note('A',4,8,2,1)+note('B',4,8,2,1)+rewind if i==8 else '')+note('C',3,16,5,2)+'</measure>'
 p+='</part>'
 return '<score-partwise version="4.0"><work><work-title>Test voces</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list>'+p+'</score-partwise>'

with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(1180,820),(1440,900)]:
  page=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=w<1300);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(html)
  # Normal score: same staff lane throughout, two independent voice streams retained.
  page.evaluate('''async x=>{window.original=x;window.saved=null;await PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.saved=v}})}''',score())
  dlg=page.locator('.pse-piano-dialog');dlg.wait_for();assert dlg.locator('.pse-track-pick').count()==2
  m9=dlg.get_by_role('button',name='Ir al compás 9',exact=True);m9.click();page.wait_for_timeout(100)
  assert page.evaluate('''x=>{const s=PulsoPianoEditor.parse(x);return s.measure(8).streams.has('1:1')&&s.measure(8).streams.has('1:2')&&s.measure(8).streams.has('2:5')}''',score())
  labels=dlg.locator('.pse-roll-event[data-measure="8"][data-hand="1"]').evaluate_all('rows=>rows.map(r=>r.getAttribute("aria-label"))')
  assert any('voz 1' in x for x in labels) and any('voz 2' in x for x in labels),labels
  page.close()
  page=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=w<1300);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(html)
  page.evaluate('''async x=>{window.original=x;window.saved=null;await PracticaVoiceTrack.open({xml:x,startCustom:true,keepOpenAfterSave:true,onSave:async v=>{window.saved=v}})}''',score())
  dlg=page.locator('.as-dialog');dlg.wait_for();assert dlg.locator('.as-track-pick').count()==3
  labels=dlg.locator('.as-track-pick').evaluate_all('rows=>rows.map(r=>r.getAttribute("aria-label"))')
  assert labels==['Melodía Arcade','Piano · pentagrama 1','Piano · pentagrama 2'],labels
  dlg.get_by_role('button',name='Piano · pentagrama 1',exact=True).click()
  top=dlg.locator('.as-timeline');top.evaluate('e=>e.scrollLeft=8*4*+e.dataset.zoom');page.wait_for_timeout(160)
  dlg.get_by_role('button',name='Piano · pentagrama 1, Compás 9',exact=True).click();page.wait_for_timeout(200)
  # Both voices share the timeline clip AND become available in one roll.
  roll=dlg.locator('.as-roll');roll.evaluate('e=>{e.scrollLeft=32*parseFloat(e.querySelector(".as-grid-canvas").style.getPropertyValue("--as-beat"));}');page.wait_for_timeout(200)
  assert dlg.locator('.as-note[data-source-voice="1"]').count()>0
  assert dlg.locator('.as-note[data-source-voice="2"]').count()>0
  # Copy second voice into Arcade. Selection preserves its immutable original event ID.
  source=dlg.locator('.as-note[data-source-voice="2"]').first
  raw=source.get_attribute('data-source-track');assert raw.endswith('"2"]'),raw
  source.click();dlg.get_by_role('button',name='Copiar',exact=True).click()
  dlg.get_by_role('button',name='Melodía Arcade',exact=True).click()
  top.evaluate('e=>e.scrollLeft=8*4*+e.dataset.zoom');page.wait_for_timeout(160)
  dlg.get_by_role('button',name='Melodía Arcade, Compás 9',exact=True).click();dlg.get_by_role('button',name='Pegar',exact=True).click()
  # The just-pasted note is selected. Shift its visual pitch one octave.
  dlg.locator('details.as-more').evaluate('e=>e.open=true')
  shift=dlg.get_by_role('button',name='Bajar selección una octava',exact=True)
  shift.evaluate('e=>e.click()')
  dlg.locator('details.as-more').evaluate('e=>e.open=false')
  dlg.get_by_role('button',name='Guardar versión Arcade',exact=True).click();page.wait_for_function('window.saved!==null')
  linked=page.evaluate('''async ()=>{const v=window.saved,p=await PulsoImport.read(new File([v.xml],"test.musicxml")),V=PracticaVoiceTrack,G=PracticaArcade,cfg=V.readMetadata(v.xml,p),i=V.principalIndex({...p,arcadePrincipal:cfg}),guide=p.tracks[i],sources=V.choices(p).filter(x=>x.index!==i).map(x=>x.t),links=V.linkedPlayback(p,guide.notes,sources,cfg),at9=links.find(n=>n.beat===32);return {cfg, visual:at9.midi, sound:at9.linkedSources.map(n=>n.midi),sourceTracks:sources.length,original:typeof at9.linkedSources[0].sourceEventId==='string'};}''')
  assert linked['visual']==57 and linked['sound']==[69],linked
  assert linked['original'] and linked['sourceTracks']==3,linked
  # The actual application chart entry point must make the edited note a
  # visual target while excluding its linked source events from backing.
  built=page.evaluate('''async()=>{const v=window.saved,p=await PulsoImport.read(new File([v.xml],"test.musicxml"));p.arcadePrincipal=PracticaVoiceTrack.readMetadata(v.xml,p);const c=arcadeChart(p),n=c.notes.find(x=>x.at===c.clock.secAt(32));return {visual:n.midi,sound:n.linkedSources.map(x=>x.midi),duplicate:c.backing.some(x=>x.beat===32&&x.midi===69),other:c.backing.some(x=>x.beat===32&&x.midi===72)};}''')
  assert built=={'visual':57,'sound':[69],'duplicate':False,'other':True},built
  cut=page.evaluate('''async id=>{const v=window.saved,p=await PulsoImport.read(new File([v.xml],"test.musicxml")),cfg=PracticaVoiceTrack.readMetadata(v.xml,p);return {secondary:cfg.cuts.some(c=>c.trackId===id),identity:PracticaVoiceTrack.choices(p).some(r=>r.id===id),parts:new DOMParser().parseFromString(v.xml,"text/xml").querySelectorAll("part").length};}''',raw)
  assert cut=={'secondary':True,'identity':True,'parts':2},cut
  # Close and reopen the saved MusicXML, then save again. Link IDs and visual pitch remain identical.
  saved=page.evaluate('window.saved')
  dlg.evaluate('e=>e.close()')
  page.wait_for_timeout(150)
  page.evaluate('''async v=>{window.saved=null;await PracticaVoiceTrack.open({xml:v.xml,principal:v.arcadePrincipal,startCustom:true,keepOpenAfterSave:true,onSave:async x=>{window.saved=x}})}''',saved)
  dlg=page.locator('.as-dialog');dlg.wait_for()
  dlg.get_by_role('button',name='Guardar versión Arcade',exact=True).click();page.wait_for_function('window.saved!==null')
  assert page.evaluate('window.saved.arcadePrincipal')==saved['arcadePrincipal']
  assert not errors,errors
  print('PASS normal + Arcade grouped staff voices and secondary voice source cut',w,h,flush=True);page.close()
 b.close()
