'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(require.resolve('../dist/piano-arcade.js'),'utf8');
const read=(l,r)=>src.slice(src.indexOf(l),src.indexOf(r,src.indexOf(l)));
let closed=0,modals=0,stopped=0,focused=0;const controls={};
const $=id=>controls[id]??=(id==='arcadeExit'?{setAttribute(){},querySelector(){return {setAttribute(){}}}}:{showModal(){modals++},focus(){focused++}});
const ctx=vm.createContext({chart:{notes:[]},d:{open:true,close(){closed++},dataset:{}},mode:'lobby',promptState:null,interruption:null,pausedAt:null,starting:false,$,audio:{suspend(){return Promise.resolve()}},epoch:0,current:()=>1,scoreTime:t=>t,outputClockHealthy:()=>true,notify(){},diagLog(){},game:{tick(){}},feedback(){},clearInterval(){},cancelAnimationFrame(){},timer:null,frame:null,stop(){stopped++},checkWidth(){},syncOrientation(){}});
vm.runInContext(read("let closeTarget='catalog';",'function ranks(')+read('function guardClock(','function stop()')+read('function pauseChoices(','function cancelAction()'),ctx);
ctx.show('lobby');assert.equal(controls.arcadeLibraryBack.hidden,false);ctx.closeTo('catalog');assert.equal(closed,1);ctx.askAction('exit',null);assert.equal(closed,2);assert.equal(modals,0);assert.equal(vm.runInContext('closeTarget',ctx),'home');
ctx.show('result');assert.equal(controls.arcadeLibraryBack.hidden,true);ctx.askAction('exit',null);assert.equal(closed,3);assert.equal(modals,0);
ctx.show('playing');assert.equal(controls.arcadeLibraryBack.hidden,true);ctx.askAction('exit',null);assert.equal(closed,3);assert.equal(modals,1);assert.equal(ctx.promptState.action,'exit');
ctx.promptState=null;ctx.pausedAt=null;ctx.askAction('restart',null);assert.equal(modals,2);assert.equal(ctx.promptState.action,'restart');
assert.equal(stopped,0);
assert.match(src,/\$\('arcadeBack'\)\.onclick=\(\)=>closeTo\('catalog'\)/);
console.log('PASS back visible only in lobby; result retains Choose another score, no confirmation lobby/result, playing protected.');

// Device-scoped debug preference and catalog marks follow the automatic variant.
const html=fs.readFileSync('dist/index.html','utf8');
assert.match(html,/id="settingsArcadeDebug" type="checkbox"/);
assert.match(html,/readDebug:arcadeDebugEnabled/);
const prefs=html.slice(html.indexOf('function arcadeDebugEnabled()'),html.indexOf('function micSettingsSnapshot()'));
const kv=new Map(),storage={getItem:k=>kv.get(k)||null,setItem:(k,v)=>kv.set(k,v),removeItem:k=>kv.delete(k)};
const pctx=vm.createContext({localStorage:storage});vm.runInContext(prefs,pctx);
assert.equal(pctx.arcadeDebugEnabled(),false);assert.equal(pctx.saveArcadeDebug(true),true);assert.equal(pctx.arcadeDebugEnabled(),true);assert.equal(pctx.saveArcadeDebug(false),true);assert.equal(pctx.arcadeDebugEnabled(),false);
const cat=html.slice(html.indexOf('function arcadeCatalogCharts(p,'),html.indexOf('const arcadeCatalogRoutes'));
const full={code:'full'},compact={code:'compact'};let phone=true;const cctx=vm.createContext({window:{},arcadePlayable:p=>p,arcadeChart:()=>full,arcade:null,PracticaArcade:{defaultInput:()=>'touch',inputCapacity:()=>phone?12:null,deviceChart(chart,n){return (n&&this.compactChart(chart,n))||chart},compactChart:()=>compact}});vm.runInContext(cat,cctx);
assert.deepEqual(Array.from(cctx.arcadeCatalogCharts({}),x=>x.code),['compact']);phone=false;assert.deepEqual(Array.from(cctx.arcadeCatalogCharts({}),x=>x.code),['full']);phone=true;cctx.PracticaArcade.compactChart=()=>null;assert.deepEqual(Array.from(cctx.arcadeCatalogCharts({}),x=>x.code),['full']);
assert.match(src,/id="arcadeDebugOption" hidden/);assert.doesNotMatch(src,/id="arcadeRegisterMode"/);
console.log('PASS device debug defaults off, persists explicit setting, selected record variant only, compact choice removed.');
