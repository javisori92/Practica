"""Use actual Récords markup/navigation handlers/renderers with synthetic dependencies."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
s=Path('dist/index.html').read_text()
section=s[s.index('<section id="rankingPage"'):s.index('</section></section>',s.index('<section id="rankHistoryPanel"'))+len('</section></section>')]
import re
css='\n'.join(re.findall(r'<style(?:\s[^>]*)?>([\s\S]*?)</style>',s))
# only the real rank functions and UI handlers; use small synthetic profile and chart data
js=s[s.index('function setRankTab('):s.index('const blobLink=',s.index('function setRankTab('))]
start_tab=s.index('const rankTabEntries=')
handlers=s[start_tab:s.index('\n}',s.index('for(const [id,history]',start_tab))+2]
start=s.index("for(const id of ['rankPiece','rankMode','rankInput','rankFlow','rankInstrument','rankHands','rankCriterion','rankTempo','rankDifficulty','rankLevel'])")
events=s[start:s.index('\n',s.index("$('rankScope').addEventListener('change'",start))]
support="""const $=id=>document.getElementById(id);
function item(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n}
const currentUser={id:'u',name:'QA'},profileInstrument='piano',namesByInstrument=new Map([['piano',['','Piano']]]);
const pieces=[{id:'p1',title:'Ejercicio A',diff:'Fácil'},{id:'p2',title:'Ejercicio B',diff:'Avanzado'}];
const now=Date.now(),make=(id,total,recital=false,ev=3)=>({pieceId:id,total,recital,mode:'pulse',input:'touch',part:'Ambas manos',inst:'piano',bpm:80,evaluationVersion:ev,alias:'QA',profileId:'u',when:now,segment:'all',complete:true});
const scores=[make('p1',80),make('p1',99,false,1),make('p2',92),make('p1',95,true)];
const arc=[{code:'AR11-a',title:'Ejercicio A',points:7500,best:1,when:now},{code:'AR11-ac',title:'Ejercicio A',points:8200,best:2,when:now},{code:'AR11-b',title:'Ejercicio B',points:9200,best:1,when:now},{code:'AR9-old',title:'Ejercicio A',points:10000,best:3,when:now}];
const userStore={allResults:()=>({scores,attempts:scores,expression:[]}),read:()=>({profiles:[currentUser]})};
const arcadeRecords=()=>arc,arcadeCatalogRoutes=new WeakMap(),arcadeChart=p=>({code:p.id==='p1'?'AR11-a':'AR11-b',variant:'full',level:p.diff});
window.PracticaArcade={compactChart:c=>c.code==='AR11-a'?{...c,code:'AR11-ac',variant:'compact'}:null};
const PracticaDifficulty={LEVELS:['Fácil','Avanzado'],level:v=>v,arcade:c=>({difficulty:c.level})};
const labels={pulse:'Completa'},entrada={touch:'Táctil'},profileNames={},expressionRecordKey='expression';
let rankSeries=new Map();const storageRows=()=>[],safeGet=()=>scores,expressionRows=()=>[],catalogueIssue=()=>false;
const instrumentForRank=r=>r.inst,instrumentRankLabel=v=>v,scorePoints=v=>Math.round(v*10)+' pts',criterionLabel=r=>r.evaluationVersion===3?'Precisión actual':'Criterio anterior',timingDifficultyKey=()=> 'balanced',scoreTempoKey=()=> 'original',tempoLabel=()=> 'Original',evaluationRevision=r=>r.evaluationVersion,scoringRevision=()=>3,sameRankConfiguration=(a,b)=>a.pieceId===b.pieceId&&a.recital===b.recital&&a.evaluationVersion===b.evaluationVersion,rankCriterionMatches=(r,v)=>v==='all'||(v==='current'?r.evaluationVersion===3:r.evaluationVersion!==3),rankTempoMatches=()=>true,rankDate=v=>new Date(v).toLocaleDateString('es-ES'),evolutionSeries=()=>new Map(),renderEvolution=()=>{$('rankGraph').textContent='Evolución'},rankPredicate=(p,m,i,f,inst)=>r=>(p==='all'||p===r.pieceId)&&(!!r.recital===(f==='recital'));
"""
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox'])
 for w,h in [(390,844),(844,390),(1024,768)]:
  p=b.new_page(viewport={'width':w,'height':h});errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
  p.set_content('<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style><body data-page="ranking"><button data-page="ranking" id="entry">Récords</button>'+section+'<script>'+support+js+handlers+events+"""document.querySelector('#entry').onclick=()=>{$('rankingPage').hidden=false;$('rankFlow').value='lesson';setRankTab(false);ranking({resetInstrument:true})};"""+'</script></body>')
  p.locator('#entry').click();rows=p.locator('#rankList > ol > li');assert rows.count()==2,errors
  assert 'Ejercicio B' in rows.nth(0).inner_text() and '920 pts' in rows.nth(0).inner_text()
  assert '800 pts' in rows.nth(1).inner_text();p.locator('#rankLevel').select_option('Fácil');assert rows.count()==1
  p.locator('[data-rank-flow="recital"]').click();assert rows.count()==1 and '950 pts' in rows.first.inner_text()
  p.locator('[data-rank-flow="arcade"]').click();assert rows.count()==2 and '9200 pts' in rows.first.inner_text();assert '8200 pts' in rows.nth(1).inner_text()
  p.locator('.record-archive summary').click();assert 'AR9-old' in p.locator('.record-archive').inner_text();assert '10.000 pts' not in rows.first.inner_text()
  p.locator('#rankLevel').select_option('Fácil');assert rows.count()==1;assert not p.locator('.record-archive').count()
  p.locator('#rankTabSummary').click();assert p.locator('#rankTopList').is_visible();p.locator('#rankTabHistory').click();assert 'No se conserva una serie' in p.locator('#rankGraph').inner_text();p.locator('#rankTabMarks').click();assert rows.count()==1
  assert p.locator('#rankModalities button').first.bounding_box()['height']>=48
  assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
  assert not errors,errors
  print(f'PASS {w}x{h}: grouped practice/current revision, recital independent, exact Arcade variants/archive, level filter, 48px controls, no page overflow')
 b.close()
