"""One continuous overview bar for explicitly tied spans, separate attacks otherwise."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve();backup=base.parent.parent/'practica165'/'dist'
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def translate_path(self,path):
  current=Path(super().translate_path(path));relative=current.relative_to(base)
  return str(current if current.exists() else backup/relative)
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
attrs='<attributes><divisions>16</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>'
piano_attrs=attrs+'<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
flute_attrs=attrs+'<clef><sign>G</sign><line>2</line></clef></attributes>'
def note(p,d=32,o=4,v=1,s=1,tie='',chord=False):
 return f'<note>{"<chord/>" if chord else ""}<pitch><step>{p}</step><octave>{o}</octave></pitch><duration>{d}</duration>'+ (f'<tie type="{tie}"/>' if tie else '')+f'<voice>{v}</voice><type>{"whole" if d==64 else "half" if d==32 else "quarter"}</type><staff>{s}</staff>'+ (f'<notations><tied type="{tie}"/></notations>' if tie else '')+'</note>'
def chord(kind):return ''.join(note(p,tie=kind,chord=i>0) for i,p in enumerate('CEG'))
def fwd(t):return f'<forward><duration>{t}</duration></forward>'
def back(t):return f'<backup><duration>{t}</duration></backup>'
def instr(id,name,program):return f'<score-part id="{id}"><part-name>{name}</part-name><score-instrument id="{id}I"><instrument-name>{name}</instrument-name></score-instrument><midi-instrument id="{id}I"><midi-channel>{1 if program==1 else 2}</midi-channel><midi-program>{program}</midi-program></midi-instrument></score-part>'
def part(id,measures):return f'<part id="{id}">'+''.join(f'<measure number="{i+1}">{m}</measure>' for i,m in enumerate(measures))+'</part>'
piano=part('P1',[piano_attrs+fwd(32)+chord('start')+back(64)+note('C',64,3,5,2),chord('stop')+note('C',32)+back(64)+note('C',64,3,5,2),fwd(64)])
flute=part('P2',[flute_attrs+fwd(32)+note('D',tie='start',o=5),note('D',tie='stop',o=5)+note('D',o=5),fwd(64)])
xml='<score-partwise version="4.0"><work><work-title>QA tied overview</work-title></work><part-list>'+instr('P1','Piano',1)+instr('P2','Flauta',74)+'</part-list>'+piano+flute+'</score-partwise>'
def test(p):
 p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(12000)
 p.locator('input[name=name]').fill('QA visual ties');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
 if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
 p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor')
 # Use pure span builder to confirm exact written voices and spanning duration,
 # and actual editor viewport to verify miniature bars.
 local='<score-partwise version="4.0"><part-list>'+instr('P1','Piano',1)+'</part-list>'+piano+'</score-partwise>'
 data=p.evaluate("""x=>{const a=PulsoPianoEditor,s=a.parse(x),t=a.makeTimeline(s),before=a.serialize(s),rows=a.overviewNoteSpans(t),same=before===a.serialize(s);return {rows,same,chains:a.sustainedChains(t).chains.size}}""",local)
 assert data['same'] and data['chains']==3,data
 assert [(r['midi'],r['beat'],r['duration']) for r in data['rows'] if r['staff']==1]==[(60,2,4),(64,2,4),(67,2,4),(60,6,2)],data
 assert [(r['midi'],r['beat'],r['duration']) for r in data['rows'] if r['staff']==2]==[(48,0,4),(48,4,4)],data
 # Cross-voice same pitch, missing tie stop, or an untied repeated attack
 # never extends a previous bar.
 protected=p.evaluate("""x=>{const a=PulsoPianoEditor,s=a.parse(x),m=s.measure(1),c=m.notes.find(n=>n.midi===60&&n.ties.includes('stop'));for(const n of c.group.members)n.node.querySelector('voice').textContent='9';const t=a.makeTimeline(a.parse(a.serialize(s)));return a.overviewNoteSpans(t).filter(n=>n.midi===60&&n.staff===1).map(n=>[n.beat,n.duration])}""",local)
 assert protected==[[2,2],[4,2],[6,2]],protected
 p.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.qaSaved=v}})',xml)
 d=p.locator('.pse-piano-dialog[open]');d.wait_for();g=d.locator('.pse-piano-grid')
 # Upper tracks each have one tied glyph spanning the bar line. The unedited
 # flute reference is also aggregated before selecting its track.
 overview=d.locator('.pse-track-timeline')
 rows=overview.locator('.pse-track-row').filter(has=p.locator('.pse-track-pick'))
 names=rows.locator('.pse-track-pick').all_text_contents()
 assert len(names)==3,names
 def measures(name):
  row=rows.filter(has_text=name);step=float(overview.get_attribute('data-zoom'))
  return row.locator('.pse-track-mini-note').evaluate_all("es=>es.map(e=>[parseFloat(e.style.left),parseFloat(e.style.width)])"),step
 rh,step=measures('Piano · D');lh,_=measures('Piano · I');fl,_=measures('Flauta')
 assert len(rh)==4 and abs(rh[0][0]/step-2)<.01 and all(abs((w+2)/step-4)<.02 for x,w in rh[:3]),rh
 assert len(lh)==2 and len(fl)==2 and abs((fl[0][1]+2)/step-4)<.02,(lh,fl)
 assert rh[3][0]>=rh[0][0]+rh[0][1] and fl[1][0]>=fl[0][0]+fl[0][1]
 # The overview's own zoom scales the entire span (not each bar segment).
 r=overview.bounding_box();p.mouse.move(r['x']+r['width']*.75,r['y']+min(25,r['height']/2));p.keyboard.down('Control');p.mouse.wheel(0,-80);p.keyboard.up('Control')
 p.wait_for_function("(x)=>Number(document.querySelector('.pse-track-timeline').dataset.zoom)>x",arg=step)
 rh2,z=measures('Piano · D');fl2,_=measures('Flauta')
 assert z>step and len(rh2)==4 and all(abs((w+2)/z-4)<.02 for x,w in rh2[:3]) and len(fl2)==2,(rh2,z)
 assert rh2[3][0]>=rh2[0][0]+rh2[0][1] and fl2[1][0]>=fl2[0][0]+fl2[0][1]
 
 c=g.locator('[data-note][data-pitch="60"][data-hand="1"]')
 assert c.count()==2 and g.locator('[data-note][data-pitch="64"]').count()==1 and g.locator('[data-note][data-pitch="67"]').count()==1
 c.first.scroll_into_view_if_needed();c.first.click()
 d.locator('.pse-header > .pse-primary').click();p.wait_for_function('window.qaSaved?.xml')
 saved=p.evaluate("""()=>{const doc=new DOMParser().parseFromString(window.qaSaved.xml,'application/xml');return [...doc.querySelectorAll('part')].map(p=>[p.getAttribute('id'),p.querySelectorAll('tie').length,p.querySelectorAll('tied').length])}""")
 assert saved==[['P1',6,6],['P2',2,2]],saved
 print('PASS active and reference overview, three tied chord bars, repeated attacks separate, XML unchanged',flush=True)
with sync_playwright() as pw:
 for engine in (('chromium','webkit') if len(sys.argv)>3 and sys.argv[3]=='webkit' else ('chromium',)):
  b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio']) if engine=='chromium' else pw.webkit.launch()
  for vp in ({'width':1440,'height':900},{'width':390,'height':844}):
   p=b.new_page(viewport=vp,service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
   test(p);assert not errors,errors;p.close()
  b.close()
server.shutdown()
