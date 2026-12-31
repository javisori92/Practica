"""Synthetic actual Partituras -> Práctica; no user music. Args URL Chromium executable."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,sys

def note(step,octave,staff):
 return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>1</duration><voice>{staff}</voice><type>quarter</type><staff>{staff}</staff></note>'
def fixture(mode):
 upper=mode=='upper'
 rh=[('G',4),('A',4),('B',4),('C',5)] if upper else [('E',3),('G',3),('C',4),('E',4)]
 lh=[('E',4),('C',4),('E',3),('C',3)] if mode=='both' else [('C',4),('E',4),('D',4),('C',4)] if upper else [('C',3),('D',3),('C',3),('D',3)]
 return '<score-partwise version="4.0"><work><work-title>QA claves '+mode+'</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'+''.join(note(*x,1) for x in rh)+'<backup><duration>4</duration></backup>'+''.join(note(*x,2) for x in lh)+'</measure></part></score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox','--mute-audio']);
 for w,h,mode in [(1440,900,'lower'),(1180,820,'lower'),(820,1180,'lower'),(390,844,'lower'),(1440,900,'upper'),(1180,820,'upper'),(1536,1152,'both')]:
  upper=mode=='upper'
  path=Path(tmp)/'crossing.musicxml';path.write_text(fixture(mode));pg=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300,service_workers='block');errors=[];pg.on('pageerror',lambda e: errors.append(str(e)));pg.set_default_timeout(12000)
  pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(path));pg.locator('#scoreMetadataDialog').wait_for(timeout=40000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=40000);pg.locator('#sheetPractice').click();pg.locator('#setupStart').wait_for();pg.locator('#viewOptions [data-view=staff]').click()
  pg.locator('#engravedImage svg').wait_for(timeout=45000)
  role='ambas';options=pg.locator('#track option').all_text_contents();pg.locator('#track').select_option(label=next(x for x in options if role in x.lower()))
  pg.locator('#setupStart').click();pg.locator('#scoreIntroStart').click(timeout=45000);pg.wait_for_function("document.body.classList.contains('live-session')")
  if not pg.locator('#pianoRangeOpen').is_visible():pg.locator('#studioMore').click()
  pg.locator('#pianoRangeOpen').click();pg.locator('#rangeKeyNames').check()
  if w>=550 and h>=550:
   pg.locator('#rangeKeyStaffWrap').wait_for(timeout=6000);pg.locator('#rangeKeyStaff').check()
  pg.locator('#pianoRangeDialog').evaluate('d=>d.close()');pg.wait_for_timeout(300)
  info=pg.evaluate('''()=>{const keys=[...document.querySelectorAll('#keyboard .white')],box=e=>{const r=e?.getBoundingClientRect();return r&&{left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};return {shown:document.querySelector('#keyboard').classList.contains('show-key-staff'),keys:keys.map(k=>({m:+k.dataset.midi,clefs:k.querySelector('.key-study-staff')?.dataset.clefs?.split('|')[0],staff:box(k.querySelector('.native-staff-lines')),treble:box(k.querySelector('[data-clef=treble] .native-staff-lines')),bass:box(k.querySelector('[data-clef=bass] .native-staff-lines')),ledgers:k.querySelectorAll('.native-ledger-lines path').length,oct:!!k.querySelector('.native-octave-mark'),name:box(k.querySelector('.key-name')),box:box(k)})),center:{n:document.querySelectorAll('#keyboard .key-center-label').length,text:document.querySelector('#keyboard .key-center-label')?.textContent,box:box(document.querySelector('#keyboard .key-center-label')),title:document.querySelector('#keyboard .white[data-midi="60"]')?.getAttribute('aria-label')}}}''')
  keys={d['m']:d for d in info['keys']};c=info['center'];assert c['n']==1 and c['text']=='Centro' and 'central' in c['title'] and c['box']['height']>0,c
  assert c['box']['bottom']<=keys[60]['box']['bottom'] and c['box']['top']>=keys[60]['name']['bottom']-.8,(c,keys[60]);
  assert all(k['box']['height']>0 for k in keys.values());
  if info['shown']:
   expected=[52,53,55,57,59,60,62,64] if mode=='both' else [60,62,64] if upper else [52,53,55,57,59,60];clef='treble,bass' if mode=='both' else 'bass' if upper else 'treble';assert all(keys[m]['clefs']==clef for m in expected),{m:keys[m]['clefs'] for m in expected};
   assert keys[64 if upper else 52]['ledgers']==(2 if upper else 3) and not keys[64 if upper else 52]['oct'];
   staffY=[k['staff']['top'] for k in keys.values()];nameY=[k['name']['top'] for k in keys.values()]
   if mode=='both':
    for row in ['treble','bass']:
     ys=[k[row]['top'] for k in keys.values() if k[row]];assert max(ys)-min(ys)<1,(row,ys,w,h)
   else:assert max(staffY)-min(staffY)<1,(staffY,w,h)
   assert max(nameY)-min(nameY)<1,(nameY,w,h)
  else:assert w<550 or h<550,info
  if not pg.locator('#pianoRangeOpen').is_visible():pg.locator('#studioMore').click()
  pg.locator('#pianoRangeOpen').click();pg.locator('#rangeKeyNames').uncheck()
  pg.locator('#pianoRangeDialog').evaluate('d=>d.close()');pg.wait_for_timeout(150)
  without=pg.evaluate('''()=>{const c=document.querySelector('#keyboard .key-center-label'),b=c.getBoundingClientRect(),key=c.parentElement.getBoundingClientRect();return {text:c.textContent,visible:b.width>0&&b.height>0,inside:b.top>=key.top&&b.bottom<=key.bottom,names:document.querySelector('#keyboard').classList.contains('show-key-names')}}''');assert without=={'text':'Centro','visible':True,'inside':True,'names':False},without
  assert not errors,errors;print('PASS',w,h,mode,'staff',info['shown'],'center',c['box'],'names on/off',flush=True);pg.close()
 browser.close()
