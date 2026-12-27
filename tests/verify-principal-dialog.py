"""Real score parser and editor entry from ensemble import, synthetic source fixture."""
import sys,tempfile,threading,http.server,functools,shutil,re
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
files=['piano-arcade.js','ensemble-mix.js','ensemble-mix.css']; styles=''.join(re.findall(r'<style[^>]*>(.*?)</style>',s,flags=re.S)); html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+styles+'</style><link rel="stylesheet" href="arcade-sequencer.css"><link rel="stylesheet" href="ensemble-mix.css"><script>'+parser+'</script><script>'+clock+'</script><script src="piano-arcade.js"></script><script src="ensemble-mix.js"></script><script src="arcade-sequencer.js"></script><script src="voice-track.js"></script><script>const item=(tag,text,cls)=>{let e=document.createElement(tag);e.textContent=text||"";e.className=cls||"";return e},btn=(text,fn,cls)=>{let b=item("button",text,cls);b.onclick=fn;return b};const sourcePitchTranspose=(p,t)=>t.transpose||0,adaptedKey=k=>k;'+selection+back+chart+'</script>'
def note(step,octave,dur=1,chord=False):
 return '<note>'+('<chord/>' if chord else '')+f'<pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>{dur}</duration><type>quarter</type></note>'
def part(id,pattern):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
 return f'<part id="{id}">'+''.join(f'<measure number="{i+1}">'+(attrs if not i else '')+pattern+'</measure>' for i in range(10))+'</part>'
score='<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Flute</part-name></score-part><score-part id="P2"><part-name>Trumpet</part-name></score-part></part-list>'+part('P1',note('C',5)+note('E',5,chord=True)+note('D',5)+note('F',5)+note('G',5))+part('P2',note('A',4)+note('B',4)+note('C',5)+note('D',5))+'</score-partwise>'

with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html)
 for f in files:shutil.copyfile(base/f,root/f)
 for f in ['voice-track.js','arcade-sequencer.js','arcade-sequencer.css']:shutil.copyfile(edited/f,root/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])



 for w,h in [(320,568),(375,667),(390,844),(414,896),(844,390),(768,1024),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=w<1000,is_mobile=w<1000);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(url)
  pg.set_default_timeout(7000)
  for label,expected in [('Cancelar','null'),('Usar pista seleccionada','accept'),('Personalizar melodía','edit')]:
   pg.evaluate("""xml=>{window.result=undefined;PulsoImport.read(new File([xml],'original.musicxml')).then(p=>principalImportDecision(p)).then(v=>window.result=v)}""",score)
   dlg=pg.locator('.ensemble-principal-dialog[open]');dlg.wait_for()
   assert 'tocarán todos con el piano' in dlg.inner_text()
   assert dlg.locator('button').count()==3
   bounds=dlg.evaluate("""e=>{let d=e.getBoundingClientRect();return [...e.querySelectorAll('button')].map(b=>{let r=b.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {label:b.textContent,fits:r.left>=d.left-1&&r.right<=d.right+1&&b.scrollWidth<=b.clientWidth+1,visible:r.y>=0&&r.bottom<=innerHeight+1,hit:hit===b||b.contains(hit)}})}""")
   assert all(x['fits'] for x in bounds),bounds
   # At short landscape heights the dialog scrolls, so ensure each button is reachable.
   for btn in dlg.locator('button').all():
    btn.scroll_into_view_if_needed();assert btn.is_visible()
    assert btn.evaluate("""b=>{const r=b.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===b||b.contains(hit)}""")
   if label=='Cancelar' and w==414:dlg.screenshot(path='/tmp/practica135-principal-414.png')
   dlg.get_by_role('button',name=label,exact=True).click();pg.wait_for_function('result!==undefined')
   v=pg.evaluate('result');assert (v is None if expected=='null' else v['edit']==(expected=='edit')),v
  assert not errors,errors;print(f'PASS {w}×{h}: wording, three contained and reachable actions, correct cancel/use/edit outcome',flush=True);pg.close()
 b.close();server.shutdown()
