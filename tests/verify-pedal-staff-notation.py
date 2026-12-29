"""Native Ped. glyph + continuous angled re-pedal line, exact written/playback contents."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(90000)
 p.locator('input[name=name]').fill('QA Pedal');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
 if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
 p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor&&window.PulsoEngrave')
 data=p.evaluate("""async()=>{const a=PulsoPianoEditor;let score=a.parse(PracticaScoreFiles.blankPiano({title:'QA Pedal',measures:2}));
 for(let i=0;i<2;i++)for(let t=0;t<4;t++){let m=score.measure(i);a.addNote(m,{midi:60+t,staff:1,voice:'1',onset:t*m.div,duration:m.div});score=a.parse(a.serialize(score));}
 for(const [lo,hi] of [[0,2],[2,4],[5,7]]){a.setWrittenPedal(score,lo,hi);score=a.parse(a.serialize(score));}
 const xml=a.fillScoreRests(a.serialize(score));window.qaPedalXml=xml;
 const extract=svg=>({signs:svg.querySelectorAll('[data-practica-pedal-sign]').length,lines:[...svg.querySelectorAll('[data-practica-pedal-line]')].map(e=>({pts:e.getAttribute('points').split(/ +/).map(x=>x.split(',').map(Number)),hook:e.hasAttribute('data-practica-pedal-hook'),fill:e.getAttribute('fill')}))});
 const fresh=await PulsoEngrave.draftLayout(xml,true),svg=PulsoEngrave.draftContinuous(fresh).svg,view=extract(svg);
 const at=fresh.systems[0].measures.flatMap(m=>m.xAnchors.map(a=>[a.beat,a.x]));
 window.qaPedalView=svg;const original=await PulsoImport.read(new File([xml],'qa.musicxml')),expected=a.writtenPedalSpans(a.parse(xml)).map(x=>[x.start,x.end]);
 // Library page preview and PDF use the original stored notation.
 original.id='qa-pedal-notation';await PulsoEngrave.remember(original.id,{format:'musicxml',bytes:new TextEncoder().encode(xml),notation:original.notation});
 const host=document.createElement('div');document.body.append(host);const ok=await PulsoEngrave.preview(original,null,host);
 const page=new DOMParser().parseFromString(await (await fetch(host.querySelector('img').src)).text(),'image/svg+xml'),library=extract(page.documentElement);
 const pdf=await PulsoEngrave.exportWrittenPdf(original),sig=new TextDecoder().decode((await pdf.arrayBuffer()).slice(0,5));
 const unchanged=await PulsoImport.read(new File([xml],'qa.musicxml'));
 return {view,library,ok,sig,at,expected,playback:JSON.stringify(original.tracks)===JSON.stringify(unchanged.tracks),untouched:xml===window.qaPedalXml};}""")
 print(data,flush=True)
 assert data['view']['signs']==2 and data['view']['lines'][0]['hook'] and not data['view']['lines'][1]['hook']
 assert data['view']['lines'][0]['fill']=='none' and data['view']['lines'][1]['fill']=='none'
 assert data['view']['lines'][0]['pts'][-1][0]==data['view']['lines'][0]['pts'][-2][0]
 assert data['view']['lines'][0]['pts'][-1][1]<data['view']['lines'][0]['pts'][-2][1]
 anchors=dict(data['at']);first=data['view']['lines'][0]['pts'];second=data['view']['lines'][1]['pts']
 assert abs(first[2][0]-anchors[2])<0.1
 assert first[-1][0] < second[0][0]
 assert data['expected']==[[0,2],[2,4],[5,7]] and data['playback'] and data['untouched']
 assert data['ok'] and data['library']['signs']==2 and data['library']['lines'][0]['hook'],data['library']
 assert data['sig']=='%PDF-'
 # Actual editor's Partitura button uses the same native engraving repair.
 p.evaluate("()=>PulsoPianoEditor.open({xml:qaPedalXml,onSave:async()=>{}})")
 editor=p.locator('.pse-piano-dialog[open]');editor.wait_for()
 editor.locator('.pse-workspace-views').get_by_role('button',name='Partitura').click()
 host=editor.locator('.pse-native-staff');host.locator('[data-practica-pedal-sign]').first.wait_for()
 assert host.locator('[data-practica-pedal-sign]').count()==2
 assert host.locator('[data-practica-pedal-hook]').count()==1
 p.screenshot(path='/tmp/p184-pedal-editor.png')
 # Authored explicit change is interpreted identically on the visual copy.
 explicit=p.evaluate("""async()=>{const doc=new DOMParser().parseFromString(qaPedalXml,'application/xml'),marks=[...doc.querySelectorAll('pedal')];marks[1].closest('direction').remove();marks[2].setAttribute('type','change');const xml=new XMLSerializer().serializeToString(doc),fresh=await PulsoEngrave.draftLayout(xml,true),svg=fresh.pages[0];return [svg.querySelectorAll('[data-practica-pedal-sign]').length,svg.querySelectorAll('[data-practica-pedal-hook]').length];}""")
 assert explicit==[2,1],explicit
 p.evaluate("()=>document.body.replaceChildren(qaPedalView)");p.screenshot(path='/tmp/p184-pedal-final.png')
 assert not errors,errors
 print('PASS native continuous + library page auto pedal sign, repedal caret, separation and final hook; original playback identical; native PDF remains valid',flush=True)
 b.close()
server.shutdown()
