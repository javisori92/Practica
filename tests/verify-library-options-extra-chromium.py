from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox'])
 pg=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,color_scheme='dark')
 errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
 pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA Libros');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
 pg.locator('#homePage [data-page=library]').click();pg.locator('#libraryListOptions').click()
 pg.locator('#libraryManagement summary').click();pg.get_by_role('button',name='+ Libro',exact=True).click()
 d=pg.locator('.library-folder-dialog');d.get_by_label('Nombre',exact=True).fill('Método QA');d.get_by_role('button',name='Guardar',exact=True).click()
 book=pg.evaluate('PracticaLibraryFolders.current()')
 pg.locator('#libraryOptionsLocation summary').click() if not pg.locator('#libraryOptionsLocation').get_attribute('open') else None
 assert pg.locator('#libraryCollectionSelect').input_value()=='books'
 pg.get_by_role('button',name='+ Carpeta',exact=True).click();d=pg.locator('.library-folder-dialog');d.get_by_label('Nombre',exact=True).fill('Unidad QA');d.get_by_role('button',name='Guardar',exact=True).click()
 child=pg.evaluate('PracticaLibraryFolders.current()')
 assert child!=book
 pg.evaluate("(id)=>PracticaLibraryFolders.store().setPiece('demo',{folder:id})",child)
 pg.locator('#libraryListOptionsDone').click();pg.locator('[data-library-view=list]').click()
 assert pg.locator('#libraryListRows [data-piece=demo]').is_visible()
 pg.locator('#libraryListOptions').click();assert 'Unidad QA' in pg.locator('#libraryOptionsLocationName').inner_text()
 pg.locator('.library-options-batch summary').click();pg.locator('#libraryBatchToggle').click()
 assert not pg.locator('#libraryListOptionsDialog').is_visible()
 pg.locator('#libraryListRows [data-batch-piece=demo]').click();pg.locator('#libraryListOptions').click();assert '1 seleccionadas' in pg.locator('#libraryBatchCount').inner_text()
 pg.locator('#libraryBatchToggle').click();pg.locator('#libraryResetFilters').click()
 assert pg.locator('#libraryCollectionSelect').input_value()=='all'
 pg.locator('#libraryListOptionsDone').click();pg.locator('#catalogBack').click()
 pg.locator('#homeArcade').click();pg.locator('#libraryListOptions').click()
 pg.locator('#libraryDifficultySelect').select_option('Difícil');pg.locator('#librarySortControls select').select_option('title');pg.locator('#libraryListOptionsDone').click();pg.locator('#catalogBack').click()
 # Switch the same user's instrument in persisted profile store, matching user UI reload model.
 pg.evaluate("""()=>{const key='pulso.users.v1',s=JSON.parse(localStorage.getItem(key));s.profiles[0].instrument='flute';localStorage.setItem(key,JSON.stringify(s))}""")
 pg.reload(wait_until='domcontentloaded');pg.locator('#homeArcade').click();pg.locator('#libraryListOptions').click()
 assert pg.locator('#libraryDifficultySelect').input_value()=='Difícil' and pg.locator('#librarySortControls select').input_value()=='title'
 pg.locator('#libraryDurationSelect').select_option('Larga')
 prefs=pg.evaluate("""()=>JSON.parse(localStorage.getItem('pulso.users.v1')).profiles[0].data.prefs""")
 assert prefs['piano']['arcadeLibraryFilters']['duration']=='Larga' and 'arcadeLibraryFilters' not in prefs.get('flute',{})
 pg.locator('#libraryListOptionsDone').click();pg.locator('#catalogBack').click()
 # Separate QA profile must have the Arcade defaults.
 pg.evaluate("""()=>{const k='pulso.users.v1',s=JSON.parse(localStorage.getItem(k)),p=s.profiles[0];s.profiles.push({...p,id:'qa-other-profile',name:'QA otro',data:{scores:[],attempts:[],expression:[],prefs:{}}});s.activeId='qa-other-profile';localStorage.setItem(k,JSON.stringify(s))}""")
 pg.reload(wait_until='domcontentloaded');pg.locator('#homeArcade').click();pg.locator('#libraryListOptions').click()
 assert pg.locator('#libraryDifficultySelect').input_value()=='all' and pg.locator('#librarySortControls select').input_value()=='recent'
 # Contrast of visible text in the actual opened dark sheet.
 assert pg.evaluate("document.documentElement.dataset.appearance")=='dark'
 low=pg.locator('#libraryListOptionsDialog').evaluate("""d=>{const rgb=s=>s.match(/[\\d.]+/g)?.map(Number)||[0,0,0];const lin=x=>(x/=255)<=.04045?x/12.92:((x+.055)/1.055)**2.4;const lum=a=>.2126*lin(a[0])+.7152*lin(a[1])+.0722*lin(a[2]);const bg=e=>{for(let n=e;n;n=n.parentElement){let c=rgb(getComputedStyle(n).backgroundColor);if(c.length===3||(c[3]??1)>.98)return c;}return [17,28,48]};return [...d.querySelectorAll('h2,h3,p,label,summary,select,button')].filter(e=>e.getClientRects().length&&!e.closest('[hidden]')).flatMap(e=>{const a=lum(rgb(getComputedStyle(e).color)),b=lum(bg(e)),r=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);return r<4.4?[[e.id,e.textContent.trim().slice(0,40),r]]:[]})}""")
 assert not low,low
 assert not errors,errors
 print('PASS folder/book management, batch selection, scope persistence across instrument change, independent profile, dark contrast')
 b.close()
