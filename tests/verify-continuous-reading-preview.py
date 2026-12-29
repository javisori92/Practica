"""Actual practice setup + focused reading, synthetic piano score only."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,threading,http.server,functools,tempfile,subprocess
site=Path(tempfile.mkdtemp(prefix='practica-continuous-'))
subprocess.run([sys.executable,str(Path(__file__).with_name('prepare-player-qa.py')),sys.argv[2],str(site)],check=True)
index=site/'index.html';source=index.read_text()
source=source.replace('window.PulsoEngrave={','''window.PulsoEngrave={qaContinuous:()=>{const b=state?.blocks?.[selectedSystem];if(!b)return null;const p=$('engravedPaper'),o=$('engravedScore'),f=$('engravedFixed'),r=p.getBoundingClientRect(),hr=f.getBoundingClientRect(),style=getComputedStyle(f,'::before');return {span:(b.lines.at(-1).y-b.lines[0].y)*r.width/b.crop.w,staffGap:(b.lines[4].y-b.lines[0].y)*r.width/b.crop.w/4,scale:r.width/b.crop.w,inkHeight:$('engravedImage').clientHeight,paperHeight:p.offsetHeight,measures:state.measures.map(m=>m.sx*r.width/b.crop.w),names:b.lanes.labels.length,omitted:b.lanes.unplacedNames.length,expected:state.measures.flatMap(m=>m.xAnchors.flatMap(a=>a.pairs||[])).filter(p=>p.note.name&&p.note.attack!==false).length,scrollLeft:o.scrollLeft,scrollTop:o.scrollTop,viewport:o.clientHeight,guard:parseFloat(style.height)||0,fade:parseFloat(getComputedStyle(f,'::after').height)||0,guardBottom:hr.top+(parseFloat(style.height)||0),paperBottom:r.bottom,hidden:f.hidden,clefs:f.querySelectorAll('path.Clef').length,headerWidth:parseFloat(f.style.getPropertyValue('--fixed-width'))||0};},''',1)
marker='})();\n</script>\n<script src="install-app.js'
assert marker in source
source=source.replace(marker,'''window.__qaReadingFocus=on=>setFocus(on);'''+marker,1)
index.write_text(source)
attrs='<attributes><divisions>8</divisions><key><fifths>4</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
def note(step,octave,d,staff,chord=False,alter=0):
 return '<note>'+('<chord/>' if chord else '')+f'<pitch><step>{step}</step>'+ (f'<alter>{alter}</alter>' if alter else '')+f'<octave>{octave}</octave></pitch><duration>{d}</duration><voice>{staff}</voice><type>{ {8:"quarter",16:"half",4:"eighth",32:"whole"}[d]}</type><staff>{staff}</staff></note>'
def synth():
 prefix='<score-partwise version="4.0"><work><work-title>QA lectura continua</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'
 measures=[]
 for i in range(1,21):
  if i%4==1:
   upper=note('C',4,16,1)+note('E',4,16,1,True)+note('G',4,16,1,True,1)+note('A',4,16,1)+note('C',5,16,1,True,1)+note('E',5,16,1,True)
  elif i%4==2:
   upper=''.join(note(n,4,8,1) for n in ('E','F','G','A'))
  else:
   upper=note('D',5,32,1,alter=1)
  lower=''.join(note(n,3,4,2) for n in ('E','G','A','F','G','E','F','A')) if i%4==1 else note('C',3,16,2)+note('G',3,16,2,alter=1)
  measures.append(f'<measure number="{i}">'+(attrs if i==1 else '')+upper+'<backup><duration>32</duration></backup>'+lower+'</measure>')
 return prefix+''.join(measures)+'</part></score-partwise>'
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h,mob in [(390,844,True),(844,390,True),(1180,820,True),(1440,900,False)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=mob,is_mobile=mob,service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(40000)
  p.locator('input[name=name]').fill('QA Continuous');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click();p.wait_for_function('window.playerQA')
  if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
  p.evaluate('x=>playerQA.seed(x)',synth());p.locator('#homePage [data-flow=lesson]').click();p.locator('#pieces [data-piece]').filter(has_text='QA lectura continua').click();p.evaluate('playerQA.setView("staff")')
  def ready():
   p.wait_for_function('playerQA.engraving()==="ready" && PulsoEngrave.qaContinuous()!==null',timeout=90000);p.wait_for_timeout(300)
  for focused in [False,True]:
   p.evaluate('x=>__qaReadingFocus(x)',focused);p.evaluate('PulsoEngrave.setNoteNames(false)');ready()
   off=p.evaluate('PulsoEngrave.qaContinuous()')
   p.evaluate('PulsoEngrave.setNoteNames(true)');ready()
   p.wait_for_function('PulsoEngrave.qaContinuous().names>0',timeout=90000)
   on=p.evaluate('PulsoEngrave.qaContinuous()')
   print(w,h,'focused',focused,'off/on',off['span'],on['span'],off['scale'],on['scale'],'names',on['names'],on['expected'],'omitted',on['omitted'],flush=True)
   if '--baseline' not in sys.argv:
    assert on['span']<=off['span']+max(8,off['span']*.12)+1,(off,on)
    assert abs(on['staffGap']-off['staffGap'])<.2,(off,on)
    assert on['names']>on['expected']*.9,(off,on)
   p.evaluate('''()=>{const e=document.getElementById('engravedScore');e.scrollLeft=e.scrollWidth*.35;e.dispatchEvent(new Event('scroll'));}''');p.wait_for_timeout(450)
   result=p.evaluate('PulsoEngrave.qaContinuous()')
   print('mask', {k:result[k] for k in ['guard','fade','paperHeight','guardBottom','paperBottom','hidden','clefs','viewport','scrollLeft']},flush=True)
   if '--baseline' not in sys.argv:
    assert not result['hidden'] and result['clefs']==2,result
    assert result['guardBottom']>=result['paperBottom']-1 and result['fade']==result['guard'],result
   if w==390:
    p.locator('#engravedScore').scroll_into_view_if_needed();p.screenshot(path=f'/tmp/p185-{focused}-'+('before' if '--baseline' in sys.argv else 'after')+'.png')
  if '--baseline' not in sys.argv and w in (390,1440):
   # Explicit zoom ought to use the same no-names reference, too.
   p.evaluate('PulsoEngrave.setNoteNames(false)');ready()
   p.evaluate("()=>{const r=document.getElementById('scoreZoomRange');r.value=40;r.dispatchEvent(new Event('change'))}");p.wait_for_timeout(300)
   z0=p.evaluate('PulsoEngrave.qaContinuous()')
   p.evaluate('PulsoEngrave.setNoteNames(true)');ready();p.wait_for_function('PulsoEngrave.qaContinuous().names>0')
   z1=p.evaluate('PulsoEngrave.qaContinuous()')
   assert abs(z0['scale']-z1['scale'])<.002,(z0,z1)
   print('PASS explicit zoom reference',w,z0['scale'],z1['scale'],flush=True)
   p.evaluate('PulsoEngrave.setNoteNames(false)');ready()
   restored=p.evaluate('PulsoEngrave.qaContinuous()')
   assert abs(restored['scale']-z0['scale'])<.002 and restored['measures']==z0['measures']
  assert not errors,errors;p.close()
 b.close()
server.shutdown()
