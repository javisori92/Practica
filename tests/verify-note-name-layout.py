"""Synthetic public-independent piano scores and real WebMscore SVG, no audio."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,threading,http.server,functools,tempfile,subprocess
# Start from an exact deployment directory, instrument only its private QA copy.
site=Path(tempfile.mkdtemp(prefix="practica-note-names-"))
subprocess.run([sys.executable,str(Path(__file__).with_name("prepare-player-qa.py")),sys.argv[2],str(site)],check=True)
index=site/"index.html";source=index.read_text()
hook='window.PulsoEngrave={qaNames:()=>({state:!!state,scale:state?.blocks?.[selectedSystem]?.lanes?.nameSize,layout:state?.blocks?.[selectedSystem]?.lanes,geom:state?.systems?.map(s=>({lines:s.lines.map(x=>x.y),measure:s.measures.map(m=>[m.x,m.sx]),crop:s.crop})),spaced:!!state?.continuousReadingReference}),'
assert 'window.PulsoEngrave={' in source
index.write_text(source.replace('window.PulsoEngrave={',hook,1))

def xml(dense):
    s='<score-partwise version="4.0"><work><work-title>QA Names '+str(dense)+'</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'
    def note(pitch,octave,duration,staff,chord=False,lyric=False,alter=0):
        figure={1:'16th',4:'quarter',8:'half',16:'whole'}[duration]
        return '<note>'+('<chord/>' if chord else '')+f'<pitch><step>{pitch}</step>'+ (f'<alter>{alter}</alter>' if alter else '')+f'<octave>{octave}</octave></pitch><duration>{duration}</duration><voice>{staff}</voice><type>{figure}</type><staff>{staff}</staff>'+('<lyric number="1"><syllabic>single</syllabic><text>la</text></lyric>' if lyric else '')+'</note>'
    for i in range(1,5):
        s+=f'<measure number="{i}">'+('<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>' if i==1 else '')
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
 for w,h,mob in [(390,844,True),(1180,820,True),(1440,900,False)]:
  for dense in [False,True]:
   pg=b.new_page(viewport={'width':w,'height':h},has_touch=mob,is_mobile=mob,service_workers='block');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('console',lambda e:print('console',e.type,e.text[:170],flush=True) if e.type in ('warning','error') and '404' not in e.text else None)
   pg.goto(f'http://127.0.0.1:{server.server_port}/');pg.set_default_timeout(12000)
   pg.locator('input[name=name]').fill('QA Names');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.wait_for_function('window.playerQA',timeout=20000)
   if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
   pid=pg.evaluate('x=>playerQA.seed(x)',xml(dense))
   pg.locator('#homePage [data-flow=player]').click()
   pg.locator('#pieces [data-piece]').filter(has_text=f'QA Names {dense}').click()
   pg.evaluate('playerQA.setView("staff")');pg.evaluate("()=>{const e=document.getElementById('engravedMotion');e.value='flow';e.dispatchEvent(new Event('change'));}")
   pg.wait_for_function('playerQA.engraving()==="ready" && !document.getElementById("engravedScore").hidden',timeout=90000)
   pg.evaluate('PulsoEngrave.setNoteNames(false)')
   pg.wait_for_function('playerQA.engraving()==="ready" && !document.getElementById("engravedScore").hidden',timeout=90000)
   before=pg.evaluate('()=>({qa:PulsoEngrave.qaNames(),height:document.getElementById("engravedImage").getBoundingClientRect().height})')
   pg.evaluate('PulsoEngrave.setNoteNames(true)')
   pg.wait_for_function('playerQA.engraving()==="ready" && !document.getElementById("engravedScore").hidden',timeout=90000)
   after=pg.evaluate('()=>({qa:PulsoEngrave.qaNames(),height:document.getElementById("engravedImage").getBoundingClientRect().height})')
   lay=after['qa']['layout'];print(w,h,dense,'height',before['height'],after['height'],'size',lay['nameSize'],'labels',len(lay['labels']),'omitted',lay['omitted'],'spaced',after['qa']['spaced'],flush=True)
   if not dense:
    assert before['qa']['geom']==after['qa']['geom'],(before['qa']['geom'],after['qa']['geom'])
    assert abs(before['height']-after['height'])<1.1 and len(lay['labels'])==12
   else:
    # Native glyph scale remains equal even when extra staff clearance is necessary.
    old=before['height']/before['qa']['geom'][0]['crop']['h']
    new=after['height']/after['qa']['geom'][0]['crop']['h']
    assert abs(old-new)<.002, (old,new)
    assert len(lay['labels'])==58 and lay['omitted']==0
   assert not errors,errors
   pg.screenshot(path=f'/tmp/practica-names-{w}-{dense}.png')
   pg.close()
 b.close()
server.shutdown()
