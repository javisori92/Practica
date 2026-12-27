"""Real recorder mount; compare stored note timing with audio scheduling calls."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]/'dist'
js=(base/'piano-free.js').read_text();css=(base/'piano-free.css').read_text()
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}dialog{margin:0}'+css+'</style><button id="pianoFreeOpen">Grabadora</button><script>'+js+'''\nwindow.notes=[];window.clicks=[];const a={get currentTime(){return performance.now()/1000},resume:async()=>{}};PracticaPianoFree.mount({profile:{id:'timing',name:'QA'},getAudio:()=>a,sound:(m,t,d,tag,v)=>notes.push({m,t,d,tag,v}),click:(strong,t)=>clicks.push({strong,t}),release:()=>{},stopSound:()=>{},canOpen:()=>true});</script>'''
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1024,'height':768},has_touch=True,is_mobile=True);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('https://recorder.test/',lambda r:r.fulfill(body=html,content_type='text/html; charset=utf-8'));p.goto('https://recorder.test/');p.locator('#pianoFreeOpen').click()
 def setting():
  p.locator('#pfMenu').click()
 def hit(m,hold):
  r=p.locator(f'#pfKeyboard [data-midi="{m}"]').bounding_box()
  p.mouse.move(r['x']+r['width']/2,r['y']+r['height']*.85);p.mouse.down();p.wait_for_timeout(hold);p.mouse.up()
 def record(mode):
  p.locator('#pfRecord').click();p.wait_for_function("document.querySelector('#pianoFreeDialog').dataset.mode==='record'")
  if mode=='tempo':
   p.wait_for_function("document.querySelector('#pfStatus').textContent.startsWith('Grabando ·')")
  else:assert 'ms' in p.locator('#pfClock').inner_text()
  hit(60,200);p.wait_for_timeout(125);hit(64,100);p.locator('#pfStop').click();p.locator('#pfFolder').click();p.locator('#pfSave').click()
  return p.evaluate("JSON.parse(localStorage.getItem('practica.piano-free.v1.timing'))[0]")
 # Hide and show names without changing keyboard key labels for accessibility.
 setting();p.locator('#pfKeyNames').uncheck();assert p.locator('#pfKeyboard').evaluate("e=>e.classList.contains('pf-hide-names')");p.locator('#pfKeyNames').check();setting()
 free=record('free');assert free['timing']=={'mode':'free'} and len(free['notes'])==2,free
 assert p.evaluate('clicks.length')==0
 p.evaluate('notes=[]');p.locator('#pfPlay').click();p.wait_for_function("document.querySelector('#pianoFreeDialog').dataset.mode==='idle'",timeout=5000)
 heard=p.evaluate('notes');assert len(heard)==2,heard
 assert abs((heard[1]['t']-heard[0]['t'])-(free['notes'][1]['start']-free['notes'][0]['start']))<.005,(heard,free)
 for n,h in zip(free['notes'],heard):assert abs(h['d']-(n['end']-n['start']))<.005,(h,n)
 print('PASS free recording: original attacks and durations scheduled within 5ms',flush=True)
 setting();p.locator('#pfTiming').select_option('tempo');p.locator('#pfBpm').fill('240');p.locator('#pfBpm').press('Tab');p.locator('#pfBeats').select_option('3');setting()
 p.evaluate('clicks=[]');tempo=record('tempo');assert tempo['timing']=={'mode':'tempo','bpm':240,'beats':3},tempo
 met=p.evaluate('clicks');assert len(met)>=4 and met[0]['strong'] and not met[1]['strong'] and not met[2]['strong'] and met[3]['strong'],met
 assert all(abs(met[i]['t']-met[i-1]['t']-.25)<.005 for i in range(1,len(met))),met
 assert tempo['notes'][0]['start']<.45,tempo
 print('PASS tempo recording: three-beat count-in, 240 bpm click intervals, raw timing retained',flush=True)
 assert not errors,errors
 b.close()
