"""Synthetic native edits and fallback. Run with browser path and built dist directory."""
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
 report=p.evaluate("""async ()=>{
 const g=PracticaEngraving,ed=PracticaNativeEdits,e=PulsoPianoEditor,api=PulsoEngrave;
 const model=e.parse(PracticaScoreFiles.blankPiano({measures:2,title:'QA',tempoText:'Moderately',bpm:96}));
 e.addNote(model.measure(0),{staff:1,voice:'1',onset:0,midi:60,duration:model.measure(0).div});
 g.setChord(model.measure(0),0,g.parseChord('C'));
 const before=e.fillScoreRests(e.serialize(model)),blob=await api.exportDraft(before,'mscz');
 const bytes=async b=>new Uint8Array(await b.arrayBuffer());
 const source=async b=>new DOMParser().parseFromString(new TextDecoder().decode(await PulsoImport.nativeScoreXml(await bytes(b),'qa.mscz')),'application/xml');
 const native=await source(blob),note=native.querySelector('Note'),h=native.querySelector('Harmony');
 native.documentElement.setAttribute('version','4.70');
 const label=native.createElement('harmonyInfo');
 for(const k of ['root','name'])if(h.querySelector(k))label.append(h.querySelector(k));
 h.append(label);
 const eid=native.createElement('eid');eid.textContent='keep-me';note.append(eid);
 const raw=new TextEncoder().encode(new XMLSerializer().serializeToString(native));
 const original=new Blob([PracticaWrittenHarmony.replaceNativeZip(await bytes(blob),raw)]);
 const changed=e.parse(before),m=changed.measure(0);
 m.node.querySelector('pitch > step').textContent='D';
 e.applyTempo(m,100,0,'half',0,'Lento');
 g.setChord(m,0,g.parseChord('Am7/G'));
 const next=e.editWrittenBoundary(e.serialize(changed),{kind:'page-break',boundary:1});
 const copy=await ed.patch(original,before,next,{title:'Revised'});
 if(!copy)throw Error('Compatible changes were not applied');
 const doc=await source(copy);
 const bad=next.replace('<duration>480</duration>','<duration>240</duration>');
 if(bad===next||await ed.patch(original,before,bad))throw Error('Structural change was discarded');
 const revert=await ed.patch(original,before,before);
 const style=async b=>new TextDecoder().decode(await PulsoImport.nativeStyle(await bytes(b)));
 const fallback=await ed.session(original,before,'QA').exportFile('mscz',bad,'QA',before,async()=>blob,()=>{});
 return {version:doc.documentElement.getAttribute('version'),eid:doc.querySelector('Note eid').textContent,
  midi:doc.querySelector('Note pitch').textContent,spelling:doc.querySelector('Note tpc').textContent,
  root:doc.querySelector('harmonyInfo root').textContent,bass:doc.querySelector('harmonyInfo bass').textContent,
  tempo:doc.querySelector('Tempo text').textContent,page:doc.querySelector('LayoutBreak subtype').textContent,
  original:revert===original&&(await source(original)).querySelector('Note pitch').textContent==='60',
  style:(await style(original))===(await style(copy))&&(await style(original))===(await style(fallback))};
 }""")
 print(report,errors)
 assert report==dict(version='4.70',eid='keep-me',midi='62',spelling='16',root='17',bass='15',tempo='Lento',page='page',original=True,style=True)
 assert not errors
 b.close()
