"""Real sample-bank playback and fixed-gain meter, no copyrighted music.
python tests/verify-static-volume-chromium.py URL CHROMIUM"""
from playwright.sync_api import sync_playwright
import sys
xml='<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA volumen fijo</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>120</per-minute></metronome></direction-type><sound tempo="120"/></direction>'
def note(step,octave,chord=False):
 return '<note>'+('<chord/>' if chord else '')+f'<pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'
xml+='<direction><direction-type><dynamics><p/></dynamics></direction-type><staff>1</staff></direction>'+note('C',4)
xml+='<direction><direction-type><dynamics><ff/></dynamics></direction-type><staff>1</staff></direction>'+note('C',4)+note('E',4,True)+note('G',4,True)+note('C',5,True)
xml+='<direction><direction-type><dynamics><p/></dynamics></direction-type><staff>1</staff></direction>'+note('C',4)+note('C',4)
xml+='<backup><duration>16</duration></backup><note><rest measure="yes"/><duration>16</duration><voice>2</voice><staff>2</staff></note></measure></part></score-partwise>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox'])
 for w,h in [(414,896),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA volumen');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#pianoSoundWelcomeKeep').wait_for(timeout=10000);pg.locator('#pianoSoundWelcomeKeep').click()
  # Real MS Basic decoded samples, exact same quiet note before and after a fortissimo chord.
  results=pg.evaluate("""async()=>{const E=PulsoTimbres, O=PracticaOutput;E.setPianoBank('msbasic');const r=[];
   for(const loud of [false,true]){const c=new OfflineAudioContext(2,32000*4,32000),m=O.create({storage:{getItem:k=>k===O.KEY?JSON.stringify({volume:100,automatic:true}):null},navigator:{}});await E.downloadPianoBank(c,'msbasic');
    const p={gain:PulsoPlayback.amplitude(49),sampleVelocity:49,release:.045},f={gain:PulsoPlayback.amplitude(111)/Math.sqrt(4),sampleVelocity:111,release:.045};
    const ev=[{midi:60,on:.2,end:.65,expression:p},{midi:60,on:2.6,end:3.05,expression:p}];
    if(loud)for(const midi of [48,55,64,72])ev.push({midi,on:1,end:2.5,expression:f});
    const rows=ev.map(e=>E.estimateTone(c,{...e,kind:'guide',timbre:'piano'}));const plan=m.preparePerformance(c,rows,{allowBoost:loud,key:'qa'});
    for(const e of ev)E.play(c,e.midi,e.on,e.end-e.on,'guide',false,e.expression,m.output(c),'piano');
    const a=await c.startRendering(),peak=(lo,hi)=>{let p=0;for(let ch=0;ch<a.numberOfChannels;ch++){const d=a.getChannelData(ch);for(let i=Math.round(lo*32000);i<Math.round(hi*32000);i++)p=Math.max(p,Math.abs(d[i]));}return p;};
    r.push({loud,plan,first:peak(.2,.65),last:peak(2.6,3.05),max:peak(0,4)});
   }
   const t=performance.now(),rows=Array.from({length:3000},(_,i)=>({on:i*.12,end:i*.12+.6,segments:[{from:0,to:.1,peak:.24},{from:.1,to:.6,peak:.08}]}));O.estimatePerformance(rows);return {r,analysisMs:performance.now()-t};
  }""")
  for x in results['r']:
   assert x['max']<=.99901 and x['first']>1e-4 and abs(x['first']-x['last'])<.002,x
  assert results['r'][0]['plan']['factor']==1,results
  assert results['r'][1]['max']>results['r'][1]['first']*1.25,results
  print(f'PASS {w}×{h}: real MS Basic p/chord/p fixed output, p before and after equal, no clipping; analysis of 3000 notes {results["analysisMs"]:.1f} ms; {results["r"]}',flush=True)
  # Real Reproductor: instrument the static plan, not actual note timing.
  pg.evaluate("""()=>{const O=PracticaOutput;window.qaPlans=[];window.PracticaOutput={...O,preparePerformance(c,rows,opts){const t=performance.now(),p=O.preparePerformance(c,rows,opts);qaPlans.push({p,key:opts.key,rows:rows.length,ms:performance.now()-t});return p;},prepareMeasuredPerformance(c,analysis,opts){const t=performance.now(),p=O.prepareMeasuredPerformance(c,analysis,opts);qaPlans.push({p,key:opts.key,rows:1,ms:performance.now()-t});return p;}}}""")
  pg.locator('#homePage [data-page="library"]').click();pg.locator('#files').set_input_files({'name':'QA-volume.musicxml','mimeType':'application/xml','buffer':xml.encode()})
  pg.locator('#scoreMetadataDialog').wait_for(timeout=30000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=30000);pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(timeout=30000)
  pg.locator('#playerPlay').click();pg.wait_for_function('qaPlans.length>=1')
  pg.wait_for_timeout(350);pg.locator('#playerPlay').click();pg.locator('#playerPlay').click();pg.wait_for_function('qaPlans.length>=2')
  plans=pg.evaluate('qaPlans');assert plans[0]['rows']>0 and plans[1]['rows']==0 and plans[0]['p']==plans[1]['p'],plans
  print(f'PASS real Reproductor whole-piece normalization, identical cached factor after pause/resume: {plans}',flush=True)
  assert not errors,errors
  pg.close()
 b.close()
