"""Mount real recorder and record two synthetic attacks with independent settings."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]/'dist'
js=(base/'piano-free.js').read_text();css=(base/'piano-free.css').read_text()
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}dialog{margin:0}'+css+'</style><button id="pianoFreeOpen">Grabadora</button><script>'+js+'''\nwindow.notes=[];window.clicks=[];const a={get currentTime(){return performance.now()/1000},resume:async()=>{}};PracticaPianoFree.mount({profile:{id:'qaquant',name:'QA'},getAudio:()=>a,sound:(m,t,d,tag,v)=>notes.push({m,t,d,tag,v}),click:(strong,t)=>clicks.push({strong,t}),release:()=>{},stopSound:()=>{},canOpen:()=>true});</script>'''
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(844,390),(820,1180),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.route('https://recorder.test/',lambda r:r.fulfill(body=html,content_type='text/html; charset=utf-8'));p.goto('https://recorder.test/');p.locator('#pianoFreeOpen').click()
  def settings():
   if not p.locator('#pfSettingsPanel').is_visible():p.locator('#pfMenu').click()
  def choose(metro,quant):
   settings()
   if metro:p.locator('#pfMetronome').check()
   else:p.locator('#pfMetronome').uncheck()
   if quant:p.locator('#pfAutoQuantize').check()
   else:p.locator('#pfAutoQuantize').uncheck()
   assert p.locator('#pfBpmField').is_visible()==(metro or quant)
   assert p.locator('#pfQuantizeField').is_visible()==quant
   if metro or quant:
    p.locator('#pfBpm').fill('240');p.locator('#pfBpm').press('Tab');p.locator('#pfBeats').select_option('3')
   if quant:p.locator('#pfQuantizeGrid').select_option('half')
   p.locator('#pfMenu').click()
  def hit(m,hold):
   r=p.locator(f'#pfKeyboard [data-midi="{m}"]').bounding_box()
   p.mouse.move(r['x']+r['width']/2,r['y']+r['height']*.85);p.mouse.down();p.wait_for_timeout(hold);p.mouse.up()
  def saved():
   return p.evaluate("JSON.parse(localStorage.getItem('practica.piano-free.v1.qaquant'))[0]")
  def save_current():
   if not p.locator('#pfLibraryPanel').is_visible():p.locator('#pfFolder').click()
   p.locator('#pfSave').click()
   return saved()
  def record(metro,quant):
   choose(metro,quant);p.evaluate("clicks=[]")
   p.locator('#pfRecord').click();p.wait_for_function("document.querySelector('#pianoFreeDialog').dataset.mode==='record'")
   if metro:p.wait_for_function("document.querySelector('#pfStatus').textContent.startsWith('Grabando ·')")
   p.wait_for_timeout(52);hit(60,140);p.wait_for_timeout(125);hit(64,100)
   p.locator('#pfStop').click();d=save_current();met=p.evaluate('clicks')
   assert len(d['notes'])==2,d
   if metro:
    assert len(met)>=4 and met[0]['strong'] and not met[1]['strong'] and not met[2]['strong'] and met[3]['strong'],met
   else:assert not met,met
   if quant:
    assert d['timing']['quantize']=='half',d
    assert (d['timing'].get('metronome',True))==metro,d
    for n in d['notes']:
     assert abs(n['start']-round(n['rawStart']/.5)*.5)<.00001,n
     assert abs(n['end']-n['start']-(n['rawEnd']-n['rawStart']))<.00001,n
   else:
    assert 'rawDuration' not in d and all('rawStart' not in n for n in d['notes']),d
    assert d['timing']['mode']==('tempo' if metro else 'free'),d
   return d
  settings();assert not p.locator('#pfMetronome').is_checked() and not p.locator('#pfAutoQuantize').is_checked()
  assert not p.locator('#pfRestoreTiming').is_visible()
  free=record(False,False)
  metro=record(True,False)
  quant=record(False,True)
  both=record(True,True)
  # Revert the already-saved quantization but leave the recording and metadata.
  settings();p.locator('#pfRestoreTiming').click();assert not p.locator('#pfRestoreTiming').is_visible()
  p.locator('#pfMenu').click();restored=save_current()
  assert restored['id']==both['id'],restored
  assert 'rawDuration' not in restored and restored['duration']==both['rawDuration'],restored
  for n in restored['notes']:
   orig=next(o for o in both['notes'] if o['id']==n['id']);assert n['start']==orig['rawStart'] and n['end']==orig['rawEnd'],(n,orig)
  p.reload();p.locator('#pianoFreeOpen').click();settings()
  assert p.locator('#pfMetronome').is_checked() and p.locator('#pfAutoQuantize').is_checked() and p.locator('#pfQuantizeGrid').input_value()=='half'
  assert not errors,errors
  print(f'PASS {w}×{h}: independent metronome/quantize, exact lengths, four combinations, restore, prefs',flush=True)
  p.close()
 b.close()
