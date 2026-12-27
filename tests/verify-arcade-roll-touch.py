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
 for w,h in [(390,844),(844,390),(768,1024)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(url);pg.set_default_timeout(7000)
  pg.evaluate('''xml=>{window.score=xml;window.saved=null;const file=new File([xml],'original.musicxml');PulsoImport.read(file).then(async p=>{const choice=await principalImportDecision(p);if(choice?.edit)await openVoiceEditor(xml,{initialTitle:p.title,startCustom:true,initialTrackId:choice.trackId,onSave:v=>window.saved=v});});}''',score)
  pg.get_by_role('button',name='Personalizar melodía').tap();dlg=pg.locator('.as-dialog');dlg.wait_for();pg.on('dialog',lambda d:d.accept())
  dlg.locator('.as-more summary').tap();dlg.get_by_role('button',name='Vaciar melodía Arcade').tap()
  dlg.get_by_role('button',name='Flute',exact=True).tap();dlg.get_by_role('button',name='Seleccionar varias notas').tap()
  first=dlg.locator('.as-note[aria-label^="Do5 · Flute"]').first;first.tap()
  assert first.get_attribute('aria-pressed')=='true'
  roll=dlg.locator('.as-roll')
  client=pg.context.new_cdp_session(pg);client.send('Emulation.setTouchEmulationEnabled',{'enabled':True,'maxTouchPoints':2})
  def send(kind,points):
   client.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[{'x':x,'y':y,'id':i} for i,x,y in points]})
   pg.wait_for_timeout(70)
  def gesture(a,b,c,d):
   send('touchStart',[(0,*a)])
   send('touchStart',[(0,*a),(1,*b)])
   send('touchMove',[(0,*c),(1,*d)])
   send('touchEnd',[])
  def stable_box(loc):
   for _ in range(20):
    box=loc.bounding_box()
    if box:return box
    pg.wait_for_timeout(40)
   raise AssertionError('No se pudo obtener la geometría de '+str(loc))
  def pos():
   return roll.evaluate("e=>({x:e.scrollLeft,y:e.scrollTop,px:parseFloat(e.querySelector('.as-grid-canvas').style.getPropertyValue('--as-beat')),row:parseFloat(e.querySelector('.as-grid-canvas').style.getPropertyValue('--as-row'))})")
  r=stable_box(roll);g=dlg.locator('.as-grid-canvas').bounding_box();center=(max(g['x'],r['x']+100)+95,r['y']+r['height']/2);cx,cy=center
  before=pos();gesture((cx-30,cy),(cx+30,cy),(cx-60,cy),(cx+60,cy));after=pos()
  assert after['px']>before['px']*1.7,(before,after)
  assert dlg.get_attribute('data-mode')=='select'
  # Pinch inward and back out, without altering the clipboard selection.
  gesture((cx-60,cy),(cx+60,cy),(cx-30,cy),(cx+30,cy));reduced=pos()
  assert reduced['px']<after['px']*.65,(after,reduced)
  gesture((cx-30,cy),(cx+30,cy),(cx-60,cy),(cx+60,cy));after=pos()
  # Resize the divider by touch; it preserves selection and exposes more roll space.
  split=dlg.locator('.as-splitter');sr=stable_box(split);x=sr['x']+sr['width']/2;y=sr['y']+sr['height']/2
  old=stable_box(roll)['height'];send('touchStart',[(0,x,y)]);send('touchMove',[(0,x,y-50)]);send('touchEnd',[])
  new=stable_box(roll)['height'];assert new>old+5,(old,new)
  sr=stable_box(split);y=sr['y']+sr['height']/2;send('touchStart',[(0,x,y)]);send('touchMove',[(0,x,y+50)]);send('touchEnd',[])
  r=stable_box(roll);cy=r['y']+r['height']/2
  # Pan two fingers together in select mode, no history and no loss of selection.
  gesture((cx-25,cy),(cx+25,cy),(cx-115,cy),(cx-65,cy));panned=pos()
  assert panned['x']>after['x']+55,(after,panned)
  assert abs(panned['px']-after['px'])<2,(after,panned)
  assert dlg.get_by_role('button',name='Copiar',exact=True).is_enabled()
  # One selected source note beyond the initial viewport, added without losing first.
  roll.evaluate('e=>{e.scrollLeft=8*parseFloat(e.querySelector(".as-grid-canvas").style.getPropertyValue("--as-beat"));}')
  pg.wait_for_timeout(150)
  target=dlg.locator('.as-note[aria-label^="Do5 · Flute"][aria-label$="pulso 8"]').first
  # Keep the note clear of the sticky keyboard.
  roll.evaluate('e=>e.scrollLeft-=10');pg.wait_for_timeout(100)
  roll.evaluate('e=>{const k=[...e.querySelectorAll(".as-key")].find(x=>x.textContent==="Do5");e.scrollTop=k.offsetTop-e.clientHeight/2;}');pg.wait_for_timeout(100)
  target.tap();dlg.get_by_role('button',name='Copiar',exact=True).tap();assert '2 notas copiadas' in dlg.inner_text()
  dlg.get_by_role('button',name='Melodía Arcade',exact=True).tap()
  # Place cursor in first measure using top ruler; preserve spacing 8 beats.
  roll.evaluate('e=>e.scrollLeft=0');dlg.locator('.as-timeline').evaluate('e=>e.scrollLeft=0');pg.wait_for_timeout(150)
  dlg.get_by_role('button',name='Melodía Arcade, Compás 1',exact=True).tap()
  dlg.get_by_role('button',name='Pegar',exact=True).tap();assert '2 notas pegadas' in dlg.inner_text()
  # A pinch starting on a note must never move or edit it.
  roll.evaluate('e=>{e.scrollLeft=0;const k=[...e.querySelectorAll(".as-key")].find(x=>x.textContent==="Do5");e.scrollTop=k.offsetTop-e.clientHeight/2;}');pg.wait_for_timeout(100)
  n=dlg.locator('.as-note.as-arc[aria-label$="pulso 0"]').first;n.scroll_into_view_if_needed();rect=stable_box(n)
  x=rect['x']+rect['width']/2;y=rect['y']+rect['height']/2
  gesture((x,y),(x+50,y),(x-12,y),(x+63,y));n.wait_for()
  roll.evaluate('e=>{e.scrollLeft=0;const k=[...e.querySelectorAll(".as-key")].find(x=>x.textContent==="Do5");e.scrollTop=k.offsetTop-e.clientHeight/2;}');pg.wait_for_timeout(120)
  n.scroll_into_view_if_needed();rect=stable_box(n)
  # Explicit resize right and left by a quarter beat, then undo.
  handle=n.locator('.as-resize');rr=stable_box(handle);x=rr['x']+rr['width']/2;y=rr['y']+rr['height']/2;delta=pos()['px']/4;size=rect['width']
  send('touchStart',[(0,x,y)]);send('touchMove',[(0,x+delta,y)]);send('touchEnd',[])
  assert stable_box(n)['width']>=size+delta-3,(size,stable_box(n))
  dlg.get_by_role('button',name='Deshacer').tap()
  pg.wait_for_timeout(120);left=stable_box(n.locator('.as-resize-start'));x=left['x']+left['width']/2;y=left['y']+left['height']/2
  send('touchStart',[(0,x,y)]);send('touchMove',[(0,x+delta,y)]);send('touchEnd',[])
  shortened=dlg.locator('.as-note.as-arc[aria-label$="pulso 0.25"]').first;shortened.wait_for();assert stable_box(shortened)['width']<=size-delta+3
  dlg.get_by_role('button',name='Deshacer').tap()
  # Delete immediately then undo; pencil adds a note in an empty time slot.
  n.tap();dlg.get_by_role('button',name='Borrar').tap();assert n.count()==0
  dlg.get_by_role('button',name='Deshacer').tap();n.wait_for()
  dlg.get_by_role('button',name='Añadir nota').tap()
  pg.wait_for_timeout(150);n.wait_for();nd=stable_box(n);x=nd['x']+pos()['px']*1.5;y=nd['y']+nd['height']/2
  send('touchStart',[(0,x,y)]);send('touchEnd',[])
  assert dlg.locator('.as-note.as-arc[aria-label$="pulso 1.5"]').count()==1
  dlg.get_by_role('button',name='Deshacer').tap()
  dlg.get_by_role('button',name='Añadir nota').tap() # return to browse
  pg.wait_for_timeout(120);n.wait_for();nd=stable_box(n)
  px=pos()['px'];x=nd['x']+1.25*px+3;y=nd['y']+nd['height']/2
  # Double-tap blank space (no pencil), then immediately edit the created note.
  send('touchStart',[(0,x,y)]);send('touchEnd',[]);assert dlg.locator('.as-note.as-arc[aria-label$="pulso 1.25"]').count()==0
  send('touchStart',[(0,x,y)]);send('touchEnd',[])
  newnote=dlg.locator('.as-note.as-arc[aria-label$="pulso 1.25"]');newnote.wait_for()
  rect=stable_box(newnote);x=rect['x']+rect['width']/2;y=rect['y']+rect['height']/2
  send('touchStart',[(0,x,y)]);send('touchMove',[(0,x+px/4,y)]);send('touchEnd',[])
  moved=dlg.locator('.as-note.as-arc[aria-label$="pulso 1.5"]');moved.wait_for()
  pg.wait_for_timeout(100);rr=stable_box(moved.locator('.as-resize'));x=rr['x']+rr['width']/2;y=rr['y']+rr['height']/2
  send('touchStart',[(0,x,y)]);send('touchMove',[(0,x+px/4,y)]);send('touchEnd',[])
  pg.wait_for_timeout(100);assert stable_box(moved)['width']>px*.45
  # Verify the edited note survives a real redraw; undo duration, move, insertion.
  for _ in range(3):dlg.get_by_role('button',name='Deshacer').tap()
  pg.wait_for_timeout(120);assert dlg.locator('.as-note.as-arc[aria-label$="pulso 1.25"]').count()==0 and dlg.locator('.as-note.as-arc[aria-label$="pulso 1.5"]').count()==0
  for _ in range(3):dlg.get_by_role('button',name='Rehacer').tap()
  moved.wait_for();pg.wait_for_timeout(120);assert stable_box(moved)['width']>px*.45
  roll.evaluate('e=>e.scrollLeft=0');pg.wait_for_timeout(100)
  label=dlg.locator('.as-roll-measure-number',has_text='1').first
  assert label.is_visible()
  horizontal=stable_box(label)['x'];ruler=dlg.locator('.as-roll-ruler').bounding_box()
  roll.evaluate('e=>e.scrollTop+=40');pg.wait_for_timeout(100)
  assert abs(dlg.locator('.as-roll-ruler').bounding_box()['y']-ruler['y'])<2
  assert abs(stable_box(label)['x']-horizontal)<2
  dlg.screenshot(path='/tmp/arcade132-touch-'+str(w)+'.png')
  dlg.get_by_role('button',name='Guardar versión Arcade',exact=True).tap()
  pg.wait_for_function('saved!==null',timeout=3000)
  result=pg.evaluate('''async()=>{const p=await PulsoImport.read(new File([saved.xml],'final.musicxml'));const config=PracticaVoiceTrack.readMetadata(saved.xml,p);const rows=PracticaVoiceTrack.choices(p);return {cuts:config.cuts.map(c=>[c.midi,c.lo]),notes:rows.find(r=>r.id===config.trackId).t.notes.map(n=>[n.midi,n.beat,n.duration])}}''')
  assert result=={'cuts':[[72,0],[72,8]],'notes':[[72,0,1],[72,1.5,.5],[72,8,1]]},result
  assert not errors,errors;print(f'PASS {w}×{h}: CDP pinch in/out, two-finger pan retaining multi-selection, adjustable split, exact copy/paste, resize both edges, remove/undo, pencil, double tap, new-note persistence, measure ruler',flush=True);pg.close()
 b.close();server.shutdown()
