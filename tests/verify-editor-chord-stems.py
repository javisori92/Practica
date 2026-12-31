"""Same-staff exact chords: native engraving, post-resize regroup, protected imported voices."""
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
 results=p.evaluate(r'''async ()=>{
 const a=PulsoPianoEditor,blank=PracticaScoreFiles.blankPiano({measures:2,title:'Synthetic chord QA'}),read=x=>a.parse(x),add=(s,m,midi,at,dur,voice,staff=2)=>{
  const mm=s.measure(m);a.addNote(mm,{midi,staff,voice,onset:at*mm.div,duration:dur*mm.div});return read(a.serialize(s));},events=s=>s.measures.flatMap(m=>m.notes.filter(n=>!n.rest).map(n=>[m.index,n.staff,n.at,n.duration,n.midi]).join(':')).sort();
 let s=read(blank);
 for(let i=0;i<4;i++){s=add(s,0,45+i, i*.5,.5,'5');s=add(s,0,57+i,i*.5,.5,i%2?'5':'6');}
 s=add(s,0,52,2,1,'5');s=add(s,0,64,2,.5,'6');
 const raw=a.serialize(s),before=events(s);window.qaCreated=raw;
 const imported=raw.replace(/<miscellaneous-field name="practica-created-score-v1">1<\/miscellaneous-field>/,'');window.qaImported=imported;
 const untouched=read(imported),preserved=a.normalizeChordGroups(untouched),merged=a.normalizeChordGroups(s,{includeAll:true}),out=read(a.serialize(s));window.qaGrouped=a.serialize(out);
 // Adding only one member to an already-written imported chord must not
 // collapse the other author's independent voice.
 let partial=read(imported);partial=add(partial,0,69,0,.5,'5');partial.measure(0).notes.find(n=>n.midi===69).node.setAttribute('data-qa-selected','1');
 const untouchedPartial=a.normalizeChordGroups(partial,{marker:'data-qa-selected'}),partialVoices=partial.measure(0).groups.filter(g=>g.at===0).map(g=>g.members.map(n=>n.voice));
 const pickup=PracticaScoreFiles.blankPiano({title:'Synthetic pickup',measures:2,pickup:true}),finalized=PracticaScoreFiles.finalizePickup(pickup),originAfterPickup=a.createdScore(read(finalized));

 const same=JSON.stringify(before)===JSON.stringify(events(out)),groups=out.measure(0).groups.filter(g=>g.at<2*out.measure(0).div).map(g=>({length:g.members.length,voices:g.members.map(n=>n.voice),dur:g.members.map(n=>n.duration)})),different=out.measure(0).groups.filter(g=>g.at===2*out.measure(0).div).map(g=>g.members.map(n=>[n.voice,n.duration]));
 // Explicit authored stem is protected, even in an explicit repair.
 const prot=read(imported),first=prot.measure(0).notes.find(n=>n.voice==='6'&&n.at===0),stem=prot.doc.createElement('stem');stem.textContent='down';first.node.insertBefore(stem,first.node.querySelector('staff'));a.normalizeChordGroups(prot,{includeAll:true});const protectedRead=read(a.serialize(prot));const protectedPair=protectedRead.measure(0).notes.filter(n=>n.at===0).map(n=>[n.voice,n.node.querySelector('stem')?.textContent||'']);
 // Move a note right onto another in the same voice, then cross measure.
 let moved=read(blank);moved=add(moved,0,50,0,1,'5');moved=add(moved,0,62,1,1,'5');moved=add(moved,1,74,0,1,'5');
 const m=moved.measure(0),j=a.relocate(m,m.notes.find(n=>n.midi===62),0,m.div);moved=read(a.serialize(moved));const sameGroup=moved.measure(0).groups.find(g=>g.at===0).members.length;
 const targetNote=moved.measure(0).notes.find(n=>n.midi===62),cross=a.moveAcross(moved,targetNote,1,0);moved=read(a.serialize(moved));const crossGroup=moved.measure(1).groups.find(g=>g.at===0).members.map(n=>n.midi).sort((a,b)=>a-b);
 // Native score renders actual stems after grouping. Count all SVG stem
 // paths rather than requiring arbitrary upward stem directions.
 const pre=await PulsoEngrave.draftLayout(raw,true),post=await PulsoEngrave.draftLayout(a.serialize(out),true);
 const classes=x=>[...x.pages[0].querySelectorAll('*')].map(e=>e.getAttribute('class')||'');
 const stems=x=>classes(x).filter(c=>/\bStem\b/i.test(c)).length;
 const beams=x=>classes(x).filter(c=>/\bBeam\b/i.test(c)).length;
 let resize=read(imported);resize=add(resize,1,41,0,1,'5');resize=add(resize,1,53,0,.5,'6');window.qaResize=a.serialize(resize);
 return {created:a.createdScore(out),originAfterPickup,untouchedPartial,partialVoices,preserved,merged,same,groups,different,protectedPair,j,sameGroup,cross,crossGroup,native:{before:stems(pre),after:stems(post),beamsBefore:beams(pre),beamsAfter:beams(post),classes:[...new Set(classes(post))].filter(c=>/stem|beam/i.test(c)).slice(0,20)}};
 }''')
 print('RESULT',results,flush=True)
 assert results['created'] and results['originAfterPickup'] and results['untouchedPartial']==0 and len(results['partialVoices'])==2 and results['preserved']==0 and results['merged']==2 and results['same'],results
 assert len(results['groups'])==4 and all(g['length']==2 and len(set(g['voices']))==1 for g in results['groups']),results
 assert len(results['different'])==2 and results['different'][0][0][1]!=results['different'][1][0][1],results
 assert len(results['protectedPair'])==2 and any(x[1]=='down' for x in results['protectedPair']) and len(set(x[0] for x in results['protectedPair']))==2,results
 assert results['sameGroup']==2 and results['crossGroup']==[50,62,74],results
 assert results['native']['before']>results['native']['after'] and results['native']['beamsAfter']>0,results
 print('PASS native stems and beams, unchanged note timing/pitches, differing rhythms and explicit imported stem protected, exact same/cross-bar moves',flush=True)
 # Existing unmarked import: no automatic mutation of its simultaneous voices.
 p.evaluate('()=>PracticaEditorWorkspace.open({xml:qaResize,initialStaff:2,initialMeasure:1,onSave:async v=>{window.qaSaved=v}})')
 d=p.locator('.pse-piano-dialog[open]');d.wait_for();g=d.locator('.pse-piano-grid')
 bar=g.locator('[data-measure="1"][data-pitch="53"]');bar.scroll_into_view_if_needed();bar.click()
 edge=bar.locator('[data-resize="right"]');r=edge.bounding_box();w=float(bar.locator('[data-roll-bar]').get_attribute('width'));beat=(w+1.2)/.5
 x=r['x']+r['width']/2;y=r['y']+r['height']/2
 p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+beat*.5,y,steps=10);p.mouse.up()
 assert float(g.locator('[data-measure="1"][data-pitch="53"] [data-roll-bar]').get_attribute('width'))>w*1.7
 p.keyboard.press('Control+z')
 assert abs(float(g.locator('[data-measure="1"][data-pitch="53"] [data-roll-bar]').get_attribute('width'))-w)<1
 p.keyboard.press('Control+y')
 d.locator('.pse-primary[aria-label^="Guardar"]').click();p.wait_for_function("window.qaSaved?.xml")
 saved=p.evaluate("""()=>{const a=PulsoPianoEditor,s=a.parse(qaSaved.xml);return {groups:s.measure(1).groups.map(g=>g.members.map(n=>[n.midi,n.voice,n.duration])),unrelated:s.measure(0).groups.filter(g=>g.at===0&&g.members.some(n=>!n.rest)).length}}""")
 assert saved['unrelated']==2 and any(len(g)==2 and len({n[1] for n in g})==1 and len({n[2] for n in g})==1 for g in saved['groups']),saved
 assert not errors,errors
 print('PASS actual resize-to-equal rejoins chord, one undo/redo, unrelated imported separate voices untouched',flush=True)
 created=p.evaluate('qaCreated');older=p.evaluate('qaImported')
 def boot_editor(value):
  p.goto(f'http://127.0.0.1:{server.server_port}/');p.evaluate('window.PracticaEditorReady()');p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor')
  p.evaluate('async x=>{window.qaOpen=await PracticaEditorWorkspace.open({xml:x,initialStaff:2,onSave:async v=>{window.qaSaved=v}})}',value)
  return p.locator('.pse-piano-dialog[open]')
 def groups():
  return p.evaluate("()=>{const x=qaOpen.snapshot().xml;if(!x)return null;return PulsoPianoEditor.parse(x).measure(0).groups.filter(g=>g.at===0).map(g=>g.members.map(n=>[n.midi,n.voice,n.duration]));}")
 d=boot_editor(created)
 assert len(groups())==1 and len(groups()[0])==2,groups()
 p.keyboard.press('Control+z');assert len(groups())==2,groups()
 p.keyboard.press('Control+y');assert len(groups())==1,groups()
 # Split a chord member into an independent shorter figure, then resize
 # back to the original duration: it rejoins without a second stem.
 g=d.locator('.pse-piano-grid')
 def resize_bar(midi,change):
  bar=g.locator(f'[data-measure="0"][data-pitch="{midi}"]');bar.scroll_into_view_if_needed();bar.click()
  edge=bar.locator('[data-resize="right"]');r=edge.bounding_box()
  scale=g.locator('.pse-roll-timeline').evaluate("e=>+e.querySelector('[data-measure-line=\"1\"]').getAttribute('x1')/4")
  x=r['x']+r['width']/2;y=r['y']+r['height']/2
  p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+scale*change,y,steps=10);p.mouse.up()
 resize_bar(57,-.25);assert len(groups())==2,groups()
 resize_bar(57,.25);assert len(groups())==1 and len(groups()[0])==2,groups()
 print('PASS app-created reopening auto-repair with undo, and real chord split/rejoin gesture',flush=True)
 d=boot_editor(older)
 assert groups() is None
 d.locator('.pse-roll-advanced > summary').click()
 repair=d.get_by_role('button',name='Unir notas simultáneas')
 d.locator('.pse-page-entry').filter(has_text='Opciones avanzadas').click()
 repair.click()
 assert len(groups())==1 and len(groups()[0])==2,groups()
 p.keyboard.press('Control+z');assert len(groups())==2,groups()
 print('PASS earlier unmarked score can explicitly repair compatible chords, and undo remains available',flush=True)
 assert not errors,errors
 b.close()
server.shutdown()
