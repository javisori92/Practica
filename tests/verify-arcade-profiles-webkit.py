"""One device, same original chart and ranking across different instruments."""
import sys
from playwright.sync_api import sync_playwright
u=sys.argv[1]
with sync_playwright() as pw:
 b=pw.webkit.launch()
 pg=b.new_page(viewport={'width':414,'height':896},has_touch=True,is_mobile=True)
 pg.goto(u,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA piano');pg.locator('select[name=instrument]').select_option('piano')
 with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
 def enter():
  pg.evaluate("""()=>{window.qaChart=null;const old=PracticaArcade.challenge;PracticaArcade.challenge=(...a)=>{const c=old(...a);qaChart={code:c.code,duration:c.duration,notes:c.notes.map(n=>[n.midi,n.on,n.end,n.weight]),lead:c.lead};return c;}}""")
  pg.locator('#homeArcade').click()
  ids=pg.locator('#pieces [data-piece]').evaluate_all('es=>es.map(e=>e.dataset.piece)')
  pg.locator('#pieces [data-piece=demo]').click();pg.locator('#arcadeDialog').wait_for()
  return ids,pg.evaluate('qaChart')
 ids,chart=enter()
 pg.locator('#arcadeExit').click();pg.locator('#arcadeConfirmApply').click();pg.locator('#homeBrand').click()
 pg.evaluate("""code=>{const store=PracticaProfileStore.createStore(localStorage,['piano','flute','voice']);const first=store.current();const prefs=store.prefs(first.id,'piano');store.setPrefs(first.id,'piano',{...prefs,arcadeRecords:[{code,title:'Primeros pasos',points:9876,best:9,when:Date.now()}]});store.add({name:'QA flauta',instrument:'flute'});const flute=store.read().profiles.find(x=>x.instrument==='flute');store.select(flute.id); }""",chart['code'])
 pg.reload(wait_until='domcontentloaded');pg.locator('#homeArcade').wait_for()
 ids2,chart2=enter();assert ids==ids2 and chart==chart2,(ids,ids2,chart,chart2)
 assert 'QA piano' in pg.locator('#arcadeRanks').inner_text() and '9.876' in pg.locator('#arcadeRanks').inner_text()
 assert 'Flauta' in pg.locator('#arcadeTimbre').inner_text()
 pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000);pg.locator('#arcadeGame').wait_for();assert pg.locator('#arcadeRecordValue').inner_text()=='9.876' and pg.locator('#arcadeRecordLabel').inner_text()=='Récord:'
 pg.locator('#arcadeExit').click();pg.locator('#arcadeConfirmApply').click();pg.locator('#homeBrand').click()
 assert 'Flauta' in pg.locator('#rutaProfile').inner_text()
 pg.locator('#newLesson').click();assert 'Flauta' in pg.locator('#catalogInstrument').inner_text()
 print('PASS same catalog, exact AR6 hash, notes, clock, shared ranking and restoration of flute profile',chart['code'],flush=True)
 b.close()
