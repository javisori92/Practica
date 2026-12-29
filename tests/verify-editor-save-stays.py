"""Real editors, real MusicXML import parser and revision commit; storage/UI boundaries isolated.
Synthetic scores only. Tests the editor launcher and direct Arcade save/apply entry.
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
i=s.index('async function editorXmlDigest(')
importer=s[i:s.index('/* A separately imported Arcade edition',i)]
i=s.index('function openVoiceEditor(xml,options={})')
voice=s[i:s.index('async function openEditableFile',i)]
i=s.index('async function editArcadeMelody(');linked=s[i:s.index('async function editCompactScore',i)]
i=s.index('async function commitArcadeLink(');linked+=s[i:s.index('let arcadeLinkTarget=',i)]
js='\n'.join((base/f).read_text() for f in ('import-revisions.js','arcade-link.js','piano-arcade.js','ensemble-mix.js','voice-track.js','piano-score-editor.js','editor-workspace.js','arcade-sequencer.js','score-editor.js'))
files=(base/'score-files.js').read_text()
css='\n'.join((base/f).read_text() for f in ('score-editor.css','editor-workspace.css','arcade-sequencer.css'))
stub="""
let piece=null,saved=null,importingScore=false,session=null,hearing=false,page='home',imported=[],pieces=[],records=[],attempts=[],filter,libraryDuration;
const rememberEdition=()=>{},unchangedArcadeIdentity=p=>p.arcadeCodeIdentity;let raw='[]',metadataCalls=0,navCalls=0,failNext=false,renderCalls=0,originals=new Map(),organization={version:1,folders:[],pieces:{}};
const sourcePitchTranspose=(p,t)=>t.transpose||0,adaptedKey=(k,t)=>k;
let readerPiece=null;const $=id=>document.getElementById(id),arcadeClassCache=new Map(),arcadeCatalogRoutes=new Map(),syncArcadeLinkSheet=()=>{};
const arcadePlayable=PracticaArcadeLink.playable,originalForScore=async p=>originals.get(p.notationStorageId||p.id);
const buildLinkedArcade=async(source,m)=>{const xml=new TextDecoder().decode(source.bytes),p=await PulsoImport.read(new File([xml],'linked.musicxml'));p.arcadePrincipal=PracticaVoiceTrack.readMetadata(xml,p);Object.assign(p,m);return PracticaArcadeLink.make(p,{format:'musicxml',sha256:await editorXmlDigest(xml),bytes:'qa-synthetic-source'});};

const PulsoBank={songs:[]},namesByInstrument=new Map(),safeGet=(_,d)=>d,go=()=>navCalls++,showSheet=()=>navCalls++,tell=()=>{},selected=()=>{},chooseLibraryCollection=()=>navCalls++,chooseFlowPiece=async()=>{navCalls++;return true},renderLibrary=()=>renderCalls++;
const catalogStore={peek:()=>raw,read:async()=>raw,rows:()=>JSON.parse(raw),commit:async(a,b)=>{if(raw!==a)throw Error('catalog mismatch');if(failNext){failNext=false;throw Error('fallo simulado al guardar');}raw=b;}};
const PulsoEngrave={remember:async(id,source,key=id)=>{originals.set(key,source);return true},forget:async(id,key=id)=>originals.delete(key),clear:()=>{}};
const PracticaDifficulty={stamp:()=>{},setSelection:()=>{},manualLevel:()=>null};
const scoreMetadata={projectBytes:bytes=>bytes,fromSource:async(_,p)=>({title:p.title,subtitle:p.subtitle||'',composer:p.composer||''}),normalized:p=>({title:p.title,subtitle:p.subtitle||'',composer:p.composer||''})};
const libraryFolders={state:()=>structuredClone(organization),idMeta:id=>organization.pieces[id]||{},store:()=>({restore:s=>organization=s,setPiece:(id,m,old)=>{if(old)delete organization.pieces[old];organization.pieces[id]=m}})};
const metadataDecision=async p=>{metadataCalls++;return {title:p.title+' · edición',subtitle:'Subtítulo manual',composer:'Autor QA',organization:{folder:'QA'},difficultySelection:'auto'}},duplicateDecision=async()=>({action:'keep'}),principalImportDecision=async()=>({index:0}),tempoChoiceDecision=async()=>[],adoptWrittenCompact=async()=>{};
window.PulsoScanBridge={selectedInstrument:()=> 'piano',instruments:()=>[],openEditable:async f=>({xml:await f.text(),initialTitle:'Original QA',draftSource:{id:'qa-source',filename:f.name}}),saveEdited:async(x,t,editorSession)=>{saved=await importFile(new File([x],t+'.musicxml'),{throwErrors:true,editedCopy:true,editorSession,editorTitle:t});return saved;},saveImportedDraft:async(x,t,d,editorSession)=>{saved=await importFile(new File([x],t+'.musicxml'),{throwErrors:true,draftSource:d,editorSession,editorTitle:t});return saved;},openVoiceEditor};
window.PracticaAppReady=Promise.resolve();
"""
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+' dialog{max-width:95vw;max-height:94vh} [hidden]{display:none!important}</style><main id="homePage"><div id="homeLibraryActions"></div></main><dialog id="sheetViewer"></dialog><script>'+parser+'\n'+clock+'\n'+js+'\n'+voice+'\n'+importer+'\n'+linked+'\n'+stub+'\n'+files+'</script>'
def part(pid,step,octave):
 attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
 return f'<part id="{pid}">'+''.join(f'<measure number="{i+1}">'+(attrs if not i else '')+f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>16</duration><type>whole</type><staff>1</staff></note></measure>' for i in range(3))+'</part>'
score='<score-partwise version="4.0"><work><work-title>Original QA</work-title></work><part-list><score-part id="P1"><part-name>Flauta</part-name></score-part><score-part id="P2"><part-name>Clarinete</part-name></score-part></part-list>'+part('P1','C',5)+part('P2','E',4)+'</score-partwise>'
def shape(p,id):
 return p.evaluate("""id=>{const x=new TextDecoder().decode(originals.get(JSON.parse(raw).find(p=>p.id===id).notationStorageId||id).bytes);return PracticaEditorWorkspace.partsOf(x).map(a=>[a.id,PulsoPianoEditor.parse(PracticaEditorWorkspace.project(x,a.id),{mono:true}).measures[0].notes.find(n=>!n.rest).midi])}""",id)
def state(p):
 return p.evaluate("()=>({rows:JSON.parse(raw).map(({id,title,subtitle,composer})=>({id,title,subtitle,composer})),metadataCalls,navCalls,ids:[...originals.keys()],organization:organization.pieces})")
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
  ctx=b.new_context(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300)
  ctx.route('http://localhost/**',lambda r:r.fulfill(status=200,content_type='text/html',body=html))
  p=ctx.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto('http://localhost/');p.on('dialog',lambda a:a.accept())
  # Save a synthetic original in the library via real importer, then edit the file.
  p.evaluate("""async x=>{await importFile(new File([x],'original.musicxml'),{throwErrors:true,editedCopy:true,editorSession:{},editorTitle:'Original QA'});window.baseline=JSON.parse(raw)[0].id}""",score)
  original=p.evaluate('baseline')
  p.locator('#scoreFilesOpen').click();p.locator('#scoreFilesInput').set_input_files({'name':'test.musicxml','mimeType':'application/xml','buffer':score.encode()})
  d=p.locator('.pse-piano-dialog[open]');d.wait_for()
  first=d.locator('[data-note="0"][data-measure="0"]');pitch=int(first.get_attribute('data-pitch'));first.press('ArrowUp')
  save=d.locator('.pse-header .pse-primary');save.click();p.wait_for_function("document.querySelector('.pse-message')?.textContent.includes('Guardado correctamente')&&!document.querySelector('.pse-header .pse-primary')?.disabled")
  a=state(p);assert len(a['rows'])==2 and a['metadataCalls']==2 and a['navCalls']==0,a
  old=a['rows'][0]['id'];assert old!=original;assert shape(p,old)==[['P1',pitch+1],['P2',64]];assert shape(p,original)==[['P1',72],['P2',64]]
  first.press('ArrowUp');save.click();p.wait_for_function("document.querySelector('.pse-message')?.textContent.includes('Guardado correctamente')&&!document.querySelector('.pse-header .pse-primary')?.disabled")
  a=state(p);new=a['rows'][0]['id'];assert len(a['rows'])==2 and a['metadataCalls']==2 and a['navCalls']==0,a
  assert new==old and old not in a['ids'] and original in a['ids'];assert shape(p,new)==[['P1',pitch+2],['P2',64]]
  assert a['rows'][0]['subtitle']=='Subtítulo manual' and a['organization'][new]['folder']=='QA',a
  # A third Save with no new edits does not create another revision.
  save.click();p.wait_for_function("document.querySelector('.pse-message')?.textContent.includes('Guardado correctamente')&&!document.querySelector('.pse-header .pse-primary')?.disabled");assert state(p)['rows'][0]['id']==new
  first.press('ArrowUp');p.evaluate('failNext=true');save.click();p.wait_for_function("document.querySelector('.pse-message')?.textContent.includes('fallo simulado')&&!document.querySelector('.pse-header .pse-primary')?.disabled")
  assert state(p)['rows'][0]['id']==new and shape(p,new)==[['P1',pitch+2],['P2',64]]
  save.click();p.wait_for_function("document.querySelector('.pse-message')?.textContent.includes('Guardado correctamente')&&!document.querySelector('.pse-header .pse-primary')?.disabled");new=state(p)['rows'][0]['id'];assert shape(p,new)==[['P1',pitch+3],['P2',64]]
  assert d.count()==1;d.get_by_role('button',name='Cerrar editor',exact=True).click();assert d.count()==0
  if p.locator('#scoreFilesDialog[open]').count():p.locator('#scoreFilesDialog').evaluate('d=>d.close()')
  # Arcade library editor remains open on actual commit; internal Apply closes.
  p.evaluate("""(x)=>openVoiceEditor(x,{initialTitle:'Arcade QA',startCustom:true,keepOpenAfterSave:true,onSave:async v=>{window.arcSaved=v}})""",score)
  arc=p.locator('.as-dialog[open]');arc.wait_for()
  arc.get_by_role('button',name='Guardar versión Arcade').click();p.wait_for_function("document.querySelector('.as-status')?.textContent.includes('Guardado correctamente')");assert arc.count()==1
  arc.get_by_role('button',name='Compás 1',exact=True).click();arc.get_by_role('button',name='Borrar',exact=True).click()
  arc.get_by_role('button',name='Guardar versión Arcade').click();p.wait_for_function("document.querySelector('.as-status')?.textContent.includes('Guardado correctamente')")
  assert arc.count()==1;beats=p.evaluate("""async()=>{const p=await PulsoImport.read(new File([arcSaved.xml],'out.musicxml'));p.arcadePrincipal=PracticaVoiceTrack.readMetadata(arcSaved.xml,p);return p.tracks[PracticaVoiceTrack.principalIndex(p)].notes.map(n=>n.beat)}""")
  assert min(beats)>=4,beats;arc.get_by_role('button',name='Cerrar',exact=True).click();assert arc.count()==0
  # The actual library-linked callback must advance its optimistic commit
  # baseline between saves, preserve the original and never add catalogue rows.
  p.evaluate("async()=>{readerPiece=pieces.find(q=>q.id===baseline);$('sheetViewer').showModal();await editArcadeMelody()}")
  arc.wait_for();arc.get_by_role('button',name='Guardar versión Arcade').click();p.wait_for_function("document.querySelector('.as-status')?.textContent.includes('Guardado correctamente')")
  sha=p.evaluate("()=>JSON.parse(raw).find(q=>q.id===baseline).arcadeVersion.source.sha256")
  arc.get_by_role('button',name='Compás 1',exact=True).click();arc.get_by_role('button',name='Borrar',exact=True).click()
  arc.get_by_role('button',name='Guardar versión Arcade').click();p.wait_for_function("document.querySelector('.as-status')?.textContent.includes('Guardado correctamente')")
  assert p.evaluate("()=>JSON.parse(raw).find(q=>q.id===baseline).arcadeVersion.source.sha256")!=sha
  assert len(state(p)['rows'])==2 and shape(p,original)==[['P1',72],['P2',64]];arc.get_by_role('button',name='Cerrar',exact=True).click();assert arc.count()==0
  p.evaluate("""(x)=>openVoiceEditor(x,{initialTitle:'Aplicar',startCustom:true,saveLabel:'Aplicar configuración Arcade',onSave:async v=>{window.applied=v}})""",score)
  arc.wait_for();arc.get_by_role('button',name='Aplicar configuración Arcade').click();p.wait_for_function("!!window.applied");arc.wait_for(state='detached')
  assert not errors,errors;print('PASS editor save stays, session revision/rollback, no nav, Arcade Apply closes',w,h,flush=True)
  ctx.close()
 b.close()
