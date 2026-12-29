"""Actual native hairpin endpoints, compact append column, page breaks and printable vertical justification."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys,json
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(90000)
 p.locator('input[name=name]').fill('QA Layout');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
 if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
 p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor&&window.PracticaScoreFiles')
 r=p.evaluate("""async()=>{const a=PulsoPianoEditor;let s=a.parse(PracticaScoreFiles.blankPiano({title:'QA Layout',measures:16}));for(let i=0;i<16;i++){for(let j=0;j<4;j++){const m=s.measure(i);a.addNote(m,{midi:60+j,staff:1,voice:'1',onset:j*m.div,duration:m.div});s=a.parse(a.serialize(s));}}const base=a.fillScoreRests(a.serialize(s));window.qaBase=base;let res=[];
 const points=svg=>[...svg.querySelectorAll('polyline.HairpinSegment')].flatMap(e=>e.getAttribute('points').split(/ +/).map(x=>Number(x.split(',')[0])));
 const events=s=>s.measures.flatMap(m=>m.notes.filter(n=>!n.rest).map(n=>[m.index,n.at,n.duration,n.staff,n.midi]));
 for(const mode of ['bar','bars','notes','one']){const q=a.parse(base),before=events(q);if(mode==='bar')a.applyHairpin(q,1,1,1,'crescendo');else if(mode==='bars')a.applyHairpin(q,1,3,1,'diminuendo');else if(mode==='notes')a.applyNoteHairpin(q,[q.measure(1).notes[1],q.measure(2).notes[2]],'crescendo');else a.applyNoteHairpin(q,[q.measure(1).notes[1]],'diminuendo');const x=a.serialize(q),fresh=await PulsoEngrave.draftLayout(x,true),svg=PulsoEngrave.draftContinuous(fresh).svg,st=fresh.systems[0].measures[1],end=fresh.systems[0].measures[mode==='bars'?3:mode==='notes'?2:1];res.push({mode,from:Math.min(...points(svg)),to:Math.max(...points(svg)),st:st.x,end:end.x+end.sx,span:st.sx,same:JSON.stringify(events(a.parse(x)))===JSON.stringify(before),n:points(svg).length});}
 return res;}""")
 print('Native hairpin geometry',r,flush=True)
 for q in r: assert q['same'] and q['n']==4 and q['to']>q['from'] and q['from']>=q['st']-1 and q['to']<=q['end']+1,q
 assert r[0]['to']>r[0]['end']-r[0]['span']*.18 and r[1]['to']>r[1]['end']-r[1]['span']*.18,r
 assert r[2]['from']>r[2]['st']+r[2]['span']*.1 and r[2]['to']>r[2]['end']-r[2]['span']*.6,r
 assert r[3]['to']-r[3]['from']<r[3]['span']*.6,r
 # Export real native pages, verify sheet positions and actual library preview/PDF.
 result=p.evaluate("""async()=>{const a=PulsoPianoEditor;let xml=qaBase;for(const i of [4,8])xml=a.editWrittenBoundary(xml,{kind:'system-break',boundary:i});xml=a.editWrittenBoundary(xml,{kind:'page-break',boundary:12});window.qaPage=xml;
 const E=WebMscore,bytes=new TextEncoder().encode(xml),before=await E.load('musicxml',bytes.slice()),b=await before.measurePositions();before.destroy(false);
 const blob=await PulsoEngrave.exportDraft(xml,'mscz'),raw=new Uint8Array(await blob.arrayBuffer()),native=await PulsoImport.nativeScoreXml(raw,'score.mscz'),doc=new DOMParser().parseFromString(new TextDecoder().decode(native),'application/xml'),changed=await E.load('mscz',raw),c=await changed.measurePositions();changed.destroy(false);
 const group=x=>x.elements.filter((m,i,arr)=>!i||m.page!==arr[i-1].page||Math.abs(m.y-arr[i-1].y)>20).map(m=>[m.page,m.y,m.y+m.sy]);
 const piece=await PulsoImport.read(new File([xml],'qa.musicxml'));piece.id='qa-page-balance';await PulsoEngrave.remember(piece.id,{format:'musicxml',bytes,notation:piece.notation});
 const host=document.createElement('div');document.body.append(host);const ok=await PulsoEngrave.preview(piece,null,host);if(!ok||!host.querySelector('img'))throw Error('preview: '+host.textContent+'; spacers='+doc.querySelectorAll('vspacerFixed').length+'; before='+JSON.stringify(group(b))+'; after='+JSON.stringify(group(c)));const page1=new DOMParser().parseFromString(await (await fetch(host.querySelector('img').src)).text(),'image/svg+xml'),pdf=await PulsoEngrave.exportWrittenPdf(piece);window.qaPDF=[...new Uint8Array(await pdf.arrayBuffer())];return {before:group(b),after:group(c),height:c.pageSize.height,spacers:doc.querySelectorAll('vspacerFixed').length,ok,pages:host.querySelectorAll('img').length,pdf:pdf.size,previewLines:[...page1.querySelectorAll('polyline.StaffLines')].map(e=>Number(e.getAttribute('points').split(/[ ,]+/)[1])),sameX:c.elements.every((m,i)=>m.page===b.elements[i].page&&Math.abs(m.x-b.elements[i].x)<1&&Math.abs(m.sx-b.elements[i].sx)<1)};}""")
 print('Native export/layout',json.dumps(result),flush=True)
 assert result['spacers']==5 and result['sameX'] and result['ok'] and result['pages']==2 and result['pdf']>1000,result
 assert result['after'][2][2]>result['height']*.88 and result['after'][2][2]>result['before'][2][2]+400,result
 assert abs(result['after'][3][1]-result['before'][3][1])<1,result
 assert max(result['previewLines'])>result['height']*.85,result
 Path('/tmp/p184-balanced.pdf').write_bytes(bytes(p.evaluate('qaPDF')))
 p.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.qaSaved=v}})',p.evaluate('qaBase'))
 d=p.locator('.pse-piano-dialog[open]');d.wait_for()
 tail=d.locator('.pse-add-tail-head');body=d.locator('.pse-add-tail-body')
 r=tail.evaluate("e=>({w:e.getBoundingClientRect().width,background:getComputedStyle(e).backgroundColor})");assert 48<=r['w']<=115,r
 p.evaluate("document.documentElement.dataset.appearance='dark'");dark=tail.evaluate("e=>getComputedStyle(e).backgroundColor");assert dark!=r['background'],(r,dark)
 grid=d.locator('.pse-piano-grid');grid.evaluate('e=>e.scrollLeft=e.scrollWidth');body.locator('.pse-add-tail-plus').click();p.wait_for_function("document.querySelector('.pse-piano-grid').dataset.totalMeasures==='17'")
 d.get_by_role('button',name='Partitura',exact=True).click();host=d.locator('.pse-native-staff');host.locator('.editor-native-hit').first.wait_for()
 tools=d.locator('.pse-notation-tools');tools.get_by_role('button',name='Compases',exact=True).click();host.locator('[data-editor-measure="1"]').click();host.locator('[data-editor-measure="3"]').click()
 assert '2–4' in tools.locator('.pse-notation-hint').inner_text()
 tools.get_by_role('button',name='Crescendo',exact=True).click();host.locator('polyline.HairpinSegment').first.wait_for()
 line=host.locator('[data-editor-barline="5"]');line.focus();p.keyboard.press('Control+Enter');host.locator('.editor-native-hit').first.wait_for()
 d.locator('.pse-primary[aria-label^="Guardar"]').click();p.wait_for_function('window.qaSaved?.xml')
 saved=p.evaluate('qaSaved.xml');assert 'new-page="yes"' in saved and 'practica-auto-page-fill-v1' in saved and '<wedge' in saved
 assert not errors,errors
 print('PASS native range geometry, single-note regulator, multi-measure controls, page break shortcut, reduced gray tail with working add, preview and PDF',flush=True)
 b.close()
server.shutdown()
