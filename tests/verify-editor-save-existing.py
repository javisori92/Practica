"""Stable logical score identity: actual editor save, Save As, reopen and backup."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
xml='''<score-partwise version="4.0"><work><work-title>QA Save</work-title></work><identification><creator type="composer">Autor QA</creator></identification><part-list><score-part id="P1"><part-name>Flute</part-name><score-instrument id="I1"><instrument-name>Flute</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>74</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff></note><forward><duration>12</duration></forward></measure></part></score-partwise>'''
rows='()=>PracticaCatalog.store.rows()'
def ui_save(page,d):
 d.locator('.pse-header > .pse-primary').click()
 page.wait_for_function("document.querySelector('.pse-piano-dialog[open]')?.dataset.saving!=='true'")
def run(page):
 page.goto(f'http://127.0.0.1:{server.server_port}/');page.set_default_timeout(12000)
 page.locator('input[name=name]').fill('QA Guardado');page.locator('select[name=instrument]').select_option('piano');page.get_by_role('button',name='Crear usuario').click()
 if page.locator('#pianoSoundWelcomeKeep').is_visible():page.locator('#pianoSoundWelcomeKeep').click()
 page.wait_for_function('window.PracticaEditorEntry&&window.PracticaDeviceBackup')
 # Initial import/new record with a book and explicit metadata.
 folder=page.evaluate("()=>PracticaLibraryFolders.store().add('QA Libro',null,'book')")
 page.evaluate("xml=>{window.initialSession={};window.result=PulsoScanBridge.saveEdited(xml,'QA Save',initialSession);}",xml)
 meta=page.locator('#scoreMetadataDialog[open]');meta.wait_for(timeout=40000)
 meta.get_by_role('combobox',name='Carpeta o libro').select_option(folder)
 meta.locator('#scoreMetadataSubtitle').fill('Subtítulo manual');meta.locator('#scoreMetadataComposer').fill('Compositor manual');meta.locator('#scoreMetadataSave').click()
 page.evaluate('()=>window.result');before=page.evaluate(rows);assert len(before)==1,before
 id=before[0]['id'];org=page.evaluate('()=>PracticaLibraryFolders.state()')
 # Existing history (not discarded by stable save). Capture source baseline.
 page.evaluate("id=>{localStorage.setItem('pulso.v1.scores',JSON.stringify([{pieceId:id,total:100,inst:'piano'}]));}",id)
 # Link an independent Arcade source; normal edits must leave it untouched.
 page.evaluate('id=>PulsoScanBridge.reopenSheet(id)',id)
 page.evaluate("document.getElementById('sheetLinkArcade').click()");page.locator('input[aria-label="Seleccionar versión exclusiva de Arcade"]').set_input_files({'name':'arcade-qa.musicxml','mimeType':'application/xml','buffer':xml.replace('QA Save','Arcade QA').encode()})
 page.wait_for_function('PracticaCatalog.store.rows()[0]?.arcadeVersion',timeout=40000)
 link=page.evaluate(rows)[0]['arcadeVersion']
 stale=page.evaluate('id=>PulsoScanBridge.original(id)',id)
 assert stale['editorSession']['id']==id and stale['editorSession']['storageId']==id
 # Actual existing score UI entry, edit note twice and save each time.
 page.evaluate('id=>PracticaEditorEntry.openSaved(id,{fromSheet:true})',id)
 d=page.locator('.pse-piano-dialog[open]');d.wait_for(timeout=40000);g=d.locator('.pse-piano-grid')
 n=g.locator('[data-measure="0"][data-pitch="60"]').first;n.scroll_into_view_if_needed();n.click();page.keyboard.press('r');assert g.locator('[data-measure="0"][data-pitch="60"]').count()==2
 ui_save(page,d)
 r=page.evaluate(rows);assert len(r)==1 and r[0]['id']==id and r[0]['notationStorageId']!=id,r
 assert r[0]['arcadeVersion']==link;first=r[0]['notationStorageId'];assert r[0]['subtitle']=='Subtítulo manual' and r[0]['composer']=='Compositor manual';assert page.evaluate('PracticaLibraryFolders.state()')==org
 assert page.evaluate('id=>JSON.parse(localStorage.getItem("pulso.v1.scores")).some(r=>r.pieceId===id)',id)
 assert page.evaluate('async id=>{const x=await PulsoEngrave.original(id);return new DOMParser().parseFromString(new TextDecoder().decode(x.bytes),"application/xml").querySelectorAll("note pitch").length}',id)==2
 assert list(page.evaluate('()=>PracticaDeviceBackup.readOriginals(indexedDB)'))==[first]
 g.locator('[data-measure="0"][data-pitch="60"]').last.click();page.keyboard.press('r');assert g.locator('[data-measure="0"][data-pitch="60"]').count()==3
 ui_save(page,d);r=page.evaluate(rows);second=r[0]['notationStorageId'];assert len(r)==1 and r[0]['id']==id and first!=second
 assert list(page.evaluate('()=>PracticaDeviceBackup.readOriginals(indexedDB)'))==[second]
 # Guardar como uses independent record. Cancelling leaves the selected entry.
 d.get_by_role('button',name='Archivo y título').click();page.once('dialog',lambda a:a.dismiss());page.get_by_role('button',name='Guardar como…',exact=True).click();assert len(page.evaluate(rows))==1
 d.get_by_role('button',name='Archivo y título').click();page.once('dialog',lambda a:a.accept('QA Copia'));page.get_by_role('button',name='Guardar como…',exact=True).click();meta.wait_for(timeout=40000);meta.locator('#scoreMetadataSave').click();page.wait_for_function('PracticaCatalog.store.rows().length===2')
 r=page.evaluate(rows);copy=next(p for p in r if p['id']!=id);assert copy['title']=='QA Copia' and r[1]['id']==id,r
 # Stale session cannot overwrite and does not leave orphan source.
 result=page.evaluate('async s=>{try{await PulsoScanBridge.saveEdited(s.xml,s.initialTitle,s.editorSession);return "unexpected"}catch(e){return e.message}}',stale)
 assert 'ha cambiado' in result,result
 # Simulate a competing catalogue commit after the new source is written.
 # No timing assumptions: inject a real catalogue CAS immediately after staging.
 failure=page.evaluate('''async id=>{const draft=await PulsoScanBridge.original(id),original=PulsoEngrave.remember,store=PracticaCatalog.store;let staged=null;PulsoEngrave.remember=async (...args)=>{const ok=await original(...args);staged=args[2];const prev=await store.read(),list=JSON.parse(prev);list.find(p=>p.id!==id).subtitle="Other tab";await store.commit(prev,JSON.stringify(list));return ok;};try{await PulsoScanBridge.saveEdited(draft.xml.replace("<step>C</step>","<step>D</step>"),draft.initialTitle,draft.editorSession);return {error:"unexpected",staged};}catch(e){return {error:e.message,staged};}finally{PulsoEngrave.remember=original;}}''',id)
 assert 'cambió' in failure['error'] and failure['staged'],failure
 assert failure['staged'] not in page.evaluate('()=>PracticaDeviceBackup.readOriginals(indexedDB)')
 assert next(p for p in page.evaluate(rows) if p['id']==id)['notationStorageId']==second
 assert page.evaluate('id=>PulsoEngrave.original(id).then(o=>new TextDecoder().decode(o.bytes).includes("<step>D</step>"))',id)==False
 # Captured entire repertoire includes actual revision, not old id or an orphan.
 b=page.evaluate('()=>PracticaDeviceBackup.capture(localStorage,indexedDB,["repertoire"],new Set(["piano","flute"]),PracticaCatalog.store)');assert b['missingOriginals']==[] and second in b['originals'] and id not in b['originals'] and copy['id'] in b['originals']
 # Fresh reload and editor reopens updated source. Record identity survives.
 page.reload();page.wait_for_function('window.PracticaEditorEntry&&PracticaCatalog.store.rows().length===2');page.evaluate('id=>PracticaEditorEntry.openSaved(id)',id);d=page.locator('.pse-piano-dialog[open]');d.wait_for(timeout=40000);assert d.locator('.pse-piano-grid [data-measure="0"][data-pitch="60"]').count()==3
 print('PASS stable record ID across first/repeated saves, metadata/book/history, notation revision cleanup, explicit Save As/cancel, stale session rejection, device backup, linked Arcade retained, competing commit rollback, fresh reopen',flush=True)
with sync_playwright() as pw:
 b=pw.webkit.launch() if sys.argv[1]=='webkit' else pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio']);p=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)));run(p);warnings=[e for e in errors if e=='ResizeObserver loop completed with undelivered notifications.'];assert not [e for e in errors if e not in warnings],errors;
 if warnings:print('WebKit observed a ResizeObserver delivery warning; all persistence assertions passed.',flush=True)
 b.close()
server.shutdown()
