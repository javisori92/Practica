"""Regression for repeated-key visual separation in the production Practice renderer.
Uses a synthetic MusicXML fixture, the real parser/timeline and actual canvas
drawing. The surrounding UI and audio/assessment inputs are isolated.
"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]/'dist'
s=(base/'index.html').read_text()
i=s.index('globalThis.PulsoImport=')
parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
j=s.index('function validMeter(v)')
clock=s[s.rfind('(function(root)',0,j):s.index('</script>',s.index('root.PulsoTimeline=',j))]
roll=s[s.index('let rollContacts=new Map()'):s.index('function reviewScore(r)')]
def note(step,duration,extra='',chord=False):
 return '<note>'+('<chord/>' if chord else '')+f'<pitch><step>{step}</step><octave>4</octave></pitch><duration>{duration}</duration>{extra}</note>'
a=note('C',4)+note('E',4,chord=True)+note('C',4)+note('D',4,'<tie type="start"/>')+note('D',4,'<tie type="stop"/>')
b=note('D',4)+note('F',4)+'<note><rest/><duration>4</duration></note>'+note('F',4)
xml='<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>'+a+'</measure><measure number="2">'+b+'</measure></part></score-partwise>'
harness='''
const $=id=>document.getElementById(id);
const canvas=$('canvas'),ctx=canvas.getContext('2d');
const N=['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'];
let notes=[],piece,part=0,segment='all',instrumentId='piano',hearing=null,guidePausedBeat=null,session=null,flowMode='lesson',timeBeat=0,pianoViewport=null;
const layout=[60,62,64,65].map((m,i)=>({m,c:(i+.5)/4,x:i/4,w:1/4,dark:false}));
const visibleKeys=new Map();
const now=()=>0,currentBpm=()=>120,originalClock=()=>PulsoTimeline.timeline(piece),lessonClock=bpm=>PulsoTimeline.timeline({...piece,bpm});
const targetGroup=()=>null,handForNote=()=> 'right';
globalThis.PracticaAppearance={reduceMotion:()=>true};
let drawn=[];
const actual=ctx.roundRect.bind(ctx);
ctx.roundRect=(x,y,w,h,r)=>{drawn.push({x,y,w,h});return actual(x,y,w,h,r)};
'''
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(320,568),(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
  pg=b.new_page(viewport={'width':w,'height':h})
  ch=max(125,int(h*.63));pg.set_content(f'<canvas id="canvas" width="{w}" height="{ch}"></canvas><div id="keyboard" style="width:{w}px;height:100px"></div>')
  pg.add_script_tag(content=parser+'\n'+clock+'\n'+harness+'\n'+roll+'\npaintCascadeRuler=()=>{};')
  pg.evaluate('''async x=>{piece=await PulsoImport.read(new File([x],'original.musicxml'));notes=piece.tracks[0].notes;
    if(notes.filter(n=>n.midi===62).length!==2||notes.find(n=>n.midi===62).duration!==2)throw Error('Tie was not merged');
  }''',xml)
  result=pg.evaluate('''([w,h])=>{
   const initial=JSON.stringify(notes);let assertions=0;
   // Same-onset unisons share the next distinct attack. In ordinary practice
   // prepNotes deduplicates them, but the renderer also handles raw voices.
   const chord=[{midi:60,beat:0,duration:1},{midi:60,beat:0,duration:1},{midi:64,beat:0,duration:1},{midi:60,beat:1,duration:1}];
   const r=cascadeRepeatAttacks(chord);
   if(r.get(chord[0])!==1||r.get(chord[1])!==1||r.has(chord[2])||r.has(chord[3]))throw Error('Unison attack index');
   const replacement=[chord[0],chord[2]];
   if(cascadeRepeatAttacks(replacement).has(chord[0]))throw Error('Stale cache on new prepared note set');
   for(const zoom of [60,100,150]){
    cascadeZoom=zoom;const {strike,unit}=cascadeTimeGeometry(h,zoom);
    for(const beat of [0,1.3,3,4,5.5]){
     drawn=[];timeBeat=beat;session={level:'pulse',clock:lessonClock(120),step:0};drawRoll(w,h);
     const expected=notes.filter(n=>n.beat+n.duration>=beat-(h-strike+7)/unit&&n.beat<=beat+(strike+2)/unit);
     if(drawn.length!==expected.length)throw Error('Unexpected drawn note count '+drawn.length+' '+expected.length);
     expected.forEach((n,i)=>{
       const d=drawn[i],attack=strike-(n.beat-beat)*unit;
       if(Math.abs(d.y+d.h-attack)>1e-6)throw Error('Attack moved');
       const standard=Math.max(1,n.duration*unit-Math.min(2,n.duration*unit*.16));
       const next=notes.find(x=>x.midi===n.midi&&x.beat>n.beat+1e-8);
       const gap=next?(next.beat-n.beat)*unit-d.h:null;
       if(next&&Math.abs(n.beat+n.duration-next.beat)<1e-8){
        const want=Math.max(Math.min(2,n.duration*unit*.16),Math.min(5,.08*unit,n.duration*unit*.25,(next.beat-n.beat)*unit*.28,n.duration*unit*.28));
        if(Math.abs(gap-want)>1e-6)throw Error('Repeat gap '+gap+' expected '+want);
       }else if(Math.abs(d.h-standard)>1e-6)throw Error('Natural note length changed');
       assertions++;
     });
    }
   }
   if(JSON.stringify(notes)!==initial)throw Error('Music data changed');
   return assertions;
  }''',[w,ch])
  assert result>20,result
  print(f'PASS {w}×{h}: {result} canvas note bounds; repeated chord key, natural rests, merged ties, all zooms; unchanged onsets and durations')
  pg.close()
 b.close()
