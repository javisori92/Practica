"""Real score parser and editor entry from ensemble import, synthetic source fixture."""
import sys,tempfile,threading,http.server,functools,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(sys.argv[1]);edited=Path(__file__).resolve().parents[1]/'dist';exe=sys.argv[2];s=(base/'index.html').read_text()
i=s.index('globalThis.PulsoImport=');parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
i=s.index('async function principalImportDecision(p)');start=i
# actual selection modal and editor wrapper
selection=s[start:s.index('async function openEditableFile',i)]

j=s.index('function validMeter(v)');clock=s[s.rfind('(function(root)',0,j):s.index('</script>',s.index('root.PulsoTimeline=',j))]
back=s[s.index('function baseAccompanimentTracks('):s.index('// Temporary role is tied',s.index('function baseAccompanimentTracks('))]
chart=s[s.index('function arcadeSources(p)'):s.index('// The catalogue shows only marks',s.index('function arcadeSources(p)'))]
files=['piano-arcade.js','ensemble-mix.js']; html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="arcade-sequencer.css"><script>'+parser+'</script><script>'+clock+'</script><script src="piano-arcade.js"></script><script src="ensemble-mix.js"></script><script src="arcade-sequencer.js"></script><script src="voice-track.js"></script><script>const item=(tag,text,cls)=>{let e=document.createElement(tag);e.textContent=text||"";e.className=cls||"";return e},btn=(text,fn,cls)=>{let b=item("button",text,cls);b.onclick=fn;return b};const sourcePitchTranspose=(p,t)=>t.transpose||0,adaptedKey=k=>k;'+selection+back+chart+'</script>'
def note(step,octave,dur=1,chord=False):
 return '<note>'+('<chord/>' if chord else '')+f'<pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>{dur}</duration><type>quarter</type></note>'
def part(id,pattern):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
 return f'<part id="{id}">'+''.join(f'<measure number="{i+1}">'+(attrs if not i else '')+pattern+'</measure>' for i in range(10))+'</part>'
rest=lambda d:f'<note><rest/><duration>{d}</duration><type>quarter</type></note>'
score='<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Flute</part-name></score-part><score-part id="P2"><part-name>Trumpet</part-name></score-part></part-list>'+part('P1',note('C',5)+rest(3))+part('P2',rest(1)+note('C',5)+rest(2))+'</score-partwise>'


with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html)
 for f in files:shutil.copyfile(base/f,root/f)
 for f in ['voice-track.js','arcade-sequencer.js','arcade-sequencer.css']:shutil.copyfile(edited/f,root/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(1180,820)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(url);pg.set_default_timeout(7000)
  pg.evaluate("""async xml=>{window.score=xml;window.copied=null;window.saved=null;const p=await PulsoImport.read(new File([xml],'original.musicxml'));const row=PracticaVoiceTrack.choices(p)[0];await PracticaVoiceTrack.open({xml,initialTitle:p.title,startCustom:true,initialTrackId:row.id,onSave:v=>window.saved=v,onSaveFile:v=>{window.copied=v;return {message:'Copia guardada correctamente.'};},keepOpenAfterSave:true});}""",score)
  dlg=pg.locator('.as-dialog');dlg.wait_for();pg.on('dialog',lambda d:d.accept())
  n=dlg.locator('.as-note.as-arc[aria-label$="pulso 0"]').first;n.tap()
  dlg.locator('.as-more summary').tap()
  dlg.get_by_role('button',name='Repetir selección').tap()
  assert dlg.locator('.as-note.as-arc[aria-label$="pulso 1"]').count()==1
  dlg.locator('.as-more summary').tap();dlg.get_by_role('button',name='Repetir selección').tap()
  assert dlg.locator('.as-note.as-arc[aria-label$="pulso 2"]').count()==1
  dlg.get_by_role('button',name='Deshacer').tap()
  assert dlg.locator('.as-note.as-arc[aria-label$="pulso 2"]').count()==0
  dlg.locator('.as-more summary').tap();dlg.get_by_role('button',name='Exportar una copia…').tap()
  cd=pg.locator('.as-copy-dialog');cd.wait_for();cd.get_by_label('Título de la copia').fill('Melodía nueva')
  cd.get_by_role('button',name='Exportar copia').tap()
  pg.wait_for_function('window.copied!==null')
  assert dlg.is_visible() and pg.evaluate("saved===null && copied.title==='Melodía nueva'")
  check=pg.evaluate("""async()=>{const p=await PulsoImport.read(new File([copied.xml],'copy.musicxml'));const c=PracticaVoiceTrack.readMetadata(copied.xml,p),rows=PracticaVoiceTrack.choices(p);return {title:p.title,midi:rows.find(r=>r.id===c.trackId).t.notes.slice(0,3).map(n=>[n.midi,n.beat,n.duration]),cuts:c.cuts.map(x=>[x.trackId,x.lo]),sources:rows.filter(r=>r.id!==c.trackId).map(r=>r.t.notes.slice(0,2).map(n=>[n.midi,n.beat]))}}""")
  assert check['title']=='Melodía nueva' and check['midi'][:2]==[[72,0,1],[72,1,1]],check
  assert any(c[1]==0 for c in check['cuts']) and any(c[1]==1 for c in check['cuts']),check
  assert check['sources']==[[[72,0],[72,4]],[[72,1],[72,5]]],check
  assert dlg.locator('.as-title h2').inner_text()=='Test original'
  assert not errors,errors;print('PASS repeat and export-copy fallback with source tracks/cuts preserved',w,h,flush=True);pg.close()
 b.close();server.shutdown()
