"""Real library → Reproductor, synthetic original exercise, playback queue evidence."""
from playwright.sync_api import sync_playwright
import sys
def fixture(title,pedal=False,marked=False):
 x=f'''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>{title}</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'''
 for i in range(2):
  x+=f'<measure number="{i+1}">'
  if i==0:
   x+='<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>120</per-minute></metronome></direction-type><sound tempo="120"/></direction>'
  if pedal:x+='<direction><direction-type><pedal type="start"/></direction-type><staff>1</staff></direction>'
  if marked:x+='<direction><direction-type><dynamics><p/></dynamics></direction-type><staff>1</staff></direction>'
  for step in ['C','D','E','F','G','E','D','C']:
   x+=f'<note><pitch><step>{step}</step><octave>5</octave></pitch><duration>2</duration><voice>1</voice><type>eighth</type><staff>1</staff></note>'
  x+='<backup><duration>16</duration></backup>'
  for step in (['E','G','B','G','E','G','C','G'] if i==0 else ['E','G','C','G','E','G','C','G']):
   x+=f'<note><pitch><step>{step}</step><octave>3</octave></pitch><duration>2</duration><voice>2</voice><type>eighth</type><staff>2</staff></note>'
  if pedal:x+='<direction><direction-type><pedal type="stop"/></direction-type><staff>2</staff></direction>'
  x+='</measure>'
 return x+'</part></score-partwise>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox'])
 for w,h in [(414,896),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=True,is_mobile=True)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA armonía');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#pianoSoundWelcomeKeep').click()
  def import_player(title,pedal=False,marked=False):
   pg.locator('#homePage [data-page="library"]').click()
   pg.locator('#files').set_input_files({'name':title+'.musicxml','mimeType':'application/xml','buffer':fixture(title,pedal,marked).encode()})
   pg.locator('#scoreMetadataDialog').wait_for(timeout=30000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=30000)
   pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(timeout=30000)
  import_player('QA armonia')
  pg.evaluate("""()=>{window.qaPlayback=[];const old=PulsoTimbres.play;PulsoTimbres.play=function(...args){if(args[4]==='guide')qaPlayback.push({midi:args[1],duration:args[3],event:args[6]});return old.apply(this,args)}}""")
  control=pg.locator('#playerExpressiveChoice')
  pg.locator('#playerOptions').click();assert control.is_checked() and control.is_enabled()
  pg.locator('#playerOptionsDone').click()
  def play():
   pg.evaluate('qaPlayback=[]');pg.locator('#playerPlay').click();pg.wait_for_function('qaPlayback.length>=32',timeout=15000)
   pg.wait_for_function("document.querySelector('#playerPlay').getAttribute('aria-label')==='Reproducir'",timeout=15000)
   return pg.evaluate('qaPlayback.slice(0,32)')
  # Isolate articulation and pedal. Shared rubato is tested independently.
  pg.evaluate('PracticaOutput.commit({rubatoAmount:0})')
  wet=play()
  pg.locator('#playerOptions').click();control.uncheck();pg.locator('#playerOptionsDone').click();dry=play()
  assert [x['midi'] for x in wet]==[x['midi'] for x in dry] and len(wet)==32,(wet,dry)
  for a,z in zip(wet,dry):
   assert abs(a['event']['on']-z['event']['on'])<1e-8
   assert a['event']['note']['duration']==z['event']['note']['duration']
   gap=a['event']['keyEnd']-z['event']['keyEnd']
   assert abs(gap)<1e-8 or (a['event'].get('motifBoundary') and abs(gap-.0025)<1e-8) or (a['event'].get('autoLegato') and abs(gap-.02)<1e-8),gap
   if a['midi']>=72: assert a['event']['end']>=z['event']['end']-1e-8
  assert any(a['midi']<60 and a['event']['end']>z['event']['end']+.1 for a,z in zip(wet,dry)),(wet,dry)
  assert all(a['event']['end']<=1.00001 for a in wet if a['midi']==59 and a['event']['on']<1),wet
  print(f'PASS {w}×{h}: Reproductor wet/dry exact 32 notes, attacks, written durations and legato; left-hand pedal and smooth joint treble; same-bass chord change, control opt-out',flush=True)
  pg.locator('#exitFocus').click();pg.locator('#homeBrand').click()
  import_player('QA pedal escrito',True,True)
  pg.locator('#playerOptions').click();assert control.is_enabled() and not control.is_checked()
  assert 'pedal original' in pg.locator('#playerExpressiveHint').inner_text()
  pg.locator('#playerOptionsDone').click()
  assert not errors,errors
  pg.close()
 b.close()
