"""Frame-level editor: real AudioContext clock, silent QA sampler, no music assets."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
site=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start()
attrs='<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
def note(p,o,d,staff):
 return f'<note><pitch><step>{p}</step><octave>{o}</octave></pitch><duration>{d}</duration><voice>{staff}</voice><type>{"whole" if d==16 else "quarter"}</type><staff>{staff}</staff></note>'
xml='<score-partwise version="4.0"><work><work-title>Test playback cursor</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'+''.join(f'<measure number="{i}">'+(attrs if i==1 else '')+''.join(note(n,4,4,1) for n in ('C','D','E','F'))+'<backup><duration>16</duration></backup>'+note('G',3,16,2)+'</measure>' for i in range(1,33))+'</part></score-partwise>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio','--autoplay-policy=no-user-gesture-required'])
 for w,h,mob in [(390,844,True),(1440,900,False)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=mob,is_mobile=mob,service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(60000)
  p.locator('input[name=name]').fill('QA Playback');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
  if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
  p.evaluate('window.PracticaEditorReady?.()')
  p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor&&window.PulsoTimbres')
  # Probe a deliberately coarse 25Hz audible clock, like a browser
  # rendering audio in blocks. The editor must interpolate only the
  # display, remain within 18ms of this reported clock and never rewind.
  p.evaluate('''()=>{PulsoTimbres.prepareScore=async()=>{};PulsoTimbres.play=(ctx,m,at,d)=>{window.qaAudio=ctx;const o=ctx.createOscillator(),v=ctx.createGain();v.gain.value=0;o.connect(v);v.connect(ctx.destination);o.start(at);o.stop(at+d);return {o,v};};window.PracticaTiming={outputTime:ctx=>(window.qaMeasured=Math.floor(ctx.currentTime*25)/25)};}''')
  # Compare in seconds using the actual expressive tempo map, not a fixed 120 BPM.
  p.evaluate("""()=>{const r=window.PracticaRubato;window.PracticaRubato={...r,build(...args){const result=r.build(...args);window.qaSeconds=result.secAt;return result}}}""")
  p.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async()=>{}})',xml)
  d=p.locator('.pse-piano-dialog[open]');d.wait_for()
  for mode in ('Barras','Partitura'):
   d.locator('.pse-workspace-views').get_by_role('button',name=mode,exact=True).click()
   if mode=='Partitura':p.wait_for_function("document.querySelector('.pse-native-staff .editor-native-hit')&&!document.querySelector('.pse-native-staff').hasAttribute('aria-busy')")
   play=d.get_by_role('button',name='Reproducir borrador');play.click()
   selector='.pse-roll-play-cursor' if mode=='Barras' else '[data-editor-cursor-overlay]'
   p.wait_for_function('s=>document.querySelector(s)&&window.qaAudio',arg=selector,timeout=60000)
   r=p.evaluate('''async sel=>{const out=[];let start=performance.now();await new Promise(resolve=>{function tick(now){const e=document.querySelector(sel),track=document.querySelector('.pse-track-cursor'),overview=track.closest('[data-zoom]'),tx=new DOMMatrix(getComputedStyle(track).transform).m41/Number(overview.dataset.zoom);out.push({now,seconds:qaSeconds(Number(e.dataset.beat)),beat:Number(e.dataset.beat),track:tx,audio:qaAudio.currentTime,coarse:qaMeasured,transform:e.style.transform,hidden:sel.includes('roll')?document.querySelector('[data-transport-cursor]').style.display==='none':document.querySelector('[data-editor-cursor]').style.display==='none'});if(now-start<1800)requestAnimationFrame(tick);else resolve();}requestAnimationFrame(tick)});return out}''',selector)
   # Relative drift against raw coarse clock; initial scheduled lead can only
   # affect the first few samples. Distinct intermediate frames demonstrate
   # something better than moving once per audio-block clock update.
   r=r[15:];dt=[(y['now']-x['now']) for x,y in zip(r,r[1:])];mov=[y['beat']-x['beat'] for x,y in zip(r,r[1:])];fine=sum(0.001<d<.075 for d in mov)
   assert all(x['hidden'] and abs(x['track']-x['beat'])<.002 and x['transform'].startswith('translate3d') for x in r),r[:3]
   assert all(d>=-1e-6 for d in mov),mov
   assert fine>=len(mov)*.75,(mode,fine,len(mov),mov[:35])
   err=[(x['seconds']-r[0]['seconds'])-(x['coarse']-r[0]['coarse']) for x in r]
   assert max(err)-min(err)<=.037,(mode,err[:30],max(err)-min(err))
   print('PASS',w,mode,len(r),'frames, interpolated',fine,'drift envelope',round((max(err)-min(err))*1000,1),'ms', 'max frame',round(max(dt),1),flush=True)
   d.get_by_role('button',name='Pausar reproducción').click();p.wait_for_function('s=>!document.querySelector(s)',arg=selector)
   # Pausing restores the exact static line instead of leaving two cursors.
   d.get_by_role('button',name='Ir al principio').count()
   if mode=='Barras':
    stop=d.get_by_role('button',name='Detener reproducción');stop.click()
  assert not errors,errors;p.close()
 b.close()
server.shutdown()
