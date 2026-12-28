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

score=score.replace('</measure><measure number="5">','<barline location="right"><repeat direction="backward"/></barline></measure><measure number="5">')
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html)
 for f in files+['voice-track.js']:shutil.copyfile(base/f,root/f)
 for f in ['arcade-sequencer.js','arcade-sequencer.css']:shutil.copyfile(edited/f,root/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 pg=b.new_page(viewport={'width':820,'height':1180},has_touch=True,is_mobile=True);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(url);pg.set_default_timeout(10000)
 pg.evaluate("""xml=>{window.score=xml;window.saved=null;const file=new File([xml],'original.musicxml');PulsoImport.read(file).then(async p=>{await openVoiceEditor(xml,{initialTitle:p.title,startCustom:true,initialTrackId:PracticaVoiceTrack.choices(p)[0].id,onSave:v=>window.saved=v});});}""",score)
 dlg=pg.locator('.as-dialog');dlg.wait_for();pg.on('dialog',lambda d:d.accept())
 def wait_status(value):
  pg.wait_for_function("(s)=>document.querySelector('.as-status').textContent.includes(s)",arg=value)
 dlg.get_by_role('button',name='Seleccionar todas las pistas').click()
 dlg.get_by_role('button',name='Seleccionar compases').click()
 dlg.get_by_role('button',name='Compás 2',exact=True).click()
 assert dlg.get_by_role('button',name='Repetir compases seleccionados',exact=True).count()==0
 dlg.get_by_role('button',name='Flute',exact=True).click();dlg.get_by_role('button',name='Seleccionar compases').click();dlg.get_by_role('button',name='Compás 2',exact=True).click();assert dlg.get_by_role('button',name='Borrar',exact=True).is_disabled()
 assert dlg.get_by_role('button',name='Deshacer').is_disabled()
 dlg.get_by_role('button',name='Guardar versión Arcade',exact=True).click();pg.wait_for_function('saved!==null',timeout=8000)
 res=pg.evaluate("""async()=>{const p=await PulsoImport.read(new File([saved.xml],'final.musicxml')),doc=new DOMParser().parseFromString(saved.xml,'application/xml');return {end:p.notation.end,measures:p.notation.measureStarts.length,repeats:doc.querySelectorAll('repeat').length}}""")
 assert res=={'end':40,'measures':10,'repeats':2},res
 assert not errors,errors;print('PASS source parts remain read-only without mutation or undo history; original repeats survive save.',flush=True)
 b.close();server.shutdown()
