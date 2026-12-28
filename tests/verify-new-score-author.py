"""New-score author: layout, exact escaped XML creator, metadata and real save."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
AUTHOR='Javi & <QA> Música'
def start(page):
 page.goto(f'http://127.0.0.1:{server.server_port}/');page.set_default_timeout(12000)
 page.locator('input[name=name]').fill('QA Author');page.locator('select[name=instrument]').select_option('piano');page.get_by_role('button',name='Crear usuario').click()
 if page.locator('#pianoSoundWelcomeKeep').is_visible():page.locator('#pianoSoundWelcomeKeep').click()
 page.wait_for_function('window.PracticaScoreFiles && document.querySelector("#scoreFilesNew") && window.PracticaEditorWorkspace')
def core(page):
 page.evaluate("""author=>{const api=PracticaScoreFiles,opts={title:'QA New',author,pickup:true},parse=x=>new DOMParser().parseFromString(x,'application/xml'),creators=x=>[...parse(x).querySelectorAll('identification > creator[type=composer]')];
 const samples=[api.blankPiano(opts),api.blankFourHands(opts),api.blankMono({...opts,instrument:'flute'}),api.blankEnsemble({...opts,formation:['piano','voice','trumpet']})];
 for(const x of samples){if(creators(x).length!==1||creators(x)[0].textContent!==author)throw Error('Missing/duplicated creator');const finished=api.finalizePickup(x);if(creators(finished).length!==1||creators(finished)[0].textContent!==author||api.hasOptionalPickup(finished))throw Error('Pickup cleanup removed/duplicated creator');}
 for(const a of ['', '   '])if(creators(api.blankPiano({author:a,pickup:true})).length||creators(api.blankPiano({author:a})).length)throw Error('Empty author not optional');}""",AUTHOR)
 print('PASS author escaping, piano/mono/four hands/ensemble unique creator and pickup finalize',flush=True)
def note(page,d):
 g=d.locator('.pse-piano-grid')
 d.get_by_role('button',name='Añadir nota',exact=True).click()
 pos=g.evaluate("""g=>{const s=g.querySelector('.pse-roll-timeline'),r=g.getBoundingClientRect(),a=s.querySelector('[data-measure-line="1"]'),m=s.querySelector('[data-measure-line="2"]'),v=s.getBoundingClientRect();return {x:v.x+Number(a.getAttribute('x1'))+(Number(m.getAttribute('x1'))-Number(a.getAttribute('x1')))/8,y:r.y+r.height*.54}}""")
 page.mouse.click(pos['x'],pos['y']);page.wait_for_timeout(120)
 assert g.locator('[data-note][data-measure="1"]').count()>=1,(pos,g.locator('[data-note]').count())
def run(page,device):
 start(page);page.on('dialog',lambda a:a.accept())
 core(page)
 page.evaluate("document.getElementById('scoreFilesOpen').click()")
 page.locator('#scoreFilesNew').click();setup=page.locator('#scoreFilesDialog')
 name=setup.locator('#scoreFilesName');author=setup.locator('#scoreFilesAuthor')
 assert author.input_value()==''
 name.fill('QA Partitura autor');author.fill(AUTHOR)
 geom=setup.evaluate("""d=>{const r=s=>d.querySelector(s).getBoundingClientRect();const a=r('#scoreFilesName'),b=r('#scoreFilesAuthor'),f=r('#scoreFilesLayoutRow'),m=r('.score-new-fields'),l=r('#scoreFilesLocation');return {a:[a.x,a.y,a.width,a.bottom],b:[b.x,b.y,b.width,b.bottom],f:[f.x,f.y,f.bottom],m:[m.x,m.y,m.bottom],l:[l.x,l.y],dialog:[d.getBoundingClientRect().x,d.getBoundingClientRect().right]};}""")
 assert abs(geom['a'][0]-geom['b'][0])<2 and geom['b'][1]>=geom['a'][3] and geom['l'][1]>=geom['b'][3]
 if device[0]>=700:assert geom['m'][0]>geom['a'][0]+geom['a'][2] and abs(geom['m'][1]-geom['f'][1])<10,geom
 else:assert geom['m'][1]>=geom['b'][3],geom
 page.screenshot(path='/tmp/p178-author-'+str(device[0])+'.png')
 setup.get_by_role('button',name='Crear y editar').click()
 d=page.locator('.pse-piano-dialog[open]');d.wait_for(timeout=40000);note(page,d)
 d.locator('.pse-header > .pse-primary').click()
 meta=page.locator('#scoreMetadataDialog[open]');meta.wait_for(timeout=40000)
 assert meta.locator('#scoreMetadataComposer').input_value()==AUTHOR
 meta.locator('#scoreMetadataSave').click()
 page.wait_for_function("()=>PracticaCatalog.store.rows().some(p=>p.title==='QA Partitura autor'&&p.composer==='Javi & <QA> Música')",timeout=40000)
 page.wait_for_function("document.querySelector('.pse-piano-dialog[open]')?.dataset.saving!=='true'")
 info=page.evaluate("""async()=>{const p=PracticaCatalog.store.rows().find(x=>x.title==='QA Partitura autor'),source=await PulsoScanBridge.original(p.id),doc=new DOMParser().parseFromString(source.xml,'application/xml');return {creator:[...doc.querySelectorAll('identification > creator[type=composer]')].map(e=>e.textContent),composer:p.composer,id:p.id,count:PracticaCatalog.store.rows().length};}""")
 assert info['creator']==[AUTHOR] and info['composer']==AUTHOR and info['count']==1,info
 # Repeat save without modification must not duplicate score nor creator.
 d.locator('.pse-header > .pse-primary').click()
 page.wait_for_function("document.querySelector('.pse-piano-dialog[open]')?.dataset.saving!=='true'")
 assert not meta.is_visible() and page.evaluate("PracticaCatalog.store.rows().length")==1
 d.get_by_role('button',name='Cerrar editor').click()
 setup.wait_for();setup.locator('#scoreFilesNew').click()
 assert setup.locator('#scoreFilesAuthor').input_value()=='' # new independent draft optional
 print('PASS',device,'author layout, metadata prefilled, saved creator once, repeated save and fresh blank author',flush=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h,mob in [(1440,900,False),(390,844,True)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=mob,is_mobile=mob,service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  run(p,(w,h));assert not errors,errors;p.close()
 b.close()
server.shutdown()
