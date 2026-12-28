"""Synthetic tied piano chords, actual native filled-curve collisions and editor score view."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from xml.etree import ElementTree as ET
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
partlist='<part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list>'
def note(step,chord,kind,voice):
 return '<note>'+('<chord/>' if chord else '')+f'<pitch><step>{step}</step><octave>4</octave></pitch><duration>16</duration><tie type="{kind}"/><voice>{voice}</voice><type>whole</type><staff>1</staff><notations><tied type="{kind}"/></notations></note>'
def bars(steps,voices):
 for kind in ['start','stop']:
  content=''
  for j,step in enumerate(steps):
   if j and voices[j]!=voices[j-1]:content+='<backup><duration>16</duration></backup>'
   content+=note(step,j and voices[j]==voices[j-1],kind,voices[j])
  content+='<backup><duration>16</duration></backup><note><rest measure="yes"/><duration>16</duration><voice>4</voice><type>whole</type><staff>2</staff></note>'
  yield content

def score(groups):
 rows=[m for steps,voices in groups for m in bars(steps,voices)]
 return '<score-partwise version="4.0">'+partlist+'<part id="P1">'+''.join(f'<measure number="{i+1}">'+(attrs if i==0 else '')+m+'</measure>' for i,m in enumerate(rows))+'</part></score-partwise>'
groups=[(steps,voice) for steps in ['CDE','EFG','CDG','CEF','CEG','EGA'] for voice in [(1,1,1),(1,1,2),(2,2,1),(2,1,1),(1,2,2),(1,2,3)]]
xml=score(groups);plain=score([('CEG',(1,1,1))])
CHECK=r'''async ({xml,plain})=>{
 const E=PracticaTieEngraving, draw=async text=>{const keep=window.PracticaTieEngraving;window.PracticaTieEngraving=null;try{return await PulsoEngrave.draftLayout(text,true)}finally{window.PracticaTieEngraving=keep;}};
 const raw=await draw(xml),before=E.collisions(raw);if(before.length!==5)throw Error('expected native crossings '+before.length);
 const plan=E.plan(xml,raw,before);if(plan.changed!==5)throw Error('exact groups '+plan?.changed);
 const parser=x=>new DOMParser().parseFromString(x,'application/xml'),ser=new XMLSerializer(),original=parser(xml),revised=parser(plan.xml);
 const added=[...revised.querySelectorAll('tied[orientation]')];if(added.length!==30)throw Error('unexpected orientation count '+added.length);for(const n of added)n.removeAttribute('orientation');if(ser.serializeToString(original)!==ser.serializeToString(revised))throw Error('source semantics changed');
 const playback=x=>PulsoPianoEditor.draftPlayback(PulsoPianoEditor.parse(x)).notes.map(n=>[n.midi,n.voice,n.staff,n.beat,n.end]);if(JSON.stringify(playback(xml))!==JSON.stringify(playback(plan.xml)))throw Error('playback changed');
 // Authored positioning/direction is a reason to protect the entire group,
 // even if its native ties had already collided.
 const protectedDoc=parser(xml);protectedDoc.querySelector('part > measure:nth-child(27) tied').setAttribute('orientation','over');protectedDoc.querySelector('part > measure:nth-child(27) tied').setAttribute('default-y','8');const protectedPlan=E.plan(ser.serializeToString(protectedDoc),raw,before);if(protectedPlan.changed!==4)throw Error('protected authored group was changed');const protectedOut=parser(protectedPlan.xml);if(protectedOut.querySelectorAll('part > measure:nth-child(27) tied[orientation]').length!==1||protectedOut.querySelector('part > measure:nth-child(27) tied').getAttribute('default-y')!=='8')throw Error('authored hint lost');
 let draws=0;const fix=await E.repair(xml,raw,x=>{draws++;return draw(x)});if(draws!==1||E.collisions(fix).length!==0||fix.measures.length!==raw.measures.length)throw Error('native repair '+draws+' '+E.collisions(fix).length);
 const simple=await draw(plain);draws=0;const unchanged=await E.repair(plain,simple,x=>{draws++;return draw(x)});if(draws!==0||unchanged!==simple||E.collisions(simple).length!==0)throw Error('unnecessary rerender of clear same-voice chord');
 function crop(l){const svg=PulsoEngrave.draftContinuous(l).svg,m=l.measures[26],n=l.measures[27],staff=l.systems[0].lines,x=m.x-20,w=n.x+n.sx-x+20,y=staff[0].y-35,h=staff[4].y-y+85;svg.setAttribute('viewBox',[x,y,w,h].join(' '));svg.setAttribute('width','900');svg.setAttribute('height',String(900*h/w));svg.setAttribute('style','display:block;width:900px;height:auto;max-width:none;');return ser.serializeToString(svg);}
 return {before:before.length,after:E.collisions(fix).length,paths:raw.pages[0].querySelectorAll('path.TieSegment').length,original:crop(raw),repaired:crop(fix)};
}'''
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio']);p=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(f'http://127.0.0.1:{server.server_port}/');p.wait_for_function('!!window.PracticaTieEngraving&&!!window.PulsoEngrave?.draftLayout')
 r=p.evaluate(CHECK,{'xml':xml,'plain':plain});print('PASS native 108 ties, actual filled crossings',r['before'],'→',r['after'],'one bounded rerender, no rerender clear chords, authored hints and playback retained',flush=True)
 for name,key in [('before','original'),('after','repaired')]:
  shot=b.new_page(viewport={'width':940,'height':450});shot.set_content('<html><body style="background:white;margin:20px">'+r[key]+'</body></html>');shot.locator('svg').screenshot(path='/tmp/p182-ties-'+name+'.png');shot.close()
 # Actual visible editor notation view uses the same repair, not a standalone
 # SVG-only demonstration. The original source is not rewritten.
 p.evaluate('x=>PulsoPianoEditor.open({xml:x,onSave:async()=>{}})',xml);d=p.locator('.pse-piano-dialog[open]');d.wait_for(timeout=40000)
 d.get_by_role('button',name='Partitura',exact=True).click();svg=d.locator('.pse-native-staff svg');svg.wait_for(timeout=40000)
 actual=svg.evaluate('svg=>PracticaTieEngraving.collisions({pages:[svg]})?.length');assert actual==0,actual
 assert not errors,errors;print('PASS actual editor continuous score view, no overlapping native ties',flush=True);b.close()
server.shutdown()
