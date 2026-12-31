import sys,tempfile,statistics
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image,ImageChops
url,exe,out=sys.argv[1:4]; out=Path(out);out.mkdir(exist_ok=True)
def note(s,o,d=1,t='eighth'):
 return f'<note><pitch><step>{s}</step><octave>{o}</octave></pitch><duration>{d}</duration><type>{t}</type></note>'
parts=[note('C',4,2,'quarter')+'<note><rest/><duration>6</duration><type>half</type><dot/></note>','<note><rest measure="yes"/><duration>8</duration><type>whole</type></note>',note('G',4,8,'whole')]
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA Espera</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>2</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><direction><sound tempo="120"/></direction>'''+parts[0]+'</measure><measure number="2">'+parts[1]+'</measure><measure number="3">'+parts[2]+'</measure></part></score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 f=Path(tmp)/'halo.musicxml';f.write_text(xml)
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 for w,h,reduced in [(414,896,False),(1024,768,False),(414,896,True)]:
  pg=b.new_page(viewport={'width':w,'height':h},screen={'width':w,'height':h},has_touch=True,is_mobile=True,reduced_motion='reduce' if reduced else 'no-preference',device_scale_factor=2,user_agent='Mozilla/5.0 ('+('iPhone; CPU iPhone OS' if w<500 else 'iPad; CPU OS')+' 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',service_workers='block');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.set_default_timeout(20000)
  pg.add_init_script('window.qa={disabled:false,count:0,freeze:null,render:null,pulseDraws:0};const old=CanvasRenderingContext2D.prototype.drawImage;CanvasRenderingContext2D.prototype.drawImage=function(s,...a){if(s.width===48&&s.height===80)qa.count++;return old.call(this,s,...a)}')
  def hook(route):
   r=route.fetch();js=r.text()
   js=js.replace('if(intense)drawWaitPulse(ctx,w,h,waitPulses,t,sprites.waitPulse,economy,waitFinale);','if(intense&&!qa.disabled)drawWaitPulse(ctx,w,h,waitPulses,t,sprites.waitPulse,economy,waitFinale);')
   js=js.replace('if(!sprite||alpha<=0)return;','if(!sprite||alpha<=0)return;qa.pulseDraws++;')
   js=js.replace("if(!chart||!ctx||mode!=='playing')return;if(intense", "if(!chart||!ctx||mode!=='playing')return;if(qa.freeze!==null){t=qa.freeze;lastDraw=slowUntil=-Infinity}if(intense")
   js=js.replace(' function updateRecordHud(points){',' window.qa.render=(t)=>{lastDraw=slowUntil=-Infinity;draw(t)};window.qa.notes=()=>game.states;window.qa.pulses=()=>waitPulses;window.qa.finale=()=>waitFinale;\n function updateRecordHud(points){')
   route.fulfill(response=r,body=js)
  pg.route('**/piano-arcade.js*',hook)
  pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA Espera');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(f));pg.locator('#scoreMetadataDialog').wait_for();pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for();pg.locator('#sheetViewer').evaluate('d=>d.close()')
  pg.locator('#homeBrand').click();pg.locator('#homeArcade').click();pg.locator('#pieces [data-piece]').filter(has_text='QA Espera').click();pg.locator('#arcadeDialog').wait_for();pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000);pg.locator('#arcadeGame').wait_for();pg.wait_for_function('qa.notes && qa.notes()?.length>0')
  pg.evaluate('qa.freeze=2.065;qa.pulseDraws=0;qa.render(2.065)')
  btn=pg.locator('#arcadeEffects');canvas=pg.locator('#arcadeCanvas')
  if reduced:
   assert btn.is_disabled() and btn.get_attribute('aria-pressed')=='false'
   assert pg.evaluate('qa.pulseDraws')==0
   print(f'PASS {w}x{h}: reduced motion suppresses all wake sprites',flush=True)
  else:
   assert btn.get_attribute('aria-pressed')=='true';assert pg.evaluate('qa.pulseDraws')>0;assert pg.evaluate('qa.pulses().some(p=>p.at===2)')
   label=f'{w}x{h}'
   pg.evaluate('qa.disabled=true;qa.render(2.065)')
   canvas.screenshot(path=str(out/f'{label}-before.png'))
   pg.evaluate('qa.disabled=false;qa.render(2.065)')
   canvas.screenshot(path=str(out/f'{label}-after.png'))
   before=Image.open(out/f'{label}-before.png').convert('RGB');after=Image.open(out/f'{label}-after.png').convert('RGB')
   diff=ImageChops.difference(before,after);changed=sum(p!=(0,0,0) for p in diff.getdata());assert changed>100
   ww,hh=diff.size;edge=max(2,int(ww*.04));assert max(diff.crop((0,0,edge,hh)).getextrema()[2])>30 and max(diff.crop((ww-edge,0,ww,hh)).getextrema()[2])>30
   assert pg.evaluate('qa.freeze=.045;qa.pulseDraws=0;qa.render(.045);qa.pulseDraws')==0 # sounding first note
   assert pg.evaluate('qa.freeze=.545;qa.pulseDraws=0;qa.render(.545);qa.pulseDraws')==0 # partial rest must not flash
   assert pg.evaluate('qa.freeze=-.455;qa.pulseDraws=0;qa.render(-.455);qa.pulseDraws')>0 # count-in
   assert pg.evaluate('qa.freeze=2.065;qa.pulseDraws=0;qa.render(2.065);qa.pulseDraws')>0 # silence
   assert pg.evaluate('qa.finale().at===4 && qa.finale().end===6')
   assert pg.evaluate('qa.freeze=5;qa.pulseDraws=0;qa.render(5);qa.pulseDraws')>0 # held finale
   assert pg.evaluate('qa.freeze=6.14;qa.render(6.14);+document.querySelector(".arcade-stage").style.opacity')<.9
   assert pg.evaluate('qa.freeze=6.28;qa.pulseDraws=0;qa.render(6.28);qa.pulseDraws')==0
   pg.evaluate('qa.freeze=2.065');btn.evaluate('b=>b.click()');pg.evaluate('qa.pulseDraws=0;qa.render(2.065)');assert pg.evaluate('qa.pulseDraws')==0 and btn.get_attribute('aria-pressed')=='false'
   print(f'PASS {label}: {changed} pixels visibly changed; valid count-in/full-rest pulse, no flash in partial rest; classic mode has zero pulses',flush=True)
  assert not errors,errors
  pg.close()
 b.close()
