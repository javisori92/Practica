"""Native pinch target replacement, missing gestureend, and immediate two-axis pan recovery.
Runs Chromium or Playwright WebKit (not a physical Mac trackpad test)."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
def note(p,o):return f'<note><pitch><step>{p}</step><octave>{o}</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'
attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
parts=''.join(f'<score-part id="P{i}"><part-name>Flute {i}</part-name><score-instrument id="I{i}"><instrument-name>Flute</instrument-name></score-instrument><midi-instrument id="I{i}"><midi-channel>{i}</midi-channel><midi-program>74</midi-program></midi-instrument></score-part>' for i in range(1,11))
xml='<score-partwise version="4.0"><part-list>'+parts+'</part-list>'+''.join(f'<part id="P{i}">'+''.join(f'<measure number="{j}">'+(attrs if j==1 else '')+note('C',3)+'<forward><duration>8</duration></forward>'+note('G',5)+'</measure>' for j in range(1,49))+'</part>' for i in range(1,11))+'</score-partwise>'
def start(page):
 page.goto(f'http://127.0.0.1:{server.server_port}/');page.set_default_timeout(12000)
 page.locator('input[name=name]').fill('QA Trackpad');page.locator('select[name=instrument]').select_option('piano');page.get_by_role('button',name='Crear usuario').click()
 if page.locator('#pianoSoundWelcomeKeep').is_visible():page.locator('#pianoSoundWelcomeKeep').click()
 page.wait_for_function('window.PracticaEditorWorkspace&&window.PracticaVoiceTrack')
def location(el):return el.evaluate("e=>[e.scrollLeft,e.scrollTop,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight]")
def wheel(page,el,dx,dy):
 bb=el.bounding_box();x=bb['x']+bb['width']*.60;y=bb['y']+bb['height']*.56
 page.mouse.move(x,y);page.mouse.wheel(dx,dy);page.wait_for_timeout(150)
 return x,y
def test(page,arc):
 if arc:page.evaluate("xml=>PracticaVoiceTrack.open({xml,startCustom:true,keepOpenAfterSave:true,onSave:async()=>{}})",xml)
 else:page.evaluate("xml=>PracticaEditorWorkspace.open({xml,onSave:async()=>{}})",xml)
 d=page.locator('.as-dialog[open]' if arc else '.pse-piano-dialog[open]');d.wait_for()
 lower=d.locator('.as-roll' if arc else '.pse-piano-grid')
 upper=d.locator('.as-timeline' if arc else '.pse-track-timeline')
 step=lambda:lower.evaluate("e=>"+("parseFloat(e.querySelector('.as-grid-canvas').style.getPropertyValue('--as-beat'))" if arc else "Number(e.querySelector('[data-measure-line=\"1\"]').getAttribute('x1'))/4"))
 row=lambda:lower.evaluate("e=>"+("parseFloat(e.querySelector('.as-grid-canvas').style.getPropertyValue('--as-row'))" if arc else "+e.querySelector('[data-pitch-row]').getAttribute('height')"))
 scale=lambda:(step(),row())
 lower.evaluate("e=>{e.scrollLeft=0;e.scrollTop=0}");upper.evaluate("e=>{e.scrollLeft=0;e.scrollTop=0}");page.wait_for_timeout(100)
 print('geometry',arc,location(upper),location(lower),scale(),flush=True)
 assert min(location(upper)[2:])>0 and min(location(lower)[2:])>0
 z=scale();lt=location(lower);ut=location(upper)
 # Fast, integer deltas used to trigger the erroneous 'notched wheel' path.
 # Lower roll vertical works with pointer there; overview vertical stays put.
 wheel(page,lower,0,124);m=location(lower)
 assert m[1]>lt[1] and scale()==z and location(upper)[1]==ut[1],(lt,m,z,scale())
 wheel(page,lower,130,0);m2=location(lower);assert m2[0]>m[0] and scale()==z,(m,m2)
 wheel(page,lower,73,81);m3=location(lower);assert m3[0]>m2[0] and m3[1]>m2[1] and scale()==z,(m2,m3)
 # Upper track overview scroll independently on vertical axis, horizontally
 # normal editor sync intentionally follows score timeline; Arcade is independent.
 lt=location(lower);ut=location(upper)
 wheel(page,upper,0,107);u2=location(upper)
 assert u2[1]>ut[1] and location(lower)[1]==lt[1] and scale()==z,(ut,u2)
 wheel(page,upper,116,0);u3=location(upper);assert u3[0]>u2[0] and scale()==z,(u2,u3)
 if arc:assert location(lower)[0]==lt[0]
 else:assert location(lower)[0]>lt[0]
 assert location(lower)[1]==lt[1]
 # Explicit wheel zoom anchored at cursor. Choose time axis.
 sel=d.locator('.as-zoom-axis' if arc else '.pse-zoom-axis select')
 sel.evaluate("e=>{e.value='time';e.dispatchEvent(new Event('change'))}")
 bb=lower.bounding_box();x=bb['x']+bb['width']*.60;y=bb['y']+bb['height']*.50
 canvas=lower.locator('.as-grid-canvas' if arc else '.pse-roll-timeline')
 beat=lambda:(x-canvas.bounding_box()['x'])/step()
 before=beat();oldstep=step();page.mouse.move(x,y);page.keyboard.down('Control');page.mouse.wheel(0,-95);page.keyboard.up('Control');page.wait_for_timeout(200)
 assert step()>oldstep and abs(beat()-before)<.05,(before,beat(),oldstep,step())
 # Ordinary fast reverse motion after zoom must still pan, with no zoom.
 z=scale();lt=location(lower);wheel(page,lower,-100,-85);assert scale()==z and location(lower)[0]<lt[0] and location(lower)[1]<lt[1]
 # Native Safari gesture event uses absolute scale. The event target is a
 # note/grid node that gets detached by the first redraw. Emulate Safari
 # continuing to target it; omit gestureend completely on the first attempt.
 def native(host,target_selector,factor,second=None,end=False):
  return host.evaluate("""(host,args)=>{const target=host.querySelector(args.sel);if(!target)throw Error('Missing native target');const b=host.getBoundingClientRect();const send=(name,scale)=>{const e=new Event(name,{bubbles:true,cancelable:true});for(const [k,v] of Object.entries({scale,clientX:b.left+b.width*.58,clientY:b.top+b.height*.53,shiftKey:false}))Object.defineProperty(e,k,{value:v});target.dispatchEvent(e)};send('gesturestart',1);send('gesturechange',args.factor);const detached=!host.contains(target);if(args.second)send('gesturechange',args.second);if(args.end)send('gestureend',args.second||args.factor);return detached;}""",{'sel':target_selector,'factor':factor,'second':second,'end':end})
 # Use a direct rendered note or pitch row (redrawn by zoom in both editors).
 st=step();lt=location(lower)
 detached=native(lower,'.as-roll-pitch-stripe' if arc else '[data-pitch-row="60"]',.83,.72,False)
 assert detached,(arc,'gesture target not replaced')
 assert step()<st*.79,(arc,st,step()) # second change reached the detached target
 z=scale();lt=location(lower);wheel(page,lower,112,96)
 assert scale()==z and location(lower)[0]>lt[0] and location(lower)[1]>lt[1],(arc,'stale pinch blocked pan',lt,location(lower),z,scale())
 # A normally delivered gestureend on the detached target also releases the
 # modifier wheel immediately; no wait for the recovery timeout.
 st=step();native(lower,'.as-roll-pitch-stripe' if arc else '[data-pitch-row="60"]',1.14,None,True);assert step()>st
 st=step();bb=lower.bounding_box();page.mouse.move(bb['x']+bb['width']*.60,bb['y']+bb['height']*.50);page.keyboard.down('Control');page.mouse.wheel(0,-25);page.keyboard.up('Control');page.wait_for_timeout(150);assert step()>st,(arc,'modifier wheel remained locked')
 # Upper track panel native pinch then missing end, immediate two-axis pan.
 def overview_scale():return upper.evaluate("e=>parseFloat(e.dataset.zoom||'0')")
 upper.evaluate('e=>{e.scrollLeft=0;e.scrollTop=0}');page.wait_for_timeout(100)
 u0=overview_scale();native(upper,'.as-lane' if arc else '.pse-track-lane',1.25,None,False);u1=overview_scale();assert u1>u0,(arc,u0,u1)
 before=location(upper);wheel(page,upper,110,95);after=location(upper);assert after[0]>before[0] and after[1]>before[1] and overview_scale()==u1,(arc,before,after)
 print('PASS', 'Arcade' if arc else 'normal', 'native pinch redraw, lost end, immediate pan and upper pinch',flush=True)
 print('PASS', 'Arcade' if arc else 'normal', 'native lower/upper two-axis pan, panel targeting, explicit anchored Ctrl-wheel zoom',flush=True)
with sync_playwright() as pw:
 b=pw.webkit.launch() if sys.argv[1]=='webkit' else pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for arc in (False,True):
  p=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  start(p);test(p,arc);assert not errors,errors;p.close()
 b.close()
server.shutdown()
