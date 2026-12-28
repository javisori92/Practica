"""Measure the fixed-signature/native staff join using a synthetic three-staff exercise."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,threading,http.server,functools,tempfile,subprocess
site=Path(tempfile.mkdtemp(prefix="practica-staff-join-"))
subprocess.run([sys.executable,str(Path(__file__).with_name("prepare-player-qa.py")),sys.argv[2],str(site)],check=True)
index=site/"index.html";source=index.read_text()
hook='window.PulsoEngrave={qaJoin:()=>({ready:!!state,header:state?.signature?.lines,end:state?.signature?.joinedEnd,block:state?.blocks?.[selectedSystem]?.crop,measures:state?.measures?.length}),qaDraw:()=>{const b=state.blocks[selectedSystem];drawFixed(navMeasure,b.crop,$("engravedPaper").getBoundingClientRect().width/b.crop.w)},'
index.write_text(source.replace('window.PulsoEngrave={',hook,1))
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start()
def score():
 s='<score-partwise version="4.0"><work><work-title>QA Staff Join</work-title></work><part-list><score-part id="P1"><part-name>Flute</part-name><score-instrument id="I1"><instrument-name>Flute</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>74</midi-program></midi-instrument></score-part><score-part id="P2"><part-name>Piano</part-name><score-instrument id="I2"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I2"><midi-channel>2</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list>'
 for part,staffs in [('P1',1),('P2',2)]:
  s+=f'<part id="{part}">'
  for i in range(1,33):
   s+=f'<measure number="{i}">'
   if i==1:
    s+='<attributes><divisions>4</divisions><key><fifths>4</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>'
    if staffs==2:s+='<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>'
    else:s+='<clef><sign>G</sign><line>2</line></clef>'
    s+='</attributes>'
   for staff in range(1,staffs+1):
    if staff>1:s+='<backup><duration>16</duration></backup>'
    for j in range(4):
     step=['C','D','E','F'][j]
     s+=f'<note><pitch><step>{step}</step><octave>{4 if staff==1 else 3}</octave></pitch><duration>4</duration><voice>{staff}</voice><type>quarter</type><staff>{staff}</staff></note>'
   s+='</measure>'
  s+='</part>'
 return s+'</score-partwise>'
measure=r"""()=>{let h=document.querySelector('#engravedFixed'), original=document.querySelector('#engravedImage>svg'), fixed=h.querySelector('svg:not(.staff-bridge)'), bridge=h.querySelector('svg.staff-bridge'); if(!fixed||!bridge)return null;
const coord=(el,x,y)=>{const m=el.getScreenCTM();return new DOMPoint(x,y).matrixTransform(m);};const ys=svg=>[...svg.querySelectorAll('path[d^="M "]')].map(p=>p.getAttribute('d').match(/^M [^,]+,([\d.\-]+) H/)).filter(Boolean).map(m=>coord(svg,0,+m[1]).y);
const nativeLines=[...original.querySelectorAll('polyline.StaffLines')].map(n=>n.getAttribute('points').trim().split(/[ ,]+/).map(Number)).filter(a=>a.length===4&&a[0]<a[2]).map(a=>coord(original,a[0],a[1]).y).sort((a,b)=>a-b);
const uniq=nativeLines.filter((v,i)=>!i||Math.abs(v-nativeLines[i-1])>.05);const f=ys(fixed),b=ys(bridge);const delta=arr=>arr.map(y=>Math.min(...uniq.map(v=>Math.abs(v-y))));const rect=e=>{let r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};return {native:uniq,fixed:f,bridge:b,deltaFixed:delta(f),deltaBridge:delta(b),rects:[rect(original),rect(fixed),rect(bridge),rect(h)],joined:h.classList.contains('joined-staff'),nativeHidden:getComputedStyle(original.querySelector('polyline.StaffLines')).visibility==='hidden',clip:bridge.style.clipPath,visible:!h.hidden,scroll:document.querySelector('#engravedScore').scrollLeft}}"""
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h,mob,dpr in [(896,414,False,2),(1440,900,False,1),(390,844,True,3),(1180,820,True,2)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=mob,is_mobile=mob,device_scale_factor=dpr,service_workers='block');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  pg.goto(f'http://127.0.0.1:{server.server_port}/');pg.set_default_timeout(12000)
  pg.locator('input[name=name]').fill('QA Staff Join');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.wait_for_function('window.playerQA',timeout=20000)
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  pg.evaluate('x=>playerQA.seed(x)',score())
  pg.locator('#homePage [data-flow=player]').click()
  pg.locator('#pieces [data-piece]').filter(has_text='QA Staff Join').click()
  pg.evaluate('playerQA.setView("staff")');pg.evaluate("()=>{const e=document.getElementById('engravedMotion');e.value='flow';e.dispatchEvent(new Event('change'));}")
  pg.wait_for_function('playerQA.engraving()==="ready" && !document.getElementById("engravedScore").hidden',timeout=90000)
  pg.locator("#playerKeyboard").click()
  pg.wait_for_timeout(350)
  pg.evaluate("()=>{document.querySelector('#engravedScore').scrollLeft=600;PulsoEngrave.qaDraw()}")
  pg.wait_for_timeout(300)
  r=pg.evaluate(measure)
  print(w,h,mob,dpr,r,flush=True)
  assert r and r['visible'] and len(r['bridge'])==15
  if len(sys.argv)>3:assert r['joined'] and r['nativeHidden'] and len(r['fixed'])==0 and r['rects'][2][2]>w-100,r
  pg.screenshot(path=f'/tmp/staffjoin-{w}.png')
  if len(sys.argv)>3:
   assert max(r['deltaFixed']+r['deltaBridge'])<.035,r
   pg.evaluate("()=>{const el=document.querySelector('#engravedScore');el.scrollLeft=el.scrollWidth-el.clientWidth;PulsoEngrave.qaDraw()}")
   pg.wait_for_timeout(150)
   tail=pg.evaluate(measure);print('TAIL',tail['clip'],tail['scroll'],flush=True)
   assert tail['clip']!='inset(0px)' and tail['clip']!='inset(0px 0px 0px 0px)',tail
   pg.evaluate("()=>{document.querySelector('#engravedScore').scrollLeft=0;PulsoEngrave.qaDraw()}")
   pg.wait_for_timeout(100)
   assert pg.evaluate("()=>document.querySelector('#engravedFixed').hidden&&!document.querySelector('#engravedImage').classList.contains('joined-staff-lines')")
  assert not errors,errors
  pg.close()
 b.close()
server.shutdown()
