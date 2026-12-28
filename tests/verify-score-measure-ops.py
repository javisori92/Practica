"""Synthetic original MusicXML: structural measure editing and editor entrypoint."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]
js=(base/'dist/piano-score-editor.js').read_text()
css=(base/'dist/score-editor.css').read_text()
def note(step,octave,duration,staff,voice,chord=False):
    return '<note>'+('<chord/>' if chord else '')+f'<pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>{duration}</duration><voice>{voice}</voice><type>quarter</type><staff>{staff}</staff></note>'
def measure(number,beats,right,left,attrs='',tempo=None):
    return f'<measure number="{number}">'+attrs+('' if tempo is None else f'<direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>{tempo}</per-minute></metronome></direction-type><sound tempo="{tempo}"/></direction>')+''.join(note(n,4,4,1,1) for n in right)+f'<backup><duration>{beats*4}</duration></backup>'+''.join(note(n,3,4,2,2) for n in left)+'</measure>'
a='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
change='<attributes><time><beats>3</beats><beat-type>4</beat-type></time></attributes>'
back='<attributes><time><beats>4</beats><beat-type>4</beat-type></time></attributes>'
xml='<score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">'+measure(1,4,'CDEF','GAAB',a,96)+measure(2,4,'GABC','FEDC')+measure(3,3,'EFD','CDE',change,120)+measure(4,3,'BCG','GCA')+measure(5,4,'ABCD','DEFG',back)+'</part></score-partwise>'
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'</script>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page()
 p.set_content(html)
 report=p.evaluate('''xml=>{
 const api=PulsoPianoEditor,s=api.parse(xml), snap=(m,st)=>m.notes.filter(n=>!n.rest&&n.staff===st).map(n=>[n.midi,n.at/m.div,n.duration/m.div]),sig=(s)=>s.measures.map(m=>[m.numer,m.denom,m.tempo,snap(m,1),snap(m,2)]),eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);const orig=sig(s);
 const check=(c,msg)=>{if(!c)throw Error(msg)};
 const all=api.copyMeasureRange(s,0,1,'all'),right=api.copyMeasureRange(s,1,1,'right');
 const r=api.editMeasureRange(s,{kind:'replace',start:0,clipboard:right});
 check(eq(snap(r.measure(0),1),snap(s.measure(1),1)),'right replacement');check(eq(snap(r.measure(0),2),snap(s.measure(0),2)),'left unaffected');check(eq(sig(s),orig),'original untouched');
 const ins=api.editMeasureRange(s,{kind:'insert',start:3,clipboard:all});
 check(ins.measures.length===7&&ins.measure(3).numer===4&&ins.measure(4).numer===4&&ins.measure(5).numer===3,'mixed metric insert');
 check(eq(snap(ins.measure(3),1),snap(s.measure(0),1))&&eq(snap(ins.measure(4),2),snap(s.measure(1),2))&&eq(snap(ins.measure(5),1),snap(s.measure(3),1)),'all staff shifted');
 check(ins.measure(5).tempo===s.measure(3).tempo,'tempo after insert');check(ins.measures.every((m,i)=>m.number===String(i+1)),'renumber');
 const back=api.editMeasureRange(ins,{kind:'delete',start:3,end:4,scope:'all'});
 check(eq(sig(back),orig),'roundtrip remove');
 const del=api.editMeasureRange(s,{kind:'delete',start:2,end:2,scope:'all'});
 check(del.measures.length===4&&eq(snap(del.measure(2),1),snap(s.measure(3),1))&&del.measure(2).numer===3&&del.measure(2).tempo===120,'deleted tempo/meter context retained');
 const clear=api.editMeasureRange(s,{kind:'delete',start:1,end:3,scope:'left'});
 check(clear.measures.length===5&&clear.measure(1).notes.every(n=>n.staff===1)&&eq(snap(clear.measure(3),1),snap(s.measure(3),1)),'partial clear');
 const one=api.editMeasureRange(s,{kind:'insert',start:1,clipboard:right});
 check(one.measure(1).notes.every(n=>n.staff===1)&&eq(snap(one.measure(2),2),snap(s.measure(1),2)),'partial insert shifts both');
 const no=fn=>{let caught=false;try{fn()}catch{caught=true}return caught};
 check(no(()=>api.editMeasureRange(s,{kind:'replace',start:2,clipboard:right})),'different meter refused');
 check(no(()=>api.editMeasureRange(s,{kind:'insert',start:2,clipboard:all,commonMeterTempo:true})),'projection structural insert refused');
 const linked=api.parse(xml);const el=(m,j,tag,type)=>{const n=linked.measure(m).notes[j].node,x=n.ownerDocument.createElement(tag);x.setAttribute('type',type);n.append(x)};
 el(0,3,'tie','start');el(1,0,'tie','stop');
 // Match pitches at linked endpoints, preserving the original fixture elsewhere.
 linked.measure(1).notes[0].node.querySelector('step').textContent=linked.measure(0).notes[3].node.querySelector('step').textContent;
 const validated=api.parse(api.serialize(linked));
 check(no(()=>api.copyMeasureRange(validated,0,0,'all')),'partial linked range refused');
 const linkedClip=api.copyMeasureRange(validated,0,1,'all');
 const linkedInsert=api.editMeasureRange(validated,{kind:'insert',start:2,clipboard:linkedClip});
 check(linkedInsert.measure(2).node.querySelector('tie[type=start]')&&linkedInsert.measure(3).node.querySelector('tie[type=stop]'),'complete link preserved');
 check(no(()=>api.editMeasureRange(validated,{kind:'insert',start:1,clipboard:linkedClip})),'insertion inside link refused');
 const projection=api.editMeasureRange(s,{kind:'delete',start:1,end:1,scope:'all',commonMeterTempo:true});
 check(projection.measures.length===5&&projection.measure(1).notes.length===0,'projection clear not delete');
 return 'PASS exact per-staff replacement, mixed meter insertion, delete and context restoration, projection safety';
 }''',xml)
 print(report,flush=True)
 p.close()
 for w,h in [(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300)
  p.set_content(html)
  p.evaluate('(xml)=>{window.saved=null;PulsoPianoEditor.open({xml,onSave:async x=>{window.saved=x.xml}})}',xml)
  def dialog():
   p.locator('.pse-roll-advanced > summary').click()
   p.get_by_role('button',name='Copiar, pegar y eliminar compases').click()
   return p.get_by_role('dialog',name='Editar compases completos')
  d=dialog();d.wait_for()
  d.get_by_label('Desde',exact=True).select_option('1');d.get_by_label('Hasta',exact=True).select_option('1');d.get_by_label('Pistas',exact=True).select_option('right')
  d.get_by_role('button',name='Copiar',exact=True).click()
  d.get_by_label('Pegar desde').select_option('2')
  d.get_by_role('button',name='Pegar y reemplazar').click()
  d.locator('.pse-message.pse-error').wait_for()
  assert 'misma duración' in d.locator('.pse-message').inner_text()
  d.get_by_label('Pegar desde').select_option('0')
  d.get_by_role('button',name='Pegar y reemplazar').click();d.wait_for(state='detached')
  p.get_by_role('button',name='Deshacer',exact=True).first.click()
  d=dialog();assert 'mano derecha' in d.locator('.pse-measure-copied').inner_text()
  d.get_by_label('Pegar desde').select_option('2')
  d.get_by_role('button',name='Pegar e insertar').click();d.wait_for(state='detached')
  assert p.locator('.pse-piano-grid').get_attribute('data-total-measures')=='6'
  p.get_by_role('button',name='Deshacer',exact=True).first.click()
  assert p.locator('.pse-piano-grid').get_attribute('data-total-measures')=='5'
  d=dialog();d.get_by_label('Desde',exact=True).select_option('0');d.get_by_label('Hasta',exact=True).select_option('2')
  d.get_by_role('button',name='Repetir',exact=True).click();d.wait_for(state='detached')
  assert p.locator('.pse-piano-grid').get_attribute('data-total-measures')=='8'
  p.get_by_role('button',name='Deshacer',exact=True).first.click()
  d=dialog();assert 'mano derecha' in d.locator('.pse-measure-copied').inner_text();d.get_by_label('Desde',exact=True).select_option('1');d.get_by_label('Hasta',exact=True).select_option('2')
  d.get_by_role('button',name='Eliminar compases',exact=True).click();d.locator('.pse-measure-decision').get_by_role('button',name='Cancelar',exact=True).click();assert d.is_visible()
  d.get_by_role('button',name='Eliminar compases',exact=True).click();d.locator('.pse-measure-decision').get_by_role('button',name='Eliminar compases',exact=True).click();d.wait_for(state='detached')
  assert p.locator('.pse-piano-grid').get_attribute('data-total-measures')=='3'
  p.get_by_role('button',name='Deshacer',exact=True).first.click()
  assert p.locator('.pse-piano-grid').get_attribute('data-total-measures')=='5'
  p.get_by_role('button',name='Guardar copia').click()
  saved=p.evaluate('PulsoPianoEditor.parse(window.saved).measures.map(m=>[m.numer,m.notes.length])')
  assert saved==[[4,8],[4,8],[3,6],[3,6],[4,8]],saved
  print('PASS editor UI, validation, persistent clipboard, replace/insert/delete, undo and save',w,h,flush=True)
  p.close()
 b.close()
