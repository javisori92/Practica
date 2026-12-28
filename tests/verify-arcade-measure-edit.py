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

def part(id,octave):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
 return f'<part id="{id}">'+''.join(f'<measure number="{i+1}">'+(attrs if not i else '')+note('CDEFGAB'[i%7],octave,4).replace('quarter','whole')+'</measure>' for i in range(10))+'</part>'
score='<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Flute</part-name></score-part><score-part id="P2"><part-name>Trumpet</part-name></score-part></part-list>'+part('P1',5)+part('P2',4)+'</score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html)
 for f in files+['voice-track.js']:shutil.copyfile(base/f,root/f)
 for f in ['arcade-sequencer.js','arcade-sequencer.css']:shutil.copyfile(edited/f,root/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(844,390),(820,1180),(1440,900)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(url);pg.set_default_timeout(10000)
  pg.evaluate("""xml=>{window.score=xml;window.saved=null;const file=new File([xml],'original.musicxml');PulsoImport.read(file).then(async p=>{await openVoiceEditor(xml,{initialTitle:p.title,startCustom:true,initialTrackId:PracticaVoiceTrack.choices(p)[0].id,onSave:v=>window.saved=v});});}""",score)
  dlg=pg.locator('.as-dialog');dlg.wait_for();pg.on('dialog',lambda d:d.accept())
  def tap(button):button.click()
  def bar(i):
   tl=dlg.locator('.as-timeline');tl.evaluate('(e,i)=>{e.scrollLeft=Math.max(0,(i-1)*192-30);}',i);pg.wait_for_timeout(120)
   btn=dlg.get_by_role('button',name=f'Compás {i}',exact=True)
   btn.click()
  def wait_status(value):
   pg.wait_for_function("(s)=>document.querySelector('.as-status').textContent.includes(s)",arg=value)
  tap(dlg.get_by_role('button',name='Seleccionar todas las pistas'))
  tap(dlg.get_by_role('button',name='Seleccionar compases'))
  bar(2);bar(3)
  assert dlg.locator('.as-measure[aria-pressed=true]').count()>=3
  tap(dlg.get_by_role('button',name='Copiar',exact=True));wait_status('2 compases copiados')
  bar(5);bar(6);tap(dlg.get_by_role('button',name='Repetir compases seleccionados',exact=True));wait_status('Compases insertados');tap(dlg.get_by_role('button',name='Deshacer'));wait_status('Cambio deshecho')
  bar(5);tap(dlg.get_by_role('button',name='Pegar',exact=True))
  tap(pg.get_by_role('button',name='Pegar y reemplazar',exact=True));wait_status('Compases reemplazados')
  tap(dlg.get_by_role('button',name='Deshacer'));wait_status('Cambio deshecho')
  tap(dlg.get_by_role('button',name='Rehacer'));wait_status('Cambio rehecho')
  bar(7);tap(dlg.get_by_role('button',name='Pegar',exact=True));tap(pg.get_by_role('button',name='Pegar e insertar',exact=True));wait_status('Compases insertados')
  # Remove inserted two measures, undo deletion, then save insertion.
  bar(7);bar(8);tap(dlg.get_by_role('button',name='Borrar',exact=True));tap(pg.get_by_role('button',name='Eliminar compases de toda la obra',exact=True));wait_status('Compases eliminados')
  tap(dlg.get_by_role('button',name='Deshacer'));wait_status('Cambio deshecho')
  tap(dlg.get_by_role('button',name='Guardar versión Arcade',exact=True));pg.wait_for_function('saved!==null',timeout=8000)
  res=pg.evaluate("""async()=>{const p=await PulsoImport.read(new File([saved.xml],'final.musicxml')),cfg=PracticaVoiceTrack.readMetadata(saved.xml,p);return {end:p.notation.end,measures:p.notation.measureStarts.length,tracks:PracticaVoiceTrack.choices(p).map(r=>[r.t.xmlPart,r.t.notes.map(n=>[n.midi,n.beat,n.duration])]),cuts:cfg.cuts.map(c=>[c.midi,c.lo])}}""")
  # Source measures 2,3 (D,E) replace 5,6; insert them before original 7.
  pitches=[0,2,4,5,2,4,2,4,11,0,2,4]
  assert res['end']==48 and res['measures']==12,res
  for id,ns in res['tracks']:
   low=60 if id=='P2' else 72
   assert ns==[[low+m,i*4,4] for i,m in enumerate(pitches)],(id,ns)
  assert sorted(res['cuts'])==sorted([[72+m,i*4] for i,m in enumerate(pitches)]),res
  assert not errors,errors;print(f'PASS {w}×{h}: all-track measures replace, insert, delete, undo/redo; exact source and Arcade note/cut provenance.',flush=True);pg.close()
 b.close();server.shutdown()
