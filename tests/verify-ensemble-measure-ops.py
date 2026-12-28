"""The regular instrument workspace can edit synchronized complete measures."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]
js='\n'.join((base/'dist'/name).read_text() for name in ['piano-score-editor.js','voice-track.js','editor-workspace.js'])
css='\n'.join((base/'dist'/name).read_text() for name in ['score-editor.css','editor-workspace.css'])
def note(step,octave,duration=4):
    return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>{duration}</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'
def part(id,lines,octave):
    out=f'<part id="{id}">'
    for i,line in enumerate(lines):
        at='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' if i==0 else ''
        out+=f'<measure number="{i+1}">'+at+''.join(note(n,octave) for n in line)+'</measure>'
    return out+'</part>'
xml='<score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Flauta</part-name></score-part><score-part id="P2"><part-name>Clarinete</part-name></score-part><score-part id="P3"><part-name>Oboe</part-name></score-part></part-list>'+part('P1',['ABCD','EFGA','GABC','DFCA'],4)+part('P2',['DCBA','CDEF','GAAC','EECC'],4)+part('P3',['CDEF','FEAB','ACAB','EFDE'],4)+'</score-partwise>'
stub='''
window.PulsoImport={read:async f=>{
 const x=await f.text(),w=PracticaEditorWorkspace,parts=w.partsOf(x),models=parts.map(r=>PulsoPianoEditor.parse(w.project(x,r.id),{mono:true}));
 const timeline=PulsoPianoEditor.makeTimeline(models[0]);
 return {title:'Test original',bpm:96,tracks:models.map((m,i)=>({xmlPart:parts[i].id,notes:PulsoPianoEditor.makeTimeline(m).measures.flatMap(({m,start})=>m.notes.filter(n=>!n.rest).map(n=>({midi:n.midi,beat:start+n.at/m.div,duration:n.duration/m.div})))})),notation:{measureStarts:timeline.measures.map(v=>v.start),end:timeline.total}};
}};window.saved=null;
'''
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'\n'+stub+'</script>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page();p.set_content(html)
 reports=p.evaluate('''xml=>{
 const w=PracticaEditorWorkspace,api=PulsoPianoEditor,ids=['P1','P2','P3'],notes=(x,id,i)=>api.parse(w.project(x,id),{mono:true}).measure(i).notes.filter(n=>!n.rest).map(n=>[n.midi,n.at,n.duration]),eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);const check=(c,msg)=>{if(!c)throw Error(msg)};
 const clip=w.copyEnsembleMeasures(xml,1,2,['P1','P3']);
 const r=w.editEnsembleMeasures(xml,{kind:'replace',start:0,clipboard:clip});
 check(eq(notes(r,'P1',0),notes(xml,'P1',1))&&eq(notes(r,'P3',1),notes(xml,'P3',2))&&eq(notes(r,'P2',0),notes(xml,'P2',0)), 'partial multiple track replace');
 const i=w.editEnsembleMeasures(xml,{kind:'insert',start:1,clipboard:clip});
 check(w.partsOf(i).every(p=>p.count===6),'insert count');check(eq(notes(i,'P1',1),notes(xml,'P1',1))&&notes(i,'P2',1).length===0&&notes(i,'P2',2).length===0&&eq(notes(i,'P2',3),notes(xml,'P2',1)),'insert shifts all tracks');
 const d=w.editEnsembleMeasures(i,{kind:'delete',start:1,end:2,ids});
 check(ids.every(id=>[0,1,2,3].every(j=>eq(notes(d,id,j),notes(xml,id,j)))),'global delete roundtrip');
 const c=w.editEnsembleMeasures(xml,{kind:'delete',start:0,end:1,ids:['P2','P3']});
 check(w.partsOf(c).every(p=>p.count===4)&&!notes(c,'P2',0).length&&!notes(c,'P3',1).length&&eq(notes(c,'P1',0),notes(xml,'P1',0)),'partial delete keeps global timeline');
 return 'PASS ensemble music/timing exact, selective replace and clear, global insert and deletion';
 }''',xml);print(reports,flush=True);p.close()
 for w,h in [(390,844),(820,1180),(1180,820),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300);p.set_content(html)
  p.evaluate('(xml)=>PracticaEditorWorkspace.open({xml,onSave:async x=>{window.saved=x.xml}})',xml)
  def dialog():
   
   if p.locator('.pse-track-measures').get_attribute('aria-pressed')!='true':p.locator('.pse-track-measures').click()
   p.locator('.pse-roll-advanced').evaluate('e=>e.open=true');p.get_by_role('button',name='Copiar, pegar y eliminar compases',exact=True).click()
   return p.get_by_role('dialog',name='Editar compases de varias pistas')
  d=dialog();d.wait_for()
  d.get_by_label('Desde',exact=True).select_option('1');d.get_by_label('Hasta',exact=True).select_option('2');d.get_by_role('checkbox',name='Clarinete').uncheck()
  d.get_by_role('button',name='Copiar',exact=True).click()
  d.get_by_label('Pegar desde').select_option('1')
  d.get_by_role('button',name='Pegar e insertar').click();d.wait_for(state='detached')
  p.wait_for_function("document.querySelectorAll('.pse-track-measure').length===6")
  p.get_by_role('button',name='Deshacer',exact=True).click()
  p.wait_for_function("document.querySelectorAll('.pse-track-measure').length===4")
  d=dialog();d.get_by_label('Desde',exact=True).select_option('0');d.get_by_label('Hasta',exact=True).select_option('2')
  d.get_by_role('button',name='Repetir',exact=True).click();d.wait_for(state='detached')
  p.wait_for_function("document.querySelectorAll('.pse-track-measure').length===7")
  p.get_by_role('button',name='Deshacer',exact=True).click()
  p.wait_for_function("document.querySelectorAll('.pse-track-measure').length===4")
  d=dialog();assert 'Flauta, Oboe' in d.locator('.pse-measure-copied').inner_text()
  d.get_by_label('Pegar desde').select_option('0');d.get_by_role('button',name='Pegar y reemplazar').click();d.wait_for(state='detached')
  p.get_by_role('button',name='Guardar copia').click()
  assert p.evaluate("PracticaEditorWorkspace.partsOf(window.saved).every(p=>p.count===4)")
  print('PASS ensemble workspace UI, multi-track selection, insert/undo/replace/save',w,h,flush=True);p.close()
 b.close()
