import sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]/'dist'; source=(root/'index.html').read_text(); exe=sys.argv[1]
api=(root/'piano-key-native-glyphs.js').read_text()+(root/'piano-key-staff.js').read_text()
sync=source[source.index('function syncKeyStaffVisibility('):source.index('function fitKeyboardLabels()')]
css=(root/'piano-focus.css').read_text(); css=css[css.index('/* Mini notation sits'):css.index('.written-harmony-controls')]
html='''<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box} #keyboard{position:relative;display:flex;width:100%;height:330px;--black-key-depth:61%} .white{position:relative;flex:1;background:white;border:1px solid grey;height:100%}.key-name{display:flex}</style><style>'''+css+'''</style><body data-piano-keyboard="true"><div id="keyboard" class="show-key-names"></div><input id="pianoKeyStaff"><input id="rangeKeyStaff"><div id="pianoKeyStaffWrap"></div><div id="rangeKeyStaffWrap"></div><script>'''+api+''';let instrumentId='piano',keyStaffPending=false;const keyStaffContext=PracticaKeyStaff.plan([{beat:0,midi:43,clef:'bass'},{beat:1,midi:55,clef:'treble'},{beat:2,midi:72,clef:'treble'}])[0]; const visibleKeys=new Map(),$=x=>document.getElementById(x),safeGet=()=>true,black=m=>[1,3,6,8,10].includes(m%12),item=(tag,t,c)=>{let e=document.createElement(tag);e.className=c;e.textContent=t;return e};for(let m=48;m<=74;m++){if(black(m))continue;let b=item('button','','pkey white'),study=item('span','','key-study'),name=item('span',String(m),'key-name');study.append(name);b.append(study);$('keyboard').append(b);visibleKeys.set(m,b);}'''+sync+'''syncKeyStaffVisibility();</script>'''
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox']);
 for w,h in [(820,1180),(1180,820),(390,844)]:
  p=b.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True);p.set_content(html)
  r=p.evaluate('''()=>{let labels=[...document.querySelectorAll('.key-name')],svgs=[...document.querySelectorAll('.key-mini-staff')],boxes=labels.map(l=>l.getBoundingClientRect());return {active:document.querySelector('#keyboard').classList.contains('show-key-staff'),n:svgs.length,staffY:svgs.map(s=>s.querySelector('.native-staff-lines').getBoundingClientRect().y),labelY:boxes.map(b=>b.y),clefs:[...visibleKeys].map(([m,k])=>[m,PracticaKeyStaff.choices(keyStaffContext,m)])}}''')
  assert r['active']==(w>=550),r
  if w>=550:
   assert r['n']>10 and max(r['staffY'])-min(r['staffY'])<1 and max(r['labelY'])-min(r['labelY'])<1,r
   assert [53,['bass']] in r['clefs'] and [55,['treble']] in r['clefs'],r
  cases=p.evaluate("""()=>{const a=PracticaKeyStaff,high=a.plan([{beat:0,midi:48,clef:'bass'},{beat:1,midi:67,clef:'treble'},{beat:2,midi:72,clef:'treble'}])[0];const low=a.plan([{beat:0,midi:43,clef:'bass'},{beat:1,midi:55,clef:'treble'},{beat:2,midi:72,clef:'treble'}])[0];const bass=a.plan([{beat:0,midi:43,clef:'bass'}])[0];return {high:[53,55,59,60,62,64,65,67].map(m=>a.choices(high,m)),low:[53,55,57,59,60].map(m=>a.choices(low,m)),bass:[53,59,60,62].map(m=>a.choices(bass,m)),fallback:a.describe(60).map(x=>x.clef)}}""")
  assert cases['high']==[['bass']]*3+[['treble']]*5,cases
  assert cases['low']==[['bass']]+[['treble']]*4,cases
  assert cases['bass']==[['bass']]*2+[['treble']]*2,cases
  assert cases['fallback']==['treble'],cases
  print(w,h,r['active'],r['n'],('staff delta '+str(max(r['staffY'])-min(r['staffY'])) if r['staffY'] else 'phone unchanged'),flush=True)
  p.close()
 b.close()
