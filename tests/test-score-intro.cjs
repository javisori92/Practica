'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync('dist/index.html','utf8'),read=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a)));
const ui=new Map(),$=id=>ui.get(id)??ui.set(id,{textContent:'',hidden:true,dataset:{},focus(){},handlers:{},addEventListener(e,fn){this.handlers[e]=fn}}).get(id);
let starts=[],stops=0,clear=0,statusText='',readyState='ready';
const context={$,String,view:'staff',PulsoEngrave:{readiness:()=>readyState,open(){readyState='pending'}},document:{body:{classList:{contains:()=>false}},addEventListener(){}},safeGet:(_k,f)=>f,piece:{id:'demo',title:'Sonatina',subtitle:'I. Andante',composer:'M. Pérez'},session:null,
 part:0,level:'notes',input:'touch',segment:'all',page:'practice',introAwaiting:null,stopGuide:()=>stops++,restartView(){},setFocus(){},
 clearKeys:()=>clear++,status:s=>statusText=s,ensureScoreMetadata:()=>Promise.resolve(),
 start:options=>starts.push(options),cancelSession:()=>context.hideScoreIntro()};
vm.createContext(context);vm.runInContext(read('function paintScoreIntro(','function runSession('),context);
for (const input of ['touch','mic','midi']){
 context.input=input;
 starts=[];context.presentScoreIntro(input==='midi');
 assert.equal(context.introAwaiting.input,input);
 assert.equal($('scoreIntro').hidden,false);assert.equal($('scoreIntroTitle').textContent,'Sonatina');
 assert.equal($('scoreIntroSubtitle').textContent,'I. Andante');assert.equal($('scoreIntroAuthor').textContent,'M. Pérez');
 assert.equal($('scoreIntroSubtitle').hidden,false);assert.equal($('scoreIntroAuthor').hidden,false);
 // Waiting never starts audio or the musical clock: no scheduled timer.
 assert.equal(starts.length,0);assert.match(statusText,/toca para comenzar/);
 // Explicit activation only; double presses do not start twice.
 $('scoreIntroStart').handlers.click();$('scoreIntroStart').handlers.click();
 assert.equal(starts.length,1);assert.equal(starts[0].introAccepted,true);assert.equal(starts[0].recital,input==='midi');
 assert.equal($('scoreIntro').hidden,true);assert.equal(context.introAwaiting,null);
}
context.piece={id:'demo2',title:'Estudio',subtitle:'',composer:''};
context.presentScoreIntro(false);assert.equal($('scoreIntroSubtitle').hidden,true);assert.equal($('scoreIntroAuthor').hidden,true);
$('scoreIntroCancel').handlers.click();starts=[];context.continueFromScoreIntro();assert.equal(starts.length,0,'cancelled intro may never start playback');
readyState='pending';context.presentScoreIntro(false);assert.equal($('scoreIntroStart').disabled,true);assert.match($('scoreIntroStatus').textContent,/Preparando/);context.continueFromScoreIntro();assert.equal(starts.length,0);
readyState='error';context.refreshScoreIntroReadiness();assert.equal($('scoreIntroRetry').hidden,false);context.continueFromScoreIntro();assert.equal(starts.length,0);
$('scoreIntroRetry').handlers.click();assert.equal(readyState,'pending');
readyState='ready';assert.equal(context.refreshScoreIntroReadiness(),true);assert.equal($('scoreIntroStart').disabled,false);context.continueFromScoreIntro();assert.equal(starts.length,1);
context.view='roll';readyState='pending';context.presentScoreIntro(false);assert.equal($('scoreIntroStart').disabled,false,'waterfall does not depend on engraving');context.hideScoreIntro();
assert.match(h,/function cancelSession\([^)]*\)\{\s*clearPerformancePause\(\);hideScoreIntro\(\);clearPendingResult\(\)/);
assert.match(h,/if\(!options\.introAccepted\)\{presentScoreIntro\(recital\);return\}[\s\S]*?const a=getAudio/);
assert.match(h,/runSession\(s,track,met\);\s*\}\s*function expressionPhase/);
assert.match(h,/s\.calAt=null;\s*runSession\(s,piece\.tracks\[part\],s\.met\)/);
assert.doesNotMatch(h,/introUntil|advanceScoreIntro/,'no automatic time-based gate');
assert.match(h,/if\(!s\|\|s\.paused\|\|s\.pending\|\|s\.done/);
assert.match(h,/introAwaiting\|\|preparingIntroStart\)return/);
assert.match(h,/s\.countAt=now\(\)\+\.20/,'count-in anchored only after explicit start and preparation');
assert.match(h,/id="scoreIntroStart">Toca para comenzar/);
const css=fs.readFileSync('dist/score-intro.css','utf8');
assert.match(css,/position:fixed;inset:0;z-index:20;display:grid;place-items:center/);
assert.match(css,/pointer-events:auto/);
assert.match(css,/prefers-reduced-motion/);
console.log('Presentación manual: espera sin iniciar audio, metadatos, pulsación única, pulso diferido, entradas y cancelación comprobados.');
