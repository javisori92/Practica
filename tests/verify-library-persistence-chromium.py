from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox'])
 pg=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
 errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
 pg.goto(sys.argv[1],wait_until='domcontentloaded')
 pg.locator('input[name=name]').fill('QA perfil 1');pg.locator('select[name=instrument]').select_option('piano')
 with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
 pg.locator('#homePage [data-page="library"]').click()
 pg.locator('#libraryListOptions').click()
 pg.locator('#libraryManagement summary').click()
 pg.get_by_role('button',name='+ Libro',exact=True).click()
 d=pg.locator('.library-folder-dialog')
 d.get_by_label('Nombre',exact=True).fill('Método QA')
 d.get_by_role('button',name='Guardar',exact=True).click()
 book=pg.evaluate('PracticaLibraryFolders.current()')
 pg.get_by_role('button',name='+ Carpeta',exact=True).click()
 d=pg.locator('.library-folder-dialog');d.get_by_label('Nombre',exact=True).fill('Unidad QA')
 d.get_by_role('button',name='Guardar',exact=True).click()
 child=pg.evaluate('PracticaLibraryFolders.current()')
 assert child!=book
 pg.evaluate("(id)=>PracticaLibraryFolders.store().setPiece('demo',{folder:id})",child)
 pg.locator('#libraryListOptionsDone').click()
 # Trigger re-render and prove chosen folder still active.
 pg.locator('[data-library-view=list]').click()
 assert pg.locator('#libraryListRows [data-piece=demo]').is_visible()
 pg.locator('#search').fill('zzz')
 pg.locator('#libraryListEmpty button').wait_for()
 pg.locator('#search').fill('qa metodo unidad')
 pg.locator('#libraryListRows [data-piece=demo]').wait_for()
 pg.locator('#search').fill('xyz-no-existe')
 pg.locator('#libraryListEmpty button').click()
 assert pg.locator('#search').input_value()=='' and pg.evaluate('PracticaLibraryFolders.current()')==child
 pg.locator('#libraryListRows [data-favorite=demo]').click()
 pg.locator('#libraryListOptions').click()
 pg.locator('.library-options-batch summary').click()
 pg.locator('#libraryBatchToggle').click()
 assert not pg.locator('#libraryListOptionsDialog').is_visible()
 pg.locator('#libraryListRows [data-batch-piece=demo]').click()
 pg.locator('#libraryListOptions').click()
 assert '1 seleccionadas' in pg.locator('#libraryBatchCount').inner_text()
 pg.locator('#libraryBatchToggle').click()
 pg.locator('#libraryListOptionsDone').click()
 pg.locator('#catalogBack').click()
 pg.locator('#newLesson').click()
 assert pg.locator('#libraryListRows [data-piece=demo]').is_visible()
 pg.locator('#search').fill('') # search query does not impact catalog selection
 pg.locator('#libraryListRows [data-piece=demo]').click()
 pg.wait_for_function("document.body.dataset.page==='practice'")
 pg.locator('#backToCatalog').click()
 assert pg.locator('#libraryListRows [data-piece=demo]').is_visible()
 pg.reload(wait_until='domcontentloaded');pg.locator('#homePage [data-page=library]').click()
 assert pg.evaluate('PracticaLibraryFolders.current()')==child
 # Separate profile, switch using same persisted activeId as app's own user store.
 old=pg.evaluate("""()=>{const key='pulso.users.v1',s=JSON.parse(localStorage.getItem(key)),p=s.profiles[0]; const next={...p,id:'qa-profile-2',name:'QA perfil 2',data:{scores:[],attempts:[],expression:[],prefs:{}}};s.profiles.push(next);s.activeId=next.id;localStorage.setItem(key,JSON.stringify(s));return p.id}""")
 pg.reload(wait_until='domcontentloaded');pg.locator('#homePage [data-page=library]').click()
 assert pg.evaluate('PracticaLibraryFolders.current()') is None
 pg.locator('#libraryListOptions').click()
 assert pg.locator('[data-collection=all]').get_attribute('aria-pressed')=='true'
 pg.locator('#libraryListOptionsDone').click()
 pg.evaluate("""(id)=>{const key='pulso.users.v1',s=JSON.parse(localStorage.getItem(key));s.activeId=id;localStorage.setItem(key,JSON.stringify(s))}""",old)
 pg.reload(wait_until='domcontentloaded');pg.locator('#homePage [data-page=library]').click()
 assert pg.evaluate('PracticaLibraryFolders.current()')==child
 assert not errs,errs
 pg.evaluate("(id)=>PracticaLibraryFolders.store().remove(id)",child)
 pg.reload(wait_until='domcontentloaded');pg.locator('#homePage [data-page=library]').click()
 assert pg.evaluate('PracticaLibraryFolders.current()') is None
 pg.locator('#libraryListOptions').click()
 assert pg.locator('[data-collection=books]').get_attribute('aria-pressed')=='true'
 pg.locator('#libraryResetFilters').click()
 pg.locator('#libraryListOptionsDone').click()
 pg.locator('#libraryListOptions').click()
 pg.locator('#libraryCollectionSelect').select_option('favorites')
 pg.locator('#libraryListOptionsDone').click()
 assert pg.locator('#libraryListRows [data-piece=demo]').is_visible()
 print('PASS folder/book creation, persistence, invalid folder fallback, favorites, batch, catalog return',flush=True)
 b.close()
