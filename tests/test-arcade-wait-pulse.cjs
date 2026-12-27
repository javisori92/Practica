'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const A=require('../dist/piano-arcade.js');
const html=fs.readFileSync('dist/index.html','utf8'),ctx=vm.createContext({});
vm.runInContext(html.slice(html.lastIndexOf('(function(root)',html.indexOf('function validMeter(v)')),html.indexOf('</script>',html.indexOf('root.PulsoTimeline='))),ctx);
const timeline=ctx.PulsoTimeline.timeline;
const note=(beat,duration=1,midi=60)=>({beat,duration,midi});
const piece={title:'Synthetic pulse',bpm:120,meter:[4,4],notation:{measureStarts:[0,4,8,12,16,20]}};
const chart=(p,ns)=>A.challenge(p,ns,[],timeline(p)),times=c=>A.waitPulseTimes(c).map(p=>Math.round(p.at*1e6)/1e6);
let c=chart(piece,[note(0,2),note(7,2),note(16,1)]);
assert.deepEqual(times(c),[-2,-1.5,-1,-.5,6,6.5,7,7.5]); // only measure 4 is completely silent; note crosses barline
let ps=A.waitPulseTimes(c);
assert.equal(A.waitingPulse(ps,1.08),0);assert.equal(A.waitingPulse(ps,6),0);
assert.ok(A.waitingPulse(ps,6.065)>.9);assert.equal(A.waitingPulse(ps,6.29),0);
assert.ok(A.waitingPulse(ps,6.565)<A.waitingPulse(ps,6.065));assert.ok(A.waitingPulse(ps,-.47)>.3);
c=chart({...piece,notation:{measureStarts:[0,1,5,9,13,16]},tempi:[{beat:0,value:120},{beat:5,value:60}],meters:[{beat:0,value:[4,4]},{beat:5,value:[2,2]}]},[note(0,.5),note(9,1)]);
// The one-quarter pickup is not a full count-in; full empty bars remain.
assert.deepEqual(times(c),[.5,1,1.5,2,2.5,4.5]);
ps=A.waitPulseTimes(c);assert.equal(ps.find(x=>x.at===.5).strong,true);assert.equal(A.waitingPulse(ps,4.565)>0,true);
c=chart({...piece,notation:{measureStarts:[0,3,7,11]},bpm:120},[note(0,1),note(7,1)]);
assert.deepEqual(times(c),[-2.5,-2,-1.5,-1,1.5,2,2.5,3]); // a full prior bar, no partial count-in flash
c=chart({...piece,bpm:300},[note(0,.5),note(16,.5)]);
ps=A.waitPulseTimes(c);assert.ok(ps.every((p,i)=>!i||p.at-ps[i-1].at>=.36-1e-6));assert.ok(ps.every(p=>p.length<=.29));
assert.ok(ps.every(p=>p.at<0||c.notes.every(n=>p.at>=n.end-1e-5||p.at+p.length<=n.at+1e-5)));
console.log('PASS full count-in bars, no partial rests, pickups, tied/crossing notes, tempo/meter changes, truncated endings, safe pulse rate.');

// Long final note after complete rest bars: sustained light, then stage fade.
c=chart({...piece,notation:{measureStarts:[0,4,8,12]}},[note(0,1),note(8,4)]);
let finale=A.waitingFinale(c,A.waitPulseTimes(c));assert.deepEqual(finale,{at:4,end:6});
assert.deepEqual(A.finaleLight(finale,3.8),{alpha:0,dim:0});
assert.equal(A.finaleLight(finale,4.2).alpha,.9);assert.equal(A.finaleLight(finale,5.9).alpha,.9);
assert.equal(A.finaleLight(finale,6).dim,0);assert(A.finaleLight(finale,6.13).alpha<.9);
assert(A.finaleLight(finale,6.13).dim>0);assert.equal(A.finaleLight(finale,6.3).alpha,0);assert.equal(A.finaleLight(finale,6.3).dim,.54);
c=chart({...piece,notation:{measureStarts:[0,4,8]}},[note(0,1),note(4,4)]);assert.equal(A.waitingFinale(c,A.waitPulseTimes(c)),null);
c=chart({...piece,notation:{measureStarts:[0,4,8,12]}},[note(0,1),note(8,1)]);assert.equal(A.waitingFinale(c,A.waitPulseTimes(c)),null);
console.log('PASS sustained finale only after full rests, smooth dim on release, no arbitrary finale on short notes.');
