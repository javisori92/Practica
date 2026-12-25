"""Actual responsive application settings and original synthetic pitch data only."""
import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.webkit.launch()
 for w,h in [(390,844),(844,390),(1024,768),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA voz');pg.locator('select[name=instrument]').select_option('voice')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#newLesson').click();pg.locator('#pieces [data-piece=demo]').click();pg.locator('#setupStart').wait_for()
  pg.locator('#lessonAdvanced summary').click()
  pg.locator('#voiceDisplay').wait_for()
  assert pg.locator('#voiceDisplay').input_value()=='bars'
  pg.locator('#voiceDisplay').select_option('curve')
  assert pg.locator('#studioVoiceDisplay').input_value()=='curve'
  assert pg.evaluate("()=>Object.values(localStorage).some(v=>v.includes('\"voiceDisplay\":\"curve\"'))")
  pg.locator('#voiceDisplay').select_option('bars')
  assert pg.evaluate("()=>Object.values(localStorage).some(v=>v.includes('\"voiceDisplay\":\"bars\"'))")
  # Paint independent synthetic exercise to real canvas; compare glass and curve pixel coverage.
  data=pg.evaluate("""({w,h})=>{
   const c=document.createElement('canvas');c.width=w;c.height=Math.max(150,h-140);const a=c.getContext('2d');
   const notes=[{midi:60,beat:0,duration:1},{midi:62,beat:1.2,duration:1}];
   const trace=[];for(let i=0;i<21;i++)trace.push({beat:i*.04,time:i*.02,midi:60.1,mapped:true});
   const state={notes,beat:.8,zoom:100,labels:true,hasLyrics:false,trace,marks:new Map(),difficulty:'medium',exact:true,livePitch:60.1,livePitchMapped:true,range:PracticaVoice.pitchRange(notes,c.height,100),effects:false,animationTime:1};
   function count(display){PracticaVoice.draw(a,c.width,c.height,{...state,display});const d=a.getImageData(0,0,c.width,c.height).data;let good=0;for(let i=0;i<d.length;i+=4)if((i/4%c.width)<Math.max(64,w*.28)-22&&d[i+1]>d[i]+18&&d[i+1]>d[i+2]+4&&d[i+1]>125)good++;return good}
   return {bars:count('bars'),curve:count('curve'),scroll:document.documentElement.scrollWidth,width:document.documentElement.clientWidth};
  }""",{'w':w,'h':h})
  assert data['bars']>data['curve'],data
  assert data['scroll']<=data['width']+2,data
  assert not errors,errors
  print(f'PASS {w}x{h}: default bars, persisted curve/bars selector, actual glass fills exceed line, no overflow/error',data,flush=True)
  pg.close()
 b.close()
