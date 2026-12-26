"""Synthetic imports, legacy auto migration, manual metadata and Arcade filters."""
import json, os, sys
from playwright.sync_api import sync_playwright
base=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8778/index.html'
def xml(title,step,duration,kind):
 return f'''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>{title}</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>{step}</step><octave>4</octave></pitch><duration>{duration}</duration><type>{kind}</type></note></measure></part></score-partwise>'''
def p(id,d,level):
 return {'id':id,'title':id,'subtitle':'Fixture','composer':'QA','author':'Partitura importada','diff':level,'difficultyRuleVersion':2,'bpm':120,'meter':[4,4],'tracks':[{'name':'Melodía','notes':[{'midi':60,'beat':0,'duration':d}]}],'warnings':[]}
legacy=[p('legacyEasy',1,'Intermedio'),p('legacyMedium',.25,'Fácil')]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ['PRACTICA_CHROMIUM_PATH'],args=['--no-sandbox']) if os.environ.get('PRACTICA_CHROMIUM_PATH') else pw.webkit.launch(**({'executable_path':os.environ['PRACTICA_WEBKIT_PATH']} if os.environ.get('PRACTICA_WEBKIT_PATH') else {}))
 pg=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True);pg.set_default_timeout(20000)
 errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
 seed=json.dumps(legacy)
 pg.add_init_script(f"""if(!sessionStorage.getItem('seedDifficulty')){{sessionStorage.setItem('seedDifficulty','yes');localStorage.setItem('pulso.v1.pieces',{json.dumps(seed)});localStorage.setItem('unrelated-app','keep');}}""")
 pg.goto(base,wait_until='domcontentloaded')
 migrated=pg.evaluate("JSON.parse(localStorage.getItem('pulso.v1.pieces'))")
 assert [x['difficultyRuleVersion'] for x in migrated]==[3,3]
 assert [x['diff'] for x in migrated]==pg.evaluate("JSON.parse(localStorage.getItem('pulso.v1.pieces')).map(x=>PracticaDifficulty.classify(x))")
 for old,new in zip(legacy,migrated):
  assert {k:v for k,v in old.items() if k not in ('diff','difficultyRuleVersion')}=={k:v for k,v in new.items() if k not in ('diff','difficultyRuleVersion')}
 assert pg.evaluate("localStorage.getItem('unrelated-app')")=='keep'
 pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano')
 with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
 pg.locator('#homePage [data-page=library]').click()
 pg.locator('#files').set_input_files({'name':'SyntheticSingle.musicxml','mimeType':'application/xml','buffer':xml('SyntheticSingle','D',4,'quarter').encode()})
 pg.locator('#scoreMetadataDifficulty').select_option('Experta');pg.locator('#scoreMetadataSave').click()
 pg.wait_for_function("JSON.parse(localStorage.getItem('pulso.v1.pieces')).some(x=>x.title==='SyntheticSingle')")
 single=pg.evaluate("JSON.parse(localStorage.getItem('pulso.v1.pieces')).find(x=>x.title==='SyntheticSingle')")
 assert single['difficultyRuleVersion']==3 and single['diff']=='Experta' and single['difficultyOverride']=='Experta',single
 # import dialog may open native preview automatically
 if pg.locator('#sheetViewer').is_visible():pg.locator('#sheetViewer').evaluate('d=>d.close()')
 pg.locator('#pieces [data-piece="'+single['id']+'"]').click();pg.locator('#sheetEditMenu').click();pg.locator('#sheetEditMetadata').click()
 pg.locator('#scoreMetadataDifficulty').select_option('auto');pg.locator('#scoreMetadataSave').click()
 pg.wait_for_function("JSON.parse(localStorage.getItem('pulso.v1.pieces')).find(x=>x.title==='SyntheticSingle').difficultyOverride===undefined")
 automatic=pg.evaluate("JSON.parse(localStorage.getItem('pulso.v1.pieces')).find(x=>x.title==='SyntheticSingle')")
 assert automatic['id']==single['id'] and automatic['tracks']==single['tracks'] and automatic['diff']=='Muy fácil'
 pg.locator('#sheetViewer').evaluate('d=>d.close()')
 batch=pg.evaluate("""async xs=>PracticaPortableBooks.packBatch(xs.map(x=>({meta:{title:x.title,subtitle:'',composer:'QA',performer:'',description:'',style:'',film:'',type:'',instruments:null,order:1,...(x.manual?{difficultyOverride:x.manual}:{})},source:{format:'musicxml',bytes:new TextEncoder().encode(x.xml)}})),new Set(['piano']))""",[{'title':'SyntheticBatchManual','xml':xml('SyntheticBatchManual','E',4,'quarter'),'manual':'Difícil'},{'title':'SyntheticBatchAuto','xml':xml('SyntheticBatchAuto','F',1,'16th')}])
 pg.locator('#files').set_input_files({'name':'synthetic.practica-partituras','mimeType':'application/json','buffer':batch.encode()})
 pg.locator('#batchScoreAccept').click();pg.wait_for_function("JSON.parse(localStorage.getItem('pulso.v1.pieces')).some(x=>x.title==='SyntheticBatchAuto')")
 grades=pg.evaluate("Object.fromEntries(JSON.parse(localStorage.getItem('pulso.v1.pieces')).map(x=>[x.title,[x.diff,x.difficultyRuleVersion,x.difficultyOverride]]))")
 assert grades['SyntheticBatchManual']==['Difícil',3,'Difícil'],grades
 assert grades['SyntheticBatchAuto'][1]==3 and grades['SyntheticBatchAuto'][2] is None
 pg.locator('#libraryListOptions').click();pg.locator('#libraryDifficultySelect').select_option('Difícil');pg.locator('#libraryDurationSelect').select_option('Corta')
 pg.wait_for_function("""()=>{const x=JSON.parse(localStorage.getItem('pulso.users.v1'));return x.profiles.find(p=>p.id===x.activeId).data.prefs.piano.libraryFilters.difficulty==='Difícil'}""")
 pg.locator('#libraryListOptionsDone').click();pg.locator('#homeBrand').click();pg.locator('#homeArcade').click()
 assert not pg.locator('#arcadeFilterGate').is_visible() and pg.locator('#pieces').is_visible()
 pg.locator('#libraryListOptions').click();pg.locator('#libraryDifficultySelect').select_option('Muy fácil');pg.locator('#libraryDurationSelect').select_option('Corta');pg.locator('#libraryListOptionsDone').click()
 # Manual general difficulty of a one-note work is not used for Arcade.
 assert pg.locator('#pieces').get_by_text('SyntheticBatchManual',exact=True).is_visible()
 pg.locator('#libraryListOptions').click();pg.locator('#libraryDifficultySelect').select_option('Experta');pg.locator('#libraryDurationSelect').select_option('Larga');pg.locator('#libraryListOptionsDone').click()
 assert 'No hay partituras' in pg.locator('#pieces').inner_text()
 pg.locator('#libraryListOptions').click();pg.locator('#libraryResetFilters').click();pg.locator('#libraryListOptionsDone').click();assert pg.locator('#pieces [data-piece]').count()>0
 pg.locator('#homeBrand').click();pg.locator('#homePage [data-page=library]').click();pg.locator('#libraryListOptions').click();assert pg.locator('#libraryDifficultySelect').input_value()=='Difícil';assert pg.locator('#libraryDurationSelect').input_value()=='Corta';pg.locator('#libraryListOptionsDone').click()
 assert not errors,errors
 print('PASS browser: versioned legacy migration, manual override/reset auto, portable batch metadata, 5-level/duration filters, direct Arcade and actual target level, regular filter prefs isolated')
 b.close()
