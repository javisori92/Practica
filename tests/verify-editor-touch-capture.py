"""Quantized score editor: independent touch release and iOS callout suppression.
Uses real CDP multi-contact events; audio clock/sound hardware is stubbed."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]/'dist';js=(base/'piano-score-editor.js').read_text();css=(base/'score-editor.css').read_text()
xml='''<score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><note><rest measure="yes"/><duration>16</duration><voice>1</voice><staff>1</staff><type>whole</type></note><backup><duration>16</duration></backup><note><rest measure="yes"/><duration>16</duration><voice>2</voice><staff>2</staff><type>whole</type></note></measure></part></score-partwise>'''
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'''\nwindow.PianoMIDI={supported:()=>false};window.saved=null;
class MockAudio{constructor(){this.anchor=performance.now()/1000;this.destination={};this.state='running'}get currentTime(){return performance.now()/1000-this.anchor}resume(){return Promise.resolve()}close(){return Promise.resolve()}createOscillator(){return {frequency:{value:0},connect(){},start(){},stop(){},disconnect(){}}}createGain(){return {gain:{value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}}}}
window.AudioContext=MockAudio;window.PulsoTimbres={prepareScore:()=>Promise.resolve(),prepare:()=>Promise.resolve(),play:()=>null};</script>'''
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(820,1180)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html)
  p.evaluate('(xml)=>PulsoPianoEditor.open({xml,onSave:async(x,t)=>{saved=x}})',xml);p.locator('.pse-roll-advanced>summary').click();p.locator('.pse-page-entry').filter(has_text='Opciones avanzadas').click();p.locator('.pse-record-button').click();d=p.locator('.pse-record-dialog');d.wait_for();
  d.get_by_role('spinbutton',name='Tempo de grabación · negra/min').fill('240');d.get_by_role('button',name='Comenzar grabación').click();p.wait_for_function("document.querySelector('.pse-record-pulse')?.textContent.startsWith('● Grabando')")
  box=d.locator('.pse-record-keyboard');k1=box.locator('[data-midi="60"]');k2=box.locator('[data-midi="64"]');rects=[k.bounding_box() for k in [k1,k2]];pts=[dict(x=r['x']+r['width']/2,y=r['y']+r['height']*.85,id=i+1) for i,r in enumerate(rects)]
  assert k1.evaluate("e=>getComputedStyle(e).userSelect==='none' && getComputedStyle(e).webkitTouchCallout!=='default'")
  assert box.evaluate("e=>!e.dispatchEvent(new Event('contextmenu',{bubbles:true,cancelable:true})) && !e.dispatchEvent(new Event('selectstart',{bubbles:true,cancelable:true}))")
  cdp=p.context.new_cdp_session(p);cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':pts});p.wait_for_timeout(170);assert k1.evaluate("e=>e.classList.contains('down')") and k2.evaluate("e=>e.classList.contains('down')")
  # Emulate Safari losing a secondary pointer stream while its native touch remains alive.
  k2.evaluate("e=>e.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerType:'touch',pointerId:2}))");p.wait_for_timeout(120);assert k2.evaluate("e=>e.classList.contains('down')")
  cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[pts[1]]});p.wait_for_timeout(250)
  assert not k1.evaluate("e=>e.classList.contains('down')") and k2.evaluate("e=>e.classList.contains('down')")
  cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});p.wait_for_timeout(100)
  assert not k2.evaluate("e=>e.classList.contains('down')")
  d.get_by_role('button',name='Terminar toma').click();assert '2 notas registradas' in d.inner_text(),d.inner_text();d.get_by_role('button',name='Incorporar toma').click();p.wait_for_function("!document.querySelector('.pse-record-dialog')")
  p.locator('.pse-piano-dialog .pse-header .pse-primary').click();p.wait_for_function('saved!==null')
  values=p.evaluate('''()=>{const score=PulsoPianoEditor.parse(saved.xml);let totals=new Map();for(const m of score.measures)for(const n of m.notes.filter(n=>!n.rest))totals.set(n.midi,(totals.get(n.midi)||0)+n.duration/m.div);return [...totals].map(([m,d])=>({m,d})).sort((a,b)=>a.m-b.m)}''')
  print('PASS capture',w,h,values,flush=True);assert [v['m'] for v in values]==[60,64],values;assert values[1]['d']>=values[0]['d']+.5 and values[0]['d']>=.75,values
  assert not errors,errors;p.close()
 b.close()
