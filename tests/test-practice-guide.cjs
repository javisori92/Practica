'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync('dist/index.html','utf8'),read=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a)));
const events=[],silenced=[],elements=new Map();const get=id=>{if(!elements.has(id))elements.set(id,{value:0,attributes:{},hidden:false,classList:{toggle(){return false},add(){},remove(){}},style:{setProperty(){}},addEventListener(){},before(){},setAttribute(k,v){this.attributes[k]=v},getAttribute(k){return this.attributes[k]}});return elements.get(id)};
get('bpm').value=120;let clock=10,wait=()=>Promise.resolve(true);
const audio={state:'running',get currentTime(){return Number(process.hrtime.bigint())/1e9},resume:()=>Promise.resolve()};
const env={audio,clearInterval,setTimeout,clearTimeout,console,$:get,notes:[{midi:60,beat:0,duration:4},{midi:62,beat:4,duration:2}],segment:'all',practiceMeasureMap:()=>({edges:[0,4],end:6}),safeSet:()=>true,flowMode:'lesson',instrumentId:'piano',hearing:null,timeBeat:0,
 document:{createComment:()=>({after(){}}),body:{classList:{toggle(){}}},querySelector:()=>({prepend(){}}),activeElement:null},
 originalClock:()=>({bpm:120,secAt:b=>b/2,beatAt:t=>t*2}),currentBpm:()=>120,cap:(x,a,b)=>Math.max(a,Math.min(x,b)),showTarget(){},draw(){},tell(){},status(s){env.notice=s},session:null,piece:{id:'qa',tracks:[{}]},performance:{now:()=>Date.now(),timeOrigin:0},
 syncPianoReading(){},requestAnimationFrame(){},silence:n=>silenced.push(...n),resetRollEffects(){},updateTransport(){},getAudio:()=>audio,now:()=>clock,ensureAnim(){},
 PulsoTimbres:{prepareScore:()=>wait(),engineFor:()=>'compatible',current:'piano',pianoBank:'msbasic',wait:()=>wait(),analysisReady:async()=>true,preload:async()=>true,activeBank:()=> 'msbasic',estimateTone:(_a,n)=>n},normalizationKey:()=> 'qa-guide',PracticaOutput:{preparePerformance:async()=>null,performancePlan:()=>null},prepareFixedAudio(){},scoreAllowsLift:()=>false,playTone:(m,t,d)=>{const n={m,t,d};events.push(n);return n},
 syncHarmonyControls(){},stopHarmonyPreview(){},audibleNow:()=>clock,window:{PracticaTiming:{outputTime:()=>clock}},playerPlaybackSource:async(p,n)=>n};
const c=vm.createContext(Object.assign(env,{freeBackingActive:()=>false,writtenPedalSpec:()=>null,navigator:{},allPlayer:()=>false,part:0,lessonClock:()=>({bpm:120}),PracticaAccompaniment:require("../dist/piano-accompaniment.js")}));
const scripts=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
vm.runInContext(scripts.find(s=>s.includes("root.PulsoPlayback=Object.freeze")),c);
vm.runInContext(read('function playbackPosition(','function soundingNotes(')+read('function withRoleMix(','function percussionRoleVolume('),c);
vm.runInContext(read('let timbreGuideRequest=0,playerBeat=0,','let playbackSourceOwner=')+read('function boundedGuideStartup(','function updateBeat('),c);
const run=x=>vm.runInContext(x,c);
(async()=>{
 await run('guide()');assert.equal(env.hearing.from,0);assert.equal(run('guidePausedBeat'),null);
 // Use the audible clock, then pause and silence queued scheduled notes.
 env.hearing.nodes.push({queued:true});clock=11.16;run('pauseGuide()');
 assert.equal(env.hearing,null);assert(Math.abs(run('guidePausedBeat')-2)<1e-8);assert(Math.abs(env.timeBeat-2)<1e-8);assert.equal(silenced.length,1);
 clock=20;await run('guide()');assert(Math.abs(env.hearing.from-2)<1e-8);assert.equal(run('guidePausedBeat'),null);
 assert.equal(events.at(-1).m,60);assert(Math.abs(events.at(-1).d-1)<.001,'Resume only remaining duration of held note');
 run('stopGuide()');assert.equal(env.hearing,null);assert.equal(env.timeBeat,0);assert.equal(run('guidePausedBeat'),null);
 let resolve;wait=()=>new Promise(r=>resolve=r);const pending=run('guide()');
 for(let i=0;i<100&&!resolve;i++)await new Promise(r=>setTimeout(r,5));assert.equal(run('guidePreparing'),true);assert.equal(typeof resolve,'function');
 run('pauseGuide()');resolve(true);await pending;assert.equal(env.hearing,null);assert.equal(run('guidePreparing'),false);assert.equal(run('guidePausedBeat'),0);
 run('stopGuide()');assert.equal(run('guidePausedBeat'),null);
 assert.match(h,/id="guideStop"[^>]*hidden/);
 console.log('Practice guide: audible time pause, held-note remainder resume, explicit stop/reset, canceled async preparation remains silent.');
})().catch(e=>{console.error(e);process.exitCode=1});
