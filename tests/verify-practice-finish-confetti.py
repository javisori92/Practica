"""Exercise the actual practice finish/result lifecycle and shared Arcade renderer.
Synthetic score and isolated grading/audio/persistence boundaries; no protected music.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]
src=(base/'dist'/'index.html').read_text()
lifecycle=src[src.index('function finish(complete=false){'):src.index('function showRecitalBeat(')]
arcade=(base/'dist'/'piano-arcade.js').read_text()
animation=src[src.index('function ensureAnim(){'):src.index('function rescale(){')]
sparks=src[src.index('const CASCADE_PARTICLE_LIMIT='):src.index('// Cache the next distinct attack')]

stub="""
const $=id=>document.getElementById(id);
let pendingResult=null,session=null,recent=null,page='practice',shows=0,commits=0,cancels=0,lastStudyActivity=0,cascadeEffects=true;
const resultHoldMs=2400;
let notes=[{midi:60,beat:0,duration:1},{midi:64,beat:1,duration:1}],piece={id:'qa',title:'Original QA',tracks:[{name:'Piano'}]},part=0,segment='all',instrumentId='piano',touchReductionUsed=false;
let now=()=>10,performanceInputTime=(s,t)=>t,relativeTime=t=>t-session.start;
const PulsoScore={grade:()=>({score:100})};
const noop=()=>{};
const clearKeys=noop,updateBeat=noop,updateTransport=noop,status=noop,silence=noop,showTarget=noop,tell=noop,reviewScore=noop,focusResultHeading=noop;
let view='roll',raf=0,performancePause=null,rollParticles=[],rollFlashes=[],rollContacts=new Map(),painted=0;
function hexAlpha(hex,a){return 'rgba(80,212,154,'+a+')'}
function draw(){if(view!=='roll')return;painted++;const c=$('canvasBox').querySelector('canvas'),g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);drawCascadeSparks(g,rollParticles,performance.now(),new Map([[60,{c:.5}]]),n=>n*c.width,c.width,c.height-4)}

const persistResult=()=>commits++;
const showResult=()=>{shows++;page='results'};
function cancelSession(){cancels++;clearPendingResult();session=null;cancelAnimationFrame(raf);raf=0;rollParticles=[];}
const reduceMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
function begin({staff=false,recital=false,interrupted=false,performed=1}={}){
 clearPendingResult();recent=null;page='practice';shows=commits=cancels=painted=0;rollParticles=[];rollFlashes=[];rollContacts.clear();view=staff?'staff':'roll';cascadeSparks(rollParticles,60,'#50d49a',performance.now());
 $('canvasBox').hidden=staff;$('engraved').hidden=!staff;
 session={input:'touch',level:'notes',beatSeconds:1,held:new Map(),actual:Array.from({length:performed},()=>({midi:60,time:0,duration:1})),clicks:[],start:1,end:3,bpm:60,recital,interruptedCapture:interrupted};
}
function state(){return {shows,commits,cancels,pending:!!pendingResult}}
"""
html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}section{position:relative;width:100%;height:65vh;overflow:hidden}canvas{width:100%;height:100%;display:block}#canvasBox{background:#152934}#engraved{background:white}[hidden]{display:none!important}</style><section id="canvasBox"><canvas></canvas></section><section id="engraved"></section><div id="overlay"></div><script>'+arcade+'</script><script>'+stub+lifecycle+animation+sparks+'</script>'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox'])
 for w,h in [(320,568),(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=2)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.set_content(html)
  for staff in [False,True]:
   pg.evaluate('(staff)=>{begin({staff});finish(true);finish(true)}',staff)
   c=pg.locator(('#engraved' if staff else '#canvasBox')+' .practice-finish-confetti')
   assert c.count()==1 and c.get_attribute('aria-hidden')=='true'
   if not staff:
    before=pg.evaluate('painted')
    pg.wait_for_function(f'painted>{before}+3',timeout=800)
    pg.wait_for_function('rollParticles.length===0',timeout=1200)
    assert c.count()==1 and pg.evaluate('state().pending'), 'Sparks must decay while celebration continues'

   assert c.evaluate("e=>getComputedStyle(e).pointerEvents")=='none'
   # The two opposed upward cones must actually draw visible foil on both
   # halves, not merely insert an empty canvas or alter the score layer.
   pg.wait_for_function("""()=>{const c=document.querySelector('.practice-finish-confetti');if(!c)return false;const {width:w,height:h}=c,data=c.getContext('2d').getImageData(0,0,w,h).data;let l=0,r=0;for(let i=3;i<data.length;i+=4){if(data[i]>25){const x=((i-3)/4)%w;if(x<w/2)l++;else r++;}}return l>10&&r>10}""",timeout=1200)
   assert pg.evaluate('state()')=={'shows':0,'commits':1,'cancels':0,'pending':True}
   pg.wait_for_function('state().shows===1',timeout=3000)
   assert c.count()==0 and pg.evaluate('state()')=={'shows':1,'commits':1,'cancels':1,'pending':False}
  # Early completion and a natural interruption must never show confetti.
  pg.evaluate('begin();finish(false)')
  assert pg.locator('.practice-finish-confetti').count()==0 and pg.evaluate('state().shows')==1
  pg.evaluate('begin({performed:0});finish(false)')
  assert pg.evaluate('state().shows')==0 and pg.locator('.practice-finish-confetti').count()==0
  for s in ['{recital:true}','{performed:0}','{interrupted:true}']:
   pg.evaluate(f'begin({s});finish(true)')
   assert pg.locator('.practice-finish-confetti').count()==0
   pg.evaluate('clearPendingResult()')
  # Ver resultados skips the remaining celebration and must stop its frame.
  pg.evaluate('begin();finish(true);revealPendingResult()')
  assert pg.locator('.practice-finish-confetti').count()==0 and pg.evaluate('state().shows')==1
  pg.evaluate('begin();finish(true);cancelSession()')
  assert pg.locator('.practice-finish-confetti').count()==0 and pg.evaluate('state().shows')==0
  pg.evaluate('cascadeEffects=false;begin();finish(true)')
  assert pg.locator('.practice-finish-confetti').count()==0 and pg.evaluate('state().pending')
  pg.evaluate('revealPendingResult();cascadeEffects=true')
  pg.emulate_media(reduced_motion='reduce')
  pg.evaluate('begin();finish(true)')
  assert pg.locator('.practice-finish-confetti').count()==0 and pg.evaluate('state().pending')
  pg.evaluate('revealPendingResult()')
  assert pg.evaluate('state().shows')==1
  assert not errors,errors
  print('PASS practice natural finish roll/staff, bilateral painted foil, early exit, cancellation, reduced motion and exactly-once result',w,h,flush=True)
  pg.close()
 b.close()
