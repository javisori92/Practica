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

 saved_xml=score
 for w,h,cap in [(390,844,12),(1024,768,18),(1180,820,21),(390,844,12)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(url);pg.set_default_timeout(7000)
  pg.evaluate("""async xml=>{window.saved=null;const p=await PulsoImport.read(new File([xml],'original.musicxml'));await openVoiceEditor(xml,{initialTitle:p.title,startCustom:true,initialTrackId:PracticaVoiceTrack.choices(p)[0].id,onSave:v=>window.saved=v});}""",saved_xml)
  dlg=pg.locator('.as-dialog');dlg.wait_for();assert str(cap)+' blancas' in dlg.locator('.as-compact-info').inner_text(),dlg.locator('.as-compact-info').inner_text()
  if cap!=12 or saved_xml==score:
   dlg.get_by_role('button',name='Proponer adaptación automática').click();dlg.get_by_role('button',name='Aplicar adaptación compacta').click()
  dlg.get_by_role('button',name='Guardar versión Arcade').click();pg.wait_for_function('saved!==null',timeout=5000)
  saved_xml=pg.evaluate('saved.xml')
  result=pg.evaluate("""async xml=>{const p=await PulsoImport.read(new File([xml],'final.musicxml')),s=await PulsoImport.notationSource(new File([xml],'final.musicxml')),api=PracticaArcadeSequencer;
    p.arcadePrincipal=PracticaVoiceTrack.readMetadata(xml,p); const layouts=api.readLayouts(xml,PracticaVoiceTrack,PracticaArcade);await adoptWrittenCompact(p,s);const full=arcadeChart(p),keys=Object.keys(layouts).map(Number);
    const all=keys.map(n=>{const c=PracticaArcade.compactChart(full,n),m=n===12?p.arcadeCompact:p.arcadeCompactMaps?.[n];return {n,whites:c?.register.whites,valid:PracticaArcade.validCompactMap(full,m,undefined,n),sound:c?.notes.every((x,i)=>(x.soundingMidi??x.midi)===full.notes[i].midi),pitches:c?.notes.map(x=>x.midi)}});
    const meta={title:p.title,subtitle:'',composer:'',instruments:null,order:null,...(p.arcadeCompact?{arcadeCompact:p.arcadeCompact}:{}),...(p.arcadeCompactMaps?{arcadeCompactMaps:p.arcadeCompactMaps}:{})};const pack=await PracticaPortableBooks.packBatch([{meta,source:s,arcade:{meta,source:s}}]);const back=(await PracticaPortableBooks.unpackBatch(pack))[0];const version=await buildLinkedArcade(back.arcade.source,back.arcade.meta);const linked=arcadeChart(arcadePlayable({arcadeVersion:version}));
    return {keys,all,identical:all.every(r=>JSON.stringify(PracticaArcade.compactChart(linked,r.n)?.notes.map(x=>x.midi))===JSON.stringify(r.pitches)),notes:full.notes.map(n=>n.midi)};}""",saved_xml)
  assert cap in result['keys'] and len(result['notes'])==32 and result['identical'],result
  assert all(r['n']==r['whites'] and r['valid'] and r['sound'] for r in result['all']),result
  assert not errors,errors;print(f'PASS {w}×{h}: capacity {cap}, preserved maps {result["keys"]}, written sound, export/import exact',flush=True);pg.close()
 assert result['keys']==[12,18,21],result
 b.close();server.shutdown()
