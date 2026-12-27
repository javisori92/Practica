"""Real score parser and editor entry from ensemble import, synthetic source fixture."""
import sys,tempfile,threading,http.server,functools,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(sys.argv[1]);edited=Path(__file__).resolve().parents[1]/'dist';exe=sys.argv[2];s=(base/'index.html').read_text()
i=s.index('globalThis.PulsoImport=');parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
i=s.index('async function principalImportDecision(p)');start=i
# actual selection modal and editor wrapper
selection=s[start:s.index('async function openEditableFile',i)]
print(selection[:100],flush=True)
files=['score-editor.css','piano-score-editor.js']; html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="score-editor.css"><link rel="stylesheet" href="editor-tracks.css"><script>'+parser+'</script><script src="piano-score-editor.js"></script><script src="voice-track.js"></script><script>const item=(tag,text,cls)=>{let e=document.createElement(tag);e.textContent=text||"";e.className=cls||"";return e},btn=(text,fn,cls)=>{let b=item("button",text,cls);b.onclick=fn;return b};const sourcePitchTranspose=(p,t)=>t.transpose||0,adaptedKey=k=>k;'+selection+'</script>'
def note(step,octave,dur=1,chord=False):
 return '<note>'+('<chord/>' if chord else '')+f'<pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>{dur}</duration><type>quarter</type></note>'
def part(id,pattern):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
 return f'<part id="{id}">'+''.join(f'<measure number="{i+1}">'+(attrs if not i else '')+pattern+'</measure>' for i in range(10))+'</part>'
score='<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Flute</part-name></score-part><score-part id="P2"><part-name>Trumpet</part-name></score-part></part-list>'+part('P1',note('C',5)+note('E',5,chord=True)+note('D',5)+note('F',5)+note('G',5))+part('P2',note('A',4)+note('B',4)+note('C',5)+note('D',5))+'</score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html)
 for f in files:shutil.copyfile(base/f,root/f)
 for f in ['voice-track.js','editor-tracks.css']:shutil.copyfile(edited/f,root/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 for w,h in [(320,568),(360,800),(390,844),(412,915),(844,390),(915,412),(600,960),(768,1024),(1024,768),(1280,800),(700,500),(1440,900)]:
  pg=b.new_page(viewport={'width':w,'height':h});errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(url)
  pg.evaluate('''xml=>{window.score=xml;window.saved=null;const file=new File([xml],'original.musicxml');PulsoImport.read(file).then(async p=>{const choice=await principalImportDecision(p);if(choice?.edit)await openVoiceEditor(xml,{initialTitle:p.title,startCustom:true,initialTrackId:choice.trackId,onSave:v=>window.saved=v});});}''',score)
  pg.get_by_role('button',name='Personalizar melodía').click();dlg=pg.locator('.pse-tracks-dialog');dlg.wait_for();pg.on('dialog',lambda d:d.accept())
  # Explicit single-note lower member of a chord: only that selected source event becomes reserved.
  dlg.get_by_role('button',name='Flute, compás 1, 5 notas').click()
  dlg.get_by_role('button',name='Do 5 · C1').click()
  dlg.get_by_role('button',name='Copiar nota seleccionada').click()
  assert '1 notas' in dlg.inner_text()
  # Select a two-measure span of another track.
  dlg.get_by_role('button',name='Trumpet, compás 2, 4 notas').click()
  dlg.get_by_role('button',name='Ampliar intervalo').click()
  dlg.get_by_role('button',name='Trumpet, compás 3, 4 notas').click()
  dlg.get_by_role('button',name='Copiar compases a la melodía').click()
  assert '9 notas' in dlg.inner_text()
  # Verify fixed header/footer and no overall horizontal overflow.
  result=dlg.evaluate('''e=>{const r=e.getBoundingClientRect(),top=e.querySelector('.pse-tracks-header').getBoundingClientRect(),bottom=e.querySelector('.pse-record-actions').getBoundingClientRect(),body=e.querySelector('.pse-tracks-body');return {r:[r.left,r.right,r.top,r.bottom],head:top.top,foot:bottom.bottom,horizontal:body.scrollWidth>body.clientWidth+1}}''')
  assert result['r'][0]>=-1 and result['r'][1]<=w+1 and result['r'][2]>=-1 and result['r'][3]<=h+1 and result['head']>=-1 and result['foot']<=h+1 and not result['horizontal'],result
  dlg.get_by_role('button',name='Siguiente').click();assert 'Compases 9–10 de 10' in dlg.inner_text()
  dlg.get_by_role('button',name='Guardar en repertorio').click();pg.wait_for_function('saved!==null',timeout=3000)
  result=pg.evaluate('''async()=>{const p=await PulsoImport.read(new File([saved.xml],'final.musicxml'));const config=PracticaVoiceTrack.readMetadata(saved.xml,p);const rows=PracticaVoiceTrack.choices(p);const cuts=PracticaVoiceTrack.cutTracks(p,rows.map(r=>r.t).filter(t=>t.xmlPart!=='PraticaArcadeMelody'),config);return {count:config.cuts.length,first:config.cuts[0]?.midi,guide:rows.find(r=>r.id===config.trackId).t.notes.length,flute:cuts[0].notes.length,trumpet:cuts[1].notes.length}}''')
  assert result=={'count':9,'first':72,'guide':9,'flute':49,'trumpet':32},result
  assert not errors,errors;print(f'PASS {w}×{h}: selected exact chord note + measure range, original accompaniment preserved, viewport footer/header, page controls, save metadata',flush=True);pg.close()
 b.close();server.shutdown()
