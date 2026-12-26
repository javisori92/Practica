'use strict';
const assert=require('node:assert/strict'),A=require('../dist/piano-arcade.js');
const repair=A.repairTouchAttack;
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,{actual,expected});
close(repair(.5,1.005,1000,[1000],[.013,.015,.017]),.99);
close(repair(.5,.52,1000,[1000],[.015]),.5);
close(repair(.5,1.005,1001,[1000],[.015]),.5);
close(repair(.5,1.005,1000,[],[.015]),.5);
close(repair(.5,1.005,1000,[1000],[]),.99);
const chart={notes:[{i:0,midi:60,at:.5,end:1,length:.5,targetDuration:.5,minimum:.375,fullRatio:.75,long:true,weight:1,window:.165},{i:1,midi:67,at:1,end:1.5,length:.5,targetDuration:.5,minimum:.375,fullRatio:.75,long:true,weight:1,window:.165}],duration:1.5};
const g=A.judge(chart);g.on(60,.5,'first');g.tick(1.005);const actual=repair(.5,1.005,1000,[1000],[.015]);assert.equal(g.on(67,actual,'second')?.i,1);
g.off('first',1.01);g.off('second',1.4);assert.equal(g.finish(1.8).correct,2);assert.equal(g.metrics().extra,0);assert.equal(g.metrics().points,10000);
console.log('PASS stale duplicate touch timestamp repaired without changing ordinary delayed events, chart or scoring.');
// A release may inherit a still-pressed second contact's timestamp.
close(repair(1,1.35,2000,[1000,2000],[.015]),1.335);
assert.equal(repair(1,1.35,2001,[1000,2000],[.015]),1);
