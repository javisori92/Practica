"""Synthetic, lower-staff-first MusicXML: stable visual piano hand ordering across editor entries."""
import sys
from playwright.sync_api import sync_playwright
url,exe=sys.argv[1:3]
parts=[('B','Piano B',1,True),('F','Flauta',74,False),('A','Piano A',1,True),('V','Violín',41,False)]
head='<score-partwise version="4.0"><work><work-title>QA manos</work-title></work><part-list>'+''.join(f'<score-part id="{i}"><part-name>{name}</part-name><score-instrument id="{i}-I"><instrument-name>{name}</instrument-name></score-instrument><midi-instrument id="{i}-I"><midi-channel>{j}</midi-channel><midi-program>{p}</midi-program></midi-instrument></score-part>' for j,(i,name,p,_) in enumerate(parts,1))+'</part-list>'
attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>'
def note(step,oct,staff,voice):
 return f'<note><pitch><step>{step}</step><octave>{oct}</octave></pitch><duration>4</duration><voice>{voice}</voice><type>whole</type><staff>{staff}</staff></note>'
body=[]
for i,name,p,piano in parts:
 a=attrs+('<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' if piano else '<clef><sign>G</sign><line>2</line></clef>')+'</attributes>'
 # Deliberately write the left staff first. MIDI/voice identity is independent.
 notes=note('C',3,2,5)+'<backup><duration>4</duration></backup>'+note('G',4,1,1) if piano else note('D',5,1,1)
 body.append(f'<part id="{i}"><measure number="1">{a}{notes}</measure><measure number="2">{notes}</measure></part>')
xml=head+''.join(body)+'</score-partwise>'
expected_normal=['Piano B · D','Piano B · I','Flauta','Piano A · D','Piano A · I','Violín']
expected_arcade=['Melodía Arcade','Piano B · pentagrama 1','Piano B · pentagrama 2','Flauta','Piano A · pentagrama 1','Piano A · pentagrama 2','Violín']
expected_ids=['@arcade','["xml","B","1","1"]','["xml","B","2","5"]','["xml","F","1","1"]','["xml","A","1","1"]','["xml","A","2","5"]','["xml","V","1","1"]']
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(1366,768)]:
  pg=browser.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<600,service_workers='block');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('dialog',lambda d:d.accept());pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA visual');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  # New blank score through its real button: ordinary and four-hand formation.
  for formation,n in [('solo',2),('four',4)]:
   pg.locator('#scoreFilesOpen').click();pg.locator('#scoreFilesNew').click();pg.locator('#scoreFilesLayout').select_option(formation);pg.locator('#scoreFilesName').fill('QA manos nuevas');pg.get_by_role('button',name='Crear y editar').click();ed=pg.locator('.pse-piano-dialog[open]');ed.wait_for(timeout=20000)
   labels=ed.locator('.pse-track-pick').all_text_contents();assert len(labels)==n and all(('Derecha' in labels[i] or labels[i].endswith(' · D')) and ('Izquierda' in labels[i+1] or labels[i+1].endswith(' · I')) for i in range(0,n,2)),labels
   print('NEW',formation,labels,flush=True);pg.reload(wait_until='domcontentloaded')
  # Save real imported score and open normal editor; instruments maintain the explicit source part order.
  pg.locator('#homePage [data-page="library"]').click();pg.locator('#files').set_input_files({'name':'test.musicxml','mimeType':'application/xml','buffer':xml.encode()})
  pg.locator('.ensemble-source-dialog').wait_for(timeout=40000);pg.locator('.ensemble-source-dialog').get_by_role('button',name='Usar pista seleccionada').click();pg.locator('#scoreMetadataDialog').wait_for(timeout=40000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=40000);pg.locator('#scanEditSaved').wait_for();pg.locator('#scanEditSaved').click()
  dlg=pg.locator('.pse-piano-dialog[open]');dlg.wait_for();normal=dlg.locator('.pse-track-pick').all_text_contents();assert normal==expected_normal,normal;print('NORMAL',normal,flush=True)
  pg.reload(wait_until='domcontentloaded');pg.locator('#homeArcade').click();pg.locator('#pieces [data-piece],#libraryListRows [data-piece]').filter(has_text='QA manos').first.click();pg.locator('#arcadeDialog').wait_for();pg.locator('#arcadeLobbyOptions').evaluate('e=>e.open=true');pg.locator('#arcadeEditMelody').click();dlg=pg.locator('.as-dialog[open]');dlg.wait_for()
  labels=dlg.locator('.as-track-pick').evaluate_all('rows=>rows.map(r=>r.getAttribute("aria-label"))');ids=dlg.locator('.as-lane[data-row]').evaluate_all('rows=>rows.map(r=>r.dataset.row)');assert labels==expected_arcade and ids==expected_ids,(labels,ids)
  # The display change is only ordering: select the RH and copy its immutable source identity.
  dlg.get_by_role('button',name='Piano B · pentagrama 1',exact=True).click();note=dlg.locator('.as-note[data-source-voice="1"]').first;note.wait_for();assert note.get_attribute('data-source-track')==expected_ids[1]
  # Inspect the actual stored source; original written order and distinct piano staffs are unchanged.
  stored=pg.evaluate('''async()=>{const p=JSON.parse(PracticaCatalog.store.peek())[0],o=await PulsoEngrave.original(p.id),d=new DOMParser().parseFromString(new TextDecoder().decode(o.bytes),'application/xml');return {parts:[...d.querySelectorAll('part')].map(e=>e.id||e.getAttribute('id')),staffs:[...d.querySelectorAll('part[id="B"] measure:first-child note > staff')].map(e=>e.textContent),choices:PracticaVoiceTrack.choices(p).map(r=>r.id)}}''');assert stored['parts']==['B','F','A','V'] and stored['staffs']==['2','1'] and stored['choices'][0]==expected_ids[2],stored
  assert not errors,errors;print('PASS blank single/four hands, saved library and Arcade left-first multi-piano display; original IDs and written ordering',w,h,flush=True);pg.close()
 browser.close()
