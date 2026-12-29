"""Written key/meter changes at exact measure selection, global atomic validation.
The score is an original synthetic test, with no imported musical material.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys,xml.etree.ElementTree as ET
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
def piece():
 def part(id,trans=False):
  key=2 if trans else 0
  transxml='<transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose>' if trans else ''
  bars=[]
  for i in range(1,6):
   attrs=f'<attributes><divisions>4</divisions><key><fifths>{key}</fifths><mode>major</mode></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef>{transxml}</attributes>' if i==1 else ('<attributes><key><fifths>0</fifths><mode>major</mode></key><time><beats>4</beats><beat-type>4</beat-type></time></attributes>' if i==4 and not trans else '')
   pitch='D' if trans else 'C'
   bars.append(f'<measure number="{i}">{attrs}<note><pitch><step>{pitch}</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type></note><forward><duration>12</duration></forward></measure>')
  return f'<part id="{id}">'+''.join(bars)+'</part>'
 info=lambda id,name,program:f'<score-part id="{id}"><part-name>{name}</part-name><score-instrument id="{id}-I"><instrument-name>{name}</instrument-name></score-instrument><midi-instrument id="{id}-I"><midi-channel>{1 if id=="P1" else 2}</midi-channel><midi-program>{program}</midi-program></midi-instrument></score-part>'
 return '<score-partwise version="4.0"><work><work-title>Test cambios</work-title></work><part-list>'+info('P1','Flauta',74)+info('P2','Trompeta',57)+'</part-list>'+part('P1')+part('P2',True)+'</score-partwise>'
xml=piece()
def model(p,x):return p.evaluate("""x=>{const a=PracticaEditorWorkspace;return a.partsOf(x).map(row=>{const s=PulsoPianoEditor.parse(a.project(x,row.id),{mono:true,measureOnly:true});return s.measures.map(m=>({n:m.number,meter:[m.numer,m.denom],key:[m.fifths,m.mode],notes:m.notes.filter(n=>!n.rest).map(n=>[n.midi,n.at/m.div,n.duration/m.div]),explicitTime:m.explicitTime,explicitKey:m.explicitKey}));})}""",x)
def wait_ready(p):
 p.locator('.pse-native-staff .editor-native-hit').first.wait_for(timeout=90000)
 p.wait_for_function("!document.querySelector('.pse-native-staff').hasAttribute('aria-busy') && !document.querySelector('.pse-piano-dialog').hasAttribute('data-saving')",timeout=90000)
def saved(p,d):
 p.evaluate('window.qaSaved=null')
 d.locator('.pse-primary[aria-label^="Guardar"]').click()
 p.wait_for_function("window.qaSaved?.xml",timeout=90000)
 return p.evaluate('window.qaSaved.xml')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h,mob in [(390,844,True),(1440,900,False)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=mob,is_mobile=mob,service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(90000)
  p.locator('input[name=name]').fill('QA Cambios');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
  if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
  p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor')
  original=model(p,xml)
  if not mob:
   result=p.evaluate("""x=>{const api=PracticaEditorWorkspace;let meter=api.editEnsembleSignature(x,{kind:'meter-change',index:1,numer:3,denom:4}),key=api.editEnsembleSignature(meter,{kind:'key-change',index:1,partId:'P1',fifths:-2,mode:'major'});let rejected=false;try{api.editEnsembleSignature(key,{kind:'meter-change',index:1,numer:1,denom:8})}catch(e){rejected=/recortarán/.test(e.message);}return {meter,key,rejected};}""",xml)
   assert result['rejected']
   mm=model(p,result['meter']);km=model(p,result['key'])
   for i in range(2):
    assert [m['meter'] for m in mm[i]]==[[4,4],[3,4],[3,4],[4,4],[4,4]],mm
    assert [m['notes'] for m in original[i]]==[m['notes'] for m in km[i]]
   assert [m['key'][0] for m in km[0]]==[0,-2,-2,0,0]
   assert [m['key'][0] for m in km[1]]==[2,0,0,2,2]
   print('PASS atomic meter restoration at asymmetric explicit boundaries; transposed written keys; preserved notes; impossible shrink rejected',flush=True)
  p.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.qaSaved=v}})',xml)
  d=p.locator('.pse-piano-dialog[open]');d.wait_for()
  d.locator('.pse-workspace-views').get_by_role('button',name='Partitura').click()
  wait_ready(p)
  # Selecting a barline picks the next written measure, not the preceding one.
  bar=d.locator('[data-editor-barline="1"]');bar.focus();bar.press('Space')
  d.locator('.pse-notation-tools').get_by_role('button',name='Cambiar tonalidad o compás').click()
  panel=d.locator('.pse-signature-panel')
  assert panel.locator('h2').inner_text()=='Desde el compás 2'
  assert panel.bounding_box()['width']<=w
  panel.get_by_role('combobox',name='Nueva tonalidad').select_option('-2:major')
  panel.get_by_role('combobox',name='Aplicar tonalidad a').select_option('all')
  panel.get_by_role('button',name='Aplicar tonalidad').click();panel.wait_for(state='detached');wait_ready(p)
  # Select a note in the same bar; the meter applies to every track.
  hit=d.locator('.editor-native-hit[aria-label$="compás 2"]').first
  hit.focus();hit.press('Space')
  d.locator('.pse-notation-tools').get_by_role('button',name='Cambiar tonalidad o compás').click()
  panel=d.locator('.pse-signature-panel');assert panel.locator('h2').inner_text()=='Desde el compás 2'
  panel.get_by_role('combobox',name='Numerador del compás').select_option('3')
  panel.get_by_role('button',name='Aplicar compás').click();panel.wait_for(state='detached');wait_ready(p)
  # Undo then redo meter as one transaction even for two tracks.
  tools=d.locator('.pse-notation-tools');tools.get_by_role('button',name='Deshacer notación').click();wait_ready(p)
  out=model(p,saved(p,d));assert all(m['meter']==[4,4] for part in out for m in part),out
  assert [m['key'][0] for m in out[0]]==[0,-2,-2,0,0],out
  tools.get_by_role('button',name='Rehacer notación').click();wait_ready(p)
  out=model(p,saved(p,d));assert [m['meter'] for m in out[0]]==[[4,4],[3,4],[3,4],[4,4],[4,4]],out
  assert [m['meter'] for m in out[1]]==[[4,4],[3,4],[3,4],[4,4],[4,4]],out
  assert [m['key'][0] for m in out[1]]==[2,0,0,2,2],out
  for i in range(2):assert [m['notes'] for m in out[i]]==[m['notes'] for m in original[i]],out
  # Reject a meter shorter than the written note: the panel reports the
  # error and neither part's saved meter/note data changes.
  hit=d.locator('.editor-native-hit[aria-label$="compás 2"]').first
  hit.focus();hit.press('Space');tools.get_by_role('button',name='Cambiar tonalidad o compás').click()
  panel=d.locator('.pse-signature-panel')
  panel.get_by_role('combobox',name='Numerador del compás').select_option('1')
  panel.get_by_role('combobox',name='Denominador del compás').select_option('8')
  panel.get_by_role('button',name='Aplicar compás').click()
  panel.get_by_role('alert').get_by_text('recortarán',exact=False).wait_for(timeout=90000)
  panel.get_by_role('button',name='Cancelar').click();panel.wait_for(state='detached')
  assert model(p,saved(p,d))==out
  # The default written-key scope changes only the currently active part.
  hit=d.locator('.editor-native-hit[aria-label$="compás 5"]').first
  hit.focus();hit.press('Space');tools.get_by_role('button',name='Cambiar tonalidad o compás').click()
  panel=d.locator('.pse-signature-panel');assert panel.locator('h2').inner_text()=='Desde el compás 5'
  assert panel.get_by_role('combobox',name='Aplicar tonalidad a').input_value()=='track'
  panel.get_by_role('combobox',name='Nueva tonalidad').select_option('1:major')
  panel.get_by_role('button',name='Aplicar tonalidad').click();panel.wait_for(state='detached');wait_ready(p)
  local=model(p,saved(p,d))
  assert [m['key'][0] for m in local[0]]==[0,-2,-2,0,1] and [m['key'][0] for m in local[1]]==[2,0,0,2,2],local
  for i in range(2):assert [m['notes'] for m in local[i]]==[m['notes'] for m in original[i]],local
  # The same control is available when the selected track ruler measure is in Bars.
  d.locator('.pse-workspace-views').get_by_role('button',name='Barras',exact=True).click()
  d.locator('.pse-track-timeline [data-column="2"].pse-track-measure').first.click()
  q=d.locator('.pse-direct-measure-tools').get_by_role('button',name='Cambiar tonalidad o compás')
  assert q.is_visible();q.click();panel=d.locator('.pse-signature-panel');assert panel.locator('h2').inner_text()=='Desde el compás 3'
  panel.get_by_role('button',name='Cancelar').click();panel.wait_for(state='detached')
  assert not errors,errors;p.close()
  print('PASS actual editor',w,h,'contextual key and meter selection, undo/redo, native preview, written-transposition retention, Bars access',flush=True)
 b.close()
server.shutdown()
