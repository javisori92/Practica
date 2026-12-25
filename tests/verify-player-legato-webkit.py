from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,sys,json
def fixture(instrument):
    piano=instrument=='piano'
    name='Piano' if piano else 'Flute'
    program=1 if piano else 74
    def note(pitch,slur=''):
        return f'<note><pitch><step>{pitch}</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff>{f"<notations><slur type={chr(34)}{slur}{chr(34)} number={chr(34)}1{chr(34)}/></notations>" if slur else ""}</note>'
    return f'<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA enlace aislado</work-title></work><part-list><score-part id="P1"><part-name>{name}</part-name><score-instrument id="P1-I1"><instrument-name>{name}</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>{program}</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>120</per-minute></metronome></direction-type><sound tempo="120"/></direction>{note("C","start")}{note("D")}{note("E","stop")}<note><rest/><duration>4</duration><voice>1</voice><type>quarter</type></note></measure></part></score-partwise>'
init="""
window.qaLegato={sources:[],gain:[],cancellations:0};
const stopSource=window.AudioScheduledSourceNode.prototype.stop;
window.AudioScheduledSourceNode.prototype.stop=function(...args){if(args.length===0)qaLegato.cancellations++;return stopSource.apply(this,args)};
const AC=window.AudioContext||window.webkitAudioContext;
const orig=AC.prototype.createBufferSource;
AC.prototype.createBufferSource=function(...args){
 const src=orig.apply(this,args);const st=src.start,sp=src.stop,obj={start:[],stop:[]};qaLegato.sources.push(obj);
 src.start=function(...args){obj.start=args;return st.apply(this,args)};src.stop=function(...args){obj.stop=args;return sp.apply(this,args)};return src
};
const createGain=AC.prototype.createGain;
AC.prototype.createGain=function(...args){
 const g=createGain.apply(this,args),v=g.gain,obj=[];qaLegato.gain.push(obj);
 for(const method of ['setValueAtTime','exponentialRampToValueAtTime']){const fn=v[method];v[method]=function(...args){obj.push([method,...args]);return fn.apply(this,args)}}
 return g;
}
"""
with tempfile.TemporaryDirectory() as temp, sync_playwright() as p:
 b=p.webkit.launch(headless=True)
 for instrument,w,h in [('flute',414,896),('piano',1024,768)]:
  path=Path(temp)/f'{instrument}.musicxml';path.write_text(fixture(instrument))
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=2,has_touch=True,is_mobile=True)
  pg.add_init_script(init);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8796/',wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA legato');pg.locator('select[name=instrument]').select_option(instrument);pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('[data-page="library"]').click()
  pg.locator('#files').set_input_files(str(path));pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible')
  pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(state='visible',timeout=30000)
  pg.evaluate('qaLegato.sources=[];qaLegato.gain=[]');pg.locator('#playerPlay').click()
  pg.wait_for_timeout(4500)
  out=pg.evaluate('qaLegato')
  print(instrument,w,h,json.dumps(out),errors,flush=True)
  assert not errors,errors
  src=[s for s in out['sources'] if len(s['start'])]
  assert len(src)==3,src
  t=[s['start'][0] for s in src]
  assert abs(t[1]-t[0]-.5)<.01 and abs(t[2]-t[1]-.5)<.01,t
  assert len(src[0]['start'])==1
  if instrument=='flute':assert all(len(s['start'])==2 and .025<s['start'][1]<.14 for s in src[1:]),src
  else:assert all(len(s['start'])==1 for s in src),src
  env=[g for g in out['gain'] if len(g)>=4]
  assert len(env)==3,env
  assert abs(env[0][-1][2]-t[1])<.001 and abs(env[1][-1][2]-t[2])<.001 and abs(env[2][-1][2]-t[2]-.46)<.001,env
  release=[g[-1][2]-g[-2][2] for g in env]
  assert abs(release[0]-(.005 if instrument=='flute' else .008))<.001 and abs(release[2]-.045)<.001,release
  if instrument=='piano':
   # Real transport: exercise front-loaded nodes through cancellation,
   # seek, tempo change, and an A–B loop. Never modify score or ranking.
   pg.locator('#playerStop').click()
   pg.evaluate('qaLegato.sources=[];qaLegato.gain=[];qaLegato.cancellations=0')
   pg.locator('#playerPlay').click()
   pg.wait_for_function('qaLegato.sources.length>=2')
   pg.locator('#playerPlay').click()
   pg.wait_for_function("!document.body.classList.contains('listening')")
   cancelled=pg.evaluate('qaLegato.cancellations')
   print('queued cancellation',cancelled,flush=True)
   assert cancelled>=2,cancelled
   pg.evaluate('''let el=document.getElementById('playerSeek');el.value='333';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));''')
   pg.wait_for_timeout(250)
   assert 300<=int(pg.locator('#playerSeek').input_value())<=370
   pg.evaluate('qaLegato.sources=[];qaLegato.gain=[];qaLegato.cancellations=0')
   pg.locator('#playerPlay').click();pg.wait_for_function('qaLegato.sources.length>=1')
   pg.evaluate("document.getElementById('playerFaster').click()")
   pg.wait_for_function("document.getElementById('playerTempo').textContent.includes('125') && qaLegato.cancellations>=1")
   pg.locator('#playerStop').click();pg.wait_for_function("!document.body.classList.contains('listening')")
   pg.evaluate('''let el=document.getElementById('playerSeek');el.value='333';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));document.getElementById('playerLoopB').click();el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));const loop=document.getElementById('playerLoop');loop.checked=true;loop.dispatchEvent(new Event('change',{bubbles:true}));qaLegato.sources=[];qaLegato.gain=[];''')
   pg.locator('#playerPlay').click()
   pg.wait_for_function('qaLegato.sources.length>=3',timeout=12000)
   pg.locator('#playerStop').click();pg.wait_for_function("!document.body.classList.contains('listening')")
   assert not errors,errors
   print('Pause, seek, tempo, A–B repeat and final cancellation passed',flush=True)
  pg.close()
 b.close()
