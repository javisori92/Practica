from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]/'dist'
js='\n'.join((base/f).read_text() for f in ('piano-score-editor.js','voice-track.js','editor-workspace.js','score-files.js'))
css='\n'.join((base/f).read_text() for f in ('score-editor.css','editor-workspace.css'))
source=(base/'index.html').read_text();i=source.index('globalThis.PulsoImport=')
parser=source[source.rfind('<script>',0,i)+8:source.index('</script>',i)]
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'\n'+parser+';window.saves=[];</script>'
def note(step,octave=4):
 return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'
def part(id):
 return '<part id="'+id+'">'+''.join('<measure number="'+str(i)+'">'+('<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' if i==1 else '')+note('C')+note('E')+'<forward><duration>8</duration></forward></measure>' for i in [1,2])+'</part>'
xml='<score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Flauta</part-name><score-instrument id="P1-I1"><instrument-name>Flute</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>74</midi-program></midi-instrument></score-part><score-part id="P2"><part-name>Oboe</part-name></score-part></part-list>'+part('P1')+part('P2')+'</score-partwise>'
# two voices (single staff polyphony), chord C4/E4 at beat 0, explicit silent remainder.
xml='<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Flauta</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'+note('C')+note('E').replace('<note>','<note><chord/>')+'<note><rest/><duration>12</duration><voice>1</voice><type>half</type><dot/><staff>1</staff></note></measure></part></score-partwise>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':1180,'height':820});p.set_content(html);p.evaluate('(x)=>PracticaEditorWorkspace.open({xml:x,onSave:async(v)=>{saves.push(v)}})',xml)
 d=p.locator('.pse-piano-dialog[open]');d.wait_for();g=d.locator('.pse-piano-grid')
 g.locator('[data-pitch="64"] [data-roll-bar]').click();d.locator('.pse-roll-advanced').evaluate('e=>e.open=true');d.locator('.pse-repeat-notes').click()
 assert g.locator('[data-note][data-pitch="64"]').count()==2
 assert g.locator('[data-note][data-pitch="60"]').count()==2
 # Select the original chord and try again. Collision must refuse without modifying the copies.
 d.locator('.pse-multi-toggle').click();g.locator('[data-pitch="64"] [data-roll-bar]').first.click();d.locator('.pse-roll-advanced').evaluate('e=>e.open=true');d.locator('.pse-repeat-notes').click()
 assert g.locator('[data-note][data-pitch="64"]').count()==2
 assert 'Ya hay música escrita' in p.locator('.pse-message').inner_text()
 print('PASS chord repeats intact; collision rejects atomically',flush=True)
 b.close()
