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
 return f'<part id="{id}">'+''.join(f'<measure number="{i+1}">'+(attrs if not i else '')+note('CDEFGAB'[i%7],octave,4).replace('quarter','whole')+'</measure>' for i in range(48))+'</part>'
score='<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Flute</part-name></score-part><score-part id="P2"><part-name>Trumpet</part-name></score-part></part-list>'+part('P1',5)+part('P2',4)+'</score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html)
 for f in files+['voice-track.js']:shutil.copyfile(base/f,root/f)
 for f in ['arcade-sequencer.js','arcade-sequencer.css']:shutil.copyfile(edited/f,root/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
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
  # Source tracks are readable/copyable but never structurally writable.
  tap(dlg.get_by_role('button',name='Flute',exact=True));tap(dlg.get_by_role('button',name='Seleccionar compases'))
  bar(2);bar(3);assert dlg.get_by_role('button',name='Borrar',exact=True).is_disabled()
  tap(dlg.get_by_role('button',name='Copiar',exact=True));wait_status('2 compases copiados')
  assert dlg.get_by_role('button',name='Pegar',exact=True).is_disabled()
  assert dlg.get_by_role('button',name='Repetir compases seleccionados',exact=True).count()==0
  tap(dlg.get_by_role('button',name='Melodía Arcade',exact=True))
  # The always-visible slider can navigate directly to measure 40, independent
  # of the playhead. Both timeline and piano roll track the same x coordinate.
  slider=dlg.get_by_role('slider',name='Desplazar por toda la partitura');slider.wait_for()
  assert slider.is_enabled();before=dlg.locator('.as-position').inner_text()
  # Native touch/mouse slider interaction, not only a script-set value.
  r=slider.bounding_box();x=r['x']+r['width']*.85;y=r['y']+r['height']/2
  if w<1300:pg.touchscreen.tap(x,y)
  else:pg.mouse.click(x,y)
  pg.wait_for_timeout(120);assert int(slider.input_value())>int(slider.get_attribute('max'))*.65
  slider.fill(str(39*192));pg.wait_for_timeout(120)
  assert dlg.locator('.as-quick-label').inner_text().startswith('C. 40'),dlg.locator('.as-quick-label').inner_text()
  assert dlg.locator('.as-position').inner_text()==before
  a=dlg.locator('.as-timeline').evaluate('e=>e.scrollLeft');z=dlg.locator('.as-roll').evaluate('e=>e.scrollLeft');assert abs(a-z)<=1,(a,z)
  slider.press('ArrowRight');pg.wait_for_timeout(80);assert dlg.locator('.as-quick-label').inner_text().startswith('C. 41')
  slider.press('Home');pg.wait_for_timeout(80);assert dlg.locator('.as-quick-label').inner_text().startswith('C. 1 /')
  slider.press('End');pg.wait_for_timeout(80);assert dlg.get_by_role('button',name='Compás 48',exact=True).is_visible()
  slider.fill(str(39*192));pg.wait_for_timeout(120)
  bar(40);tap(dlg.get_by_role('button',name='Pegar',exact=True));wait_status('Melodía pegada')
  tap(dlg.get_by_role('button',name='Deshacer'));wait_status('Cambio deshecho');tap(dlg.get_by_role('button',name='Rehacer'));wait_status('Cambio rehecho')
  tap(dlg.get_by_role('button',name='Seleccionar compases'));bar(41);tap(dlg.get_by_role('button',name='Borrar',exact=True));wait_status('Compases vaciados')
  tap(dlg.get_by_role('button',name='Deshacer'));wait_status('Cambio deshecho')
  tap(dlg.get_by_role('button',name='Guardar versión Arcade',exact=True));pg.wait_for_function('saved!==null',timeout=8000)
  res=pg.evaluate("""async()=>{const p=await PulsoImport.read(new File([saved.xml],'final.musicxml')),cfg=PracticaVoiceTrack.readMetadata(saved.xml,p);return {end:p.notation.end,measures:p.notation.measureStarts.length,tracks:PracticaVoiceTrack.choices(p).map(r=>[r.t.xmlPart,r.t.notes.map(n=>[n.midi,n.beat,n.duration])]),same:[...new DOMParser().parseFromString(score,'application/xml').querySelectorAll('score-partwise > part')].every(old=>old.isEqualNode(new DOMParser().parseFromString(saved.xml,'application/xml').querySelector('part[id="'+old.getAttribute('id')+'"]')))}}""")
  assert res['end']==192 and res['measures']==48,res
  pitches=[0,2,4,5,7,9,11]*7
  got=dict(res['tracks']);assert got['P1']==[[72+pitches[i],i*4,4] for i in range(48)] and got['P2']==[[60+pitches[i],i*4,4] for i in range(48)],res
  guide=next(v for k,v in got.items() if k not in ('P1','P2'));assert guide[39:41]==[[74,156,4],[76,160,4]],guide[39:41]
  assert res['same'],res
  assert not errors,errors;print(f'PASS {w}×{h}: quick nav direct to 40; copy/paste/undo only Arcade, original XML parts unchanged.',flush=True);pg.close()
 b.close();server.shutdown()
