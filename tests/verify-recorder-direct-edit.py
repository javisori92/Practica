"""Actual recorder entry, synthetic touches, canvas rendering/seek/pitch/hand,
and exact source-clock pause/resume with mocked audio node scheduling.
No real browser audio hardware or physical Safari device."""
import sys, math
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]/'dist'
js=(base/'piano-free.js').read_text();css=(base/'piano-free.css').read_text()
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}dialog{margin:0}button,select{font-size:14px}</style><style>'+css+'</style><button id="pianoFreeOpen">Grabadora</button><script>'+js+'''\nwindow.soundLog=[];window.stopped=[];window.releaseLog=[];const a={get currentTime(){return performance.now()/1000},resume:()=>Promise.resolve()};PracticaPianoFree.mount({profile:{id:'directqa',name:'QA'},getAudio:()=>a,sound:(m,t,d,tag)=>{const n={m,t,d,tag,when:performance.now()/1000};soundLog.push(n);return n},release:tag=>releaseLog.push(tag),stopSound:ns=>stopped.push(...ns),canOpen:()=>true});</script>'''
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(320,568),(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
  touch=w<1300;p=b.new_page(viewport={'width':w,'height':h},screen={'width':w,'height':h},has_touch=touch,is_mobile=touch)
  errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.route('https://recorder.test/',lambda r:r.fulfill(body=html,content_type='text/html; charset=utf-8'));p.goto('https://recorder.test/');p.locator('#pianoFreeOpen').click()
  d=p.locator('#pianoFreeDialog');canvas=p.locator('#pfCanvas');play=p.locator('#pfPlay')
  assert p.locator('#pfNote').count()==0 and p.locator('#pfNoteHand').count()==0
  cdp=p.context.new_cdp_session(p)
  def center(loc):
   r=loc.bounding_box();return r['x']+r['width']/2,r['y']+r['height']*.85
  def hold(loc,ms):
   x,y=center(loc)
   if touch:
    cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y,'id':1}]});p.wait_for_timeout(ms);cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
   else:
    p.mouse.move(x,y);p.mouse.down();p.wait_for_timeout(ms);p.mouse.up()
  def drag(x,y,dx,dy):
   if touch:
    cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y,'id':1}]})
    for i in range(1,8):cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+dx*i/7,'y':y+dy*i/7,'id':1}]});p.wait_for_timeout(15)
    cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
   else:p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+dx,y+dy,steps=8);p.mouse.up()
  def tap(x,y):
   (p.touchscreen.tap if touch else p.mouse.click)(x,y)
  def time_ms():return int(p.locator('#pfClock').inner_text().split()[0])
  def save():
   p.locator('#pfFolder').click();p.locator('#pfSave').click();p.locator('#pfFolder').click();p.wait_for_timeout(80)
   return p.evaluate("JSON.parse(localStorage.getItem('practica.piano-free.v1.directqa'))[0]")
  def note_point(note):
   cr=canvas.bounding_box();kr=p.locator(f'#pfKeyboard [data-midi="{note["midi"]}"]').bounding_box();scale=max(70,cr['height']/3.5)
   return kr['x']+kr['width']/2,cr['y']+cr['height']-((note['start']+note['end'])/2-time_ms()/1000)*scale
  # Real independent touch recording, then ready at time zero with drawn bars.
  p.locator('#pfRecord').click();p.wait_for_function("document.querySelector('#pianoFreeDialog').dataset.mode==='record'")
  p.wait_for_timeout(100);keys=p.locator('#pfKeyboard .white')
  hold(keys.nth(4),760);p.wait_for_timeout(170);hold(keys.nth(6),380)
  p.locator('#pfStop').click();assert d.get_attribute('data-mode')=='idle'
  assert 'Grabación lista' in p.locator('#pfStatus').inner_text() and time_ms()==0
  assert play.get_attribute('aria-label')=='Reproducir' and play.is_enabled()
  before=save();assert len(before['notes'])==2,before
  first,second=before['notes'];assert before['duration']>1.3 and first['end']-first['start']>.65,before
  x,y=note_point(first);cr=canvas.bounding_box();assert cr['y']<y<cr['y']+cr['height'],(w,h,cr,y,before)
  pix=p.evaluate("""([x,y])=>{const c=document.querySelector('#pfCanvas'),r=c.getBoundingClientRect(),p=c.getContext('2d').getImageData(Math.round((x-r.left)*c.width/r.width),Math.round((y-r.top)*c.height/r.height),1,1).data;return [...p]}""",[x,y])
  assert max(pix[:3])>120,pix
  # Direct selection and hand buttons. No dropdowns in the editor surface.
  tap(x,y);tools=p.locator('#pfNoteTools');tools.wait_for(state='visible')
  target='left' if first['hand']=='right' else 'right';btn=p.locator('#pfLeftHand' if target=='left' else '#pfRightHand')
  btn.click();assert btn.get_attribute('aria-pressed')=='true'
  rect=tools.bounding_box();assert rect['x']>=-1 and rect['x']+rect['width']<=w+1,(w,h,rect)
  # Horizontal drag maps bar centers to the adjacent semitone, with
  # the selected note's exact onset, duration, dynamics and ID preserved.
  x,y=note_point(first);targetpitch=first['midi']+1
  kr=p.locator(f'#pfKeyboard [data-midi="{targetpitch}"]').bounding_box();dx=kr['x']+kr['width']/2-x
  assert abs(dx)>=6,(w,h,dx)
  drag(x,y,dx,0);assert tools.is_visible()
  after=save();n=next(a for a in after['notes'] if a['id']==first['id'])
  assert n['midi']==targetpitch and n['hand']==target,(w,h,n,first)
  for k in ['start','end','velocity','channel','id','rawStart','rawEnd']:assert n.get(k)==first.get(k),(k,n,first)
  assert next(a for a in after['notes'] if a['id']==second['id'])==second
  # Playback uses the same button to pause, preserving the source clock.
  play.click();p.wait_for_function("document.querySelector('#pianoFreeDialog').dataset.mode==='play'")
  assert play.get_attribute('aria-label')=='Pausar'
  p.wait_for_function("parseInt(document.querySelector('#pfClock').textContent)>300")
  play.click();assert d.get_attribute('data-mode')=='idle' and play.get_attribute('aria-label')=='Reproducir'
  paused=time_ms();p.wait_for_timeout(220);assert time_ms()==paused and 250<paused<650,(w,h,paused)
  assert p.evaluate('stopped.some(n=>n.tag===null)'),p.evaluate('soundLog')
  before_resume=p.evaluate('soundLog.length');play.click();p.wait_for_function("document.querySelector('#pianoFreeDialog').dataset.mode==='play'")
  p.wait_for_function(f"soundLog.length>{before_resume}");resumed=p.evaluate(f'soundLog.slice({before_resume})')
  assert resumed[0]['m']==n['midi'] and abs(resumed[0]['d']-(n['end']-paused/1000))<.07,(w,h,resumed,n,paused)
  assert time_ms()>=paused-10,time_ms()
  play.click();before_seek=time_ms()
  # A vertical gesture on the canvas scrubs, not edits note pitches.
  cr=canvas.bounding_box();drag(cr['x']+cr['width']*.04,cr['y']+cr['height']*.25,0,min(90,cr['height']*.50))
  assert time_ms()>before_seek+80,(w,h,before_seek,time_ms())
  # Manual stop rewinds, leaving the full editable take available.
  p.locator('#pfStop').click();assert time_ms()==0 and play.is_enabled()
  if w in (390,820):
   # Record a quantized take with metronome off, explicitly edit pitch and hand,
   # then restore raw timing; neither edit nor stable IDs may be lost.
   p.locator('#pfMenu').click();p.locator('#pfAutoQuantize').check();p.locator('#pfQuantizeGrid').select_option('eighth')
   p.locator('#pfBpm').fill('120');p.locator('#pfBpm').press('Tab');p.locator('#pfMenu').click()
   p.locator('#pfRecord').click();p.wait_for_function("document.querySelector('#pianoFreeDialog').dataset.mode==='record'")
   p.wait_for_timeout(175);hold(p.locator('#pfKeyboard .white').nth(4),490)
   p.wait_for_timeout(110);hold(p.locator('#pfKeyboard .white').nth(6),320);p.locator('#pfStop').click()
   quant=save();q,other=quant['notes'];assert 'rawDuration' in quant and q['start']!=q['rawStart']
   x,_=center(p.locator(f'#pfKeyboard [data-midi="{q["midi"]}"]'))
   # Tempo clock is a bar/beat label. At reset it is exactly at 0, so
   # compute the source point directly from the quantized note.
   cr=canvas.bounding_box();y=cr['y']+cr['height']-(q['start']+q['end'])/2*max(70,cr['height']/3.5)
   tap(x,y);tools.wait_for(state='visible')
   expect_hand='left' if q['hand']=='right' else 'right';p.locator('#pfLeftHand' if expect_hand=='left' else '#pfRightHand').click()
   cr=canvas.bounding_box();y=cr['y']+cr['height']-(q['start']+q['end'])/2*max(70,cr['height']/3.5)
   kr=p.locator(f'#pfKeyboard [data-midi="{q["midi"]+1}"]').bounding_box();drag(x,y,kr['x']+kr['width']/2-x,0)
   qedit=save();qe=next(n for n in qedit['notes'] if n['id']==q['id'])
   assert qe['midi']==q['midi']+1 and qe['hand']==expect_hand
   assert qe['rawStart']==q['rawStart'] and qe['rawEnd']==q['rawEnd']
   p.locator('#pfMenu').click();p.locator('#pfRestoreTiming').click();p.locator('#pfMenu').click()
   raw=save();rr=next(n for n in raw['notes'] if n['id']==q['id'])
   assert rr['midi']==qe['midi'] and rr['hand']==qe['hand'] and rr['start']==q['rawStart'] and rr['end']==q['rawEnd']
   assert raw['id']==quant['id'] and raw['duration']==quant['rawDuration'] and 'rawDuration' not in raw
   oo=next(n for n in raw['notes'] if n['id']==other['id']);assert oo['start']==other['rawStart'] and oo['end']==other['rawEnd'] and oo['midi']==other['midi']
   print('PASS combined quantized recording hand/pitch edit then raw restore',w,h,flush=True)
  assert not errors,errors;print('PASS ready preview, direct hand and pitch, exact pause/resume/seek',w,h,flush=True)
  p.close()
 b.close()
