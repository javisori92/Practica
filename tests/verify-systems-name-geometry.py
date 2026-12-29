"""Synthetic public-independent piano scores and real WebMscore SVG, no audio."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,threading,http.server,functools,tempfile,subprocess
# Start from an exact deployment directory, instrument only its private QA copy.
site=Path(tempfile.mkdtemp(prefix="practica-note-names-"))
subprocess.run([sys.executable,str(Path(__file__).with_name("prepare-player-qa.py")),sys.argv[2],str(site)],check=True)
index=site/"index.html";source=index.read_text()
hook="""window.PulsoEngrave={qaNames:()=>({state:!!state,geom:state?.systems?.map(s=>({lines:s.lines.map(x=>x.y),measure:s.measures.map(m=>[m.x,m.sx]),crop:s.crop,scale:s.verticalLanes?.scale,labels:s.verticalLanes?.lanes?.labels,omitted:s.verticalLanes?.lanes?.unplacedNames.length,missing:s.verticalLanes?.lanes?.unplacedNames.map(({ink,...x})=>x)})),expected:state?.measures?.reduce((n,m)=>n+m.xAnchors.reduce((a,b)=>a+(b.pairs?.filter(p=>p.note.name).length||0),0),0)}),"""
assert 'window.PulsoEngrave={' in source
index.write_text(source.replace('window.PulsoEngrave={',hook,1))

def xml(dense):
    s='<score-partwise version="4.0"><work><work-title>QA Names '+str(dense)+'</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'
    def note(pitch,octave,duration,staff,chord=False,lyric=False,alter=0):
        figure={1:'16th',4:'quarter',8:'half',16:'whole'}[duration]
        return '<note>'+('<chord/>' if chord else '')+f'<pitch><step>{pitch}</step>'+ (f'<alter>{alter}</alter>' if alter else '')+f'<octave>{octave}</octave></pitch><duration>{duration}</duration><voice>{staff}</voice><type>{figure}</type><staff>{staff}</staff>'+('<lyric number="1"><syllabic>single</syllabic><text>la</text></lyric>' if lyric else '')+'</note>'
    for i in range(1,9):
        s+=f'<measure number="{i}">'+('<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>' if i==1 else ('<print new-system="yes"/>' if i==5 else ''))
        if dense and i==2:
            for j in range(16):
                s+=note('C' if j%2==0 else 'D',5,1,1,lyric=j%4==0,alter=1)+note('E',5,1,1,True)+note('G',5,1,1,True)
        else:
            s+=note('G',4,8,1)+note('A',4,8,1)
        s+='<backup><duration>16</duration></backup>'+note('C',3,16,2)+'</measure>'
    return s+'</part></score-partwise>'
class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h,mob in [(320,568,True),(390,844,True),(1180,820,True),(1440,900,False)]:
  for dense in [False,True]:
   pg=b.new_page(viewport={'width':w,'height':h},has_touch=mob,is_mobile=mob,service_workers='block');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('console',lambda e:print('console',e.type,e.text[:170],flush=True) if e.type in ('warning','error') and '404' not in e.text else None)
   pg.goto(f'http://127.0.0.1:{server.server_port}/');pg.set_default_timeout(12000)
   pg.locator('input[name=name]').fill('QA Names');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.wait_for_function('window.playerQA',timeout=20000)
   pg.wait_for_function("window.playerQA");pg.locator('#pianoSoundWelcomeKeep').click()
   pid=pg.evaluate('x=>playerQA.seed(x)',xml(dense))
   pg.locator('#homePage [data-flow=player]').click()
   pg.locator('#pieces [data-piece]').filter(has_text=f'QA Names {dense}').click()
   pg.evaluate('playerQA.setView("staff")');pg.evaluate("()=>{const e=document.getElementById('engravedMotion');e.value='systems';e.dispatchEvent(new Event('change'));}")
   pg.wait_for_function('playerQA.engraving()==="ready" && !document.getElementById("engravedVertical").hidden',timeout=90000)
   pg.evaluate('PulsoEngrave.setNoteNames(false)')
   pg.wait_for_function('playerQA.engraving()==="ready" && !document.getElementById("engravedVertical").hidden',timeout=90000)
   pg.wait_for_timeout(500)
   def snapshot():
    return pg.evaluate("""()=>{const qa=PulsoEngrave.qaNames(),geom=qa.geom.map(({labels,omitted,missing,...g})=>g),dom=[...document.querySelectorAll('#engravedVertical .engraved-vsystem')].map(e=>{const svg=e.querySelector('svg'),r=svg.getBoundingClientRect();return {width:r.width,scale:r.width/Number(svg.getAttribute('width')),notes:[...svg.querySelectorAll('.Note')].map(n=>n.getAttribute('transform')),heading:e.querySelector('header')?.innerText,first:e.dataset.firstMeasure,last:e.dataset.lastMeasure}});return {geom,dom,labels:qa.geom.flatMap(g=>g.labels||[]),omitted:qa.geom.reduce((n,g)=>n+(g.omitted||0),0),expected:qa.expected,missing:qa.geom.flatMap(g=>g.missing||[])}}""")
   before=snapshot()
   pg.evaluate('PulsoEngrave.setNoteNames(true)')
   pg.wait_for_timeout(500)
   after=snapshot()
   assert before['geom']==after['geom'],(before['geom'],after['geom'])
   assert before['dom']==after['dom'],(before['dom'],after['dom'])
   assert len(after['labels'])>0
   # Even dense chords must retain their written attack labels.
   assert after["omitted"]==0 and len(after["labels"])==after["expected"],(after['omitted'],after['expected'],after['missing'])
   for row in pg.evaluate("()=>PulsoEngrave.qaNames().geom"):
    labels=row["labels"]
    for i,a in enumerate(labels):
     for label_b in labels[i+1:]:
      assert abs(a["x"]-label_b["x"])>=a["half"]+label_b["half"]-0.1 or a["y"]-a["size"]>=label_b["y"]+1.9 or label_b["y"]-label_b["size"]>=a["y"]+1.9,(a,label_b)
   print(w,h,dense,'systems',len(after['geom']),'labels',len(after['labels']),'omitted',after['omitted'],'expected',after['expected'],flush=True)
   pg.evaluate('PulsoEngrave.setNoteNames(false)')
   assert snapshot()==before
   # The adaptive layout may redistribute written systems across the screen,
   # but toggling only note names must never trigger such redistribution.
   if not dense:
    pg.evaluate("()=>{const e=document.getElementById('scoreRespectLayout');e.checked=false;e.dispatchEvent(new Event('change'));}")
    pg.wait_for_function('playerQA.engraving()==="ready" && !document.getElementById("engravedVertical").hidden',timeout=90000)
    pg.wait_for_timeout(500)
    base_adaptive=snapshot()
    pg.evaluate('PulsoEngrave.setNoteNames(true)')
    pg.wait_for_timeout(300)
    adaptive=snapshot()
    assert adaptive['geom']==base_adaptive['geom'] and adaptive['dom']==base_adaptive['dom']
    pg.evaluate('PulsoEngrave.setNoteNames(false)')
    assert snapshot()==base_adaptive
    print(w,h,'adaptive systems',len(adaptive['geom']),'labels',len(adaptive['labels']),'omitted',adaptive['omitted'],flush=True)
   assert not errors,errors
   pg.close()
 b.close()
server.shutdown()
