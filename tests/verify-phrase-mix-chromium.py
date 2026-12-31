"""Actual MS Basic sample playback and real Reproductor role separation.
Run: python tests/verify-phrase-mix-chromium.py URL CHROMIUM"""
from playwright.sync_api import sync_playwright
import sys
xml='<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA mezcla por frase</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>120</per-minute></metronome></direction-type><sound tempo="120"/></direction>'
def note(step,octave,d,staff=1):
 return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>{d}</duration><voice>{staff}</voice><type>{"quarter" if d==4 else "half"}</type><staff>{staff}</staff></note>'
xml+=note('C',5,4)+note('E',5,4)+'<note><rest/><duration>8</duration><voice>1</voice><type>half</type><staff>1</staff></note><backup><duration>16</duration></backup>'+note('C',3,4,2)+note('E',3,4,2)+note('G',3,4,2)+note('C',3,4,2)+'</measure></part></score-partwise>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox'])
 for w,h in [(414,896),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA mezcla');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#pianoSoundWelcomeKeep').wait_for(timeout=10000);pg.locator('#pianoSoundWelcomeKeep').click()
  q=pg.evaluate("""async()=>{const A=PracticaAccompaniment,T=PulsoTimbres,r=[];const lead=[{beat:0,duration:.5},{beat:1.8,duration:.7}],row=A.mixBacking([{midi:48,beat:0,duration:3.8}],lead,b=>b)[0],expr={gain:.5,sampleVelocity:88,release:.045};
   for(const role of [false,true]){const c=new OfflineAudioContext(2,32000*4,32000);await T.downloadPianoBank(c,'msbasic');const e=role?{...expr,mixEnvelope:row.mixEnvelope}:expr;
    const estimate=T.estimateTone(c,{midi:48,on:0,end:3.8,kind:role?'accomp:piano':'guide',timbre:'piano',expression:e});
    T.play(c,48,0,3.8,role?'accomp:piano':'guide',false,e,c.destination,'piano');
    const buf=await c.startRendering(),x=buf.getChannelData(0),rms=(lo,hi)=>{let sum=0;for(let i=Math.round(lo*32000);i<Math.round(hi*32000);i++)sum+=x[i]*x[i];return Math.sqrt(sum/Math.round((hi-lo)*32000));};r.push({estimate,rms:[rms(.12,.32),rms(1.0,1.2),rms(1.9,2.1)],peak:A.mixPeak(row.mixEnvelope,1,1.1)});
   }return r;}""")
  ratios=[q[1]['rms'][i]/q[0]['rms'][i] for i in range(3)]
  assert abs(ratios[0]-10**(-3.5/20))<.003 and abs(ratios[1]-.88)<.003 and abs(ratios[2]-10**(-3.5/20))<.003,ratios
  assert q[1]['estimate']['segments'][0]['peak']<q[0]['estimate']['segments'][0]['peak']
  print(f'PASS {w}×{h}: real sample signal ratios melody/gap/melody {ratios}; normalization estimates mixed gain',flush=True)
  pg.evaluate("""()=>{const T=PulsoTimbres;window.qaRole=[];window.PulsoTimbres={...T,play(...args){if(args[4]==='guide')qaRole.push({midi:args[1],mix:args[6]?.mixEnvelope||null,originalGain:args[6]?.gain});return T.play(...args);}};const O=PracticaOutput;window.qaPlan=[];window.PracticaOutput={...O,prepareMeasuredPerformance(...args){const p=O.prepareMeasuredPerformance(...args);qaPlan.push(p);return p;},preparePerformance(...args){const p=O.preparePerformance(...args);qaPlan.push(p);return p;}}}""")
  pg.locator('#homePage [data-page="library"]').click();pg.locator('#files').set_input_files({'name':'QA-mix.musicxml','mimeType':'application/xml','buffer':xml.encode()})
  pg.locator('#scoreMetadataDialog').wait_for(timeout=30000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=30000);pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(timeout=30000)
  pg.locator('#playerPlay').click();pg.wait_for_function('qaRole.length>=6',timeout=20000)
  arr=pg.evaluate('qaRole');assert any(x['midi']<60 and x['mix'] for x in arr) and any(x['midi']>60 and not x['mix'] for x in arr),arr
  pg.wait_for_timeout(200)
  plans=pg.evaluate('qaPlan');assert len(plans)==1,plans
  print(f'PASS {w}×{h}: Reproductor actual 6 notes, accompaniment role only on LH, main RH original, one fixed master plan.',flush=True)
  assert not errors,errors
  pg.close()
 b.close()
