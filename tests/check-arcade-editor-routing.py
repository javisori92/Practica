"""Real score parser and editor entry from ensemble import, synthetic source fixture."""
import sys,tempfile,threading,http.server,functools,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(sys.argv[1]);edited=Path(__file__).resolve().parents[1]/'dist';exe=sys.argv[2];s=(edited/'index.html').read_text()
i=s.index('globalThis.PulsoImport=');parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
i=s.index('async function principalImportDecision(p)');start=i
# actual selection modal and editor wrapper
selection=s[start:s.index('async function openEditableFile',i)]

j=s.index('function validMeter(v)');clock=s[s.rfind('(function(root)',0,j):s.index('</script>',s.index('root.PulsoTimeline=',j))]
back=s[s.index('function baseAccompanimentTracks('):s.index('// Temporary role is tied',s.index('function baseAccompanimentTracks('))]
chart=s[s.index('function arcadeSources(p)'):s.index('// The catalogue shows only marks',s.index('function arcadeSources(p)'))]
t=s.index("const names=new Set(['piano','flute'");timbres=s[s.rfind('<script>',0,t)+8:s.index('</script>',t)]
mock="window.presetEvents=[];window.PulsoPlayback={velocity:n=>n?.playback?.velocity??80};window.PracticaMSBasic={prepare:async c=>true,play:(c,e)=>{window.presetEvents.push(e);return {o:{stop(){},disconnect(){}},v:{disconnect(){}}};}};"
files=['piano-arcade.js']; html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="arcade-sequencer.css"><script>'+parser+'</script><script>'+clock+'</script><script>'+mock+'</script><script>'+timbres+'PulsoTimbres.setEngineMode("complete");</script><script src="piano-arcade.js"></script><script src="ensemble-mix.js"></script><script src="arcade-sequencer.js"></script><script src="voice-track.js"></script><script>const item=(tag,text,cls)=>{let e=document.createElement(tag);e.textContent=text||"";e.className=cls||"";return e},btn=(text,fn,cls)=>{let b=item("button",text,cls);b.onclick=fn;return b};const sourcePitchTranspose=(p,t)=>t.transpose||0,adaptedKey=k=>k;'+selection+back+chart+'</script>'
def note(step,octave,dur=1,chord=False):
 return '<note>'+('<chord/>' if chord else '')+f'<pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>{dur}</duration><type>quarter</type></note>'
def part(id,pattern):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
 return f'<part id="{id}">'+''.join(f'<measure number="{i+1}">'+(attrs if not i else '')+pattern+'</measure>' for i in range(10))+'</part>'
score='<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Flute</part-name><score-instrument id="I1"><instrument-name>Baritone sax</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>68</midi-program></midi-instrument></score-part><score-part id="P2"><part-name>Trumpet</part-name><score-instrument id="I2"><instrument-name>Muted trumpet</instrument-name></score-instrument><midi-instrument id="I2"><midi-channel>2</midi-channel><midi-program>60</midi-program></midi-instrument></score-part><score-part id="D"><part-name>Kit</part-name><score-instrument id="D1"><instrument-name>Kit</instrument-name></score-instrument><midi-instrument id="D1"><midi-channel>10</midi-channel><midi-program>1</midi-program><midi-unpitched>37</midi-unpitched></midi-instrument></score-part></part-list>'+part('P1',note('C',5)+note('E',5,chord=True)+note('D',5)+note('F',5)+note('G',5))+part('P2',note('A',4)+note('B',4)+note('C',5)+note('D',5))+part('D','<note><unpitched><display-step>F</display-step><display-octave>4</display-octave></unpitched><duration>1</duration><instrument id="D1"/><type>quarter</type></note><note><rest/><duration>3</duration><type>half</type></note>')+'</score-partwise>'

with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html)
 for f in files:shutil.copyfile(base/f,root/f)
 for f in ['arcade-sequencer.js','ensemble-mix.js']:shutil.copyfile(edited/f,root/f)
 for f in ['voice-track.js','arcade-sequencer.css']:shutil.copyfile(base/f,root/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(1180,820)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(url);pg.set_default_timeout(7000)
  pg.evaluate('''xml=>{window.score=xml;window.saved=null;const file=new File([xml],'original.musicxml');PulsoImport.read(file).then(async p=>{const choice=await principalImportDecision(p);if(choice?.edit)await openVoiceEditor(xml,{initialTitle:p.title,startCustom:true,initialTrackId:choice.trackId,onSave:v=>window.saved=v});});}''',score)
  pg.get_by_role('button',name='Personalizar melodía').tap();dlg=pg.locator('.as-dialog');dlg.wait_for();pg.on('dialog',lambda d:d.accept())
  # Select all tracks to exercise piano, exact alternate GM61/68? (zero-based 59/67), and standard drum.
  dlg.get_by_role('button',name='Seleccionar todas las pistas').tap()
  dlg.get_by_role('button',name='Reproducir',exact=True).tap()
  pg.wait_for_function("window.presetEvents.some(e=>e.bank===128)&&window.presetEvents.some(e=>e.program===67)&&window.presetEvents.some(e=>e.program===0&&e.bank===0)",timeout=6000)
  assert pg.evaluate("window.presetEvents.filter(e=>e.bank===128).every(e=>e.note===36)")
  dlg.get_by_role('button',name='Pausar',exact=True).tap();dlg.get_by_role('button',name='Detener',exact=True).tap()
  dlg.get_by_role('button',name='Mostrar Melodía Arcade junto a otras pistas',exact=True).tap()
  pg.evaluate("window.presetEvents=[]")
  dlg.get_by_role('button',name='Reproducir',exact=True).tap()
  pg.wait_for_function("window.presetEvents.some(e=>e.bank===128)&&window.presetEvents.some(e=>e.program===67)&&window.presetEvents.some(e=>e.program===59)",timeout=6000)
  dlg.get_by_role('button',name='Pausar',exact=True).tap()
  assert not errors,errors;print('PASS Arcade actual editor entry chooses exact GM67/59 and bank128 drum, piano melody',w,h,flush=True);pg.close()
 b.close();server.shutdown()
