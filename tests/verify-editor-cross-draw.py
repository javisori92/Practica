"""Actual pencil bar creation spanning MusicXML measures without duplicate attacks."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve();assets=base.parent.parent/'practica165'/'dist'
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def translate_path(self,path):
  current=Path(super().translate_path(path));relative=current.relative_to(base)
  return str(current if current.exists() else assets/relative)
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=s.serve_forever,daemon=True).start()
attrs='<attributes><divisions>16</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
def note(p,o,d,v,s,typ='quarter'):
 return f'<note><pitch><step>{p}</step><octave>{o}</octave></pitch><duration>{d}</duration><voice>{v}</voice><type>{typ}</type><staff>{s}</staff></note>'
def rest(d,typ='whole',full=True):
 return f'<note><rest{" measure=\"yes\"" if full else ""}/><duration>{d}</duration><voice>1</voice><type>{typ}</type><staff>1</staff></note>'
def fwd(t):return f'<forward><duration>{t}</duration></forward>' if t else ''
def backup(t):return f'<backup><duration>{t}</duration></backup>'
xml='<score-partwise version="4.0"><work><work-title>QA cross draw</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'+''.join([
 '<measure number="1">'+attrs+note('G',4,16,1,1)+rest(48,'half',False)+backup(64)+note('G',3,64,5,2,'whole')+'</measure>',
 '<measure number="2">'+rest(64)+backup(64)+note('A',3,64,5,2,'whole')+'</measure>',
 '<measure number="3">'+fwd(32)+note('C',4,16,1,1)+fwd(16)+'</measure>',
 '<measure number="4">'+fwd(64)+'</measure>'])+'</part></score-partwise>'
def start(p):
 p.goto(f'http://127.0.0.1:{s.server_port}/');p.set_default_timeout(12000)
 p.locator('input[name=name]').fill('QA draw');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
 if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
 p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor')
def test(p):
 start(p)
 # Native planning verifies exact cross-bar segments and immediate collision clipping, not just DOM.
 data=p.evaluate("""x=>{const a=PulsoPianoEditor,s=a.parse(x),t=a.makeTimeline(s);
 const plan=a.crossDrawPlan(s,t,{measure:0,tick:48,midi:60},5.5,160,1,'1'),reverse=a.crossDrawPlan(s,t,{measure:1,tick:24,midi:60},3,160,1,'1'),stop=a.crossDrawPlan(s,t,{measure:0,tick:48,midi:60},11.5,160,1,'1');
 return {plan,reverse,stop}}""",xml)
 assert data['plan']['segments']==[{'measure':0,'at':48,'duration':16},{'measure':1,'at':0,'duration':24}],data
 assert data['reverse']['segments']==data['plan']['segments'] and data['stop']['end']==10,data
 print('PASS cross span plan, reversed gesture and collision clipping',flush=True)
 p.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.qaSaved=v}})',xml)
 d=p.locator('.pse-piano-dialog[open]');d.wait_for();g=d.locator('.pse-piano-grid')
 d.get_by_role('button',name='Añadir nota',exact=True).click()
 def pos(midi=60):
  g.locator(f'[data-pitch-row="{midi}"]').scroll_into_view_if_needed()
  return g.evaluate("""(e,midi)=>{const v=e.querySelector('.pse-roll-timeline'),r=v.getBoundingClientRect(),a=v.querySelector('[data-measure-line="0"]'),z=v.querySelector('[data-measure-line="1"]'),k=v.querySelector('[data-pitch-row="'+midi+'"]').getBoundingClientRect();return {x:r.x+Number(a.getAttribute('x1')),step:(Number(z.getAttribute('x1'))-Number(a.getAttribute('x1')))/4,y:k.y+k.height/2}}""",midi)
 def drag(a,b,midi=60):
  f=pos(midi);x=f['x']+a*f['step'];z=f['x']+b*f['step'];y=f['y']
  p.mouse.move(x,y);p.mouse.down();p.mouse.move(z,y,steps=12)
  ghost=g.locator('[data-draw-preview]');assert ghost.count()==1,d.locator('.pse-message').inner_text()
  assert float(ghost.get_attribute('width'))>2*f['step'],ghost.get_attribute('width')
  p.mouse.up()
 def inspect():
  p.evaluate('window.qaSaved=null');d.locator('.pse-header > .pse-primary').click();p.wait_for_function('window.qaSaved?.xml')
  return p.evaluate("""()=>{const a=PulsoPianoEditor,s=a.parse(window.qaSaved.xml);return {events:s.measures.flatMap(m=>m.notes.filter(n=>!n.rest).map(n=>[m.index,n.midi,n.at/m.div,n.duration/m.div,n.ties.sort(),n.voice])),play:a.draftPlayback(s).notes.filter(n=>n.midi===60).map(n=>[n.beat,n.end])}}""")
 drag(3.02,5.50)
 r=inspect();assert [0,60,3,1,['start'],'1'] in r['events'] and [1,60,0,1.5,['stop'],'1'] in r['events'] and [3,5.5] in r['play'],r
 assert [0,55,0,4,[],'5'] in r['events'] and [1,57,0,4,[],'5'] in r['events'],r
 assert g.locator('[data-measure="0"][data-pitch="60"]').count()==1 and g.locator('[data-measure="1"][data-pitch="60"]').count()==0
 print('PASS native pencil drag cross-bar, single roll bar / playback attack, other voice retained',flush=True)
 u=d.get_by_role('button',name='Deshacer',exact=True);rr=d.get_by_role('button',name='Rehacer',exact=True);u.click()
 assert g.locator('[data-measure="0"][data-pitch="60"]').count()==0
 rr.click();assert g.locator('[data-measure="0"][data-pitch="60"]').count()==1
 u.click();drag(5.52,3.0);r=inspect();assert [3,5.5] in r['play'],r
 print('PASS one-step undo/redo and reverse pencil draw',flush=True)
 # Add another pitch with the same sustained attack and release: the
 # two figures form one chord voice in each measure, still one attack each.
 drag(3.02,5.50,64)
 r=inspect();assert [0,64,3,1,['start'],'1'] in r['events'] and [1,64,0,1.5,['stop'],'1'] in r['events'],r
 chord=p.evaluate("""()=>{const a=PulsoPianoEditor,s=a.parse(window.qaSaved.xml);return [0,1].map(i=>s.measure(i).notes.find(n=>n.midi===64).group.members.map(n=>n.midi).sort())}""")
 assert chord==[[60,64],[60,64]],chord
 assert g.locator('[data-pitch="64"][data-note]').count()==1
 print('PASS equal-length sustained chord shares original voice, one continuous roll bar per pitch',flush=True)
 # A note with a different extent must be independent from the chord.
 drag(3.02,6.50,62)
 r=inspect();n=[a for a in r['events'] if a[1]==62];assert len(n)==3 and len(set(a[5] for a in n))==1 and n[0][5] not in ('1','5'),n
 print('PASS overlapping different rhythm gets independent voice',flush=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 test(p);assert not errors,errors;p.close();b.close()
s.shutdown()
