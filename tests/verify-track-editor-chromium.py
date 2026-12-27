"""Real score parser and editor entry from ensemble import, synthetic source fixture."""
import sys,tempfile,threading,http.server,functools,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(sys.argv[1]);edited=Path(__file__).resolve().parents[1]/'dist';exe=sys.argv[2];s=(base/'index.html').read_text()
i=s.index('globalThis.PulsoImport=');parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
i=s.index('async function principalImportDecision(p)');start=i
# actual selection modal and editor wrapper
selection=s[start:s.index('async function openEditableFile',i)]

j=s.index('function validMeter(v)');clock=s[s.rfind('(function(root)',0,j):s.index('</script>',s.index('root.PulsoTimeline=',j))]
back=s[s.index('function baseAccompanimentTracks('):s.index('// Temporary role is tied',s.index('function baseAccompanimentTracks('))]
chart=s[s.index('function arcadeSources(p)'):s.index('// The catalogue shows only marks',s.index('function arcadeSources(p)'))]
files=['piano-arcade.js','ensemble-mix.js']; html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="arcade-sequencer.css"><script>'+parser+'</script><script>'+clock+'</script><script src="piano-arcade.js"></script><script src="ensemble-mix.js"></script><script src="arcade-sequencer.js"></script><script src="voice-track.js"></script><script>const item=(tag,text,cls)=>{let e=document.createElement(tag);e.textContent=text||"";e.className=cls||"";return e},btn=(text,fn,cls)=>{let b=item("button",text,cls);b.onclick=fn;return b};const sourcePitchTranspose=(p,t)=>t.transpose||0,adaptedKey=k=>k;'+selection+back+chart+'</script>'
def note(step,octave,dur=1,chord=False):
 return '<note>'+('<chord/>' if chord else '')+f'<pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>{dur}</duration><type>quarter</type></note>'
def part(id,pattern):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
 return f'<part id="{id}">'+''.join(f'<measure number="{i+1}">'+(attrs if not i else '')+pattern+'</measure>' for i in range(10))+'</part>'
score='<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Flute</part-name></score-part><score-part id="P2"><part-name>Trumpet</part-name></score-part></part-list>'+part('P1',note('C',5)+note('E',5,chord=True)+note('D',5)+note('F',5)+note('G',5))+part('P2',note('A',4)+note('B',4)+note('C',5)+note('D',5))+'</score-partwise>'

with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html)
 for f in files:shutil.copyfile(base/f,root/f)
 for f in ['voice-track.js','arcade-sequencer.js','arcade-sequencer.css']:shutil.copyfile(edited/f,root/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 for w,h in [(320,568),(360,800),(390,844),(412,915),(844,390),(915,412),(600,960),(768,1024),(1024,768),(1280,800),(700,500),(1440,900)]:
  pg=b.new_page(viewport={'width':w,'height':h});errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(url);pg.set_default_timeout(7000)
  pg.evaluate('''xml=>{window.score=xml;window.saved=null;const file=new File([xml],'original.musicxml');PulsoImport.read(file).then(async p=>{const choice=await principalImportDecision(p);if(choice?.edit)await openVoiceEditor(xml,{initialTitle:p.title,startCustom:true,initialTrackId:choice.trackId,onSave:v=>window.saved=v});});}''',score)
  pg.get_by_role('button',name='Personalizar melodía').click();dlg=pg.locator('.as-dialog');dlg.wait_for();pg.on('dialog',lambda d:d.accept())
  # Clear the optional automatic starting melody; select exact lower note of a chord.
  dlg.locator('.as-more summary').click();dlg.get_by_role('button',name='Vaciar melodía Arcade').click()
  dlg.get_by_role('button',name='Flute',exact=True).click()
  flute=dlg.locator('.as-note').filter(has_text='Do5').first;flute.wait_for();flute.click()
  dlg.get_by_role('button',name='Copiar',exact=True).click()
  dlg.get_by_role('button',name='Melodía Arcade',exact=True).click()
  dlg.get_by_role('button',name='Pegar',exact=True).click()
  assert '1 nota pegada' in dlg.inner_text()
  # The top continuous timeline can scroll to measures 2–3, no pagination.
  dlg.get_by_role('button',name='Trumpet',exact=True).click()
  dlg.get_by_role('button',name='Seleccionar compases',exact=True).click()
  dlg.locator('.as-timeline').evaluate('e=>e.scrollLeft=190')
  dlg.get_by_role('button',name='Trumpet, Compás 2',exact=True).click()
  dlg.locator('.as-timeline').evaluate('e=>e.scrollLeft=380')
  dlg.get_by_role('button',name='Trumpet, Compás 3',exact=True).click()
  dlg.get_by_role('button',name='Copiar',exact=True).click()
  dlg.get_by_role('button',name='Melodía Arcade',exact=True).click()
  dlg.locator('.as-timeline').evaluate('e=>e.scrollLeft=190')
  dlg.get_by_role('button',name='Melodía Arcade, Compás 2',exact=True).click()
  dlg.get_by_role('button',name='Pegar',exact=True).click()
  assert '8 notas pegadas' in dlg.inner_text()
  # Verify responsive structure and full continuous width.
  layout=dlg.evaluate('''e=>{const r=e.getBoundingClientRect(),t=e.querySelector('.as-timeline').getBoundingClientRect(),p=e.querySelector('.as-roll').getBoundingClientRect(),foot=e.querySelector('.as-footer').getBoundingClientRect(),tr=e.querySelector('.as-transport');return {r:[r.left,r.right,r.top,r.bottom],timeline:t.height,roll:p.height,foot:foot.bottom,transportFits:tr.scrollWidth<=tr.clientWidth+1,footerFits:e.querySelector('.as-footer').scrollWidth<=e.querySelector('.as-footer').clientWidth+1,continuous:e.querySelector('.as-board').scrollWidth>e.querySelector('.as-timeline').clientWidth}}''')
  assert layout['r'][0]>=-1 and layout['r'][1]<=w+1 and layout['foot']<=h+1 and layout['timeline']>=70 and layout['roll']>=65 and layout['transportFits'] and layout['footerFits'] and layout['continuous'],layout
  if w in [390,1440]:
   dlg.get_by_role('button',name='Mostrar Flute junto a otras pistas').click()
   assert dlg.locator('.as-note.as-source').count()>0 and dlg.locator('.as-note.as-arc').count()>0
   dlg.get_by_role('button',name='Melodía Arcade',exact=True).click();dlg.get_by_role('button',name='Compás anterior').click()
   assert dlg.locator('.as-transport .as-icon').count()==4
   toggle=dlg.locator('.as-play-toggle');assert toggle.get_attribute('aria-label')=='Reproducir'
   r=toggle.bounding_box();toggle.click();pg.wait_for_function("document.querySelector('.as-status').textContent.startsWith('Reproduciendo')")
   assert toggle.get_attribute('aria-label')=='Pausar' and toggle.bounding_box()==r
   pg.wait_for_timeout(350);toggle.click();assert toggle.get_attribute('aria-label')=='Reproducir' and toggle.bounding_box()==r
   pos=dlg.locator('.as-position').inner_text();pg.wait_for_timeout(200);assert dlg.locator('.as-position').inner_text()==pos
   toggle.click();pg.wait_for_function("document.querySelector('.as-status').textContent.startsWith('Reproduciendo')")
   dlg.get_by_role('button',name='Detener').click();assert dlg.locator('.as-position').inner_text()=='C. 1 · 1' and toggle.get_attribute('aria-label')=='Reproducir'
   if w==390:
    # Pausing while the sound bank loads must cancel the pending start.
    pg.evaluate("window.PulsoTimbres={prepare:()=>new Promise(r=>setTimeout(r,350))}")
    toggle.click();pg.wait_for_function("document.querySelector('.as-status').textContent==='Preparando sonido…'")
    toggle.click();pg.wait_for_timeout(450)
    assert toggle.get_attribute('aria-label')=='Reproducir' and dlg.locator('.as-position').inner_text()=='C. 1 · 1'
    pg.evaluate("delete window.PulsoTimbres")

   dlg.screenshot(path='/tmp/arcade131-'+str(w)+'.png')
  # Real mouse gestures on the bottom piano roll. Reposition a note,
  # lengthen it, undo both, and verify exact original provenance on save.
  if w in [390,1440]:
   note=dlg.locator('.as-note.as-arc').filter(has_text='Do5').first;note.wait_for()
   r=note.bounding_box();x=r['x']+r['width']/2;y=r['y']+r['height']/2
   pg.mouse.move(x,y);pg.mouse.down();pg.mouse.move(x+12,y-22,steps=4);pg.mouse.up()
   moved=dlg.locator('.as-note.as-arc').filter(has_text='Do♯5').first;moved.wait_for()
   r=moved.locator('.as-resize').bounding_box();pg.mouse.move(r['x']+r['width']/2,r['y']+r['height']/2);pg.mouse.down();pg.mouse.move(r['x']+r['width']/2+12,r['y']+r['height']/2,steps=4);pg.mouse.up()
   assert moved.bounding_box()['width']>58
   dlg.get_by_role('button',name='Deshacer').click();dlg.get_by_role('button',name='Deshacer').click()
   dlg.locator('.as-note.as-arc').filter(has_text='Do5').first.wait_for()
   # Select notes from two sources at different positions with a common roll.
   dlg.get_by_role('button',name='Flute',exact=True).click();dlg.get_by_role('button',name='Mostrar Trumpet junto a otras pistas').click()
   dlg.get_by_role('button',name='Seleccionar varias notas').click()
   dlg.locator('.as-note[aria-label^="Do5 · Flute"]').first.click()
   dlg.locator('.as-note[aria-label^="Si4 · Trumpet"]').first.click()
   assert dlg.locator('.as-note[aria-pressed=true]').count()>=2
   dlg.get_by_role('button',name='Copiar',exact=True).click();assert '2 notas copiadas' in dlg.inner_text()
   dlg.get_by_role('button',name='Melodía Arcade',exact=True).click()
  if w==390:
   # One contact on a note with pointer type touch (CDP rather than mouse).
   dlg.get_by_role('button',name='Detener').click();note=dlg.locator('.as-note.as-arc').filter(has_text='Do5').first;note.wait_for()
   r=note.bounding_box();x=r['x']+r['width']/2;y=r['y']+r['height']/2
   client=pg.context.new_cdp_session(pg)
   client.send('Emulation.setTouchEmulationEnabled',{'enabled':True,'maxTouchPoints':2})
   client.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
   client.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+12,'y':y-22}]})
   client.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
   dlg.locator('.as-note.as-arc').filter(has_text='Do♯5').first.wait_for()
   dlg.get_by_role('button',name='Deshacer').click()
  dlg.get_by_role('button',name='Guardar versión Arcade',exact=True).click()
  pg.wait_for_function('saved!==null',timeout=3000)
  result=pg.evaluate('''async()=>{const p=await PulsoImport.read(new File([saved.xml],'final.musicxml'));const config=PracticaVoiceTrack.readMetadata(saved.xml,p);const rows=PracticaVoiceTrack.choices(p);const cuts=PracticaVoiceTrack.cutTracks(p,rows.map(r=>r.t).filter(t=>t.xmlPart!=='PraticaArcadeMelody'),config);p.arcadePrincipal=config;const chart=arcadeChart(p);return {count:config.cuts.length,first:config.cuts[0]?.midi,guide:rows.find(r=>r.id===config.trackId).t.notes.length,flute:cuts[0].notes.length,trumpet:cuts[1].notes.length,chartNotes:chart.notes.length,backing:chart.backing.length,principal:chart.principalOnlySound}}''')
  assert result=={'count':9,'first':72,'guide':9,'flute':49,'trumpet':32,'chartNotes':9,'backing':81,'principal':True},result
  assert not errors,errors;print(f'PASS {w}×{h}: continuous tracks, exact chord member, clipboard at cursor, two measures, independent original, layout',flush=True);pg.close()
 b.close();server.shutdown()
