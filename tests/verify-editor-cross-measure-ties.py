"""Cross-measure resize of synthetic, isolated piano notes, through native DOM and real mouse input."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
attrs='<attributes><divisions>16</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
def note(p,o,d,v,s,typ='quarter'):
 return f'<note><pitch><step>{p}</step><octave>{o}</octave></pitch><duration>{d}</duration><voice>{v}</voice><type>{typ}</type><staff>{s}</staff></note>'
def fwd(t):return f'<forward><duration>{t}</duration></forward>' if t else ''
def backup(t):return f'<backup><duration>{t}</duration></backup>'
xml='<score-partwise version="4.0"><work><work-title>QA ties</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'+''.join([
 '<measure number="1">'+attrs+fwd(48)+note('C',4,16,1,1)+backup(64)+note('G',3,64,5,2,'whole')+'</measure>',
 '<measure number="2"><note><rest measure="yes"/><duration>64</duration><voice>1</voice><type>whole</type><staff>1</staff></note>'+backup(64)+note('A',3,64,5,2,'whole')+'</measure>',
 '<measure number="3">'+fwd(32)+note('D',4,16,1,1)+fwd(16)+'</measure>',
 '<measure number="4">'+fwd(64)+'</measure>'])+'</part></score-partwise>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(12000)
 p.locator('input[name=name]').fill('QA Ties');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
 if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
 p.wait_for_function("typeof window.PracticaEditorReady==='function'")
 p.evaluate('window.PracticaEditorReady()');p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor')
 results=p.evaluate('''xml=>{
 const a=PulsoPianoEditor,read=x=>a.parse(x),score=read(xml),m=score.measure(0),e=m.notes[0],t=a.makeTimeline(score);
 const plan=a.crossBarResizePlan(t,m,e,2.5,'right',176),r=a.replaceSustain(score,e,plan,read),next=r.score;
 const c=next.measure(0).notes.find(n=>n.midi===60),ch=a.sustainedChains(a.makeTimeline(next)).chains.get(c);
 const p2=a.crossBarResizePlan(a.makeTimeline(next),next.measure(0),c,-2.5,'right',176,ch);
 const conflict=a.crossBarResizePlan(a.makeTimeline(next),next.measure(0),c,5,'right',176,ch);
 const play=a.draftPlayback(next).notes?.filter(n=>n.midi===60);
 const details=next.measures.flatMap(m=>m.notes.filter(n=>n.midi===60).map(n=>[m.index,n.at,n.duration,n.ties.sort()]));
 const dest=read(PracticaScoreFiles.blankPiano({measures:4})),pasted=a.repeatWrittenBatch(dest,[next.measure(1).notes.find(n=>n.midi===60)],read,'data-test',3.5,next);
 const linked=a.sustainedChains(a.makeTimeline(pasted)).chains.get(pasted.measure(0).notes.find(n=>n.midi===60));
 if(!linked||Math.abs(linked.end-7)>1e-6)throw Error('Missing tie in pasted sustain');
 const back=a.replaceSustain(next,c,p2,read).score;
 return {details,plan:plan.duration,end:ch.end,play,conflict:conflict.error,other:back.measures.flatMap(m=>m.notes.filter(n=>!n.rest).map(n=>[m.index,n.midi,n.duration,n.ties])),keys:Object.keys(a.draftPlayback(back))};
 }''',xml)
 assert results['details']==[[0,48,16,['start']],[1,0,32,['start','stop']],[1,32,8,['stop']]],results
 assert results['plan']==3.5 and results['end']==6.5 and results['conflict'],results
 assert results['other']==[[0,55,64,[]],[0,60,16,[]],[1,57,64,[]],[2,62,16,[]]],results
 assert len(results['play'])==1 and results['play'][0]['end']==6.5,results
 print('PASS native XML split, rests, other voices, one playback attack, shrink and collision',flush=True)
 # A five-beat measure requires two tied written figures within the same
 # measure; differing divisions must remain exact at both boundaries.
 mixed=p.evaluate("""xml=>{
 const a=PulsoPianoEditor,read=x=>a.parse(x),original=read(xml);
 const mm=original.measure(1);mm.node.innerHTML='<attributes><divisions>32</divisions><time><beats>5</beats><beat-type>4</beat-type></time></attributes><forward><duration>160</duration></forward>';
 const tail=original.measure(2);tail.node.innerHTML='<attributes><divisions>16</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><forward><duration>64</duration></forward>';
 const src=read(a.serialize(original)),m=src.measure(0),e=m.notes[0],plan=a.crossBarResizePlan(a.makeTimeline(src),m,e,5.5,'right',176);
 const out=a.replaceSustain(src,e,plan,read).score,chain=a.sustainedChains(a.makeTimeline(out)).chains.get(out.measure(0).notes.find(n=>n.midi===60));
 return {segments:plan.segments,chain:chain.events.length,attacks:a.draftPlayback(out).notes.filter(n=>n.midi===60).map(n=>[n.beat,n.end])};
 }""",xml)
 assert mixed=={'segments':[{'measure':0,'at':48,'duration':16},{'measure':1,'at':0,'duration':128},{'measure':1,'at':128,'duration':32},{'measure':2,'at':0,'duration':8}],'chain':4,'attacks':[[3,9.5]]},mixed
 print('PASS variable meter and divisions across three measures',flush=True)
 p.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.qaSaved=v}})',xml)
 d=p.locator('.pse-piano-dialog[open]');d.wait_for();g=d.locator('.pse-piano-grid')
 bar=g.locator('[data-measure="0"][data-pitch="60"]');bar.scroll_into_view_if_needed();bar.click()
 edge=bar.locator('[data-resize="right"]');r=edge.bounding_box()
 px=g.locator('.pse-roll-timeline').evaluate("e=>+e.getAttribute('width')") # actual scale from note width
 w=float(bar.locator('[data-roll-bar]').get_attribute('width'));beat=w+1.2
 x=r['x']+r['width']/2;y=r['y']+r['height']/2
 p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+beat*2.5,y,steps=12);p.mouse.up()
 bar=g.locator('[data-measure="0"][data-pitch="60"]')
 assert g.locator('[data-pitch="60"][data-note]').count()==1
 assert float(bar.locator('[data-roll-bar]').get_attribute('width'))>w*3, g.locator('.pse-roll-event').count()
 assert bar.locator('[data-resize="right"]').count()==1
 # One undo must restore the original quarter; one redo restores the sustain.
 p.keyboard.press('Control+z')
 assert abs(float(g.locator('[data-measure="0"][data-pitch="60"] [data-roll-bar]').get_attribute('width'))-w)<1
 p.keyboard.press('Control+y')
 assert float(g.locator('[data-measure="0"][data-pitch="60"] [data-roll-bar]').get_attribute('width'))>w*3
 bar=g.locator('[data-measure="0"][data-pitch="60"]');bar.click();p.keyboard.press('ArrowUp')
 assert g.locator('[data-note][data-pitch="61"]').count()==1
 assert g.locator('[data-note][data-pitch="60"]').count()==0
 p.keyboard.press('Control+z')
 assert g.locator('[data-note][data-pitch="60"]').count()==1
 d.locator('.pse-primary[aria-label^="Guardar"]').click();p.wait_for_function("window.qaSaved?.xml")
 saved=p.evaluate('()=>window.qaSaved.xml')
 assert '<tie type="start"' in saved and '<tied type="stop"' in saved,saved[:500]
 print('PASS actual resize gesture, one drawn bar and undo',flush=True)
 assert not errors,errors
 b.close()
server.shutdown()
