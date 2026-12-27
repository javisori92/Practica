import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]/'dist'; exe=sys.argv[1]; js=(root/'piano-free.js').read_text();css=(root/'piano-free.css').read_text()
html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}dialog{margin:0}button,select{font-size:14px}</style><style>'+css+'</style><button id="pianoFreeOpen">Grabadora</button><script>'+js+'''\nwindow.soundLog=[];window.releaseLog=[];PracticaPianoFree.mount({profile:{id:'test',name:'Test'},getAudio:()=>({currentTime:0,resume:()=>Promise.resolve()}),sound:(m,t,d,tag,v)=>soundLog.push({m,tag,v}),release:tag=>releaseLog.push(tag),stopSound:()=>{},canOpen:()=>true});</script>'''
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox']);
 for w,h in [(390,844),(844,390),(820,1180),(1180,820),(1366,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=w<1200);p.route('https://recorder.test/',lambda r:r.fulfill(body=html,content_type='text/html; charset=utf-8'));p.goto('https://recorder.test/');p.locator('#pianoFreeOpen').click();p.locator('#pianoFreeDialog[open]').wait_for();p.locator('#pfRecord').click();p.wait_for_function("document.querySelector('#pianoFreeDialog').dataset.mode==='record'")
  p.wait_for_timeout(120)
  range0=p.locator('#pfRange').inner_text();rect=p.locator('#pfGrip').bounding_box();x=rect['x']+rect['width']/2;y=rect['y']+rect['height']/2
  p.mouse.move(x,y);p.mouse.down();p.mouse.move(x-100,y,steps=6);p.mouse.up();assert p.locator('#pfRange').inner_text()!=range0; assert p.evaluate('soundLog.length')==0
  r0=p.locator('#pfKeyboard').bounding_box();c0=p.locator('#pfCanvas').bounding_box();p.mouse.move(x,y);p.mouse.down();p.mouse.move(x,y+30,steps=5);p.mouse.up();r1=p.locator('#pfKeyboard').bounding_box();assert r1['height']<r0['height']-1,(w,h,r0,r1)
  assert p.evaluate('soundLog.length')==0
  k=p.locator('#pfKeyboard .white').nth(3);kr=k.bounding_box();xk=kr['x']+kr['width']/2;yk=kr['y']+kr['height']*.85
  p.mouse.move(xk,yk);p.mouse.down();p.wait_for_timeout(140);p.mouse.move(xk+kr['width'],yk);p.wait_for_timeout(100);assert p.evaluate('soundLog.length')==1
  # While held, real canvas drawing must put the colored bar over the originating key.
  color=p.evaluate('''([x])=>{let c=document.querySelector('#pfCanvas'),r=c.getBoundingClientRect(),ctx=c.getContext('2d');return [...ctx.getImageData(Math.round((x-r.left)*c.width/r.width),c.height-8,1,1).data]}''',[xk]); assert max(color[:3])>80,color
  p.mouse.up();p.wait_for_timeout(80);assert p.evaluate('releaseLog.length')==1
  if w==390:
   # CDP touch dispatch produces genuine concurrent browser pointer events.
   cdp=p.context.new_cdp_session(p);a,bk=[p.locator('#pfKeyboard .white').nth(i).bounding_box() for i in [3,5]]
   points=[dict(x=q['x']+q['width']/2,y=q['y']+q['height']*.85,id=i+1) for i,q in enumerate([a,bk])]
   cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':points});p.wait_for_timeout(120)
   assert p.evaluate('soundLog.length')==3
   cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});p.wait_for_timeout(100)
   assert p.evaluate('releaseLog.length')==3
  p.locator('#pfStop').click();assert ('3 notas' if w==390 else '1 notas') in p.locator('#pfStatus').inner_text(); p.locator('#pfFolder').click();p.locator('#pfSave').click(); data=p.evaluate("JSON.parse(localStorage.getItem('practica.piano-free.v1.test'))[0]"); assert len(data['notes'])==(3 if w==390 else 1) and data['notes'][0]['midi']==p.evaluate('soundLog[0].m'),data
  print('PASS',w,h,range0,p.locator('#pfRange').inner_text(),'height',r0['height'],r1['height'],'bar color',color,flush=True)
  p.close()
 b.close()
