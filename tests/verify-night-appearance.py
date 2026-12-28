"""Light/night app chrome including scored pieces; synthetic metadata and original one-note fixture."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys,json
base=Path(sys.argv[2]).resolve();backup=base.parent.parent/'practica165'/'dist'
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def translate_path(self,path):
  current=Path(super().translate_path(path));relative=current.relative_to(base)
  return str(current if current.exists() else backup/relative)
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
def start(page):
 html=(base/'index.html').read_text();marker='})();\n</script>\n<script src="install-app.js'
 hook="window.__qaLibrary={setPieces(p){pieces=p;go('library');},go(next){go(next);},selectPiece(){piece=pieces[0];renderLibrary();},scored(){flowMode='lesson';records=[{pieceId:'qa-a',inst:'piano',part:'Piano',total:93,mode:'notes',input:'touch',recital:false,when:Date.now(),evaluationVersion:scoringRevision({mode:'notes',inst:'piano',input:'touch'})}];go('catalog');renderLibrary();},result(){const r={pieceId:'qa-a',title:'QA Resultado',mode:'notes',input:'touch',part:'Piano',segment:'all',recital:false,complete:true,performed:true,detailNotes:[],result:{total:93,pitch:93,rhythm:null,pulse:null,matched:2,missed:0,extra:0,details:[]}};savedResults.set(r,false);showResult(r);},filters(level,duration){filter=level;libraryDuration=duration;renderLibrary();}};"
 page.route(f'http://127.0.0.1:{server.server_port}/',lambda route:route.fulfill(content_type='text/html',body=html.replace(marker,hook+marker,1)))
 page.goto(f'http://127.0.0.1:{server.server_port}/');page.set_default_timeout(12000)
 page.locator('input[name=name]').fill('QA Theme');page.locator('select[name=instrument]').select_option('piano');page.get_by_role('button',name='Crear usuario').click()
 if page.locator('#pianoSoundWelcomeKeep').is_visible():page.locator('#pianoSoundWelcomeKeep').click()
 page.wait_for_function('window.PracticaDifficulty&&window.PracticaLibraryFolders&&window.__qaLibrary')
 page.evaluate("""()=>{document.documentElement.dataset.appearance='dark';const p=(id,title,diff,endBeat)=>({id,title,diff,author:'QA Autor',composer:'QA Compositor',bpm:120,meter:[4,4],tracks:[{name:'Piano',notes:[{midi:60,beat:0,duration:1}],endBeat}]});__qaLibrary.setPieces([p('qa-c','Zeta · ejemplo largo','Experta',480),p('qa-a','Alfa · ejemplo breve','Muy fácil',60),p('qa-b','Beta · ejemplo medio','Intermedia',240)]);}""")
scan=r"""()=>{const out=[];let current=[...document.querySelectorAll('dialog[open]')].at(-1)||document.body;const all=[current,...current.querySelectorAll('*')];const rgb=v=>v.match(/[\d.]+/g)?.map(Number)||[];const lum=x=>x.slice(0,3).map(v=>{const s=v/255;return s>.04045?((s+.055)/1.055)**2.4:s/12.92}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);for(const e of all){const r=e.getBoundingClientRect(),s=getComputedStyle(e);if(!r.width||!r.height||r.bottom<0||r.right<0||r.top>innerHeight||s.visibility==='hidden'||s.display==='none'||e.closest('[hidden]')||e instanceof SVGElement||e.matches('canvas,img')||e.closest('.pse-piano-grid,.as-roll-scroll,.pse-staff,.engraved,.keyboard,.guide-editor-diagram'))continue;const c=rgb(s.color),bg=rgb(s.backgroundColor);const light=x=>x.length>=3&&x.slice(0,3).every(i=>i>190);let b=bg,el=e;while(b[3]===0&&el.parentElement){el=el.parentElement;b=rgb(getComputedStyle(el).backgroundColor);}const ownText=[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim(),contrast=ratio(c,b),need=parseFloat(s.fontSize)>=24||parseFloat(s.fontSize)>=18.66&&parseInt(s.fontWeight)>=700?3:4.5;
 if((light(bg)&&bg[3]!==0&&r.width>55&&r.height>22)||(ownText&&contrast<need&&b[3]!==0&&!e.closest('[disabled]'))){out.push({id:e.tagName+'#'+e.id+'.'+e.classList.value,bg:s.backgroundColor,c:s.color,size:[Math.round(r.width),Math.round(r.height)],text:ownText.slice(0,60),behind:el.tagName+'#'+el.id+'.'+el.classList.value,ratio:contrast.toFixed(2)});}}return out;}"""
def check(p,label):
 issues=p.evaluate(scan);assert not issues,(label,issues);print('PASS',label,flush=True)
def score_catalog(p):
 # The user's exact failure is a score badge in practice catalogue (not an
 # imported PDF's white paper). Seed an inert synthetic record, not real data.
 p.evaluate('()=>__qaLibrary.scored()')
 badge=p.locator('#pieces .personal-best');badge.wait_for()
 assert badge.inner_text()=='930 pts'
 palette=badge.evaluate("""x=>({bg:getComputedStyle(x).backgroundColor,fg:getComputedStyle(x).color})""")
 assert palette=={'bg':'rgb(40, 75, 62)','fg':'rgb(188, 234, 211)'},palette
 check(p,'scored-cards')
 p.locator('[data-library-view="list"]').click();check(p,'scored-list')
 p.evaluate('()=>__qaLibrary.go("library")')
 # Every level remains recognizable by a distinct dark badge.
 colors=p.locator('#libraryList .list-level-tag').evaluate_all("els=>els.map(e=>getComputedStyle(e).backgroundColor)")
 assert len(set(colors))==3,colors
 check(p,'library-list')
 p.locator('#libraryListOptions').click();check(p,'options')
 p.keyboard.press('Escape')
 p.locator('#addScoreOpen').click();check(p,'add')
 p.keyboard.press('Escape')
 p.evaluate('()=>__qaLibrary.go("home")');check(p,'home')
 p.evaluate('()=>__qaLibrary.go("ranking")');check(p,'ranking')
 # Real rendering of the results page, no writes to the real user or data.
 p.evaluate('()=>__qaLibrary.result()');check(p,'results')
 p.get_by_role('button',name='Ver resultados').click();check(p,'result-detail')
 # Reverting to day mode restores original colors; record badge isn't
 # accidentally darkened or altered by a broad/global selector.
 p.evaluate("()=>{document.documentElement.dataset.appearance='light';__qaLibrary.scored()}")
 p.locator('[data-library-view="cards"]').click()
 light=p.locator('#pieces .personal-best').evaluate("""x=>({bg:getComputedStyle(x).backgroundColor,fg:getComputedStyle(x).color})""")
 assert light=={'bg':'rgb(226, 238, 232)','fg':'rgb(0, 103, 78)'},light
 assert p.locator('.top').evaluate("x=>getComputedStyle(x).backgroundColor")=='rgb(23, 38, 65)'
 print('PASS day badge unchanged',flush=True)
def extra(p):
 p.evaluate('()=>{document.documentElement.dataset.appearance="dark";__qaLibrary.go("home")}')
 p.locator('#micSettingsOpen').click();check(p,'settings')
 for tab in p.locator('#micSettingsDialog .settings-tab:visible').all():
  name=tab.get_attribute('id');tab.click();check(p,name)
 p.locator('#micSettingsClose').click()
 fixture='<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>16</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>64</duration><voice>1</voice><type>whole</type><staff>1</staff></note><backup><duration>64</duration></backup><note><pitch><step>G</step><octave>3</octave></pitch><duration>64</duration><voice>5</voice><type>whole</type><staff>2</staff></note></measure></part></score-partwise>'
 p.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async()=>{}})',fixture);p.locator('.pse-piano-dialog[open]').wait_for();check(p,'editor')
 p.locator('.pse-roll-advanced > summary').click();check(p,'editor-more')
 p.locator('.pse-piano-dialog[open]').evaluate('d=>d.close()')
 p.evaluate('x=>PracticaVoiceTrack.open({xml:x,startCustom:true,keepOpenAfterSave:true,onSave:async()=>{}})',fixture);p.locator('.as-dialog[open]').wait_for();check(p,'arcade-editor')
 p.locator('.as-more > summary').click();check(p,'arcade-more')
with sync_playwright() as pw:
 for engine in ('chromium','webkit'):
  b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio']) if engine=='chromium' else pw.webkit.launch()
  for vp in ({'width':1440,'height':900},{'width':1180,'height':820},{'width':390,'height':844}):
   print(engine,vp,flush=True);p=b.new_page(viewport=vp,service_workers='block');start(p);check(p,'cards');score_catalog(p)
   if vp['width']==1440:extra(p)
   p.close()
  b.close()
server.shutdown()
