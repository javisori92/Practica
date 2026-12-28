"""Whole-track selection, edit-scope, arrows and source ownership QA."""
from pathlib import Path
import functools,http.server,threading,sys,xml.etree.ElementTree as ET
from playwright.sync_api import sync_playwright
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
def note(p,o,staff,voice,type='eighth',dur=2,tie=''):
 return f'<note><pitch><step>{p}</step><octave>{o}</octave></pitch><duration>{dur}</duration>'+ (f'<tie type="{tie}"/>' if tie else '')+f'<voice>{voice}</voice><type>{type}</type><staff>{staff}</staff>'+ (f'<notations><tied type="{tie}"/></notations>' if tie else '')+'</note>'
def paper(piano,count):
 attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>'+('<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' if piano else '<clef><sign>G</sign><line>2</line></clef>')+'</attributes>'
 bars=[]
 for i in range(count):
  rh=''.join(note('C' if (i,j) in ((0,7),(1,0)) else 'CDEFGABG'[j],4,1,1,tie='start' if (i,j)==(0,7) else 'stop' if (i,j)==(1,0) else '') for j in range(8)) if piano else note('C',4,1,1,'quarter',4)+note('E',4,1,1,'quarter',4)+note('G',4,1,1,'half',8)
  lh='<backup><duration>16</duration></backup>'+''.join(note('CEGCDEGE'[j],3,2,2) for j in range(8)) if piano else ''
  bars.append(f'<measure number="{i+1}">'+(attrs if i==0 else '')+rh+lh+'</measure>')
 instr='Piano' if piano else 'Flute';program=1 if piano else 74
 return '<score-partwise version="4.0"><work><work-title>QA whole track</work-title></work><part-list><score-part id="P1"><part-name>'+instr+'</part-name><score-instrument id="I1"><instrument-name>'+instr+'</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>'+str(program)+'</midi-program></midi-instrument></score-part></part-list><part id="P1">'+''.join(bars)+'</part></score-partwise>'
def start(page):
 page.goto(f'http://127.0.0.1:{server.server_port}/');page.set_default_timeout(12000)
 page.locator('input[name=name]').fill('QA Desktop');page.locator('select[name=instrument]').select_option('piano');page.get_by_role('button',name='Crear usuario').click()
 if page.locator('#pianoSoundWelcomeKeep').is_visible():page.locator('#pianoSoundWelcomeKeep').click()
 page.wait_for_function('window.PracticaEditorWorkspace&&window.PracticaVoiceTrack')
def midi(n):
 p=n.find('pitch');return 12*(int(p.findtext('octave'))+1)+dict(C=0,D=2,E=4,F=5,G=7,A=9,B=11)[p.findtext('step')]+int(p.findtext('alter','0'))
def measures(x,id='P1'):
 out=[]
 div=4
 for m in ET.fromstring(x).find(f'part[@id="{id}"]').findall('measure'):
  d=m.find('attributes/divisions')
  if d is not None:div=int(d.text)
  cur=0; row=[]
  for e in m:
   if e.tag=='backup':cur-=int(e.findtext('duration'))
   if e.tag=='forward':cur+=int(e.findtext('duration'))
   if e.tag=='note' and e.find('pitch') is not None:
    dur=int(e.findtext('duration'));row.append((int(e.findtext('staff','1')),midi(e),cur/div,dur/div,e.findtext('voice','1'),[(t.tag,t.attrib['type']) for t in e.findall('tie')+e.findall('notations/tied')]))
    if e.find('chord') is None:cur+=dur
  out.append(row)
 return out
def normal(page):
 x=paper(True,34);page.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.qaSaved=v}})',x)
 d=page.locator('.pse-piano-dialog[open]');d.wait_for();g=d.locator('.pse-piano-grid');g.focus()
 assert d.locator('.pse-track-pick[aria-pressed=true]').count()==1
 assert g.locator('[data-note][data-hand="2"][aria-disabled=true]').count()>0
 page.keyboard.press('Control+a');page.wait_for_timeout(200)
 assert g.locator('[data-note][data-hand="2"][aria-pressed=true]').count()==0
 assert d.locator('.pse-workspace-footer').inner_text().find('272 notas seleccionadas')>=0,d.locator('.pse-workspace-footer').inner_text()
 page.keyboard.press('ArrowUp');page.keyboard.press('ArrowUp')
 assert d.locator('.pse-workspace-footer').inner_text().find('272 notas seleccionadas')>=0
 # select left in addition to right and select all using menu
 d.locator('.pse-track-pick').filter(has_text='Izquierda').click(modifiers=['Shift'])
 assert d.locator('.pse-track-pick[aria-pressed=true]').count()==2
 d.locator('.pse-roll-advanced > summary').click()
 d.get_by_role('button',name='Seleccionar pista completa',exact=True).click()
 assert d.locator('.pse-workspace-footer').inner_text().find('544 notas seleccionadas')>=0
 page.keyboard.press('ArrowDown')
 d.locator('.pse-header > .pse-primary').click();page.wait_for_function('window.qaSaved?.xml')
 edited=measures(page.evaluate('window.qaSaved.xml'));original=measures(x)
 for r,z in zip(original,edited):
  assert len(r)==len(z)
  for a,b in zip(r,z):
   assert a[0]==b[0] and b[1]==a[1]+(1 if a[0]==1 else -1) and a[2:]==b[2:],(a,b)
 # One undo reverses full two-hand batch.
 d.get_by_role('button',name='Deshacer',exact=True).click()
 page.evaluate('window.qaSaved=null')
 d.locator('.pse-header > .pse-primary').click();page.wait_for_function('window.qaSaved?.xml')
 edited=measures(page.evaluate('window.qaSaved.xml'))
 for r,z in zip(original,edited):
  for a,b in zip(r,z):assert b[1]==a[1]+(2 if a[0]==1 else 0) and a[2:]==b[2:],(a,b)
 # Plain click reduces scope to left alone.
 d.locator('.pse-track-pick').filter(has_text='Izquierda').click()
 assert d.locator('.pse-track-pick[aria-pressed=true]').count()==1
 assert g.locator('[data-note][data-hand="1"][aria-disabled=true]').count()>0
 # Select both hands, pick one note per hand and vertically drag the group.
 d.locator('.pse-track-pick').filter(has_text='Derecha').click(modifiers=['Shift'])
 d.locator('.pse-multi-toggle').click()
 r=g.locator('[data-measure="2"][data-hand="1"]').first;l=g.locator('[data-measure="2"][data-hand="2"]').first
 r.scroll_into_view_if_needed();r.click();l.scroll_into_view_if_needed();l.click();r.scroll_into_view_if_needed()
 assert g.locator('[data-note][aria-pressed=true]').count()==2
 bar=r.locator('[data-roll-bar]');bb=bar.bounding_box();x0,y0=bb['x']+bb['width']*.5,bb['y']+bb['height']*.5
 row=page.evaluate('()=>18*Number(document.querySelector(".pse-piano-grid").dataset.pitchZoom)')
 page.mouse.move(x0,y0);page.mouse.down();page.mouse.move(x0,y0-row*2,steps=8);page.mouse.up()
 page.evaluate('window.qaSaved=null')
 d.locator('.pse-header > .pse-primary').click();page.wait_for_function('window.qaSaved?.xml')
 moved=measures(page.evaluate('window.qaSaved.xml'))
 for i,(r,z) in enumerate(zip(original,moved)):
  for j,(a,b) in enumerate(zip(r,z)):
   assert b[1]==a[1]+(2 if a[0]==1 else 0)+(2 if i==2 and j in (0,8) else 0) and a[2:]==b[2:],(i,j,a,b)
 print('PASS normal whole-track beyond viewport, linked ties, RH-only, Shift+LH, two-hand drag, repeated arrows & undo, exact timing',flush=True)
def arcade(page):
 x=paper(False,16);page.evaluate('x=>PracticaVoiceTrack.open({xml:x,startCustom:true,keepOpenAfterSave:true,onSave:async v=>{window.qaSaved=v}})',x)
 d=page.locator('.as-dialog[open]');d.wait_for()
 d.locator('.as-more > summary').click()
 d.get_by_role('button',name='Seleccionar pista completa',exact=True).click()
 assert d.locator('.as-status').inner_text().startswith('48 notas seleccionadas')
 page.keyboard.press('ArrowUp');page.keyboard.press('ArrowUp');page.keyboard.press('ArrowDown')
 d.get_by_role('button',name='Guardar versión Arcade',exact=True).click();page.wait_for_function('window.qaSaved?.xml')
 saved=page.evaluate('window.qaSaved');assert measures(saved['xml'])==measures(x)
 doc=ET.fromstring(saved['xml']);generated=next(p.attrib['id'] for p in doc.findall('part') if p.attrib['id']!='P1')
 rows=measures(saved['xml'],generated);orig=measures(x)
 for a,b in zip(orig,rows):
  assert [(n[1]+1,n[2],n[3]) for n in a]==[(n[1],n[2],n[3]) for n in b],(a,b)
 config=saved['arcadePrincipal'];assert len(config['links'])==48
 assert all(len(l['events'])==1 for l in config['links'])
 print('PASS Arcade select 48, three arrows, source unchanged, exact source event links',flush=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for test in (normal,arcade):
  p=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  start(p);test(p);assert not errors,errors;p.close()
 b.close()
server.shutdown()
