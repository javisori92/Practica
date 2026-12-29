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

 native=p.evaluate("""async()=>{const a=PulsoPianoEditor,s=a.parse(qaPedalXml);for(const [i,m] of s.measures.entries()){m.node.querySelectorAll('direction:has(pedal)').forEach(e=>e.remove());const r=m.notes.find(n=>n.rest&&n.staff===2);if(!r)throw Error('no LH rest');let before=r.node;for(let t=0;t<4;t++){let types=i===0?t===0?['start']:t===2?['stop','start']:[]:t===0?['stop']:t===1?['start']:t===3?['stop']:[];for(const type of types){const d=s.doc.createElement('direction');d.setAttribute('placement','below');d.innerHTML='<direction-type><pedal type="'+type+'" line="yes"/></direction-type><staff>2</staff>';m.node.insertBefore(d,before);}const n=s.doc.createElement('note');n.innerHTML='<pitch><step>G</step><octave>3</octave></pitch><duration>'+m.div+'</duration><voice>2</voice><type>quarter</type><staff>2</staff>';m.node.insertBefore(n,before);}before.remove();}const blob=await PulsoEngrave.exportDraft(a.serialize(s),'mscz'),raw=new Uint8Array(await blob.arrayBuffer()),xml=await PulsoImport.nativeScoreXml(raw,'qa.mscz'),doc=new DOMParser().parseFromString(new TextDecoder().decode(xml),'application/xml');let result=[...doc.querySelectorAll('Pedal')].map(e=>e.outerHTML);window.qaRaw=raw;const converted=await PulsoEngrave.convertMuseScore(new File([raw],'qa.mscz')),text=await converted.text(),parsed=new DOMParser().parseFromString(text,'application/xml');window.qaConv=text;return {times:PulsoPianoEditor.writtenPedalSpans(PulsoPianoEditor.parse(text)).map(x=>[x.start,x.end]),pedals:result,converted:[...parsed.querySelectorAll('pedal')].map(e=>[e.closest('measure').getAttribute('number'),e.closest('direction').outerHTML]),measureCount:doc.querySelectorAll('Score > Staff > Measure').length};}""")

 print('raw pedal native times',native['times'],flush=True)
 assert native['times']==[[0,2],[2,4],[5,7]]
 result=p.evaluate("""async()=>{const raw=qaRaw,xml=qaConv,parsed=await PulsoImport.read(new File([xml],'qa.musicxml'));const get=async(id,format,bytes)=>{const piece={...parsed,id};await PulsoEngrave.remember(id,{format,bytes,notation:parsed.notation,originalFile:{name:'qa.mscz',bytes:raw}});const host=document.createElement('div');document.body.append(host);const ok=await PulsoEngrave.preview(piece,null,host);const svg=new DOMParser().parseFromString(await (await fetch(host.querySelector('img').src)).text(),'image/svg+xml').documentElement;return {ok,kind:host.dataset.pageSourceKind,signs:svg.querySelectorAll('[data-practica-pedal-sign]').length,notches:svg.querySelectorAll('[data-practica-pedal-hook]').length,noteGeometry:[...svg.querySelectorAll('path.Note,polyline.StaffLines,path.Clef,path.TimeSig')].map(e=>[e.getAttribute('class'),e.getAttribute('d'),e.getAttribute('transform'),e.getAttribute('points')]),box:svg.getAttribute('viewBox')};};return [await get('qa-native-fixed','musicxml',new TextEncoder().encode(xml)),await get('qa-native-baseline','mscz',raw)];}""")
 fixed,baseline=result
 print('native corrected',fixed['signs'],fixed['notches'],'baseline',baseline['signs'],baseline['notches'],'layout equality',fixed['noteGeometry']==baseline['noteGeometry'],flush=True)
 assert fixed['ok'] and fixed['kind']=='native' and fixed['signs']==2 and fixed['notches']==1
 assert baseline['ok'] and baseline['signs']==0 and baseline['notches']==0
 assert fixed['noteGeometry']==baseline['noteGeometry'] and fixed['box']==baseline['box']
 print('PASS actual .mscz native preview and original geometry unchanged',flush=True)
 fallback=p.evaluate("""async()=>{const blob=await PulsoEngrave.exportDraft(qaPedalXml,'mscz'),raw=new Uint8Array(await blob.arrayBuffer()),converted=await PulsoEngrave.convertMuseScore(new File([raw],'ambiguous.mscz')),text=await converted.text(),piece=await PulsoImport.read(new File([text],'ambiguous.musicxml'));piece.id='qa-native-ambiguous';await PulsoEngrave.remember(piece.id,{format:'musicxml',bytes:new TextEncoder().encode(text),notation:piece.notation,originalFile:{name:'ambiguous.mscz',bytes:raw}});const host=document.createElement('div');document.body.append(host);const ok=await PulsoEngrave.preview(piece,null,host);const svg=new DOMParser().parseFromString(await (await fetch(host.querySelector('img').src)).text(),'image/svg+xml');return [ok,svg.querySelectorAll('[data-practica-pedal-sign]').length,svg.querySelectorAll('polyline.PedalSegment').length];}""")
 assert fallback[0] and fallback[1]==0 and fallback[2]>0,fallback
 print('PASS ambiguous conversion retains native authored ink untouched',flush=True)
 b.close()
server.shutdown()
