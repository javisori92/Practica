"""Actual new-score book creation and assignment; no catalogue fixtures."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
STATE='()=>PracticaLibraryFolders.state()'
def open_setup(page,title):
 if not page.locator('#scoreFilesDialog').is_visible():page.evaluate("document.getElementById('scoreFilesOpen').click()")
 page.locator('#scoreFilesNew').click()
 page.locator('#scoreFilesName').fill(title)
 return page.locator('#scoreFilesLocation')
def book(host,name,parent=None):
 host.get_by_role('combobox',name='Carpeta o libro').select_option('__new_book__')
 host.get_by_role('textbox',name='Nombre del nuevo libro').fill(name)
 if parent is not None:host.get_by_role('combobox',name='Carpeta del nuevo libro').select_option(parent)
def enter(page):
 page.get_by_role('button',name='Crear y editar').click()
 return page.locator('.pse-piano-dialog[open]')
def note(page,d):
 g=d.locator('.pse-piano-grid')
 d.get_by_role('button',name='Añadir nota',exact=True).click()
 pos=g.evaluate("""g=>{const s=g.querySelector('.pse-roll-timeline'),r=g.getBoundingClientRect(),a=s.querySelector('[data-measure-line="1"]'),m=s.querySelector('[data-measure-line="2"]'),v=s.getBoundingClientRect();return {x:v.x+Number(a.getAttribute('x1'))+(Number(m.getAttribute('x1'))-Number(a.getAttribute('x1')))/8,y:r.y+r.height*.54}}""")
 page.mouse.click(pos['x'],pos['y']);page.wait_for_timeout(120)
 assert g.locator('[data-note][data-measure="1"]').count()>=1,(pos,g.locator('[data-note]').count())
def save(page,d):
 d.locator('.pse-header > .pse-primary').click()
 meta=page.locator('#scoreMetadataDialog[open]');meta.wait_for(timeout=40000)
 return meta
def close_editor(page,d):
 d.get_by_role('button',name='Cerrar editor').click()
 # unsaved exit may prompt
 page.wait_for_function("document.querySelector('#scoreFilesDialog')?.open")
def start(page):
 page.goto(f'http://127.0.0.1:{server.server_port}/');page.set_default_timeout(12000)
 page.locator('input[name=name]').fill('QA Libros');page.locator('select[name=instrument]').select_option('piano');page.get_by_role('button',name='Crear usuario').click()
 if page.locator('#pianoSoundWelcomeKeep').is_visible():page.locator('#pianoSoundWelcomeKeep').click()
 page.wait_for_function('window.PracticaScoreFiles && document.querySelector("#scoreFilesNew") && window.PracticaEditorWorkspace')
def run(page,device):
 start(page)
 page.on('dialog',lambda a:a.accept())
 parent=page.evaluate("()=>PracticaLibraryFolders.store().add('QA Grupo',null,'folder')")
 existing=page.evaluate("parent=>PracticaLibraryFolders.store().add('QA existente',parent,'book')",parent)
 first=page.evaluate(STATE)
 # Cancel setup: no new book.
 h=open_setup(page,'Cancelada');book(h,'No crear',parent)
 assert page.evaluate(STATE)==first
 page.locator('#scoreFilesBack').click()
 assert page.evaluate(STATE)==first
 # New score: create a pending book, but do not save it when opening editor.
 h=open_setup(page,'QA Pista A');book(h,'QA Álbum',parent)
 bounds=page.locator('#scoreFilesDialog').bounding_box();w,hv=device
 assert bounds['x']>=-1 and bounds['x']+bounds['width']<=w+1 and bounds['y']>=-1 and bounds['y']+bounds['height']<=hv+1,bounds
 assert page.evaluate(STATE)==first
 d=enter(page);d.wait_for(timeout=40000);assert page.evaluate(STATE)==first
 note(page,d)
 # Save modal carries the pending book, cancellation is no-op.
 m=save(page,d)
 assert m.get_by_role('combobox',name='Carpeta o libro').input_value()=='__new_book__'
 assert m.get_by_role('textbox',name='Nombre del nuevo libro').input_value()=='QA Álbum'
 assert m.get_by_role('combobox',name='Carpeta del nuevo libro').input_value()==parent
 m.get_by_role('button',name='Cancelar',exact=True).click();m.wait_for(state='hidden')
 assert page.evaluate(STATE)==first
 page.wait_for_function("document.querySelector('.pse-piano-dialog[open]')?.dataset.saving!=='true'")
 m=save(page,d)
 m.locator('#scoreMetadataSave').click()
 page.wait_for_function("()=>PracticaLibraryFolders.state().folders.some(f=>f.name==='QA Álbum') && Object.keys(PracticaLibraryFolders.state().pieces).length===1",timeout=40000)
 page.wait_for_function("document.querySelector('.pse-piano-dialog[open]')?.dataset.saving!=='true'")
 st=page.evaluate(STATE);new=next(f for f in st['folders'] if f['name']=='QA Álbum')
 assert new['parent']==parent and new['kind']=='book';assert list(st['pieces'].values())[0]['folder']==new['id']
 close_editor(page,d)
 # Existing book choice. No duplicate or moved first piece.
 h=open_setup(page,'QA Pista B');h.get_by_role('combobox',name='Carpeta o libro').select_option(existing)
 d=enter(page);d.wait_for(timeout=40000);note(page,d);m=save(page,d)
 assert m.get_by_role('combobox',name='Carpeta o libro').input_value()==existing
 m.locator('#scoreMetadataSave').click()
 page.wait_for_function("()=>Object.keys(PracticaLibraryFolders.state().pieces).length===2",timeout=40000)
 page.wait_for_function("document.querySelector('.pse-piano-dialog[open]')?.dataset.saving!=='true'")
 st=page.evaluate(STATE);assert len(st['folders'])==3;assert sorted(v['folder'] for v in st['pieces'].values())==sorted([new['id'],existing])
 close_editor(page,d)
 # Exact normalized duplicate resolves to existing book, no second folder.
 h=open_setup(page,'QA Pista C');book(h,'qa album',parent)
 d=enter(page);d.wait_for(timeout=40000);note(page,d);m=save(page,d)
 assert m.get_by_role('combobox',name='Carpeta o libro').input_value()==new['id']
 m.locator('#scoreMetadataSave').click()
 page.wait_for_function("()=>Object.keys(PracticaLibraryFolders.state().pieces).length===3",timeout=40000)
 page.wait_for_function("document.querySelector('.pse-piano-dialog[open]')?.dataset.saving!=='true'")
 st=page.evaluate(STATE);assert len(st['folders'])==3;assert sorted(v['folder'] for v in st['pieces'].values())==sorted([new['id'],new['id'],existing])
 close_editor(page,d)
 # The regular metadata form can also start a different book without going back.
 h=open_setup(page,'QA Pista D');h.get_by_role('combobox',name='Carpeta o libro').select_option('')
 d=enter(page);d.wait_for(timeout=40000);note(page,d);m=save(page,d)
 book(m,'QA Otro libro',parent);assert page.evaluate(STATE)==st
 m.locator('#scoreMetadataSave').click()
 page.wait_for_function("()=>Object.keys(PracticaLibraryFolders.state().pieces).length===4",timeout=40000)
 page.wait_for_function("document.querySelector('.pse-piano-dialog[open]')?.dataset.saving!=='true'")
 st=page.evaluate(STATE);other=next(f for f in st['folders'] if f['name']=='QA Otro libro');assert other['kind']=='book' and other['parent']==parent and len(st['folders'])==4
 assert sorted(v['folder'] for v in st['pieces'].values())==sorted([new['id'],new['id'],existing,other['id']])
 close_editor(page,d)
 page.reload();page.wait_for_function('window.PracticaLibraryFolders && PracticaLibraryFolders.store()')
 assert page.evaluate(STATE)==st
 print('PASS',device,'cancel setup/save, new pending and existing book assignment, normalized duplicate, metadata creation, reload persistence',flush=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h,mob in [(1440,900,False),(390,844,True)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=mob,is_mobile=mob,service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  run(p,(w,h));assert not errors,errors;p.close()
 b.close()
server.shutdown()
