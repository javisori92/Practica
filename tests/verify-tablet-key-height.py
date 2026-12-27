"""Normal piano geometry, actual label/height update and responsive black depth."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]/'dist';s=(base/'index.html').read_text();exe=sys.argv[1]
fit=s[s.index('function fitKeyboardLabels(){'):s.index("addEventListener('resize',()=>{syncPianoHeight")]
geometry=s[s.index('function pianoVisualGeometry('):s.index('function touchCalibratedRange(')]
css=(base/'piano-focus.css').read_text()
html='''<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>#keyboard{width:600px;position:relative;height:var(--piano-height-resolved,300px)}.pkey{position:absolute;height:100%}.pkey.black{height:61%}</style><style>'''+css+'''</style><body class="focus-mode" data-instrument="piano" data-piano-tablet-size="true"><div id="keyboard" style="--white-count:12"><button class="pkey black"></button></div><dialog id="pianoRangeDialog"></dialog><script>let instrumentId='piano',adaptingKeyboard=false,pointers=new Map(),physical=new Map(),voiceNodes=new Map(),notes=[],base=60,keyHigh=80,groups=[],piece={id:'fixture'},part=0,pianoViewport=null,manualPanRatio=null,manualTargetGroup=null,manualRegisterIdentity=null,pianoHeightDrag=null,pianoRange={auto:true},manual=false,tablet=true;const $=i=>document.getElementById(i),pianoCurrentBudget=()=>300,manualKeyboardActive=()=>manual,tabletPianoLayout=()=>tablet,tabletPianoScore=()=>tablet,calibratedTouchKeyWidth=()=>0,proportionalPianoGeometry=(w,n,h)=>({height:h,whiteWidth:w/n}),applyPianoViewport=()=>{},syncKeyStaffVisibility=()=>{},followManualPiano=()=>{},targetGroup=()=>null,draw=()=>{},safeGet=()=>null;'''+geometry+fit+'''window.check=(t,m)=>{tablet=t;manual=m;document.body.dataset.pianoTabletSize=String(t);fitKeyboardLabels();return document.getElementById('keyboard').style.getPropertyValue('--piano-height-resolved')};</script>'''
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 for w,h in [(390,844),(820,1180),(1180,820)]:
  pg=b.new_page(viewport={'width':w,'height':h});pg.set_content(html)
  old=pg.evaluate('check(false,false)');new=pg.evaluate('check(true,false)')
  assert float(new[:-2])==round(float(old[:-2])*.8),(old,new)
  assert pg.locator('#keyboard .pkey.black').evaluate('e=>Math.abs(e.getBoundingClientRect().height/e.parentElement.getBoundingClientRect().height-.55)<.03')
  assert pg.evaluate('check(true,true)')==old
  assert pg.evaluate('check(false,false)')==old
  print(f'PASS {w}x{h}: auto key height {old} -> {new}; black 55%; manual/phone unaffected')
 b.close()
