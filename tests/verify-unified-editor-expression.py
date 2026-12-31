"""Editor audition: shared importer/expression planner, exact attacks, pedal and repeat route."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
http.server.ThreadingHTTPServer.request_queue_size=100
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
attrs='<attributes><divisions>16</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
def note(p,o,d,v,s,typ='quarter'):
 return f'<note><pitch><step>{p}</step><octave>{o}</octave></pitch><duration>{d}</duration><voice>{v}</voice><type>{typ}</type><staff>{s}</staff></note>'
def fwd(t):return f'<forward><duration>{t}</duration></forward>'
def info(i):return f'<score-part id="P{i}"><part-name>Piano {i}</part-name><score-instrument id="I{i}"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I{i}"><midi-channel>{i}</midi-channel><midi-program>1</midi-program></midi-instrument></score-part>'
def part(i):return f'<part id="P{i}">'+''.join(f'<measure number="{j+1}">'+(attrs if j==0 else '')+note('C' if j%2==0 else 'D',4,16,1,1)+note('E',4,16,1,1)+fwd(32)+'<backup><duration>64</duration></backup>'+note('G',3,64,5,2,'whole')+'</measure>' for j in range(4))+'</part>'
def score(parts):return '<score-partwise version="4.0"><work><work-title>Test notation</work-title></work><part-list>'+''.join(info(i) for i in parts)+'</part-list>'+''.join(part(i) for i in parts)+'</score-partwise>'
xml=score([1]);multi=score([1,2])
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(12000)
 p.locator('input[name=name]').fill('QA Audition');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
 p.locator('#pianoSoundWelcomeKeep').click()
 p.evaluate("window.PracticaEditorReady?.()")
 p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPlayback&&window.PulsoPianoEditor')
 result=p.evaluate("""async xml=>{
 const actualOutput=PracticaOutput; window.PracticaOutput={...actualOutput,get:()=>({...actualOutput.get(),expressive:true,pedalMode:'written'})};
 const a=PulsoPianoEditor,read=async text=>PulsoImport.read(new File([text],'fixture.musicxml')),s=a.parse(xml),e0=s.measure(0).notes[0],e1=s.measure(0).notes[1],e2=s.measure(1).notes[0];
 a.applyArticulation(s,[e0,e1],'staccato');a.applyArticulation(s,[e0],'accent');a.applyDynamic(s,e0,'p');a.applyArticulation(s,[e2],'tenuto');a.applyHairpin(s,1,2,1,'crescendo');
 const marked=a.serialize(s);window.qaAuditionXML=marked;
 const model=a.draftPlayback(a.parse(marked)),imported=await read(marked),mapped=a.enrichDraftExpression(model.notes,imported),realized=a.realizeDraftExpression(mapped.rows,model,model.timeline.total);
 const c=realized.find(n=>n.midi===60&&n.beat===0),e=realized.find(n=>n.midi===64&&n.beat===1),d=realized.find(n=>n.midi===62&&n.beat===4),later=realized.find(n=>n.midi===60&&n.beat===8);
 // A separate written pedal extends the articulated release without moving attacks.
 const ps=a.parse(marked);a.setWrittenPedal(ps,0,2);const pedXml=a.serialize(ps),pm=a.draftPlayback(a.parse(pedXml)),pr=a.realizeDraftExpression(a.enrichDraftExpression(pm.notes,await read(pedXml)).rows,pm,pm.timeline.total),pc=pr.find(n=>n.midi===60&&n.beat===0);
 // Two contiguous runs on a repeat itinerary retain the original attacks.
 const visits=[{index:0,from:0,to:4,at:0,end:4},{index:1,from:4,to:8,at:4,end:8},{index:0,from:0,to:4,at:8,end:12},{index:1,from:4,to:8,at:12,end:16}];
 const route=PulsoScoreNav.projectAudition({visits,end:16},mapped.rows,model),aud=a.realizeDraftExpression(route.rows,route,16),repeats=aud.filter(n=>n.midi===60&&[0,8].includes(n.beat)).map(n=>({beat:n.beat,end:n.audioEndSec,velocity:n.expression.sampleVelocity}));
 window.PracticaOutput={...actualOutput,get:()=>({...actualOutput.get(),expressive:true,pedalMode:'automatic'})};
 const blank=a.draftPlayback(a.parse(xml)),unchanged=a.realizeDraftExpression(blank.notes,blank,blank.timeline.total,blank.timeline);
 const literal=a.draftPlayback(a.parse(xml.replace('<note>','<note dynamics=\"50\">'))),lit=a.realizeDraftExpression(literal.notes,literal,literal.timeline.total).find(n=>n.midi===60&&n.beat===0);
 window.PracticaOutput={...actualOutput,get:()=>({...actualOutput.get(),expressive:true,pedalMode:'written'})};
 return {matched:mapped.matched,missing:mapped.missing,noteCount:model.notes.length,beats:realized.map(n=>[n.beat,n.midi]),original:model.notes.map(n=>[n.beat,n.midi]),staccato:c.audioEndSec,accent:c.expression.sampleVelocity,piano:e.expression.sampleVelocity,tenuto:d.audioEndSec,crescendo:d.expression.sampleVelocity,later:later.expression.sampleVelocity,pedal:pc.audioEndSec,repeats,unchanged:JSON.stringify(blank.notes.map(n=>[n.beat,n.midi,n.writtenEnd]))===JSON.stringify(unchanged.map(n=>[n.beat,n.midi,n.writtenEnd])),automatic:unchanged.some(n=>n.expression?.autoLegato||n.expression?.velocityScale!==undefined),literal:lit.expression.sampleVelocity};
 }""",xml)
 assert result['matched']==result['noteCount'] and result['missing']==0 and result['beats']==result['original'],result
 assert abs(result['staccato']-.25)<1e-6 and abs(result['tenuto']-2.5)<1e-6,result
 assert result['accent']>result['piano'] and result['later']>result['crescendo'],result
 assert abs(result['pedal']-1)<1e-6,result
 assert result['repeats']==[{'beat':0,'end':.25,'velocity':result['accent']},{'beat':8,'end':4.25,'velocity':result['accent']}],result
 assert result['unchanged'] and result['automatic'] and result['literal']==45,result
 print('PASS exact original attack rows, shared staccato/tenuto/accent/dynamics/hairpin realization, explicit pedal and repeat projection, unmarked automatic expression with written timeline unchanged',flush=True)
 # Observe the actual scheduler's calls with an instrumented audio sink.
 # Real browser transport + clock, no external protected music, no audio claim.
 p.evaluate("""()=>{window.captured=[];PulsoTimbres.prepareScore=async()=>true;PulsoTimbres.play=(ctx,m,at,d,kind,hold,expr)=>{captured.push({m,at,d,velocity:expr?.sampleVelocity,marked:!!expr?.note});return {o:{stop(){},disconnect(){}},v:{disconnect(){}}};}}""")
 p.evaluate('()=>PracticaEditorWorkspace.open({xml:qaAuditionXML,onSave:async()=>{}})')
 d=p.locator('.pse-piano-dialog[open]');d.wait_for();d.locator('.pse-transport-play').click()
 p.wait_for_function("captured.some(e=>e.m===64&&e.marked)")
 c=p.evaluate("captured.find(e=>e.m===60&&e.marked)");e=p.evaluate("captured.find(e=>e.m===64&&e.marked)")
 assert .16<c['d']<=.26 and .16<e['d']<=.26 and abs(e['at']-c['at']-.5)<.055 and c['velocity']>e['velocity'],(c,e)
 d.locator('.pse-transport-play').click()
 assert not errors,errors
 print('PASS real editor play/pause scheduler sends written shortened releases and dynamic/accent velocities on unchanged beat clock',flush=True)
 b.close()
server.shutdown()
