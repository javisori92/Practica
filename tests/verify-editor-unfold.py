"""Original synthetic repeat/volta fixtures with genuine WebMscore itinerary, normal editor UI and save-as boundary."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,tempfile,threading,http.server,functools,shutil
base=Path(__file__).resolve().parents[1]/'dist'
engine=Path(sys.argv[2])
source=(base/'index.html').read_text()
i=source.index('globalThis.PulsoImport=')
parser=source[source.rfind('<script>',0,i)+8:source.index('</script>',i)]
i=source.index('async function navigationVisits(source,piece)')
oracle=source[i:source.index('// MuseScore\'s converter omits invisible native Tempo',i)]
j=source.index('function timeout(p,ms)')
timeout=source[j:source.index('function getEngine()',j)]
js='\n'.join((base/f).read_text() for f in ('score-nav.js','voice-track.js','piano-score-editor.js','editor-workspace.js','score-files.js'))
css='\n'.join((base/f).read_text() for f in ('score-editor.css','editor-workspace.css'))
stubs="""window.PulsoEngrave={navigationVisits:async(...a)=>{const route=await navigationVisits(...a);window.lastRoute=route;return route}};window.saved=[];window.PracticaAppReady=Promise.resolve();"""
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+parser+'</script><script src="webmscore.js"></script><script>'+timeout+'const getEngine=async()=>WebMscore;const enc=new TextEncoder();'+oracle+js+stubs+'</script>'
def note(step,octave=4):
 return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>'
def part(pid,steps,octave=4,repeat=True,volta=True):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
 bars=[]
 for i,step in enumerate(steps):
  left='<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>' if repeat and i==0 else ''
  if volta and i in (2,3):left+=f'<barline location="left"><ending number="{i-1}" type="start"/></barline>'
  right='<barline location="right"><ending number="1" type="stop"/><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>' if volta and i==2 else '<barline location="right"><ending number="2" type="stop"/></barline>' if volta and i==3 else '<barline location="right"><repeat direction="backward"/></barline>' if repeat and not volta and i==len(steps)-1 else ''
  bars.append(f'<measure number="{i+1}">{left}{attrs if i==0 else ""}{note(step,octave)}{right}</measure>')
 return f'<part id="{pid}">'+''.join(bars)+'</part>'
def score(two=False,repeat=True,volta=True,count=5):
 ids=['P1','P2'] if two else ['P1']
 return '<score-partwise version="4.0"><work><work-title>QA original</work-title></work><identification><creator type="composer">Autor de prueba</creator><rights>Prueba original</rights></identification><part-list>'+''.join(f'<score-part id="{q}"><part-name>{["Flauta","Clarinete"][i]}</part-name></score-part>' for i,q in enumerate(ids))+'</part-list>'+''.join(part(q,['CDEFGAB'[j%7] for j in range(count)],4+i,repeat,volta) for i,q in enumerate(ids))+'</score-partwise>'
def shape(p,x):
 return p.evaluate("""x=>{const d=new DOMParser().parseFromString(x,'application/xml');return {parts:[...d.querySelectorAll('part')].map(q=>[q.id,(()=>{let div=1;return [...q.querySelectorAll('measure')].map(m=>{div=Number(m.querySelector('divisions')?.textContent)||div;return [m.getAttribute('number'),m.querySelector('pitch step')?.textContent,m.querySelector('pitch octave')?.textContent,m.querySelector('pitch alter')?.textContent||'0',Number(m.querySelector('note duration')?.textContent)/div]})})()]),marks:d.querySelectorAll('repeat,ending,segno,coda,sound[dacapo],sound[dalsegno],sound[tocoda]').length,composer:d.querySelector('creator')?.textContent,rights:d.querySelector('rights')?.textContent,title:d.querySelector('work-title')?.textContent}}""",x)
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 path=Path(tmp);(path/'index.html').write_text(html)
 for f in ['webmscore.js','webmscore.lib.data','webmscore.lib.wasm','webmscore.lib.mem.wasm']:shutil.copyfile(engine/f,path/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start()
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for (w,h,two) in [(390,844,False),(844,390,True),(820,1180,True),(1180,820,False),(1440,900,True)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300);err=[];p.on('pageerror',lambda e:err.append(str(e)));p.goto(f'http://127.0.0.1:{server.server_port}/')
  original=score(two);p.evaluate("x=>PracticaEditorWorkspace.open({xml:x,initialTitle:'QA original',onSave:async v=>saved.push(v)})",original);d=p.locator('.pse-piano-dialog[open]');d.wait_for()
  # Make an unsaved note edit on the active source track. It must appear in all repeated visits.
  d.locator('[data-note="0"][data-measure="0"]').press('ArrowUp')
  def open_panel():
   d.locator('.pse-roll-advanced > summary').click();d.get_by_role('button',name='Desplegar repeticiones…').click()
   p.locator('.pse-unfold-panel[open]').wait_for();return p.locator('.pse-unfold-panel[open]')
  q=open_panel();q.get_by_role('button',name='Cerrar',exact=True).click();assert len(p.evaluate('saved'))==0 and d.is_visible()
  q=open_panel();q.get_by_label('Nombre de la nueva partitura').fill('QA desplegada')
  q.get_by_role('button',name='Crear y guardar copia').click()
  p.wait_for_function('saved.length===1',timeout=90000);q.wait_for(state='detached')
  assert d.is_visible() and p.locator('dialog[open]').count()==1
  val=p.evaluate('saved[0]');route=p.evaluate('lastRoute.visits.map(v=>v.index)')
  print('Native itinerary',w,h,route,flush=True)
  assert route==[0,1,2,0,1,3,4],route
  assert val['saveAs'] is True and val['title']=='QA desplegada' and val['measures']==7
  a=shape(p,val['xml']);originalshape=shape(p,original)
  assert a['marks']==0 and originalshape['marks']>0 and a['title']=='QA desplegada' and a['composer']=='Autor de prueba' and a['rights']=='Prueba original',a
  assert len(a['parts'])==len(originalshape['parts'])
  for i,(ident,rows) in enumerate(a['parts']):
   before=originalshape['parts'][i][1]
   expected=[before[j][1:] for j in route]
   if i==0:
    for k,j in enumerate(route):
     if j==0:expected[k][2]='1'
   assert rows==[[str(j+1),*v] for j,v in enumerate(expected)],(rows,expected)
  # Original editor stays open with repeat marks and original measure count; user can still save original draft.
  assert d.locator('.pse-piano-grid').get_attribute('data-total-measures')=='5'
  d.locator('.pse-header .pse-primary').click();p.wait_for_function('saved.length===2')
  normal=p.evaluate('saved[1]');assert not normal.get('saveAs') and shape(p,normal['xml'])['marks']>0
  assert not err,err;print('PASS normal editor native unfolded copy, original intact, all edits preserved',w,h,flush=True)
  p.close()
 # Guard errors tested with native >160 itinerary and configured Arcade layout.
 p=b.new_page(viewport={'width':390,'height':844});p.goto(f'http://127.0.0.1:{server.server_port}/')
 def rejected(xml,match):
  msg=p.evaluate("""async x=>{try{await PracticaEditorWorkspace.prepareUnfoldedCopy(x,'QA');return 'no error'}catch(e){return e.message}}""",xml);assert match in msg,msg
 rejected(score(repeat=False,volta=False),'no contiene repeticiones')
 rejected(score().replace('</identification>','<miscellaneous><miscellaneous-field name="practica-arcade-compact-layout-v2">{"version":2,"layouts":[]}</miscellaneous-field></miscellaneous></identification>'),'compacta de Arcade')
 rejected(score(volta=False,count=81),'hasta 160')
 sourceCfg=p.evaluate("async x=>{const V=PracticaVoiceTrack,p=await PulsoImport.read(new File([x],'x.musicxml')),cfg=V.sourceConfig(p,V.choices(p)[0].index);return {xml:V.putMetadata({doc:V.parseDoc(x)},cfg),cfg}}",score(two=True))
 outCfg=p.evaluate("async x=>{const out=await PracticaEditorWorkspace.prepareUnfoldedCopy(x,'QA');const p=await PulsoImport.read(new File([out.xml],'x.musicxml'));return PracticaVoiceTrack.readMetadata(out.xml,p)}",sourceCfg['xml'])
 assert outCfg==sourceCfg['cfg']
 customized=sourceCfg['xml'].replace('&quot;source&quot;','&quot;custom&quot;').replace('"source"','"custom"')
 assert customized!=sourceCfg['xml']
 rejected(customized,'asignaciones personalizadas')
 print('PASS no repetitions, compact Arcade protection, native >160 bar limit',flush=True)
 p.close();b.close();server.shutdown()
