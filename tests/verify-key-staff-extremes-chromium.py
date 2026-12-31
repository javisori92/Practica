"""Synthetic actual Library -> Practice, used vs unused extreme mini-staves. Args URL Chromium."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,sys

def note(step,octave,staff):
 return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>1</duration><voice>{staff}</voice><type>quarter</type><staff>{staff}</staff></note>'
def quarter_rest(staff):return f'<note><rest/><duration>1</duration><voice>{staff}</voice><type>quarter</type><staff>{staff}</staff></note>'
def whole_rest(staff):return f'<note><rest/><duration>4</duration><voice>{staff}</voice><type>whole</type><staff>{staff}</staff></note>'
def fixture(mode):
 treble=[('C',8),('G',7),('E',7),('C',7)] if mode=='high' else [('E',3),('G',3),('C',4),('E',4)] if mode=='cross' else []
 bass=[('A',0),('C',1),('E',1),('G',1)] if mode=='low' else [('C',3),('E',4),('D',4),('C',4)] if mode=='cross' else []
 tr=''.join(note(*x,1) for x in treble) if treble else whole_rest(1)
 bs=''.join(note(*x,2) for x in bass) if bass else whole_rest(2)
 if mode=='dynamic':
  tr=(note('G',3,1)+quarter_rest(1))*2;bs=(quarter_rest(2)+note('A',3,2))*2
 return '<score-partwise version="4.0"><work><work-title>QA registro '+mode+'</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'+tr+'<backup><duration>4</duration></backup>'+bs+'</measure></part></score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox','--mute-audio']);
 for w,h,mode in [(1440,900,'low'),(1180,820,'low'),(820,1180,'low'),(1440,900,'high'),(1180,820,'high'),(820,1180,'high'),(1536,1152,'cross'),(1440,900,'dynamic')]:
  path=Path(tmp)/'extreme.musicxml';path.write_text(fixture(mode));pg=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300,service_workers='block');errors=[];pg.on('pageerror',lambda e: errors.append(str(e)));pg.set_default_timeout(12000)
  pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(path));pg.locator('#scoreMetadataDialog').wait_for(timeout=40000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=40000);pg.locator('#sheetPractice').click();pg.locator('#setupStart').wait_for();pg.locator('#viewOptions [data-view=staff]').click()
  pg.locator('#engravedImage svg').wait_for(timeout=45000)
  role='izquierda' if mode=='low' else 'derecha' if mode=='high' else 'ambas';options=pg.locator('#track option').all_text_contents();preferred=next((x for x in options if role in x.lower()),None)
  if preferred and pg.locator('#track').is_visible():pg.locator('#track').select_option(label=preferred)
  if mode=='dynamic' and pg.locator('[data-pract-mode=notes]').is_visible():pg.locator('[data-pract-mode=notes]').click()
  pg.locator('#setupStart').click();pg.locator('#scoreIntroStart').click(timeout=45000);pg.wait_for_function("document.body.classList.contains('live-session')")
  if not pg.locator('#pianoRangeOpen').is_visible():pg.locator('#studioMore').click()
  pg.locator('#pianoRangeOpen').click();pg.locator('#rangeKeyNames').check();pg.locator('#rangeKeyStaffWrap').wait_for(timeout=6000);pg.locator('#rangeKeyStaff').check()
  pg.locator('#pianoRangeDialog').evaluate('d=>d.close()');pg.wait_for_timeout(200)
  info=pg.evaluate('''()=>{const keys=[...document.querySelectorAll('#keyboard .white')],box=e=>{const r=e?.getBoundingClientRect();return r&&{left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};return {shown:document.querySelector('#keyboard').classList.contains('show-key-staff'),keys:keys.map(k=>({m:+k.dataset.midi,used:!k.classList.contains('unused-register'),box:box(k),name:box(k.querySelector('.key-name')),oct:!!k.querySelector('.native-octave-mark'),rows:[...k.querySelectorAll('svg[data-clef]')].map(s=>({c:s.dataset.clef,staff:box(s.querySelector('.native-staff-lines')),frame:box(s),note:box(s.querySelector('.native-key-note')),ledgers:s.querySelectorAll('.native-ledger-lines path').length,notesY:+s.querySelector('.native-key-note').getAttribute('transform').match(/translate\\([^ ]+ (-?[\\d.]+)/)[1],oct:s.querySelector('.native-octave-mark')?.textContent||'',expected:PracticaKeyStaff.describe(+k.dataset.midi,[s.dataset.clef],!k.classList.contains('unused-register'))[0]}))})),center:{n:document.querySelectorAll('#keyboard .key-center-label').length,text:document.querySelector('#keyboard .key-center-label')?.textContent,box:box(document.querySelector('#keyboard .key-center-label'))}}}''')
  assert info['shown'],(w,h,mode,info)
  keys={d['m']:d for d in info['keys']};actual=[k for k in keys.values() if k['used']];assert actual
  expected_m=21 if mode=='low' else 108 if mode=='high' else 55 if mode=='dynamic' else 52
  assert keys[expected_m]['used'] and not keys[expected_m]['oct'],keys[expected_m]
  if mode=='low':assert keys[21]['rows'][0]['c']=='bass' and keys[21]['rows'][0]['ledgers']==6,keys[21]
  elif mode=='high': assert keys[108]['rows'][0]['c']=='treble' and keys[108]['rows'][0]['ledgers']==9,keys[108]
  elif mode=='cross':assert keys[52]['rows'][0]['c']=='treble' and keys[52]['rows'][0]['ledgers']==3,keys[52]
  else:assert keys[55]['rows'][0]['c']=='treble' and keys[55]['rows'][0]['ledgers']==2,keys[55]
  assert all(not k['oct'] for k in actual),actual
  if mode in ['low','high']:assert any(k['oct'] for k in keys.values() if not k['used']),keys
  for k in keys.values():
   assert k['rows'],k
   for row in k['rows']:
    assert row['ledgers']==len(row['expected']['ledger']) and abs(row['notesY']-(4-row['expected']['position']*.5))<1e-8
    assert row['note']['top']>=row['frame']['top']-.5 and row['note']['bottom']<=row['frame']['bottom']+.5,row
    assert row['note']['top']>=k['box']['top'] and row['note']['bottom']<=k['box']['bottom'],(k,row)
  nameY=[k['name']['top'] for k in keys.values()];assert max(nameY)-min(nameY)<1,(nameY,w,h)
  for clef in ['bass','treble']:
   ys=[r['staff']['top'] for k in keys.values() for r in k['rows'] if r['c']==clef];assert not ys or max(ys)-min(ys)<1,(clef,ys,w,h)
  if 60 in keys:assert info['center']['n']==1 and info['center']['text']=='Centro' and info['center']['box']['bottom']<=keys[60]['box']['bottom']
  if mode=='dynamic':
   def assert_range(clef,pitches):
    for m in pitches:
     pg.wait_for_function("([m,c])=>document.querySelector('#keyboard .white[data-midi=\"'+m+'\"] svg[data-clef]')?.dataset.clef===c",arg=[m,clef],timeout=3000)
   def hit(m):
    b=pg.locator(f'#keyboard .white[data-midi="{m}"]').bounding_box();pg.mouse.move(b['x']+b['width']/2,b['y']+b['height']*.85);pg.mouse.down();pg.wait_for_timeout(80);pg.mouse.up();pg.wait_for_timeout(160)
   assert_range('treble',[55,57,59,60]);hit(55);assert_range('bass',[55,57,59]);hit(57);assert_range('treble',[55,57,59,60]);hit(55);assert_range('bass',[55,57,59]);print('PASS G treble -> A bass -> G treble -> A bass, all intermediate guide keys changed',flush=True)
  assert not errors,errors;print('PASS',w,h,mode,'used',len(actual),'compact unused',sum(k['oct'] for k in keys.values() if not k['used']),'ledger',keys[expected_m]['rows'][0]['ledgers'],flush=True);pg.close()
 browser.close()
