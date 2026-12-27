"""Actual editor, parser, compact engine, linked import and portable export using an original synthetic score."""
import sys,tempfile,threading,http.server,functools,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(sys.argv[1]);exe=sys.argv[2];s=(base/'index.html').read_text()
def extract(start,end):
 i=s.index(start);return s[i:s.index(end,i)]
i=s.index('globalThis.PulsoImport=');parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
i=s.index('function validMeter(v)');clock=s[s.rfind('(function(root)',0,i):s.index('</script>',s.index('root.PulsoTimeline=',i))]
selection=extract('async function principalImportDecision(p)','async function openEditableFile')
back=extract('function baseAccompanimentTracks(','// Temporary role is tied')
chart=extract('function arcadeSources(p)','// The catalogue shows only marks')
nav=extract('const navigationVariants=new WeakMap();','const writtenKeyLoads=')
helper=extract('const linkedArcadeSources=new WeakMap();','async function commitArcadeLink(')
files=['piano-arcade.js','ensemble-mix.js','arcade-sequencer.js','voice-track.js','arcade-link.js','arcade-parc.js','portable-books.js','score-difficulty.js','score-metadata.js','import-revisions.js','score-nav.js']
stub='''const item=(tag,text,cls)=>{let e=document.createElement(tag);e.textContent=text||"";e.className=cls||"";return e},btn=(text,fn,cls)=>{let b=item("button",text,cls);b.onclick=fn;return b};const sourcePitchTranspose=(p,t)=>t.transpose||0,adaptedKey=k=>k,scoreMetadata=PracticaScoreMetadata;const PulsoEngrave={original:async()=>null,navigationVisits:async()=>{throw Error('Fixture should not require repeat expansion')}};'''
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="arcade-sequencer.css"><script>'+parser+'</script><script>'+clock+'</script>'+''.join(f'<script src="{f}"></script>' for f in files)+'<script>'+stub+selection+back+chart+nav+helper+'</script>'
def note(step,octave):
 return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>1</duration><type>quarter</type></note>'
def part(id,octaves):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
 return f'<part id="{id}">'+''.join(f'<measure number="{i+1}">'+(attrs if not i else '')+''.join(note(n,o) for n in ('C','E','G','F'))+'</measure>' for i,o in enumerate(octaves))+'</part>'
score='<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Flute</part-name></score-part><score-part id="P2"><part-name>Trumpet</part-name></score-part></part-list>'+part('P1',[3,3,4,4,6,6,5,5])+part('P2',[3]*8)+'</score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html)
 for f in [*files,'arcade-sequencer.css']:shutil.copyfile(base/f,root/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(844,390),(768,1024),(1440,900)]:
  pg=b.new_page(viewport={'width':w,'height':h});errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(url);pg.set_default_timeout(7000)
  pg.evaluate('''async xml=>{window.score=xml;window.saved=null;const file=new File([xml],'original.musicxml'),p=await PulsoImport.read(file);await openVoiceEditor(xml,{initialTitle:p.title,startCustom:true,initialTrackId:PracticaVoiceTrack.choices(p)[0].id,onSave:v=>window.saved=v});}''',score)
  dlg=pg.locator('.as-dialog');dlg.wait_for();pg.on('dialog',lambda d:d.accept())
  assert '12 blancas' in dlg.locator('.as-compact-label' if dlg.locator('.as-compact-label').count() else '.as-compact-info').inner_text()
  assert int(dlg.locator('.as-compact-info small').inner_text().split()[0])>0
  assert dlg.locator('.as-compact-band').is_visible()
  # First preview and discard; no save while an unaccepted proposal is present.
  dlg.get_by_role('button',name='Proponer adaptación automática').click()
  assert dlg.get_by_role('button',name='Guardar versión Arcade').is_disabled()
  assert dlg.locator('.as-compact-controls').get_attribute('data-preview')=='true'
  assert int(dlg.locator('.as-compact-info small').inner_text().split()[0])>0
  # The same projection and original are viewable without adjusting the audio pitches.
  dlg.get_by_role('button',name='Comparar original y adaptación').click()
  assert dlg.locator('.as-compact-controls').get_attribute('data-preview')=='false'
  dlg.get_by_role('button',name='Descartar propuesta compacta').click()
  assert dlg.get_by_role('button',name='Guardar versión Arcade').is_enabled()
  dlg.get_by_role('button',name='Proponer adaptación automática').click()
  dlg.get_by_role('button',name='Aplicar adaptación compacta').click()
  assert dlg.locator('.as-compact-controls').get_attribute('data-preview')=='true'
  assert dlg.get_by_role('button',name='Añadir nota').is_disabled()
  # Contextual octave buttons edit the projected key only. Select an
  # available pitch class with two positions in the chosen band.
  if w==390:
   pg.wait_for_timeout(120)
   labels=dlg.locator('.as-note.as-arc').evaluate_all("nodes=>nodes.map(n=>n.getAttribute('aria-label'))")
   adjusted=False
   for label in labels:
    n=dlg.get_by_role('button',name=label,exact=True)
    try:n.click(timeout=650)
    except:continue
    for action in ['Subir selección una octava compacta','Bajar selección una octava compacta']:
     btn=dlg.get_by_role('button',name=action)
     if btn.is_enabled():
      btn.click();assert dlg.get_by_role('button',name='Aplicar adaptación compacta').is_visible();adjusted=True;break
    if adjusted:break
   assert adjusted
   dlg.get_by_role('button',name='Aplicar adaptación compacta').click()

  # Navigate to the highest written phrase and confirm its moved bars are blue.
  dlg.locator('.as-roll').evaluate('e=>e.scrollLeft=16*parseFloat(e.querySelector(".as-grid-canvas").style.getPropertyValue("--as-beat"))')
  pg.wait_for_timeout(120)
  # Center the projected high-phrase keys.
  dlg.locator('.as-roll').evaluate('e=>{const n=e.querySelector(".as-note.as-compact-shifted");if(n)e.scrollTop=Math.max(0,parseFloat(n.style.top)-e.clientHeight/2)}');pg.wait_for_timeout(120)
  dlg.screenshot(path='/tmp/arcade133-'+str(w)+'.png')
  dlg.get_by_role('button',name='Guardar versión Arcade').click();pg.wait_for_function('saved!==null',timeout=3000)
  result=pg.evaluate('''async()=>{const p=await PulsoImport.read(new File([saved.xml],'final.musicxml')),s=await PulsoImport.notationSource(new File([saved.xml],'final.musicxml')),api=PracticaArcadeSequencer;
    const cfg=PracticaVoiceTrack.readMetadata(saved.xml,p),layout=api.readLayout(saved.xml,PracticaVoiceTrack,PracticaArcade);
    const original=await PulsoImport.read(new File([score],'original.musicxml')),source=PracticaVoiceTrack.choices(original)[0].t.notes;
    p.arcadePrincipal=cfg;await adoptWrittenCompact(p,s);const full=arcadeChart(p),compact=PracticaArcade.compactChart(full);
    const version=await buildLinkedArcade(s,{title:'Test original',subtitle:'',composer:''});const child=arcadePlayable({arcadeVersion:version}),linked=PracticaArcade.compactChart(arcadeChart(child));
    const meta={title:child.title,subtitle:'',composer:'',instruments:null,order:null,arcadeCompact:child.arcadeCompact};const pack=await PracticaPortableBooks.packBatch([{meta,source:s,arcade:{meta,source:s}}]);const unpack=(await PracticaPortableBooks.unpackBatch(pack))[0];const restored=await buildLinkedArcade(unpack.arcade.source,unpack.arcade.meta);const portable=PracticaArcade.compactChart(arcadeChart(arcadePlayable({arcadeVersion:restored})));
    const sameSound=compact.notes.every((n,i)=>(n.soundingMidi??n.midi)===full.notes[i].midi);
    return {white:compact.register.whites,valid:PracticaArcade.validCompactMap(full,p.arcadeCompact),sameSound,manual:compact.manualCompact,shifted:compact.foldedCount,guide:full.notes.length,originalPreserved:PracticaVoiceTrack.choices(p)[0].t.notes.every((n,i)=>n.midi===source[i].midi&&n.beat===source[i].beat),identical:JSON.stringify(compact.notes.map(n=>n.midi))===JSON.stringify(linked.notes.map(n=>n.midi))&&linked.code===portable.code,layout:layout.rows.length,auto:!original.arcadeCompact};
  }''')
  assert result['white']==12 and result['valid'] and result['sameSound'] and result['manual'] and result['shifted']>0 and result['guide']==32 and result['originalPreserved'] and result['identical'] and result['layout']==32 and result['auto'],result
  assert not errors,errors;print(f'PASS {w}×{h}: compact overlay, preview/discard/apply, unchanged written pitch, saved exact map, linked+portable identical',flush=True);pg.close()
 b.close();server.shutdown()
