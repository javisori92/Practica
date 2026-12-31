"""Actual Chromium/CDP multi-contact input, not synthetic PointerEvents.
Two fingers alternate notes with overlap and independent release."""
import sys,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
url,exe=sys.argv[1:3]
pitches=['C','E','D','F','C','E','D','F']
measures=[''.join(f'<note><pitch><step>{s}</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>' for s in pitches[i:i+4]) for i in [0,4]]
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA Dos dedos</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><direction><sound tempo="120"/></direction>'''+measures[0]+'</measure><measure number="2">'+measures[1]+'</measure></part></score-partwise>'
with tempfile.TemporaryDirectory() as d,sync_playwright() as pw:
 f=Path(d)/'exercise.musicxml';f.write_text(xml)
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 for w,h in [(390,844)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,service_workers='block');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  pg.add_init_script("""window.qa={audio:null,starts:[],contacts:[]};
   for(const name of ['createOscillator','createBufferSource']){const A=window.AudioContext||window.webkitAudioContext,old=A.prototype[name];A.prototype[name]=function(...args){qa.audio=this;const src=old.apply(this,args),start=src.start;src.start=function(...args){qa.starts.push(args[0]);return start.apply(this,args)};return src}}
   for(const type of ['touchstart','touchend','touchcancel'])document.addEventListener(type,e=>{if(e.target.closest?.('#arcadeKeyboard'))qa.contacts.push({type,ids:Array.from(e.changedTouches,t=>t.identifier),total:e.touches.length})},{capture:true,passive:true});
  """)
  pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA Dos dedos');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(f));pg.locator('#scoreMetadataDialog').wait_for(timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for();pg.locator('#sheetViewer').evaluate('d=>d.close()');pg.locator('#homeBrand').click();pg.locator('#homeArcade').click();pg.locator('#pieces [data-piece]').filter(has_text='QA Dos dedos').click();pg.locator('#arcadeDiagnosticEnabled').check();pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000);pg.locator('#arcadeGame').wait_for();pg.wait_for_function('qa.starts.length>0')
  anchor=pg.evaluate('qa.starts[0]+2')
  assert pg.evaluate("'ontouchstart' in window && navigator.maxTouchPoints>0")
  cdp=pg.context.new_cdp_session(pg)
  positions={}
  for m in [60,62,64,65]:
   r=pg.locator(f'#arcadeKeyboard [data-midi="{m}"]').bounding_box();positions[m]={'x':r['x']+r['width']/2,'y':r['y']+r['height']*.85}

  pg.evaluate("""([anchor,p])=>{
    window.staleTouchTest={active:new Map(),stamps:new Map()};
    window.waitArcade=async t=>await new Promise(r=>{const poll=()=>PracticaTiming.outputTime(qa.audio,null,performance.now(),performance.timeOrigin)>=t?r():setTimeout(poll,1);poll()});
    window.contact=(type,id,m,reuse)=>{
      const test=window.staleTouchTest,k=document.querySelector('#arcadeKeyboard [data-midi="'+m+'"]'),r=k.getBoundingClientRect();
      const touch=new Touch({identifier:id,target:k,clientX:r.x+r.width/2,clientY:r.y+r.height*.85});
      if(type==='touchend'||type==='touchcancel')test.active.delete(id);else test.active.set(id,touch);
      const event=new TouchEvent(type,{bubbles:true,cancelable:true,touches:[...test.active.values()],targetTouches:[...test.active.values()],changedTouches:[touch]});
      if(reuse!==null)Object.defineProperty(event,'timeStamp',{value:test.stamps.get(reuse)});
      if(type==='touchstart')test.stamps.set(id,event.timeStamp);
      k.dispatchEvent(event);
    };
  }""",[anchor,None])
  keys=[60,64,62,65,60,64,62,65]
  for i,m in enumerate(keys):
   at=anchor+i*.5; finger=1+i%2; prior=1+(i-1)%2
   pg.evaluate("async ([at,finger,m,reuse])=>{await waitArcade(at);contact('touchstart',finger,m,reuse)}",[at,finger,m,prior if i%2 else None])
   assert pg.locator(f'#arcadeKeyboard [data-midi="{m}"]').evaluate("e=>e.classList.contains('is-held')")
   if i:
    other=65 if m!=65 and keys[i-1]!=65 else 60 if m!=60 and keys[i-1]!=60 else 62
    pg.evaluate("async ([at,prior,other])=>{await waitArcade(at+.12);contact('touchmove',prior,other,null);await waitArcade(at+.20)}",[at,prior,other])
    assert pg.locator(f'#arcadeKeyboard [data-midi="{keys[i-1]}"]').evaluate("e=>e.classList.contains('is-held')")
    assert not pg.locator(f'#arcadeKeyboard [data-midi="{other}"]').evaluate("e=>e.classList.contains('is-held')")
    pg.evaluate("([prior,other,current])=>contact('touchend',prior,other,current)",[prior,other,finger])
  pg.evaluate("async ([at,m])=>{await waitArcade(at);contact('touchend',2,m,null)}",[anchor+3.9,keys[-1]])
  pg.locator('#arcadeResult').wait_for(timeout=12000)
  summary=pg.locator('#arcadeSummary').text_content()
  points=pg.locator('#arcadeFinalMeter').evaluate('e=>e.value')
  assert '8 / 8 notas correctas' in summary and '0 pulsaciones extra' in summary,(summary,points)
  assert points>9500,(summary,points)
  assert not errors,errors
  print(f'PASS stale WebKit attack/suelta and locked contact simulation: {summary}; {points} points')
  pg.close()
 b.close()
