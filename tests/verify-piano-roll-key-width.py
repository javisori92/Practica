"""All 88 pitch names stay readable in the slim keyboard at low and high zoom."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]/'dist';js=(base/'piano-score-editor.js').read_text();css=(base/'score-editor.css').read_text()
xml='''<score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><note><rest measure="yes"/><duration>16</duration><voice>1</voice><staff>1</staff><type>whole</type></note><backup><duration>16</duration></backup><note><rest measure="yes"/><duration>16</duration><voice>2</voice><staff>2</staff><type>whole</type></note></measure></part></score-partwise>'''
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'''\nwindow.PianoMIDI={supported:()=>false};window.saved=null;
class MockAudio{constructor(){this.anchor=performance.now()/1000;this.destination={};this.state='running'}get currentTime(){return performance.now()/1000-this.anchor}resume(){return Promise.resolve()}close(){return Promise.resolve()}createOscillator(){return {frequency:{value:0},connect(){},start(){},stop(){},disconnect(){}}}createGain(){return {gain:{value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}}}}
window.AudioContext=MockAudio;window.PulsoTimbres={prepare:()=>Promise.resolve(),play:()=>null};</script>'''
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(844,390),(820,1180),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300);p.set_content(html);p.evaluate('(xml)=>PulsoPianoEditor.open({xml,onSave:async(x,t)=>{}})',xml);g=p.locator('.pse-piano-grid');g.wait_for()
  p.locator('.pse-zoom-axis select').evaluate("e=>{e.value='pitch';e.dispatchEvent(new Event('change',{bubbles:true}))}")
  for value in [65,100,170]:
   p.locator('input[aria-label="Zoom de barras"]').evaluate('(e,v)=>{e.value=v;e.dispatchEvent(new Event("input",{bubbles:true}))}',value);p.wait_for_timeout(40)
   res=g.evaluate("""e=>{const k=e.querySelector('.pse-roll-keyboard'),r=k.getBoundingClientRect(),labels=[...k.querySelectorAll('text')],bad=[];for(const t of labels){const bBox=t.getBBox();if(bBox.x<0||bBox.x+bBox.width>46)bad.push([t.textContent,bBox.x,bBox.width]);}const v=e.querySelector('.pse-roll-timeline').getBoundingClientRect(),h=e.querySelector('.pse-roll-ruler svg').getBoundingClientRect();return {width:r.width,count:labels.length,bad,sync:Math.abs(v.left-h.left)}}""");assert res['width']==46 and res['count']==89 and not res['bad'] and res['sync']<.2,(w,h,value,res)
  print('PASS 88 notes and rest label fit at every vertical zoom',w,h,flush=True);p.close()
 b.close()
