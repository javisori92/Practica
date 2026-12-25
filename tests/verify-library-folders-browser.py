"""Fresh isolated profile; no playback, no personal data. Run with local HTTP URL."""
import sys, os
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser=getattr(pw,os.getenv('QA_BROWSER','chromium')).launch(**({'executable_path':os.environ['QA_EXECUTABLE']} if 'QA_EXECUTABLE' in os.environ else {}))
    for w,h in [(390,844),(1024,768)]:
        page=browser.new_page(viewport={'width':w,'height':h})
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('dialog',lambda dialog:dialog.accept())
        page.goto(sys.argv[1],wait_until='domcontentloaded')
        page.locator('#usersDialog input[name=name]').fill('QA local')
        page.locator('#usersDialog select[name=instrument]').select_option('piano')
        page.get_by_role('button',name='Crear usuario',exact=True).click()
        page.wait_for_function("()=>document.getElementById('rutaProfile')?.textContent.includes('QA local')")
        page.locator('#homePage [data-page=library]').click()
        page.locator('[data-piece=demo]').wait_for(state='visible')
        page.locator('#libraryManagement summary').click()
        page.get_by_role('button',name='+ Libro',exact=True).click()
        d=page.locator('.library-folder-dialog')
        d.get_by_label('Nombre',exact=True).fill('Método QA')
        d.get_by_label('Autor (opcional)',exact=True).fill('QA')
        d.get_by_label('Descripción',exact=True).fill('Descripción libro')
        d.get_by_role('button',name='Guardar',exact=True).click()
        book=page.evaluate("PracticaLibraryFolders.current()")
        page.get_by_role('button',name='+ Carpeta',exact=True).click()
        d=page.locator('.library-folder-dialog')
        d.get_by_label('Nombre',exact=True).fill('Unidad 1')
        d.get_by_role('button',name='Guardar',exact=True).click()
        child=page.evaluate("PracticaLibraryFolders.current()")
        assert child!=book
        page.locator('[data-collection=all]').click()
        page.locator('[data-piece=demo]').click()
        page.locator('#sheetEditMetadata').click()
        meta=page.locator('#scoreMetadataDialog')
        meta.get_by_label('Carpeta / libro').select_option(child)
        meta.get_by_label('Descripción / objetivos de la lección').fill('Lectura y coordinación QA')
        meta.get_by_label('Disponibilidad').select_option('only')
        meta.locator('input[value=flute]').check()
        meta.locator('#scoreMetadataSave').click()
        page.wait_for_function("document.getElementById('scoreMetadataDialog').open===false")
        assert page.locator('#sheetDescription').inner_text()=='Lectura y coordinación QA'
        page.locator('#sheetViewer form[method=dialog] button').click()
        page.locator('#search').fill('coordinación QA')
        assert page.locator('[data-piece=demo]').is_visible()
        page.locator('#libraryFilterPanel summary').click()
        page.get_by_label('Solo mi instrumento').check()
        assert page.locator('[data-piece=demo]').count()==0
        page.get_by_label('Solo mi instrumento').uncheck()
        page.locator('#search').fill('')
        page.locator('[data-collection=books]').click()
        page.locator('.folder-grid button').filter(has_text='Método QA').click()
        page.locator('.folder-grid button').filter(has_text='Unidad 1').click()
        assert page.locator('[data-piece=demo]').is_visible()
        page.get_by_role('button',name='Eliminar',exact=True).click()
        assert page.locator('[data-piece=demo]').is_visible()
        page.reload(wait_until='domcontentloaded')
        assert page.evaluate("PracticaLibraryFolders.idMeta('demo').folder")==book
        assert page.evaluate("PracticaLibraryFolders.idMeta('demo').description")=='Lectura y coordinación QA'
        assert not errors,errors
        print('PASS',w,h)
        page.close()
    browser.close()
