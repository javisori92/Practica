"""Four-level piano reductions, vocal source, silence, bass, meter and independent save."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.webkit.launch() if sys.argv[1]=='webkit' else pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(12000)
 p.locator('input[name=name]').fill('QA Chords');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
 if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
 p.wait_for_function("typeof window.PracticaEditorReady==='function'")
 p.evaluate("window.PracticaEditorReady()")
 p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor')
 fixture=p.evaluate("""()=>{
 const exercise=PracticaScoreFiles.blankPiano({measures:4,title:'Prueba de adaptación',bpm:92});
 const a=PulsoPianoEditor,g=PracticaEngraving;
 let s=a.parse(exercise);
 const put=(m,midi,t,d,voice=1,staff=1)=>{
  const mm=s.measure(m);a.addNote(mm,{midi,staff,voice:String(voice),onset:t*mm.div,duration:d*mm.div});s=a.parse(a.serialize(s));
 };
 put(0,72,0,1);put(0,76,0,1);put(0,60,0,2,2);put(0,48,0,4,5,2);
 put(1,53,0,1,5,2);put(1,55,2,2,5,2);put(3,72,0,4);
 for(const [i,t,chord] of [[0,0,'C7/E'],[0,2,'G7'],[1,0,'C'],[2,0,'F'],[3,0,'C']]){
  g.setChord(s.measure(i),s.measure(i).div*t,g.parseChord(chord));
 }
 s.measure(1).node.setAttribute('data-practica-auto-pedal-off','1');
 const first=s.measure(0).node;
 first.insertAdjacentHTML('afterbegin','<direction><direction-type><pedal type="start"/></direction-type><staff>2</staff></direction><direction><direction-type><pedal type="stop"/></direction-type><offset>480</offset><staff>2</staff></direction>');
 return a.serialize(s);
 }""")
 p.evaluate("""async source=>{
  const a=PulsoPianoEditor,assert=(x,s)=>{if(!x)throw Error(s);};
  for(const [level,pattern] of [[1],[2],[3],[3,'alberti'],[3,'broken'],[4]]){
   const out=PracticaArrange.build(source,{level,pattern}),score=a.parse(out.xml);
   const notes=(i,staff)=>score.measure(i).notes.filter(e=>!e.rest&&e.staff===staff);
   assert(score.measures.length===4,'bars');assert(score.doc.querySelectorAll('pedal').length===2,'pedal');
   assert(score.measure(1).node.hasAttribute('data-practica-auto-pedal-off'),'automatic pedal');
   assert(!notes(2,2).length&&!notes(2,1).length,'silent bar');
   assert(notes(1,2).length&&notes(1,2).every(e=>e.at>=2*score.measure(1).div||e.at+e.duration<=score.measure(1).div),'silent gap');
   assert(notes(0,1).length===(level<4?1:2)&&notes(0,1).some(n=>n.midi===76),'melody and octave cap');
   if(level===1)assert(notes(0,2)[0].midi%12===4,'slash bass');
   if(level===2)assert(notes(0,2).filter(n=>n.at===0).length===3&&!notes(0,2).some(n=>n.at===0&&n.midi%12===10),'omit seventh');
   if(level>=3)assert(notes(3,2).length===8,'eighth notes');
   if(level===3&&!pattern)assert(notes(3,2).map(n=>n.midi-notes(3,2)[0].midi).join()==='0,7,12,7,12,7,12,7','octave arpeggio');
   await PulsoImport.read(new File([out.xml],'test.musicxml'));
  }
  const vocal=source.replace('<part-list>','<part-list><score-part id="V"><part-name>Voz</part-name></score-part>').replace('</part-list>','</part-list><part id="V">'+[0,1,2,3].map(i=>'<measure number="'+(i+1)+'"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>'+(i?'<forward><duration>4</duration></forward>':'<note><pitch><step>D</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type><lyric><text>la</text></lyric></note>')+'</measure>').join('')+'</part>');
  const solo=a.parse(PracticaArrange.build(vocal,{level:1}).xml);
  assert(solo.measure(0).notes.some(e=>e.staff===1&&e.midi===74)&&solo.doc.querySelector('lyric'),'voice source');
 }""",fixture)
 for w,h in [(390,844),(844,390),(768,1024),(1366,768)]:
  p.set_viewport_size({'width':w,'height':h})
  if w==390:
   p.locator('#homePage [data-page=library]').click()
   p.locator('#files').set_input_files({'name':'QA.musicxml','mimeType':'application/xml','buffer':fixture.encode()})
   p.locator('#scoreMetadataSave').click();p.locator('#sheetViewer').wait_for()
   before=p.locator('#pieces [data-piece]').count()
  p.locator('#sheetMoreMenu').click();p.locator('#sheetArrange').click()
  p.locator('#reductionForm input[value="4"]').check()
  assert p.evaluate("()=>pianoReduction.scrollWidth<=pianoReduction.clientWidth+1")
  if w!=1366:p.locator('#reductionClose').click()
 p.locator('#reductionCreate').click()
 d=p.locator('.pse-piano-dialog[open]');d.wait_for()
 d.locator('.pse-primary[aria-label^="Guardar"]').click()
 p.locator('#scoreMetadataSave').click()
 p.wait_for_function("document.querySelector('#pieces').textContent.includes('Nivel 4')",timeout=20000)
 assert p.locator('#pieces [data-piece]').count()>before
 assert not errors,errors
 print('PASS 4 levels, vocal part, pedal, slash chords, rests, octave limit, 4 layouts and separate repertoire copy')
 b.close()
