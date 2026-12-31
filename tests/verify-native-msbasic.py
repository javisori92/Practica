"""Actual WebMscore native render with canonical SF3, synthetic three-measure exercise only."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,tempfile,threading,http.server,functools,shutil
base=Path(__file__).resolve().parents[1]/'dist';engine=Path(sys.argv[2]);font=Path(sys.argv[3])
source=(base/'index.html').read_text();i=source.index('async function renderNativeMSBasic(source,piece)')
renderer=source[i:source.index('async function navigationVisits(source,piece)',i)]
j=source.index('function timeout(p,ms)');timeout=source[j:source.index('function getEngine()',j)]
clockfun=source[source.index('let nativeAudioPiece='):source.index('function syncPlayerExpressive()')]
guide=source[source.index('function boundedGuideStartup('):source.index('function updateBeat(i)')]
appstubs="""const freeBackingActive=()=>false,startListening=()=>{},showTarget=()=>{},songAnalysisKey=()=> 'qa';let piece,sourceFile,notes=[{midi:60,beat:0,duration:20}],flowMode='player',segment='all',part=0,instrumentId='piano',session=null,hearing=null,guidePreparing=false,playerPreparing=false,timbreGuideRequest=0,playerBeat=0,timeBeat=0,playerMetroEnabled=false,playerPausedBrowse=false,playerLoop={enabled:false,a:0,b:20};let selectedTempo=120,mix={};const $=()=>({value:'0'}),originalImportedBpm=()=>120,currentBpm=()=>selectedTempo,harmonyEnabled=()=>false,ensembleMixPrefs=()=>mix,safeGet=(_k,d)=>d;window.PracticaEnsemble={isEnsemble:()=>true};window.PulsoTimbres={current:'piano',engineMode:'complete',engineFor:()=> 'complete',describe:()=> 'MS Basic completo'};window.PulsoEngrave={renderNativeMSBasic};const originalForScore=()=>Promise.resolve(sourceFile);let a,audio;const getAudio=()=>a||(audio=a=new AudioContext()),now=()=>a.currentTime,originalClock=()=>({secAt:b=>b*.5,beatAt:t=>t*2}),stopGuide=()=>{timbreGuideRequest++;for(const x of hearing?.nodes||[])x.o.stop();hearing=null;playerPreparing=false},pauseGuide=stopGuide,syncPlayer=()=>{},updateTransport=()=>{},ensureAnim=()=>{},silence=rows=>rows.forEach(r=>r?.o.stop()),status=t=>window.lastStatus=t,tell=t=>window.lastStatus=t;PracticaOutput.commit({expressive:false,expressionProfile:'faithful'});"""
def part(pid,step,prog):
 note=lambda p:f'<note><pitch><step>{p}</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>'
 return f'<score-part id="{pid}"><part-name>Test {pid}</part-name><score-instrument id="{pid}-I"><instrument-name>Test</instrument-name></score-instrument><midi-instrument id="{pid}-I"><midi-channel>{int(pid[-1])}</midi-channel><midi-program>{prog}</midi-program></midi-instrument></score-part>',f'<part id="{pid}"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><barline location="left"><repeat direction="forward"/></barline>{note(step)}</measure><measure number="2">{note("E")}<barline location="right"><repeat direction="backward" times="2"/></barline></measure><measure number="3">{note("G")}</measure></part>'
parts=[part('P1','C',68),part('P2','D',60)]
xml='<?xml version="1.0"?><score-partwise version="4.0"><part-list>'+''.join(x[0] for x in parts)+'</part-list>'+''.join(x[1] for x in parts)+'</score-partwise>'
with tempfile.TemporaryDirectory() as tmp:
 d=Path(tmp)
 for p in engine.iterdir():shutil.copy2(p,d/p.name)
 for n in ('msbasic-engine.js','score-nav.js','piano-accompaniment.js','audio-output.js'):shutil.copy2(base/n,d/n)
 (d/'index.html').write_text('<meta charset="utf-8"><script src="webmscore.js"></script><script src="msbasic-engine.js"></script><script src="score-nav.js"></script><script src="audio-output.js"></script><script src="piano-accompaniment.js"></script><script>'+timeout+'const getEngine=async()=>WebMscore;'+renderer+clockfun+appstubs+guide+'</script>')
 class H(http.server.SimpleHTTPRequestHandler):
  def log_message(self,*a):pass
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(d)));threading.Thread(target=server.serve_forever,daemon=True).start()
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
  p=b.new_page();p.set_default_timeout(180000);p.on('pageerror',lambda e:print('PAGE ERROR',str(e),flush=True));p.on('console',lambda e:print('CONSOLE',e.type,e.text[:250],flush=True) if e.type in ['error','warning'] else None)
  p.route('https://raw.githubusercontent.com/musescore/MuseScore/**',lambda route:route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/octet-stream'},path=font))
  p.goto(f'http://127.0.0.1:{server.server_port}/')
  result=p.evaluate('''async x=>{const bytes=new TextEncoder().encode(x),notation={measureStarts:[0,4,8],end:12},expected=[0,1,0,1,2],piece={notation:{measureStarts:[0,4,8,12,16],end:20},navigation:{writtenNotation:notation,route:{visits:expected.map(index=>({index}))}}};window.fixturePiece={...piece,tracks:[{xmlPart:'P1'},{xmlPart:'P2'}],bpm:120};sourceFile={bytes,format:'musicxml'};return {prepared:true}}''',xml)
  assert result['prepared']
  result=p.evaluate('''async()=>{piece=window.fixturePiece;await guide();if(!hearing?.nativeOriginal)throw Error(window.lastStatus||'native player failed');const r=nativeAudioResolved,buf=r.buffer,c=nativePlayerClock(r.route,{secAt:b=>b*.5},buf);let peak=0;for(let i=0;i<buf.length;i+=100)peak=Math.max(peak,Math.abs(buf.getChannelData(0)[i]));const first=hearing.nativeOriginal;await guide();if(hearing)throw Error('Pause failed');playerBeat=8;await guide();const seek=hearing?.from;await guide();selectedTempo=90;const tempoDisabled=!nativeMSBasicEligible();selectedTempo=120;mix={P1:{mute:true}};const mixDisabled=!nativeMSBasicEligible();await a.close();return {first,seek,tempoDisabled,mixDisabled,route:r.route.visits.map(v=>v.index),length:buf.duration,channels:buf.numberOfChannels,peak,clock:[c.secAt(0),c.secAt(8),c.beatAt(c.secAt(8)),c.endBeat]}}''')
  print(result,flush=True);assert result['first'] and result['seek']==8 and result['tempoDisabled'] and result['mixDisabled'],result
  assert result['route']==[0,1,0,1,2] and result['length']>9 and result['channels']>=1 and result['peak']>.001 and result['clock'][2]==8 and result['clock'][3]==20,result
  print('PASS native MuseScore rendered original repeat playback with full MS Basic',flush=True)
  b.close()
 server.shutdown()
