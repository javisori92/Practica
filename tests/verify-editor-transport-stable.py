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
score='<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Flute</part-name></score-part><score-part id="P2"><part-name>Trumpet</part-name></score-part></part-list>'+part('P1',note('C',5)+note('E',5,chord=True)+note('D',5)+note('F',5)+note('G',5))+part('P2',note('A',4)+note('B',4)+note('C',5)+note('D',5))+'</score-partwise>'

with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html)
 for f in files:shutil.copyfile(base/f,root/f)
 for f in ['voice-track.js','arcade-sequencer.js','arcade-sequencer.css']:shutil.copyfile(edited/f,root/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])


 for w,h in [(320,568),(375,667),(390,844),(844,390),(768,1024),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=w<1000,is_mobile=w<1000);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(url);pg.set_default_timeout(7000)
  pg.evaluate("""xml=>{window.score=xml;window.saved=null;const file=new File([xml],'original.musicxml');PulsoImport.read(file).then(async p=>{const choice=await principalImportDecision(p);if(choice?.edit)await openVoiceEditor(xml,{initialTitle:p.title,startCustom:true,initialTrackId:choice.trackId,onSave:v=>window.saved=v});});}""",score)
  pg.get_by_role('button',name='Personalizar melodía').click();dlg=pg.locator('.as-dialog');dlg.wait_for();bar=dlg.locator('.as-transport')
  def geometry():
   return bar.evaluate("""e=>({children:[...e.children].map(c=>{let r=c.getBoundingClientRect();return [r.x,r.y,r.width,r.height]}),fits:e.scrollWidth<=e.clientWidth+1,visible:[...e.children].every(c=>{let r=c.getBoundingClientRect(),a=e.getBoundingClientRect();return r.left>=a.left-1&&r.right<=a.right+1})})""")
  before=geometry();assert before['fits'] and before['visible'],before
  for s in ['C. 1 · 1','C. 10 · 4.99','C. 113 · 12.75','C. 1234 · 12.99']:
   dlg.locator('.as-position').evaluate('(e,s)=>e.textContent=s',s)
   after=geometry();assert after==before,(s,before,after)
  pg.evaluate("""()=>{window.PulsoTimbres={prepare:async()=>{},activeBank:()=> 'msbasic',play:()=>({o:{stop(){},disconnect(){}},v:{disconnect(){}}})}}""")
  dlg.get_by_role('button',name='Reproducir').click();pg.wait_for_function("document.querySelector('.as-position').textContent!=='C. 1234 · 12.99'")
  for _ in range(8):
   pg.wait_for_timeout(100);assert geometry()==before,(before,geometry())
  dlg.get_by_role('button',name='Pausar').click();dlg.get_by_role('button',name='Escuchar conjunto o pistas seleccionadas').click();assert geometry()==before
  assert not errors,errors;print(f'PASS {w}×{h}: static control x/y/width/height, long labels, playback and change of listening mode',flush=True);pg.close()
 b.close();server.shutdown()
