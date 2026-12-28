"""Production entry and native itinerary. Synthetic music only, audio output disabled.
Optional private MSCZ supplied via arg 3; returns counts, never notes."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,tempfile,threading,http.server,functools,shutil,base64
base=Path(__file__).resolve().parents[1]/'dist'
if not (base/'score-nav.js').exists():base=Path(__file__).resolve().parents[2]/'practica156'/'dist'
source=(Path(__file__).resolve().parents[1]/'dist'/'index.html').read_text()
def extract(marker,end):
 i=source.index(marker);return source[i:source.index(end,i)]
def inline(marker):
 i=source.index(marker);return source[source.rfind('<script>',0,i)+8:source.index('</script>',i)]
js='\n'.join((base/f).read_text() for f in ('score-nav.js','voice-track.js','ensemble-mix.js','piano-arcade.js'))
clock=inline('root.PulsoTimeline=')
stubs="""
let pieces=[],piece=null,part=0,page='catalog',flowMode='lesson',instrumentId='piano',input='touch',view='staff',source=null,selected=null,opened=null,errors=[];
const originalForScore=async()=>source,arcadePlayable=p=>p,hydrateSourceMetadata=async()=>{},hydrateWrittenKeys=async()=>{},hydrateVocalLyrics=async()=>{},loadWrittenHarmony=async()=>{},tell=e=>errors.push(String(e)),catalogueIssue=()=>'',sourcePitchTranspose=(p,t)=>t.transpose||0,practicePiece=p=>p,practiceTracks=p=>p.tracks.map((t,i)=>i).filter(i=>p.tracks[i].notes?.length),chooseEnsembleSource=async(title,x)=>x[0].index,chooseEnsembleInstrument=async()=>instrumentId,rememberLibraryPiece=()=>{},selectPiece=(id,p)=>{piece=p;selected=p;},go=p=>{page=p},setFocus=()=>{},syncPlayer=()=>{},arcadeEligibleClassifications=p=>arcadeSources(p),arcadeHarmony=(p,c)=>c,PracticaArcadeLink={display:c=>c},pianoHands=()=>[],pianoGroupChoices=()=>[],touchReductionAllowed=()=>false;
const useFlowInstrument=id=>{instrumentId=id};
const $=()=>({options:[],textContent:''}),currentUser={id:'QA'};
window.PulsoEngrave={navigationVisits,original:async()=>source,resultLayout:async(p,i)=>({count:p.notation.measureStarts.length,selected:i})};
"""
html='<script>'+inline('globalThis.PulsoImport=')+'</script><script>'+inline('root.PulsoExpression=')+'</script><script>'+clock+'</script><script src="webmscore.js"></script><script>'+extract('function timeout(p,ms)','function getEngine()')+'const getEngine=async()=>WebMscore;const enc=new TextEncoder();'+extract('async function navigationVisits(source,piece)','// MuseScore\'s converter omits invisible native Tempo')+js+stubs+extract('function playerWholeEligible(p)','function playerEnsemblePiece(p)')+extract('const navigationVariants=new WeakMap();','const writtenKeyLoads=')+extract('let vocalPickToken=0,editorPickBusy=false;','function changeInput(next)')+extract('function baseAccompanimentTracks(','// Temporary role is tied')+extract('function arcadeSources(p)','// The catalogue shows only marks')+extract('async function recitalReferenceLayout(r)','function openRecitalImitation')+"arcade={open:c=>opened=c};</script>"
def note(step,octave=4):
 return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>'
def part(pid,steps,octave=4,repeat=True,volta=True):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
 bars=[]
 for i,step in enumerate(steps):
  left='<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>' if repeat and i==0 else ''
  if volta and i in (2,3):left+=f'<barline location="left"><ending number="{i-1}" type="start"/></barline>'
  right='<barline location="right"><ending number="1" type="stop"/><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>' if volta and i==2 else '<barline location="right"><ending number="2" type="stop"/></barline>' if volta and i==3 else '<barline location="right"><repeat direction="backward"/></barline>' if repeat and not volta and i==len(steps)-1 else ''
  bars.append(f'<measure number="{i+1}">{left}{attrs if i==0 else ""}{note(step,octave)}{right}</measure>')
 return f'<part id="{pid}">'+''.join(bars)+'</part>'
def score(two=False,repeat=True,volta=True,count=5):
 ids=['P1','P2'] if two else ['P1']
 return '<score-partwise version="4.0"><work><work-title>QA original</work-title></work><identification><creator type="composer">Autor de prueba</creator><rights>Prueba original</rights></identification><part-list>'+''.join(f'<score-part id="{q}"><part-name>{["Flauta","Clarinete"][i]}</part-name></score-part>' for i,q in enumerate(ids))+'</part-list>'+''.join(part(q,['CDEFGAB'[j%7] for j in range(count)],4+i,repeat,volta) for i,q in enumerate(ids))+'</score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 path=Path(tmp);(path/'index.html').write_text(html)
 for f in ['webmscore.js','webmscore.lib.data','webmscore.lib.wasm','webmscore.lib.mem.wasm']:shutil.copyfile(Path(sys.argv[2])/f,path/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start()
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page();p.on('pageerror',lambda e:print('PAGE ERROR',e));p.goto(f'http://127.0.0.1:{server.server_port}/')
 run="""async({xml,raw,custom})=>{if(raw){const bytes=Uint8Array.from(atob(raw),c=>c.charCodeAt(0)),engine=await WebMscore,native=await engine.load('mscz',bytes.slice());try{xml=await native.saveXml();if(typeof xml!=='string')xml=new TextDecoder().decode(xml);}finally{native.destroy(false)}source=await PulsoImport.notationSource(new File([xml],'original.musicxml'));source.originalFile={name:'source.mscz',bytes};xml=new TextDecoder().decode(source.bytes);}else source={format:'musicxml',bytes:enc.encode(xml)};
 const original=await PulsoImport.read(new File([xml],'original.musicxml'));original.id='test';const V=PracticaVoiceTrack,guide=V.choices(original)[0];original.arcadePrincipal=V.sourceConfig(original,guide.index);if(custom){const cuts=V.attackCuts(original,guide.t.notes.slice(0,1),[guide.id]);if(cuts.length!==1)throw Error('Expected one written assignment');original.arcadePrincipal=V.checkedConfig(original,V.sourceConfig(original,guide.index,'custom',cuts));}pieces=[original];let rows={};
 for(const mode of ['lesson','recital','player','arcade']){page='catalog';flowMode=mode;opened=selected=null;errors=[];const ok=await chooseFlowPiece('test');if(!ok)throw Error(mode+': '+errors.join(';'));rows[mode]=mode==='arcade'?{count:opened.notes.length,duration:Math.round(opened.duration*1000),backing:opened.backing.length}: {count:selected.notation.measureStarts.length,beats:selected.notation.end,visits:selected.navigation.route.visits.map(v=>v.index+1)}}
 const expanded=await playbackNavigation(original);const record=(p)=>({pieceId:'test',instrument:'piano',scorePart:0,input:'touch',timing:{tempos:[{beat:0,value:60,bpm:60,startMs:0}]},durationMs:p.notation.end*1000,reference:p.tracks[0].notes.map(n=>({midi:n.midi,startMs:n.beat*1000,endMs:Math.min(p.notation.end*1000,(n.beat+n.duration)*1000)}))});
 return {rows,recordExpanded:await recitalReferenceLayout(record(expanded)),recordWritten:await recitalReferenceLayout(record(original))};}"""
 for two in (False,True):
  r=p.evaluate(run,{'xml':score(two)});print('Synthetic',two,r,flush=True)
  for mode in ('lesson','recital','player'):assert r['rows'][mode]['visits']==[1,2,3,1,2,4,5]
  assert r['rows']['arcade']['count']==7 and r['recordExpanded']['count']==7 and r['recordWritten']['count']==5,r
 customScore=score(True).replace('<octave>5</octave>','<octave>4</octave>')
 r=p.evaluate(run,{'xml':customScore,'custom':True});print('Custom arcade repeated cut',r,flush=True)
 assert r['rows']['arcade']['count']==7 and r['rows']['arcade']['backing']==5,r
 if len(sys.argv)>3:
  r=p.evaluate(run,{'raw':base64.b64encode(Path(sys.argv[3]).read_bytes()).decode()});print('Private exact score structure:',r,flush=True)
  for mode in ('lesson','recital','player'):assert r['rows'][mode]['count']==68
 b.close();server.shutdown()
