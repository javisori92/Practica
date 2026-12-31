"""Synthetic multi-instrument exercise through the real Arcade chart and start/sound callbacks.
No external musical work or audio; scheduling is captured using a deterministic audio clock.
"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(sys.argv[2] if len(sys.argv)>2 else 'dist').resolve()
fallback=Path(sys.argv[3]).resolve() if len(sys.argv)>3 else base
read=lambda f:(base/f if (base/f).exists() else fallback/f).read_text()
s=read('index.html')
def script_at(marker):
 i=s.index(marker);return s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
playback=script_at('root.PulsoPlayback=')
i=s.index('function validMeter(v)'); clock=s[s.rfind('(function(root)',0,i):s.index('</script>',s.index('root.PulsoTimeline=',i))]
back=s[s.index('function baseAccompanimentTracks('):s.index('// Temporary role is tied')]
chart=s[s.index('function arcadeSources(p)'):s.index('// The catalogue shows only marks')]
mount=s[s.index('if(currentUser&&window.PracticaArcade)arcade=window.PracticaArcade.mount('):s.index('\n\nif(currentUser&&profileInstrument',s.index('if(currentUser&&window.PracticaArcade)arcade=window.PracticaArcade.mount('))]
js=read('piano-arcade.js');marker=' function updateRecordHud(points){';assert marker in js;js=js.replace(marker," window.qa.start=()=>start;window.qa.chart=()=>chart;window.qa.metrics=()=>game?.metrics();window.qa.schedule=schedule;window.qa.down=down;window.qa.up=up;\n"+marker)
engine=script_at('/* Local sample playback.');# Instrument-bank core, no downloads; compare gain estimation in its no-sample branch.
css=read('piano-arcade.css')
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:16px system-ui}'+css+'</style><script>'+playback+'\n'+clock+'\n'+read('piano-accompaniment.js')+'\n'+read('ensemble-mix.js')+'\n'+read('voice-track.js')+'\n'+read('arcade-sequencer.js')+'\n'+read('piano-midi.js')+'\n'+js+'\n'+engine+'</script>'
setup='''window.qa={now:0,calls:[],estimates:[],prepared:[],alerts:[]};const currentUser={id:'qa',name:'QA'},profileInstrument='flute',namesByInstrument=new Map([['flute',['flute','Flauta',null,null,0]]]);const pieces=[],page='home',flowMode='arcade';const $=id=>document.getElementById(id);const sourcePitchTranspose=(_p,t)=>t.transpose||0;const prefs={arcadeEffects:false,arcadeRecords:[]};const userStore={prefs:()=>prefs,read:()=>({profiles:[currentUser]}),setPrefs:()=>{}};const instrumentPrefs=()=>prefs;const arcadeDebugEnabled=()=>false,tell=m=>qa.alerts.push(m),releaseTone=()=>{},silence=()=>{},rememberArcadePiece=()=>{},rememberLibraryPiece=()=>{},go=()=>{},renderLibrary=()=>{};const ctx={state:'running',destination:{},get currentTime(){return qa.now},resume(){return Promise.resolve()}};const getAudio=()=>ctx,prepareFixedAudio=(_a,k,es,r)=>{qa.fixed={k,es,r}};window.PracticaOutput={output:()=>ctx.destination,livePerformance:()=>{}};window.PracticaTiming={outputTime:a=>a.currentTime};const realTimbres=window.PulsoTimbres;window.PulsoTimbres={select:()=>{},pianoBank:'msbasic',engineMode:'compatible',prepareScore:async(a,keys)=>{qa.prepared=keys},analysisReady:async()=>{},estimateTone:(a,e)=>{qa.estimates.push(e);return realTimbres.estimateTone(a,e)}};const playTone=(m,t,d,k,id,e,timbre)=>{qa.calls.push({m,t,d,k,id,e,timbre});return {o:{stop(){}}}};
'''+back+chart+mount+'''
qa.audioCore=realTimbres;qa.api=arcade;
const n=(id,beat,midi,duration)=>({sourceEventId:id,beat,midi,duration,playback:{velocity:88}});
const source={sourceTrackId:'melody',name:'Flute',xmlPart:'P1',soundInstrument:'flute',notes:[n('a',0,72,.5),n('b',.5,74,.5),n('c',1,76,1),n('d',3,77,1)]};
const bass={sourceTrackId:'bass',name:'Cello',xmlPart:'P2',soundInstrument:'cello',notes:[n('z',0,43,4)]};
const brass={sourceTrackId:'brass',name:'Trumpet',xmlPart:'P3',soundInstrument:'trumpet',notes:[n('t',1,79,1),n('u',3,81,1)]};
const guide={sourceTrackId:'custom',name:'Arcade',xmlPart:'P4',soundInstrument:'piano',notes:[n('x',0,60,1),n('y',1,64,1)]};
const piece={tracks:[source,bass,brass,guide],bpm:120,meter:[4,4],title:'Synthetic exercise',notation:{measureStarts:[0,4],end:4}};
const rows=[source,bass,brass].map(t=>({id:t.sourceTrackId,notes:t.notes.map(n=>({...n,cuts:[{trackId:t.sourceTrackId,eventId:n.sourceEventId,midi:n.midi,start:n.beat,end:n.beat+n.duration,lo:n.beat,hi:n.beat+n.duration}]}))}));
const a=PracticaArcadeSequencer.associateLinks(guide.notes.map((n,i)=>({...n,originTrackId:i?'brass':'melody'})),rows);if(a.unresolved.length)throw Error('fixture unresolved');
const cfg=PracticaVoiceTrack.sourceConfig(piece,3,'custom',a.cuts,a.links);qa.manual=arcadeChart({...piece,arcadePrincipal:cfg});const automatic={...piece,tracks:[source,bass,brass]};qa.auto=arcadeChart({...automatic,arcadePrincipal:PracticaVoiceTrack.sourceConfig(automatic,0)});
qa.open=k=>{qa.api.open(qa[k]);qa.calls=[];qa.estimates=[];};qa.open('manual');
'''
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':1440,'height':900});errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html)
 p.evaluate('()=>{'+setup+'}');assert p.locator('#arcadeTimbre').inner_text()=='Timbre: Piano'
 assert p.evaluate('qa.manual.backing.every(n=>n.sourceEventId!=="a"&&n.sourceEventId!=="b"&&n.sourceEventId!=="t")&&qa.manual.backing.some(n=>n.sourceEventId==="d"&&n.timbre==="flute")&&qa.manual.backing.some(n=>n.sourceEventId==="z"&&n.timbre==="cello")&&qa.manual.backing.some(n=>n.sourceEventId==="u"&&n.timbre==="trumpet")')
 p.locator('#arcadeStart').click();p.locator('#tuneBegin').click(timeout=45000);p.locator('#arcadeGame').wait_for();p.evaluate('qa.now=qa.start();qa.schedule()');p.evaluate('qa.down("wrong",61,null,null,{at:0,rawAt:0});qa.up("wrong",null,{at:0,rawAt:0})');assert p.evaluate('qa.calls.filter(x=>x.k==="key").length===0')
 p.evaluate('qa.down("hit",60,null,null,{at:0,rawAt:0})');hits=p.evaluate('qa.calls.filter(x=>x.k==="key").map(x=>[x.m,x.timbre,x.e.note.timbre])');assert hits==[[72,'piano','flute'],[74,'piano','flute']],hits
 assert p.evaluate('qa.calls.some(x=>x.k==="arcade-backing"&&x.timbre==="cello")');assert p.evaluate('qa.estimates.filter(x=>x.kind==="key").every(x=>x.timbre==="piano")');assert p.evaluate('qa.estimates.some(x=>x.kind==="arcade-backing"&&x.timbre==="cello")')
 p.evaluate('qa.now=qa.start()+.49;qa.up("hit",null,{at:.49,rawAt:.49});qa.now=qa.start()+.5;qa.down("second",64,null,null,{at:.5,rawAt:.5})');assert p.evaluate('qa.calls.some(x=>x.k==="key"&&x.m===79&&x.timbre==="piano"&&x.e.note.timbre==="trumpet")');p.evaluate('qa.now=qa.start()+1;qa.up("second",null,{at:1,rawAt:1});qa.now=qa.start()+qa.chart().duration+1');p.locator('#arcadeResult').wait_for();p.locator('#arcadeBack').click();p.evaluate('qa.open("auto")');assert p.locator('#arcadeTimbre').inner_text()=='Timbre: Piano';p.locator('#arcadeStart').click();p.locator('#tuneBegin').click(timeout=45000);p.locator('#arcadeGame').wait_for();p.evaluate('qa.now=qa.start();qa.schedule();qa.down("hit",72,null,null,{at:0,rawAt:0})');assert p.evaluate('qa.calls.filter(x=>x.k==="key").some(x=>x.m===72&&x.timbre==="piano")')
 # Real full-bank dispatch, with a stub synth to verify the exact program and gain without loading samples.
 native=p.evaluate('''async()=>{const t=qa.audioCore,c={},calls=[];window.PracticaMSBasic={prepare:async()=>true,ready:()=>true,supports:()=>true,play:(_ctx,o)=>{calls.push(o);return {}}};t.setEngineMode('complete',c);await t.prepare(c,'piano');const e={note:{playback:{velocity:88}},gain:1,mixEnvelope:[{at:0,gain:.9}]};t.play(c,72,0,1,'key',false,e,{},'piano');t.play(c,43,0,1,'arcade-backing',false,e,{},'cello');t.play(c,43,0,1,'guide',false,e,{},'cello');t.setEngineMode('compatible',c);return calls.map(o=>[o.program,o.note,o.gain,o.mixEnvelope[0].gain])}''');assert native==[[0,72,.59,.9],[42,43,.52,.9],[42,43,.47,.9]],native
 # Actual compatible sample-engine gain estimator, same neutral dynamics.
 gains=p.evaluate('''()=>{const t=qa.audioCore,c={},e={midi:60,on:0,end:1,expression:{gain:1}},a=(kind,timbre)=>t.estimateTone(c,{...e,kind,timbre}).peak;return {piano:a('key','piano'),guidePiano:a('guide','piano'),guideCello:a('guide','cello'),arcadePiano:a('arcade-backing','piano'),arcadeCello:a('arcade-backing','cello')}}''');assert abs(gains['piano']-.59*.7)<1e-8;assert abs(gains['arcadePiano']-.52*.7)<1e-8;assert abs(gains['arcadeCello']-.52*.7)<1e-8;assert abs(gains['guidePiano']-.47*.7)<1e-8;assert abs(gains['guideCello']-.38*.7)<1e-8
 assert p.evaluate('''()=>{const A=PracticaAccompaniment,G=PracticaArcade,ev=[{on:0,end:8,note:{midi:43},gain:.7}],mel=[{at:0,end:1},{at:4,end:5}],n=G.mixArcadeBacking(ev,mel)[0],old=A.mixPlayback(ev,mel)[0];return A.mixValue(n.mixEnvelope,.5)===.9&&A.mixValue(n.mixEnvelope,2)===1&&A.mixValue(old.mixEnvelope,.5)===A.MIX_DUCK&&A.mixValue(old.mixEnvelope,2)===A.MIX_GAP&&n.gain===.7}''')
 assert not errors,errors;print('PASS linked and automatic Arcade use piano, original cut/background identities, hit gate and static gain profile',gains);b.close()
