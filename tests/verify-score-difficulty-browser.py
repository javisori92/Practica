"""Synthetic import/legacy migration in the real Práctica UI."""
import json, os, sys
from playwright.sync_api import sync_playwright
base=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8777/index.html'
def xml(title,step,duration,kind):
 return f'''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>{title}</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>{step}</step><octave>4</octave></pitch><duration>{duration}</duration><type>{kind}</type></note></measure></part></score-partwise>'''
def p(id,d,level):
 return {'id':id,'title':id,'subtitle':'Fixture','composer':'QA','author':'Partitura importada','diff':level,'bpm':120,'meter':[4,4],'tracks':[{'name':'Melodía','notes':[{'midi':60,'beat':0,'duration':d}]}],'warnings':[]}
legacy=[p('legacyEasy',1,'Intermedio'),p('legacyMedium',.25,'Fácil')]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ['PRACTICA_CHROMIUM_PATH'],args=['--no-sandbox']) if os.environ.get('PRACTICA_CHROMIUM_PATH') else pw.webkit.launch(**({'executable_path':os.environ['PRACTICA_WEBKIT_PATH']} if os.environ.get('PRACTICA_WEBKIT_PATH') else {}))
 pg=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True);pg.set_default_timeout(20000)
 errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
 seed=json.dumps(legacy)
 pg.add_init_script(f"""if(!sessionStorage.getItem('seedDifficulty')){{sessionStorage.setItem('seedDifficulty','yes');localStorage.setItem('pulso.v1.pieces',{json.dumps(seed)});localStorage.setItem('unrelated-app','keep');}}""")
 pg.goto(base,wait_until='domcontentloaded')
 migrated=pg.evaluate("JSON.parse(localStorage.getItem('pulso.v1.pieces'))")
 assert [x['diff'] for x in migrated]==['Fácil','Intermedio'],migrated
 assert [x['difficultyRuleVersion'] for x in migrated]==[1,1]
 for old,new in zip(legacy,migrated):
  assert {k:v for k,v in old.items() if k!='diff'}=={k:v for k,v in new.items() if k not in ('diff','difficultyRuleVersion')}
 assert pg.evaluate("localStorage.getItem('unrelated-app')")=='keep'
 pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano')
 with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
 pg.locator('#homePage [data-page=library]').click()
 pg.locator('#files').set_input_files({'name':'SyntheticSingle.musicxml','mimeType':'application/xml','buffer':xml('SyntheticSingle','D',4,'quarter').encode()})
 pg.locator('#scoreMetadataSave').click()
 pg.wait_for_function("JSON.parse(localStorage.getItem('pulso.v1.pieces')).some(x=>x.title==='SyntheticSingle')")
 single=pg.evaluate("JSON.parse(localStorage.getItem('pulso.v1.pieces')).find(x=>x.title==='SyntheticSingle')")
 assert single['difficultyRuleVersion']==1 and single['diff']=='Fácil',single
 batch=pg.evaluate("""async xs=>PracticaPortableBooks.packBatch(xs.map(x=>({meta:{title:x.title,subtitle:'',composer:'QA',performer:'',description:'',style:'',film:'',type:'',instruments:null,order:1},source:{format:'musicxml',bytes:new TextEncoder().encode(x.xml)}})),new Set(['piano']))""",[{'title':'SyntheticBatchMedium','xml':xml('SyntheticBatchMedium','E',1,'16th')},{'title':'SyntheticBatchEasy','xml':xml('SyntheticBatchEasy','F',4,'quarter')}])
 pg.locator('#files').set_input_files({'name':'synthetic.practica-partituras','mimeType':'application/json','buffer':batch.encode()})
 pg.locator('#batchScoreAccept').click()
 pg.wait_for_function("JSON.parse(localStorage.getItem('pulso.v1.pieces')).some(x=>x.title==='SyntheticBatchMedium')")
 grades=pg.evaluate("Object.fromEntries(JSON.parse(localStorage.getItem('pulso.v1.pieces')).map(x=>[x.title,[x.diff,x.difficultyRuleVersion]]))")
 assert grades['SyntheticBatchMedium']==['Intermedio',1] and grades['SyntheticBatchEasy']==['Fácil',1],grades
 assert grades['legacyEasy']==['Fácil',1] and grades['legacyMedium']==['Intermedio',1]
 assert not errors,errors
 print('PASS browser: migrated legacy catalog; actual individual MusicXML import and batch import use same versioned classification; original fields untouched')
 b.close()
