"""Actual profile, filter and metadata sheets; checks hit-testing, not DOM visibility alone."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,sys
URL=sys.argv[1];engine=sys.argv[2];EXE=sys.argv[3] if len(sys.argv)>3 else ''
XML='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA ficha</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><direction><sound tempo="120"/></direction><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure><measure number="2"><note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure></part></score-partwise>'''
with tempfile.TemporaryDirectory() as temp,sync_playwright() as pw:
 f=Path(temp)/'qa-sheet.musicxml';f.write_text(XML);b=pw.webkit.launch() if engine=='webkit' else pw.chromium.launch(executable_path=EXE,args=['--no-sandbox']);
 for w,h in [(414,896),(390,844),(896,414),(1024,768),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=2 if w<500 else 1,is_mobile=w<1000,has_touch=w<1300,color_scheme='dark' if w==414 else 'light',service_workers='block');pg.set_default_timeout(25000);err=[];pg.on('pageerror',lambda e:err.append(str(e)));pg.goto(URL,wait_until='domcontentloaded');
  pg.locator('input[name=name]').fill('QA usuario activo');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.locator('#usersTrigger').wait_for();
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  pg.locator('#usersTrigger').click();
  def geometry(id,scroll,first,head='header',foot='footer'):
   return pg.evaluate('''([id,scroll,first,head,foot])=>{const d=document.querySelector(id),s=d.querySelector(scroll),f=d.querySelector(foot),h=d.querySelector(head),n=d.querySelector(first),box=e=>{let r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,b:r.bottom}};let br=n.getBoundingClientRect(),sr=s.getBoundingClientRect(),x=Math.max(sr.left+2,Math.min(sr.right-2,br.left+br.width/2)),y=Math.max(sr.top+2,Math.min(sr.bottom-2,br.top+br.height/2)),hit=document.elementFromPoint(x,y);return {sheet:box(d),header:box(h),scroll:box(s),footer:box(f),target:box(n),hit:n===hit||n.contains(hit),max:s.scrollHeight-s.clientHeight,scrollY:scrollY}}''',[id,scroll,first,head,foot])
  def verify(id,scroll,first,head='header',foot='footer',long=False):
   pg.wait_for_timeout(120);g=geometry(id,scroll,first,head,foot);assert g['scroll']['h']>=70 and g['hit'] and g['target']['y']>=g['scroll']['y']-1 and g['target']['b']<=g['scroll']['b']+1 and g['sheet']['y']>=-1 and g['sheet']['b']<=h+1,g
   if long:
    assert g['max']>0,g;pg.locator(id+' '+scroll).evaluate('s=>s.scrollTop=s.scrollHeight');g2=geometry(id,scroll,first,head,foot);assert g['header']==g2['header'] and g['footer']==g2['footer'] and g['scrollY']==g2['scrollY'],(g,g2)
   print(engine,w,h,id,g['scroll']['h'],g['hit'],g['max'],flush=True)
  verify('#usersDialog','.users-scroll','.users-current-card strong');pg.locator('#usersDialog .users-close').click();
  pg.evaluate("""()=>{const k='pulso.users.v1',s=JSON.parse(localStorage.getItem(k)),p=s.profiles[0];for(let i=0;i<15;i++)s.profiles.push({...p,id:'qa-long-'+i,name:'Alumno de prueba '+i,data:{scores:[],attempts:[],expression:[],prefs:{}}});localStorage.setItem(k,JSON.stringify(s))}""");pg.reload(wait_until='domcontentloaded');pg.locator('#usersTrigger').click();verify('#usersDialog','.users-scroll','.users-current-card strong',long=True);pg.locator('#usersDialog .users-close').click()
  pg.locator('#homePage [data-page=library]').click();pg.locator('#libraryListOptions').click();verify('#libraryListOptionsDialog','.library-options-scroll','#libraryCollectionSelect');pg.locator('#libraryListOptionsDone').click();
  pg.locator('[data-piece=demo]').first.click();pg.locator('#sheetViewer').wait_for();pg.locator('#sheetEditMenu').click();pg.locator('#sheetEditMetadata').click();pg.locator('#scoreMetadataDialog').wait_for(timeout=45000);verify('#scoreMetadataDialog','.score-meta-scroll','#scoreMetadataTitle',long=h<500);pg.locator('#scoreMetadataDialog button[value=cancel]').click();print('page warnings',err,flush=True);assert not [e for e in err if e!='ResizeObserver loop completed with undelivered notifications.'],err;pg.close()
 b.close()
