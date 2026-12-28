"""Real piano and multi-track editor, real Arcade sequencer, IndexedDB and Editor menu.
Synthetic original MusicXML only; the repertoire save boundary is stubbed.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]/'dist'
s=(base/'index.html').read_text()
i=s.index('globalThis.PulsoImport=')
parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
j=s.index('function validMeter(v)')
clock=s[s.rfind('(function(root)',0,j):s.index('</script>',s.index('root.PulsoTimeline=',j))]
i=s.index('function openVoiceEditor(xml,options={})')
voice=s[i:s.index('async function openEditableFile',i)]
j=s.index('async function resumeArcadeDraft(record)')
resume=s[j:s.index('window.PulsoScanBridge={',j)]
js='\n'.join((base/f).read_text() for f in ('editor-recovery.js','piano-arcade.js','ensemble-mix.js','voice-track.js','piano-score-editor.js','editor-workspace.js','arcade-sequencer.js'))
files=(base/'score-files.js').read_text()
css='\n'.join((base/f).read_text() for f in ('score-editor.css','editor-workspace.css','arcade-sequencer.css'))
stub="""
window.saved=null;const pieces=[];
const sourcePitchTranspose=(p,t)=>t.transpose||0,adaptedKey=(k,t)=>k;
window.PulsoEditor={open:o=>PulsoPianoEditor.open({...o,mono:!PulsoPianoEditor.candidate(o.xml)}),parse:x=>PulsoPianoEditor.parse(x),isOpen:()=>false};
window.PulsoScanBridge={editorRecoveryProfile:()=>sessionStorage.getItem('profile')||'qa-a',selectedInstrument:()=> 'piano',instruments:()=>[],openEditable:async f=>({xml:await f.text(),initialTitle:'Original de QA',draftSource:{id:'qa-source',filename:f.name}}),saveEdited:async(x,t)=>{saved={xml:x,title:t}},saveImportedDraft:async(x,t,d,es)=>{saved={xml:x,title:t,draftSource:d};if(es)Object.assign(es,{id:'saved-qa'})},openVoiceEditor,resumeArcadeDraft,tell:()=>{}};
window.PracticaAppReady=Promise.resolve();
"""
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+' dialog{max-width:95vw;max-height:94vh} [hidden]{display:none!important}</style><main id="homePage"><div id="homeLibraryActions"></div></main><script>'+parser+'\n'+clock+'\n'+js+'\n'+voice+'\n'+resume+'\n'+stub+'\n'+files+'</script>'
def part(pid,step,octave):
 attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
 return f'<part id="{pid}">'+''.join(f'<measure number="{i+1}">'+(attrs if not i else '')+f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>16</duration><type>whole</type></note></measure>' for i in range(3))+'</part>'
score='<score-partwise version="4.0"><work><work-title>Original QA</work-title></work><part-list><score-part id="P1"><part-name>Flauta</part-name></score-part><score-part id="P2"><part-name>Clarinete</part-name></score-part></part-list>'+part('P1','C',5)+part('P2','E',4)+'</score-partwise>'
def shape(p,xml):
 return p.evaluate("""x=>PracticaEditorWorkspace.partsOf(x).map(a=>[a.id,PulsoPianoEditor.parse(PracticaEditorWorkspace.project(x,a.id),{mono:true}).measures[0].notes.find(n=>!n.rest).midi])""",xml)
def pending(p):
 return p.evaluate('()=>PracticaEditorRecovery.list()')
def wait_drafts(p,n):
 for _ in range(40):
  rows=pending(p)
  if len(rows)==n:return rows
  p.wait_for_timeout(50)
 raise AssertionError((n,rows))
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
  ctx=b.new_context(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300)
  ctx.route('http://practica-qa.local/**',lambda r:r.fulfill(status=200,content_type='text/html',body=html))
  p=ctx.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto('http://practica-qa.local/');p.on('dialog',lambda a:a.accept())
  p.locator('#scoreFilesOpen').click();p.locator('#scoreFilesInput').set_input_files({'name':'test.musicxml','mimeType':'application/xml','buffer':score.encode()})
  d=p.locator('.pse-piano-dialog[open]');d.wait_for()
  assert not pending(p)
  first=d.locator('[data-note="0"][data-measure="0"]');pitch=int(first.get_attribute('data-pitch'));first.press('ArrowUp')
  rows=wait_drafts(p,1);rec=rows[0];assert rec['context']['draftSource']['id']=='qa-source'
  assert shape(p,rec['xml'])==[['P1',pitch+1],['P2',64]],shape(p,rec['xml'])
  d.get_by_role('button',name='Clarinete',exact=True).click();p.wait_for_function("document.querySelector('.pse-track-pick[aria-pressed=true]')?.textContent==='Clarinete'")
  d.locator('[data-note="0"][data-measure="0"]').press('ArrowDown')
  p.wait_for_timeout(120);rows=wait_drafts(p,1);assert shape(p,rows[0]['xml'])==[['P1',pitch+1],['P2',63]],rows[0]['track']
  # Abrupt reload of the entire application, not a graceful editor close.
  p.reload();p.locator('#scoreFilesOpen').click();p.get_by_role('heading',name='Hay una edición pendiente').wait_for()
  p.get_by_role('button',name='Retomar edición').click();d=p.locator('.pse-piano-dialog[open]');d.wait_for()
  assert d.locator('[data-note="0"][data-measure="0"]').get_attribute('data-pitch')=='63'
  assert d.locator('.pse-track-pick[aria-pressed=true]').inner_text()=='Clarinete'
  d.locator('[data-note="0"][data-measure="0"]').press('ArrowDown')
  p.wait_for_timeout(80);assert shape(p,wait_drafts(p,1)[0]['xml'])==[['P1',pitch+1],['P2',62]]
  # A structural edit must atomically checkpoint the *whole* document,
  # including the previous edits on both tracks and the shifted measure list.
  d.locator('.pse-track-measures').click();d.locator('.pse-track-timeline').get_by_role('button',name='Ir al compás 2',exact=True).click();d.locator('.pse-roll-advanced').evaluate('e=>e.open=true');d.get_by_role('button',name='Copiar, pegar y eliminar compases',exact=True).click()
  panel=d.locator('.ew-measure-ops[open]');panel.wait_for();panel.get_by_role('button',name='Eliminar compases',exact=True).click();panel.locator('.pse-measure-decision').get_by_role('button',name='Eliminar compases',exact=True).click();panel.wait_for(state='detached')
  p.wait_for_timeout(120);rec=wait_drafts(p,1)[0];assert p.evaluate('x=>PracticaEditorWorkspace.partsOf(x).map(a=>a.count)',rec['xml'])==[2,2];assert shape(p,rec['xml'])==[['P1',pitch+1],['P2',62]]
  d.get_by_role('button',name='Deshacer',exact=True).click();p.wait_for_function("document.querySelectorAll('.pse-track-measure').length===3");p.wait_for_timeout(120);assert p.evaluate('x=>PracticaEditorWorkspace.partsOf(x).map(a=>a.count)',wait_drafts(p,1)[0]['xml'])==[3,3]
  d.get_by_role('button',name='Rehacer',exact=True).click();p.wait_for_function("document.querySelectorAll('.pse-track-measure').length===2");p.wait_for_timeout(120);assert p.evaluate('x=>PracticaEditorWorkspace.partsOf(x).map(a=>a.count)',wait_drafts(p,1)[0]['xml'])==[2,2]
  p.reload();p.locator('#scoreFilesOpen').click();p.get_by_role('heading',name='Hay una edición pendiente').wait_for();p.get_by_role('button',name='Retomar edición').click();d=p.locator('.pse-piano-dialog[open]');d.wait_for();assert d.locator('.pse-track-measure').count()==2
  d.locator('.pse-header .pse-primary').click();p.wait_for_function('saved!==null');wait_drafts(p,0)
  p.wait_for_function("document.querySelector('.pse-piano-dialog[open]')?.dataset.saving!=='true'")
  assert d.count()==1 and d.locator('.editor-saved-notice').is_visible()
  assert shape(p,p.evaluate('saved.xml'))==[['P1',pitch+1],['P2',62]]
  # An edit after a successful save must rearm the same recovery handle.
  d.locator('[data-note="0"][data-measure="0"]').press('ArrowDown');rec=wait_drafts(p,1)[0];assert rec['context']['editorSession']['id']=='saved-qa';assert shape(p,rec['xml'])==[['P1',pitch+1],['P2',61]]
  # Unexpected native dialog close must retain the durable draft, unlike
  # the explicit Cerrar button after its discard confirmation.
  d.evaluate('e=>e.close()');p.get_by_role('heading',name='Hay una edición pendiente').wait_for()
  p.get_by_role('button',name='Retomar edición').click();d=p.locator('.pse-piano-dialog[open]');d.wait_for()
  assert d.locator('[data-note="0"][data-measure="0"]').get_attribute('data-pitch')=='61'
  d.get_by_role('button',name='Cerrar editor',exact=True).click();wait_drafts(p,0)
  # Single grand staff: recover a new draft with the unused pickup still
  # intact and a newly inserted event, then clear only on explicit discard.
  p.reload();p.evaluate("""()=>{const F=PracticaScoreFiles,E=PulsoPianoEditor;let x=F.blankPiano({measures:2,pickup:true,title:'Piano QA'}),m=E.parse(x),bar=m.measures[1];E.addNote(bar,{midi:60,staff:1,voice:'1',onset:0,duration:bar.div});window.originalPiano=E.serialize(m);return PracticaEditorWorkspace.open({xml:originalPiano,preferBars:true,initialMeasure:1,onSave:async()=>{}})}""")
  d=p.locator('.pse-piano-dialog[open]');d.wait_for();d.locator('[data-note="0"][data-measure="1"][data-pitch="60"]').press('ArrowUp')
  rec=wait_drafts(p,1)[0];assert p.evaluate('x=>PracticaScoreFiles.hasOptionalPickup(x)',rec['xml'])
  p.reload();p.locator('#scoreFilesOpen').click();p.get_by_role('heading',name='Hay una edición pendiente').wait_for();p.get_by_role('button',name='Retomar edición').click();d=p.locator('.pse-piano-dialog[open]');d.wait_for();assert d.locator('[data-measure="1"][data-pitch="61"]').count()==1
  d.get_by_role('button',name='Cerrar editor',exact=True).click();wait_drafts(p,0)
  # A separate profile must not see the other profile's unfinished edit.
  p.reload();p.evaluate("(x)=>PracticaEditorWorkspace.open({xml:x,preferBars:true,onSave:async()=>{}})",score)
  d=p.locator('.pse-piano-dialog[open]');d.wait_for();d.locator('[data-note="0"][data-measure="0"]').press('ArrowUp');wait_drafts(p,1)
  p.reload();p.evaluate("sessionStorage.setItem('profile','qa-b')");assert not pending(p);p.evaluate("sessionStorage.setItem('profile','qa-a')")
  p.locator('#scoreFilesOpen').click();p.get_by_role('heading',name='Hay una edición pendiente').wait_for();p.get_by_role('button',name='Eliminar borrador').click();wait_drafts(p,0)
  assert shape(p,score)==[['P1',72],['P2',64]]
  # Arcade stores editorial working state even if the melody is not yet a
  # complete valid guide. Cut the first bar, reload and recover, then save.
  p.reload();p.evaluate("(x)=>openVoiceEditor(x,{initialTitle:'Arcade QA',startCustom:true,onSave:async v=>{saved=v}})",score)
  a=p.locator('.as-dialog[open]');a.wait_for()
  a.get_by_role('button',name='Seleccionar compases').click();a.get_by_role('button',name='Compás 1',exact=True).click();a.get_by_role('button',name='Borrar',exact=True).click()
  rec=wait_drafts(p,1)[0];assert rec['kind']=='arcade' and all(n['beat']>=4 for n in rec['arcadeState']['notes'])
  p.reload();p.locator('#scoreFilesOpen').click();p.get_by_role('heading',name='Hay una edición pendiente').wait_for();p.get_by_role('button',name='Retomar edición').click();a=p.locator('.as-dialog[open]');a.wait_for()
  a.get_by_role('button',name='Guardar copia en repertorio').click();p.wait_for_function('saved!==null');wait_drafts(p,0)
  p.wait_for_function("document.querySelector('.as-dialog[open]')?.dataset.saving!=='true'")
  assert a.count()==1 and a.locator('.editor-saved-notice').is_visible()
  result=p.evaluate("""async()=>{const p=await PulsoImport.read(new File([saved.xml],'final.musicxml')),cfg=PracticaVoiceTrack.readMetadata(saved.xml,p);p.arcadePrincipal=cfg;return p.tracks[PracticaVoiceTrack.principalIndex(p)].notes.map(n=>n.beat)}""")
  assert result and min(result)>=4,result
  assert not errors,errors;print('PASS recovery after reload, both tracks, save/discard, profile isolation, Arcade',w,h,flush=True)
  ctx.close()
 b.close()
