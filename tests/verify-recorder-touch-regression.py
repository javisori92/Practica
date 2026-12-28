"""Regression: real contact stream, independent releases, iOS selection guards,
and whole-white-key geometry. Chromium touch emulator; not physical Safari."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]/'dist'
js=(base/'piano-free.js').read_text();css=(base/'piano-free.css').read_text()
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}dialog{margin:0}button,select{font-size:14px}</style><style>'+css+'</style><button id="pianoFreeOpen">Grabadora</button><script>'+js+'''\nwindow.soundLog=[];window.releaseLog=[];window.rawEvents=[];PracticaPianoFree.mount({profile:{id:'touchreg',name:'QA'},getAudio:()=>({get currentTime(){return performance.now()/1000},resume:()=>Promise.resolve()}),sound:(m,t,d,tag)=>soundLog.push({m,tag,t}),release:tag=>releaseLog.push({tag,t:performance.now()/1000}),stopSound:()=>{},canOpen:()=>true});for(const type of ['touchstart','touchend','touchcancel','pointerdown','pointercancel','pointerup'])document.querySelector('#pfKeyboard').addEventListener(type,e=>rawEvents.push({type,changed:[...e.changedTouches||[]].map(t=>t.identifier),touches:[...e.touches||[]].map(t=>t.identifier),pid:e.pointerId||null}));</script>'''
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox'])
 for w,h in [(390,844),(820,1180),(1180,820)]:
  p=b.new_page(viewport={'width':w,'height':h},screen={'width':w,'height':h},has_touch=True,is_mobile=True)
  p.route('https://recorder.test/',lambda r:r.fulfill(body=html,content_type='text/html; charset=utf-8'));p.goto('https://recorder.test/');p.locator('#pianoFreeOpen').click()
  def geom():
   return p.evaluate("""()=>{const ks=[...document.querySelectorAll('#pfKeyboard .white')],k=ks[0].getBoundingClientRect();return {count:ks.length,w:k.width,h:k.height,rail:document.querySelector('.pf-register').getBoundingClientRect().height,range:document.querySelector('#pfRange').textContent}}""")
  default=geom();ratio=4.3 if w<600 else 3.35
  assert abs(default['h']/default['w']-ratio)<.03,default
  assert default['count']==(12 if w<600 else w//56),default
  assert default['rail']==26,default
  assert p.locator('#pfRange').evaluate('e=>e.getBoundingClientRect().width')<=1
  assert p.locator('#pfKeyboard .white').first.evaluate('e=>getComputedStyle(e).userSelect')=='none'
  # Horizontal panning preserves proportions; vertical reaches stable boundaries.
  def drag(dx,dy):
   r=p.locator('#pfGrip').bounding_box();x=r['x']+r['width']/2;y=r['y']+r['height']/2
   p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+dx,y+dy,steps=6);p.mouse.up()
  drag(-100,0);pan=geom();assert pan['range']!=default['range'] and pan['count']==default['count'],pan
  drag(0,200);small=geom();assert small['count']>pan['count'] and abs(small['h']/small['w']-ratio)<.03,small
  drag(0,200);small2=geom();assert small2['count']==small['count'],small2
  drag(0,-500);large=geom();assert large['count']<small['count'] and abs(large['h']/large['w']-ratio)<.03,large
  drag(0,-500);large2=geom();assert large2['count']==large['count'],large2
  p.locator('#pfRecord').click();p.wait_for_function("document.querySelector('#pianoFreeDialog').dataset.mode==='record'")
  p.wait_for_timeout(120)
  assert len(p.locator('#pfKeyboard .white').all())>=6,geom()
  # Chromium CDP native touch events, with staggered fingers and a long hold.
  cdp=p.context.new_cdp_session(p)
  points=[]
  for i in [3,5]:
   r=p.locator('#pfKeyboard .white').nth(i).bounding_box();points.append(dict(x=r['x']+r['width']/2,y=r['y']+r['height']*.85,id=i))
  cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[points[0]]})
  p.wait_for_timeout(120)
  cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[points[0],points[1]]})
  p.wait_for_timeout(700)
  assert p.evaluate('soundLog.length')==2,p.evaluate('rawEvents')
  assert p.evaluate('releaseLog.length')==0,p.evaluate('rawEvents')
  # CDP touchEnd names the contact to terminate, leaving the other active.
  cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[points[1]]})
  p.wait_for_timeout(350)
  assert p.evaluate('releaseLog.length')==1,p.evaluate('rawEvents')
  cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
  p.wait_for_timeout(80)
  assert p.evaluate('releaseLog.length')==2,p.evaluate('rawEvents')
  cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':points});p.wait_for_timeout(650)
  assert p.evaluate('soundLog.length')==4,p.evaluate('rawEvents')
  cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[points[1]]});p.wait_for_timeout(300)
  assert p.evaluate('releaseLog.length')==3,p.evaluate('rawEvents')
  cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});p.wait_for_timeout(80)
  assert p.evaluate('releaseLog.length')==4,p.evaluate('rawEvents')
  assert p.evaluate("(()=>{const e=new Event('selectstart',{bubbles:true,cancelable:true});document.querySelector('#pfKeyboard .white').dispatchEvent(e);return e.defaultPrevented})()")
  assert p.evaluate('getSelection().toString()===""')
  p.locator('#pfStop').click();p.locator('#pfFolder').click();p.locator('#pfSave').click()
  take=p.evaluate("JSON.parse(localStorage.getItem('practica.piano-free.v1.touchreg'))[0]");notes=take['notes']
  assert len(notes)==4,notes
  assert notes[0]['midi']!=notes[1]['midi'] and abs(notes[1]['start']-notes[0]['start']-.12)<.1,notes
  durations=[n['end']-n['start'] for n in notes]
  assert abs(notes[3]['start']-notes[2]['start'])<.005 and durations[2]>.85 and durations[3]>.55 and durations[2]-durations[3]>.2,notes
  assert durations[0]>1 and durations[1]>.6 and durations[0]-durations[1]>.3,(notes,p.evaluate('rawEvents'))
  # A wide recording can be explored during playback; the rail must not play
  # accidental notes, and scheduled playback notes have no live contact tag.
  p.locator('#pfPlay').click();p.wait_for_function("document.querySelector('#pianoFreeDialog').dataset.mode==='play'")
  before=geom();drag(-100,0);after=geom()
  assert before['range']!=after['range'] and before['count']==after['count'],(before,after)
  assert p.evaluate('soundLog.filter(x=>x.tag).length')==4
  p.locator('#pfStop').click()
  print('PASS',w,h,'white keys default/min/max',default['count'],large['count'],small['count'],'independent timings',durations,flush=True)
  p.close()
 b.close()
