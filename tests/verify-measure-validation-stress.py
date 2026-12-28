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
xml='<score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list>'+''.join(f'<score-part id="P{i}"><part-name>Instrumento {i}</part-name></score-part>' for i in range(1,9))+'</part-list>'+''.join(part(f'P{i}',['ABCD','EFGA','GABC','DFCA']*30,4) for i in range(1,9))+'</score-partwise>'
source=(base/'dist'/'index.html').read_text();pos=source.index('globalThis.PulsoImport=');stub=source[source.rfind('<script>',0,pos)+8:source.index('</script>',pos)]+';window.saved=null;'

html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'\n'+stub+'</script>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True);errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html)
 p.evaluate('(x)=>PracticaEditorWorkspace.open({xml:x,onSave:async(v)=>{window.saved=v.xml}})',xml)
 d=p.locator('.pse-piano-dialog[open]');d.wait_for();tracks=d.locator('.pse-track-timeline');d.locator('.pse-track-measures').click()
 tracks.get_by_role('button',name='Ir al compás 2',exact=True).click();tracks.get_by_role('button',name='Ir al compás 3',exact=True).click();d.locator('.pse-roll-advanced').evaluate('e=>e.open=true');d.get_by_role('button',name='Copiar, pegar y eliminar compases',exact=True).click()
 panel=p.locator('.ew-measure-ops[open]');panel.wait_for();panel.get_by_role('button',name='Eliminar compases',exact=True).click()
 panel.evaluate("""e=>{window.progress=[];const q=e.querySelector('.pse-measure-decision p');const obs=new MutationObserver(()=>{progress.push(q.textContent)});obs.observe(q,{childList:true,subtree:true,characterData:true})}""")
 panel.locator('.pse-measure-decision').get_by_role('button',name='Eliminar compases',exact=True).click();panel.wait_for(state='detached',timeout=90000)
 assert tracks.locator('.pse-track-measure').count()==118
 ticks=p.evaluate('progress')
 for prefix in ['Verificando compases · pista','Actualizando pista','Comprobando resultado · pista']:
  observed=[t for t in ticks if t.startswith(prefix)];assert len(observed)==8,(prefix,observed)
 assert not errors,errors;print('PASS stress: 8 tracks × 120 measures; 24 independently visible validation/edit steps',flush=True)
 b.close()
