"""Synthetic chord symbols and isolated notes; no external music."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,sys
header='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA cifrado escrito</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'''
attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><direction><sound tempo="180"/></direction>'
def h(step,kind,offset=0):return f'<harmony><root><root-step>{step}</root-step></root><kind>{kind}</kind>{f"<offset>{offset}</offset>" if offset else ""}</harmony>'
def n(step,octave,staff):return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>4</duration><voice>{staff}</voice><type>whole</type><staff>{staff}</staff></note>'
xml=header
for i in range(4):
 c=h('C','major')+h('G','dominant',2) if i==0 else h('D','minor') if i==2 else h('C','none') if i==3 else ''
 xml+=f'<measure number="{i+1}">'+(attrs if i==0 else '')+('<barline location="left"><repeat direction="forward"/></barline>' if i==0 else '')+c+n('C',5,1)+'<backup><duration>4</duration></backup>'+n('C',4,2)+('<barline location="right"><repeat direction="backward"/></barline>' if i==1 else '')+'</measure>'
xml+='</part></score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 f=Path(tmp)/'qa-harmony.musicxml';f.write_text(xml)
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox','--mute-audio']);w,h=map(int,sys.argv[3:5]) if len(sys.argv)>4 else (390,844);pg=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300,service_workers='block');errors=[];pg.on('pageerror',lambda e:(errors.append(str(e)),print('PAGEERROR',e,flush=True)));pg.set_default_timeout(40000)
 def hook(route):
  r=route.fetch();html=r.text();marker='})();\n</script>\n<script src="install-app.js';probe="""window.__harmonyQA=()=>({piece:piece?.id,flow:flowMode,nav:piece?.navigation?.route?.visits?.map(v=>v.index),chords:writtenHarmonyCache.get(piece?.id)?.chords,config:harmonyPrefs(piece),generated:activeHarmony(),actual:session?.actual?.length,headphones:!$('accompHeadphonesWrap').hidden,hasAccomp:!!session?.accomp,playerHarmony:hearing?.events?.filter(e=>e.backing?.harmonized).length});""";assert marker in html;route.fulfill(response=r,body=html.replace(marker,probe+marker).replace('prepareVolume:(a,c,queue)=>{','prepareVolume:(a,c,queue)=>{window.__arcadeHarmonyQA={notes:c.notes.length,code:c.code,layer:queue.filter(e=>e.note.harmonized).length};'))
 pg.route(lambda url:url.rstrip('/')==sys.argv[1].rstrip('/'),hook)
 pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA armonía');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.wait_for_function('!!window.PulsoEngrave')
 pg.locator('[data-page="library"]').click();pg.locator('#files').set_input_files(str(f));pg.locator('#scoreMetadataDialog').wait_for(timeout=60000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for();pg.locator('#sheetPractice').click();pg.wait_for_function("!document.querySelector('#writtenHarmonyPanel').hidden",timeout=60000);pg.evaluate("document.querySelector('#lessonAdvanced').open=true");pg.locator('#writtenHarmonyPanel').wait_for(timeout=10000)
 q=pg.evaluate('__harmonyQA()');print('DETECTED',q['nav'],q['chords'],q['config'],flush=True);assert q['nav']==[0,1,0,1,2,3] and q['config']['enabled']==False and not q['generated']
 pg.evaluate("document.querySelector('#navHome').click()");pg.locator('[data-page=library]').click();pg.locator('#pieces [data-piece],#libraryListRows [data-piece]').filter(has_text='QA cifrado escrito').first.click();pg.locator('#sheetListen').click();pg.wait_for_function("document.querySelector('#engravedMotion')!==null");
 def ink(selector):
  return pg.evaluate("""sel=>{const svgs=[...document.querySelectorAll(sel)],result=[];for(const svg of svgs){const vb=svg.viewBox.baseVal;for(const e of svg.querySelectorAll('[class*="StaffText"], [class*="Harmony"]')){try{const b=e.getBBox(),m=svg.getCTM().inverse().multiply(e.getCTM()),p=[[b.x,b.y],[b.x+b.width,b.y+b.height]].map(([x,y])=>({x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f}));if(p[1].y>=vb.y&&p[0].y<=vb.y+vb.height&&p[1].x>=vb.x&&p[0].x<=vb.x+vb.width)result.push({class:e.getAttribute('class'),inside:p[0].y>=vb.y-.5&&p[1].y<=vb.y+vb.height+.5&&p[0].x>=vb.x-.5&&p[1].x<=vb.x+vb.width+.5,box:p,vb:[vb.x,vb.y,vb.width,vb.height]});}catch{}}}return result}""",selector)
 for motion in ['systems','flow','blocks']:
  pg.evaluate("""m=>{const e=document.getElementById('engravedMotion');e.value=m;e.dispatchEvent(new Event('change'))}""",motion)
  sel='#engravedVertical svg' if motion=='systems' else '#engravedImage svg';pg.locator(sel).first.wait_for(timeout=60000);pg.wait_for_timeout(500);r=ink(sel);print(motion,len(r),r[:3],flush=True);assert r and all(x['inside'] for x in r),r;assert len(r)>=(4 if motion=='systems' else 6 if motion=='flow' else 1),r
 assert not errors,errors
 b.close()
