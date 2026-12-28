"""One visible normal editor, written measures, per-track switching and quick navigation."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]
js='\n'.join((base/'dist'/name).read_text() for name in ['piano-score-editor.js','voice-track.js','editor-workspace.js'])
css='\n'.join((base/'dist'/name).read_text() for name in ['score-editor.css','editor-workspace.css'])
def note(step,octave,duration=4):
 return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>{duration}</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'
def part(id,lines,octave):
 out=f'<part id="{id}">'
 for i,line in enumerate(lines):
  at='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' if i==0 else ''
  out+=f'<measure number="{i+1}">'+at+''.join(note(n,octave) for n in line)+'</measure>'
 return out+'</part>'
xml='<score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Flauta</part-name><midi-instrument id="I1"><midi-program>74</midi-program></midi-instrument></score-part><score-part id="P2"><part-name>Clarinete</part-name><midi-instrument id="I2"><midi-program>72</midi-program></midi-instrument></score-part><score-part id="P3"><part-name>Oboe</part-name><midi-instrument id="I3"><midi-program>69</midi-program></midi-instrument></score-part></part-list>'+part('P1',['ABCD','EFGA','GABC','DFCA']*12,4)+part('P2',['DCBA','CDEF','GAAC','EECC']*12,4)+part('P3',['CDEF','FEAB','ACAB','EFDE']*12,4)+'</score-partwise>'
source=(base/'dist'/'index.html').read_text();pos=source.index('globalThis.PulsoImport=');stub=source[source.rfind('<script>',0,pos)+8:source.index('</script>',pos)]+';window.saved=null;window.audition=[];window.PulsoTimbres={wait:async()=>true,activeBank:()=>\"msbasic\",play:(ctx,midi,at,dur,g,u,x,master,timbre)=>{audition.push(timbre);return {o:{stop:()=>{},disconnect:()=>{}}}}};'

html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'\n'+stub+'</script>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html)
  p.evaluate('(x)=>PracticaEditorWorkspace.open({xml:x,onSave:async(v)=>{window.saved=v.xml}})',xml)
  d=p.locator('.pse-piano-dialog[open]');d.wait_for();assert p.locator('dialog[open]').count()==1
  g=d.locator('.pse-piano-grid');tracks=d.locator('.pse-track-timeline');nav=d.locator('.pse-quick-nav input')
  assert tracks.locator('.pse-track-visibility').count()==3
  assert g.locator('[data-reference-track]').count()==0
  tracks.get_by_role('button',name='Mostrar Clarinete en piano roll',exact=True).click()
  assert g.locator('[data-reference-track="P2"] [data-reference-pitch]').count()==192
  assert g.locator('[data-reference-track="P2"]').get_attribute('pointer-events')=='none'
  assert g.locator('[data-reference-track] [data-note]').count()==0
  assert g.locator('[data-note]').count()==192
  # The same timing and pitch scales are used for active notes and references.
  x=g.locator('[data-reference-track="P2"] [data-reference-pitch]').first.get_attribute('x'); assert float(x)==0
  assert g.locator('[data-reference-track="P2"] [data-reference-pitch]').first.get_attribute('stroke')=='#477faf'
  d.locator('.pse-tracks-all').click()
  assert g.locator('[data-reference-track]').count()==2
  # Selected tracks share the same playback timeline and independent timbres.
  d.get_by_role('button',name='Reproducir borrador').click()
  p.wait_for_function("audition.includes('flute')&&audition.includes('clarinet')&&audition.includes('oboe')")
  d.get_by_role('button',name='Pausar reproducción').click()
  # Explicit selection persists across track switches.
  tracks.get_by_role('button',name='Clarinete',exact=True).click();p.wait_for_function("document.querySelector('.pse-track-pick[aria-pressed=true]')?.textContent==='Clarinete'")
  assert g.locator('[data-reference-track="P1"]').count()==1
  assert g.locator('[data-reference-track="P3"]').count()==1
  assert g.locator('[data-reference-track="P2"]').count()==0
  d.locator('.pse-tracks-all').click()
  assert g.locator('[data-reference-track]').count()==0
  # Re-enable references and add a single note to the active part.
  tracks.get_by_role('button',name='Mostrar Flauta en piano roll',exact=True).click()
  nav.press('Home')
  target=g.locator('[data-note="0"][data-measure="0"]')
  oldpitch=int(target.get_attribute('data-pitch'))
  target.press('ArrowUp')
  assert int(target.get_attribute('data-pitch'))==oldpitch+1
  tracks.get_by_role('button',name='Oboe',exact=True).click();p.wait_for_function("document.querySelector('.pse-track-pick[aria-pressed=true]')?.textContent==='Oboe'")
  assert g.locator('[data-reference-track="P1"]').count()==1
  d.locator('.pse-header .pse-primary').click();p.wait_for_function('window.saved!==null')
  out=p.evaluate("()=>PracticaEditorWorkspace.partsOf(saved).map(x=>[x.name,x.count,x.notes])")
  assert out==[['Flauta',48,192],['Clarinete',48,192],['Oboe',48,192]],out
  pitch=p.evaluate("()=>PulsoPianoEditor.parse(PracticaEditorWorkspace.project(saved,'P2'),{mono:true}).measures[0].notes.find(n=>!n.rest).midi")
  assert pitch==oldpitch+1,pitch
  assert not errors,errors;print('PASS references, show all/only active, switch, save active changes',w,h,flush=True);p.close()
 b.close()
