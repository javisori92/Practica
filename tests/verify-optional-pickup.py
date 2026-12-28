"""New drafts only: optional full-width pickup; global exact final MusicXML timing."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]/'dist'
if not (base/'voice-track.js').exists(): base=Path(__file__).resolve().parents[1]/'rebased'/'dist'
js='\n'.join((base/f).read_text() for f in ('voice-track.js','score-files.js','piano-score-editor.js','editor-workspace.js'))
css='\n'.join((base/f).read_text() for f in ('score-editor.css','editor-workspace.css'))
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'</script>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page();p.set_content(html)
 vals=p.evaluate("""()=>{
 const F=PracticaScoreFiles,E=PulsoPianoEditor,W=PracticaEditorWorkspace;
 const shape=x=>E.parse(x).measures.map(m=>({n:m.number,partial:m.partial,len:m.total/m.div,tempo:m.tempo,notes:m.notes.filter(n=>!n.rest).map(n=>({pitch:n.midi,at:n.at/m.div,len:n.duration/m.div,staff:n.staff,voice:n.voice}))}));
 const write=(xml,measure,note,mono=false)=>{const s=E.parse(xml,{mono}),m=s.measures[measure];E.addNote(m,{...note,onset:note.onset*m.div,duration:note.duration*m.div});return E.serialize(s)};
 const draft=F.blankPiano({measures:2,pickup:true,bpm:96,key:'2:major'}),normal=F.blankPiano({measures:2});
 if(F.hasOptionalPickup(normal)||F.finalizePickup(normal)!==normal)throw Error('Imported/non-draft changed');
 const bar1=write(draft,1,{midi:60,staff:1,voice:'1',onset:0,duration:1});
 const emptyResult=F.finalizePickup(bar1);
 let pick=write(draft,0,{midi:67,staff:1,voice:'1',onset:3,duration:1});
 pick=write(pick,0,{midi:52,staff:2,voice:'2',onset:2.5,duration:.5});
 pick=write(pick,1,{midi:64,staff:1,voice:'1',onset:0,duration:1});
 const occupied=F.finalizePickup(pick);
 const ensemble=W.addTrack(pick,'clarinet').xml;
 const second=W.project(ensemble,'P2'),other=write(second,0,{midi:62,staff:1,voice:'1',onset:2,duration:1},true),combined=W.merge(ensemble,'P2',other);
 const out=F.finalizePickup(combined),parts=W.partsOf(out),ensembleShapes=parts.map(row=>({name:row.name,shape:W.partMeter(W.project(out,row.id))}));
 const full=F.finalizePickup(write(draft,0,{midi:60,staff:1,voice:'1',onset:0,duration:4}));
 const early=F.finalizePickup(write(draft,0,{midi:60,staff:1,voice:'1',onset:0,duration:1}));
 const initial=shape(draft),expected=shape(emptyResult),partial=shape(occupied);
 const emptyPlayback=E.draftPlayback(E.parse(bar1)),earlyDraft=write(bar1,0,{midi:60,staff:1,voice:'1',onset:0,duration:1}),earlyPlayback=E.draftPlayback(E.parse(earlyDraft));
 if(emptyPlayback.startBeat!==4||Math.abs(emptyPlayback.secAt(4))>.00001||Math.abs(earlyPlayback.secAt(4)-earlyPlayback.secAt(1))>.00001||Math.abs(earlyPlayback.beatAt(earlyPlayback.secAt(4))-4)>.00001)throw Error('Playback did not skip unused pickup time');
 return {initial,expected,partial,ensembleShapes,full:shape(full),early:shape(early),marker:F.hasOptionalPickup(out),ensembleNotes:E.parse(W.project(out,'P2'),{mono:true}).measures[0].notes.filter(n=>!n.rest).map(n=>({at:n.at/E.parse(W.project(out,'P2'),{mono:true}).measures[0].div,midi:n.midi})),keys:E.parse(emptyResult).measures[0].fifths};
 }""")
 assert [x['n'] for x in vals['initial']]==['0','1','2'],vals
 assert [x['n'] for x in vals['expected']]==['1','2'] and vals['expected'][0]['tempo']==96 and vals['keys']==2,vals
 assert vals['partial'][0]['partial'] and vals['partial'][0]['len']==1.5,vals
 assert sorted((n['pitch'],n['at'],n['len']) for n in vals['partial'][0]['notes'])==[(52,0,.5),(67,.5,1)],vals
 assert all(s['shape'][0]==['0','4/4',True,2] for s in vals['ensembleShapes']),vals
 assert vals['ensembleNotes']==[{'at':0,'midi':62}],vals
 assert [m['n'] for m in vals['full']]==['1','2','3'] and not vals['full'][0]['partial'],vals
 assert vals['early'][0]['len']==1 and vals['early'][0]['partial'] and not vals['marker'],vals
 print('PASS blank/occupied, both hands, aligned ensemble, full and early notes, meter/key/tempo retained',flush=True)
 p.close()
 for w,h in [(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html)
  p.evaluate("""()=>{window.saved=null;const xml=PracticaScoreFiles.blankPiano({measures:2,pickup:true});PulsoPianoEditor.open({xml,onSave:async(x)=>window.saved=x.xml});}""")
  g=p.locator('.pse-piano-grid');g.wait_for();assert g.locator('[data-optional-pickup]').count()==1
  assert g.locator('[data-total-measures]').count()==0 # total lives on grid itself
  assert g.get_attribute('data-total-measures')=='3'
  # The first column is a full 4/4 bar, but only the two actual numbered bars persist.
  r=g.locator('[data-optional-pickup]').get_attribute('width')
  x=g.locator('[data-measure-line="1"]').get_attribute('x1');assert abs(float(r)-float(x))<.001
  p.locator('.pse-piano-dialog .pse-header .pse-primary').click();p.wait_for_function('saved!==null')
  result=p.evaluate("""()=>PulsoPianoEditor.parse(saved).measures.map(m=>m.number)""")
  assert result==['1','2'] and not errors,(w,h,result,errors)
  print('PASS editor optional column',w,h,flush=True);p.close()
 b.close()
