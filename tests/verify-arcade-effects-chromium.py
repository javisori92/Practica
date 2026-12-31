"""Actual Arcade entry and deterministic synthetic exercise. Render evidence only,
not an assertion about physical-device FPS. No external musical score used."""
import json,sys,statistics
from pathlib import Path
from playwright.sync_api import sync_playwright
url=sys.argv[1]
def fixture():
 header='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA Efectos</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'''
 attrs='<attributes><divisions>2</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>150</per-minute></metronome></direction-type><sound tempo="150"/></direction>'
 pitches=['C','E','D','F','D','G','E','C']
 measures=[]
 for i in range(5):
  notes=''.join(f'<note><pitch><step>{pitches[(j+i*3)%8]}</step><octave>4</octave></pitch><duration>1</duration><type>eighth</type></note>' for j in range(8))
  measures.append(f'<measure number="{i+1}">{attrs if i==0 else ""}{notes}</measure>')
 return header+''.join(measures)+'</part></score-partwise>'
path=Path('/tmp/qa-arcade-effects.musicxml');path.write_text(fixture())
init="""window.qaFX={audio:null,starts:[],frames:[],drawCalls:0};
for(const name of ['createOscillator','createBufferSource']){
 const C=window.AudioContext||window.webkitAudioContext,old=C.prototype[name];
 C.prototype[name]=function(...args){qaFX.audio=this;const src=old.apply(this,args),start=src.start;src.start=function(...args){qaFX.starts.push({at:args[0],hz:src.frequency?.value||0});return start.apply(this,args)};return src}
}
const oldClear=CanvasRenderingContext2D.prototype.clearRect;
CanvasRenderingContext2D.prototype.clearRect=function(...args){if(this.canvas.id==='arcadeCanvas')qaFX.frames.push(performance.now());return oldClear.apply(this,args)};
const oldImage=CanvasRenderingContext2D.prototype.drawImage;
CanvasRenderingContext2D.prototype.drawImage=function(...args){if(this.canvas.id==='arcadeCanvas')qaFX.drawCalls++;return oldImage.apply(this,args)};
"""
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox'])
 for w,h in [(320,568),(414,896),(600,900),(1024,768),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=2 if w<600 else 1,has_touch=w<1300,is_mobile=w<1300,accept_downloads=True)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.add_init_script(init);pg.goto(url,wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA Efectos');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#homePage [data-page="library"]').click();pg.locator('#files').set_input_files(str(path));pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible')
  pg.locator('#sheetViewer').evaluate('d=>d.close()');pg.locator('#homeBrand').click();pg.locator('#homeArcade').click();pg.locator('#pieces [data-piece]').filter(has_text='QA Efectos').click()
  assert '40 notas' in pg.locator('#arcadeDetails').inner_text();assert pg.locator('#arcadeEffects').get_attribute('aria-pressed')=='true'
  pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000);pg.locator('#arcadeGame').wait_for(timeout=15000)
  # Audit worst-case counts without changing underlying data or waiting for a long chart.
  geometry=pg.evaluate("""()=>{const q=s=>document.querySelector(s),ids=['#arcadePoints','#arcadeStreak','#arcadeRecordValue','#arcadeRecordLabel','#arcadeFeedback'],values=['10.000','60000','10.000','¡Nuevo récord!','60000 aciertos · 60000 fallos · 60000 extras'],old=ids.map(s=>q(s).textContent),box=e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]};const before=box(q('#arcadeCanvas'));ids.forEach((s,i)=>q(s).textContent=values[i]);const after=box(q('#arcadeCanvas')),hud=box(q('.arcade-hud')),feedback=q('#arcadeFeedback'),text=document.createRange();text.selectNodeContents(feedback);const t=text.getBoundingClientRect(),data={before,after,hud,feedback:box(feedback),text:[t.left,t.top,t.right,t.bottom],streak:box(q('.arcade-streak-hud')),score:box(q('.arcade-score-hud')),record:box(q('#arcadeRecordHud')),head:box(q('.arcade-head')),title:box(q('.arcade-heading')),actions:box(q('.arcade-head-actions'))};ids.forEach((s,i)=>q(s).textContent=old[i]);return data;}""")
  x=geometry
  assert abs(x['before'][1]-x['after'][1])<1 and abs(x['before'][3]-x['after'][3])<1,(w,h,x)
  assert x['streak'][2]<=x['score'][0]+1 and x['score'][2]<=x['record'][0]+1 and x['record'][2]<=x['hud'][2]+1,(w,h,x)
  assert x['text'][0]>=x['feedback'][0]-1 and x['text'][2]<=x['feedback'][2]+1,(w,h,x)
  assert x['title'][2]<=x['actions'][0]+1 and x['actions'][2]<=x['head'][2]+1,(w,h,x)
  pg.wait_for_function('qaFX.starts.length>0')
  first=pg.evaluate('qaFX.starts[0].at');anchor=first+4*.4
  # The exercise's 40 original isolated eighth notes follow exact MIDI. Pointer
  # timestamps use the app's output clock, not the headless process scheduler.
  pg.evaluate("""anchor=>{window.qaRun=(async()=>{const pitches=[60,64,62,65,62,67,64,60],wait=t=>new Promise(resolve=>{const poll=()=>{if(PracticaTiming.outputTime(qaFX.audio,null,performance.now(),performance.timeOrigin)>=t)resolve();else setTimeout(poll,2)};poll()});
  for(let i=0;i<40;i++){const m=pitches[(i%8+Math.floor(i/8)*3)%8],k=document.querySelector('#arcadeKeyboard [data-midi="'+m+'"]'),r=k.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height*.89,t=anchor+i*.2;
   const fire=(type,target)=>{const e=new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:10,button:0,pointerType:'mouse',clientX:x,clientY:y});const now=performance.now(),at=PracticaTiming.outputTime(qaFX.audio,null,now,performance.timeOrigin);Object.defineProperty(e,'timeStamp',{value:now+(target-at)*1000});k.dispatchEvent(e)};
   await wait(t);fire('pointerdown',t);await wait(t+.188);fire('pointerup',t+.188);
  }})();return true;}""",anchor)
  for streak in [10,30]:
   pg.wait_for_function("s=>Number(document.querySelector('#arcadeStreak').textContent)>=s",arg=streak,timeout=14000)
   pg.wait_for_timeout(175)
   outdir=Path(sys.argv[3]);outdir.mkdir(parents=True,exist_ok=True)
   pg.screenshot(path=str(outdir/f'arcade-fx-{w}x{h}-streak{streak}.png'))
  pg.locator('#arcadeResult').wait_for(timeout=16000)
  summary=pg.locator('#arcadeSummary').inner_text() if pg.locator('#arcadeSummary').is_visible() else pg.locator('#arcadeSummary').text_content()
  assert '40 / 40 notas correctas' in summary,(summary,w,h)
  stats=pg.evaluate('({frames:qaFX.frames,drawCalls:qaFX.drawCalls})');frames=stats['frames'];dt=[(y-x) for x,y in zip(frames,frames[1:]) if y>x]
  fps=round((len(frames)-1)*1000/(frames[-1]-frames[0]),1);assert fps>20,(fps,w,h)
  assert stats['drawCalls']>100,stats['drawCalls']
  print(f'PASS {w}×{h}: {summary}; {fps} measured software-render frames/s, median interval {statistics.median(dt):.1f} ms; {stats["drawCalls"]} sprite draws, no HUD clipping',flush=True)
  assert not errors,errors
  if w==320:
   pg.locator('#arcadeEffects').click();assert pg.locator('#arcadeEffects').get_attribute('aria-pressed')=='false'
   pg.evaluate('qaFX.drawCalls=0;qaFX.frames=[]');pg.locator('#arcadeRetry').click();pg.locator('#tuneBegin').click(timeout=45000);pg.locator('#arcadeGame').wait_for();pg.wait_for_timeout(350)
   assert pg.evaluate('qaFX.drawCalls')==0,'FX off must not render sprites'
   pg.locator('#arcadeExit').click();pg.locator('#arcadeConfirmApply').click();pg.locator('#homeBrand').click();pg.locator('#homeArcade').click();pg.locator('#pieces [data-piece]').filter(has_text='QA Efectos').click()
   pg.emulate_media(reduced_motion='reduce')
   pg.wait_for_function("document.documentElement.dataset.appearanceMotion==='reduce' && document.querySelector('#arcadeEffects').disabled && document.querySelector('#arcadeEffects').getAttribute('aria-pressed')==='false'",timeout=5000)
  pg.close()
 b.close()
