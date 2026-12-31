"""Same-staff exact chords: native engraving, post-resize regroup, protected imported voices."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.webkit.launch() if sys.argv[1]=='webkit' else pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(12000)
 p.locator('input[name=name]').fill('QA Chords');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
 if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
 p.wait_for_function("typeof window.PracticaEditorReady==='function'")
 p.evaluate("window.PracticaEditorReady()")
 p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor')
 import base64
 out=p.evaluate("""async ()=>{
 const a=PulsoPianoEditor,raw=PracticaScoreFiles.blankPiano({measures:105,title:'QA',author:'QA',tempoText:'Moderately',bpm:96});
 const model=a.parse(raw);
 if(!raw.includes('font-size="10"')||!raw.includes('Moderately')||raw.includes('metronome')||model.measure(0).tempo!==96)throw Error('Tempo or author');
 a.applyTempo(model.measure(0),100,0,'half',0,'Lento');
 if(model.measure(0).node.querySelector('metronome')||model.measure(0).node.querySelector('sound').getAttribute('tempo')!=='200')throw Error('Half note');
 const engrave=PracticaEngraving;
 for(const m of model.measures)a.addNote(m,{midi:60+(m.index%4),staff:1,voice:'1',onset:0,duration:m.div});
 engrave.setChord(model.measure(0),0,engrave.parseChord('Am7/G'));
 if(engrave.readChord(model.measure(0),0)!=='Am7/G')throw Error('Harmony');
 let draft=a.serialize(model);
 const data=await PulsoEngrave.exportDraft(a.fillScoreRests(draft),'mscz');
 window.qaExport=data;
 const style=new TextDecoder().decode(await PulsoImport.nativeStyle(new Uint8Array(await data.arrayBuffer())));
 if(!style.includes('<composerFontSize>10</composerFontSize>')||!style.includes('<pageWidth>8.19882</pageWidth>'))throw Error('MSS');
 const native=new TextDecoder().decode(await PulsoImport.nativeScoreXml(new Uint8Array(await data.arrayBuffer()),'test.mscz'));
 if(native.includes('vspacerFixed'))throw Error('Vertical spacer');
 const expected=await (await fetch('score-default.mss')).text();
 if(style!==expected||/<Score>/.test(expected))throw Error('Incomplete default style');
 const pdf=await PulsoEngrave.exportDraft(draft,'pdf');
 if(!((await pdf.slice(0,5).text())==='%PDF-'))throw Error('Invalid editor PDF');
 const orch=PracticaEditorWorkspace.addTrack(draft,'flute');
 const doc=new DOMParser().parseFromString(orch.xml,'application/xml');
 if(doc.querySelector('part').id!==orch.id||doc.querySelector('score-part').id!==orch.id)throw Error('Part order');
 const projection=PracticaMusic.project(new TextEncoder().encode(draft.replace('<fifths>0','<fifths>2').replace('</note>','<lyric><text>QA</text></lyric></note>')),{toC:true,hideLyrics:true});
 if(new TextDecoder().decode(projection).includes('<lyric>'))throw Error('Printed lyrics');
 window.qa=await PracticaEditorWorkspace.open({xml:draft,initialStaff:1,onSave:async v=>{window.qaSaved=v}});
 return [data.size,native.includes('Lento'),native.includes('<Harmony>')];
 }""")
 print('Native',out,errors)
 d=p.locator('.pse-piano-dialog[open]');d.wait_for()
 d.locator('button[aria-label="Partitura"]').first.click()
 d.locator('.pse-native-staff svg').first.wait_for(timeout=40000)
 for mode in ('pages','systems','line'):
  d.locator('.pse-layout-mode').select_option(mode)
  p.wait_for_function("""mode=>{const el=document.querySelector('.pse-native-staff');return !el.hasAttribute('aria-busy')&&(mode==='line'?!el.querySelector('.pse-page-stack'):el.querySelector('.pse-page-stack svg'))}""",arg=mode,timeout=40000)
  count=d.locator('.pse-native-staff svg').count();print(mode,count,errors)
  if mode!='line':assert count>1
  d.locator('button[title="Ampliar partitura"]').click()
  d.locator('.pse-notation-primary button[title="Restablecer zoom"]').click()
 assert not errors,errors
 d.get_by_role('button',name='Cerrar editor',exact=True).click();d.wait_for(state='hidden')
 original=p.evaluate("""async ()=>{
  const file=new File([qaExport],'original.mscz');
  const opened=await PulsoScanBridge.openEditable(file);
  await PracticaEditorWorkspace.open({...opened,preferBars:true,onSave:async()=>{},onExportNative:({xml})=>PulsoEngrave.exportDraft(xml,'mscz')});
  return btoa(new Uint8Array(await file.arrayBuffer()).reduce((s,c)=>s+String.fromCharCode(c),''));
 }""")
 for edited in (False,True):
  d.locator('.pse-file-menu').first.click()
  if edited:p.locator('.pse-local-panel[open] input').first.fill('Edición QA')
  save=p.get_by_role('button',name='MuseScore (.mscz)',exact=True)
  if not save.is_visible():p.locator('.pse-local-panel[open] summary').last.click()
  with p.expect_download(timeout=30000) as ev:save.click()
  content=ev.value.path().read_bytes()
  assert content.startswith(b'PK') and (content!=base64.b64decode(original))==edited
  if edited:
   from zipfile import ZipFile
   with ZipFile(ev.value.path()) as archive:
    assert 'Edición QA' in archive.read('score.mscx').decode()
 assert not errors,errors
 print('PASS byte-exact clean export, native title change')
 b.close()
