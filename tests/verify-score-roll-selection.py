"""Normal score editor touch selection, pan, active hand, and collision menu."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]/'dist'
js=(base/'piano-score-editor.js').read_text();css=(base/'score-editor.css').read_text()+(base/'editor-workspace.css').read_text()
def note(pitch,octave,duration,voice,staff):
 return f'<note><pitch><step>{pitch}</step><octave>{octave}</octave></pitch><duration>{duration}</duration><voice>{voice}</voice><staff>{staff}</staff><type>{"whole" if duration==16 else "quarter"}</type></note>'
attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
body=''.join(f'<measure number="{i}">'+(attrs if i==1 else '')+''.join(note(n,4,4,1,1) for n in ['C','E','G','F'])+'<backup><duration>16</duration></backup>'+note('C',3,16,2,2)+'</measure>' for i in range(1,5))
xml='<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">'+body+'</part></score-partwise>'
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'\nwindow.saved=null;</script>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(820,1180),(1180,820),(390,844),(844,390),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html)
  p.evaluate('(xml)=>PulsoPianoEditor.open({xml,onSave:async(x)=>{saved=x}})',xml)
  g=p.locator('.pse-piano-grid');g.wait_for();cdp=p.context.new_cdp_session(p)
  # Position desired notes and blank cell within visible roll; preserve scroll through render.
  def arrange(midi=64,beat=0):
   g.evaluate('''(g,args)=>{const [midi,beat]=args,v=g.querySelector('.pse-roll-timeline'),r=v.querySelector('[data-pitch="60"] [data-roll-bar]'),row=+v.getAttribute('height')/89,px=+v.querySelector('[data-pitch="60"] [data-roll-bar]').getAttribute('width')+1.2;g.scrollTop=(108-midi+.5)*row+g.querySelector('.pse-roll-ruler').clientHeight-Math.min(g.clientHeight-35,115);g.scrollLeft=beat*px;}''',[midi,beat]);p.wait_for_timeout(50)
  def point(midi,beat,center=True):
   return g.evaluate('''(g,args)=>{const [midi,beat]=args,v=g.querySelector('.pse-roll-timeline'),r=v.getBoundingClientRect(),row=+v.getAttribute('height')/89,px=(+v.querySelector('[data-pitch="60"] [data-roll-bar]').getAttribute('width')+1.2);return {x:r.left+beat*px,y:r.top+(108-midi+.5)*row}}''',[midi,beat])
  def tap(pt):
   cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{**pt,'id':1}]});cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});p.wait_for_timeout(65)
  def drag(start,end,two=False):
   pt=lambda a,id:{**a,'id':id}
   s=[pt(start,1)];e=[pt(end,1)]
   if two:s.append(pt(dict(x=start['x']+60,y=start['y']),2));e.append(pt(dict(x=end['x']+60,y=end['y']),2))
   cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':s})
   for i in range(1,6):
    cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[dict(x=a['x']+(z['x']-a['x'])*i/5,y=a['y']+(z['y']-a['y'])*i/5,id=a['id']) for a,z in zip(s,e)]});p.wait_for_timeout(20)
   cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});p.wait_for_timeout(80)
  # Inspector only informational. Selecting a note, tapping blank, and choosing a hand must not transfer the existing note.
  arrange(64);tap(point(64,1.3));assert g.locator('[aria-pressed=true][data-note]').count()==1
  tap(point(65,1.3));assert g.locator('[aria-pressed=true][data-note]').count()==0
  side=p.locator('.pse-roll-inspector')
  if not side.evaluate('e=>e.open'):p.locator('.pse-roll-advanced').evaluate('e=>e.open=true');p.locator('.pse-inspector-toggle').click()
  assert side.locator('select[aria-label="Evento"],select[aria-label="Tecla (altura real)"],select[aria-label="Duración"],select[aria-label="Escritura de la nota"]').count()==0
  p.locator('.pse-roll-advanced').evaluate('e=>e.open=true');p.locator('.pse-inspector-toggle').click();p.locator('.pse-track-timeline').get_by_role('button',name='Izquierda',exact=True).click()
  assert p.locator('.pse-track-timeline').get_by_role('button',name='Izquierda',exact=True).get_attribute('aria-pressed')=='true'
  arrange(62);g.evaluate("""g=>{const v=g.querySelector('.pse-roll-timeline'),row=+v.getAttribute('height')/89;g.scrollTop=(108-62+.5)*row+g.querySelector('.pse-roll-ruler').clientHeight-(g.clientHeight-21);}""");p.wait_for_timeout(40);target=point(62,.3);tap(target);tap(target)
  # Existing sustained left note and different length: no menu, creates independent voice.
  assert p.locator('.pse-add-context').count()==0
  assert g.locator('[data-pitch="62"][data-hand="2"]').count()==1
  # The same duration at the same attack in the active hand joins the new chord.
  arrange(65);target=point(65,.3);tap(target);tap(target)
  assert g.locator('[data-pitch="65"][data-hand="2"]').count()==1
  # Long-press context menu opens above a note near the lower edge when possible.
  arrange(62);g.evaluate("""g=>{const v=g.querySelector('.pse-roll-timeline'),row=+v.getAttribute('height')/89;g.scrollTop=(108-62+.5)*row+g.querySelector('.pse-roll-ruler').clientHeight-(g.clientHeight-21);}""");p.wait_for_timeout(40)
  target=point(62,.3)
  cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{**target,'id':1}]});p.wait_for_timeout(620);cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
  menu=p.locator('.pse-roll-context');menu.wait_for();mh=menu.bounding_box();assert mh['y']>=0 and mh['y']+mh['height']<=h+1,mh
  if h>=600:assert mh['y']+mh['height']<=target['y'],(mh,target)
  menu.get_by_role('button',name='Cancelar').click()
  # Ensure right hand still unchanged.
  assert g.locator('[data-pitch="64"][data-hand="1"]').count()==4
  # Selection tool: drag box (not moves). Use a region of the first bar.
  p.get_by_role('button',name='Seleccionar varias notas').click();arrange(68)
  a=point(65,.1);z=point(59,1.8)
  # Fit in shorter/narrower viewport.
  r=g.bounding_box();z['x']=min(z['x'],r['x']+r['width']-8);z['y']=min(z['y'],r['y']+r['height']-8)
  if z['x']>a['x']+20 and z['y']>a['y']+20:
   drag(a,z);assert g.locator('[aria-pressed=true][data-note]').count()>=2,(w,h,g.locator('[aria-pressed=true][data-note]').count())
   selected=g.locator('[aria-pressed=true][data-note]').count()
   # Parallel two-finger pan changes view and preserves selection.
   scroll=g.evaluate('e=>e.scrollTop');start={'x':r['x']+100,'y':r['y']+min(160,r['height']-20)};end={'x':start['x'],'y':max(r['y']+70,start['y']-45)}
   if start['y']-end['y']>10:drag(start,end,True);assert g.evaluate('e=>e.scrollTop')>scroll,(w,h,scroll,g.evaluate('e=>e.scrollTop'),start,end,r);assert g.locator('[aria-pressed=true][data-note]').count()==selected
  p.locator('.pse-piano-dialog .pse-header .pse-primary').click();p.wait_for_function('saved!==null')
  vals=p.evaluate("""()=>PulsoPianoEditor.parse(saved.xml).measures[0].notes.filter(n=>!n.rest&&n.staff===2).map(n=>({pitch:n.midi,voice:n.voice,at:n.at,duration:n.duration,div:PulsoPianoEditor.parse(saved.xml).measures[0].div,lead:n.group.lead.midi}))""")
  d={v['pitch']:v for v in vals}
  assert d[48]['voice']!=d[62]['voice'] and d[62]['voice']==d[65]['voice'] and d[62]['lead']==d[65]['lead'],vals
  assert not errors,errors
  print('PASS normal score roll selection, hand, automatic voices and menu',w,h,flush=True);p.close()
 b.close()
