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

 for w,h in [(320,568),(390,844),(844,390),(768,1024),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=w<1000,is_mobile=w<1000);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(url);pg.set_default_timeout(7000)
  pg.evaluate("""xml=>{window.score=xml;window.saved=null;const file=new File([xml],'original.musicxml');PulsoImport.read(file).then(async p=>{const choice=await principalImportDecision(p);if(choice?.edit)await openVoiceEditor(xml,{initialTitle:p.title,startCustom:true,initialTrackId:choice.trackId,onSave:v=>window.saved=v});});}""",score)
  pg.get_by_role('button',name='Personalizar melodía').click();dlg=pg.locator('.as-dialog');dlg.wait_for();roll=dlg.locator('.as-roll')
  def values():
   return roll.evaluate("""e=>({px:parseFloat(e.querySelector('.as-grid-canvas').style.getPropertyValue('--as-beat')),row:parseFloat(e.querySelector('.as-grid-canvas').style.getPropertyValue('--as-row'))})""")
  before=values();dlg.get_by_role('combobox',name='Eje de zoom').select_option('pitch');dlg.get_by_role('button',name='Ampliar zoom').click();after=values()
  assert after['px']==before['px'] and after['row']>before['row'],(before,after)
  dlg.get_by_role('combobox',name='Eje de zoom').select_option('time');dlg.get_by_role('button',name='Ampliar zoom').click();both=values();assert both['px']>after['px'] and both['row']==after['row'],(after,both)
  dlg.get_by_role('button',name='Seleccionar todas las pistas').click()
  assert dlg.locator('.as-vis[aria-pressed=true]').count()==3
  dlg.get_by_role('button',name='Deseleccionar todas las pistas').click()
  assert dlg.locator('.as-vis[aria-pressed=true]').count()==0 and dlg.locator('.as-note').count()==0
  assert dlg.get_by_role('button',name='Reproducir').is_disabled()
  dlg.get_by_role('button',name='Escuchar conjunto o pistas seleccionadas').click()
  assert dlg.get_by_role('button',name='Reproducir').is_enabled()
  dlg.get_by_role('button',name='Escuchar conjunto o pistas seleccionadas').click()
  dlg.get_by_role('button',name='Mostrar Flute junto a otras pistas').click();assert dlg.locator('.as-vis[aria-pressed=true]').count()==1
  dlg.get_by_role('button',name='Mostrar Trumpet junto a otras pistas').click();assert dlg.locator('.as-vis[aria-pressed=true]').count()==2
  if w==390:
   pg.evaluate("""()=>{window.tones=[];window.PulsoTimbres={prepare:async()=>{},activeBank:()=> 'msbasic',play:(c,m,t,d,a,b,z,g,inst)=>{tones.push([m,inst]);return {o:{stop(){},disconnect(){}},v:{disconnect(){}}}}}}""")
   dlg.get_by_role('button',name='Flute',exact=True).click()
   dlg.get_by_role('button',name='Reproducir').click();pg.wait_for_function('tones.length>0');dlg.get_by_role('button',name='Pausar').click();assert len(set(x[1] for x in pg.evaluate('tones')))==1,pg.evaluate('tones')
   dlg.get_by_role('button',name='Detener').click();pg.evaluate('tones=[]')
   dlg.get_by_role('button',name='Escuchar conjunto o pistas seleccionadas').click()
   dlg.get_by_role('button',name='Reproducir').click();pg.wait_for_function('new Set(tones.map(n=>n[1])).size>=2');dlg.get_by_role('button',name='Pausar').click()
   dlg.get_by_role('button',name='Detener').click();dlg.get_by_role('button',name='Escuchar conjunto o pistas seleccionadas').click()
  dlg.get_by_role('button',name='Melodía Arcade',exact=True).click()
  # Select a group via real top measure selection.
  dlg.get_by_role('button',name='Melodía Arcade, Compás 1',exact=True).click()
  up=dlg.get_by_role('button',name='Subir selección una octava',exact=True);down=dlg.get_by_role('button',name='Bajar selección una octava',exact=True)
  assert up.is_enabled() and down.is_enabled()
  up.click();assert '4 notas desplazadas' in dlg.locator('.as-status').inner_text()
  assert down.is_enabled();down.click();assert '4 notas desplazadas' in dlg.locator('.as-status').inner_text()
  dlg.get_by_role('button',name='Deshacer').click();dlg.get_by_role('button',name='Deshacer').click()
  # More menu must win hit testing over the ruler/roll at every menu button.
  dlg.locator('.as-more summary').click()
  menu=dlg.locator('.as-menu');assert menu.is_visible()
  checks=menu.evaluate("""e=>[...e.querySelectorAll('button')].map(b=>{let r=b.getBoundingClientRect();return {text:b.textContent,visible:r.x>=0&&r.right<=innerWidth+1&&r.y>=0&&r.bottom<=innerHeight+1,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===b}})""")
  assert all(c['visible'] and c['hit'] for c in checks),checks
  assert dlg.locator('.as-footer').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
  dlg.locator('.as-more summary').click()
  dlg.get_by_role('button',name='Melodía Arcade, Compás 1',exact=True).click()
  dlg.screenshot(path='/tmp/arcade134-'+str(w)+'.png')
  if w==390:
   dlg.get_by_role('button',name='Subir selección una octava',exact=True).click()
   dlg.get_by_role('button',name='Guardar versión Arcade',exact=True).click();pg.wait_for_function('saved!==null')
   notes=pg.evaluate('''async()=>{const p=await PulsoImport.read(new File([saved.xml],'final.musicxml'));const c=PracticaVoiceTrack.readMetadata(saved.xml,p);return PracticaVoiceTrack.choices(p).find(r=>r.id===c.trackId).t.notes.slice(0,4).map(n=>n.midi)}''')
   assert notes==[81,83,84,86],notes
  assert not errors,errors;print(f'PASS {w}×{h}: independent controls, all/none and individual selection, audition mode, group octaves + undo, menu in foreground',flush=True);pg.close()
 b.close();server.shutdown()
