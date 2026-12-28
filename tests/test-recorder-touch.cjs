'use strict';const a=require('node:assert/strict'),api=require('../dist/piano-free.js');
const {recorderContactTime:t,recorderGeometry:g}=api;
a.equal(t(1,1.005,1000,[]),1);
a.equal(t(1,1.025,1000,[1000]),1); // real simultaneous contact, same timestamp
a.equal(t(1,2.0,1000,[1000],null,[.01]),1.99); // iOS old timestamp on second attack
a.equal(t(1,2.5,1000,[1000],1,[.01]),2.49); // old timestamp on release
a.equal(t(2.1,2.2,2100,[1000],1,[.01]),2.1); // genuine delayed release
a.equal(t(1.0,1.02,1000,[1000],1,[.01]),1.01); // nonmonotonic but short
const p=g(390,750,true);a.equal(p.defaultCount,12);a.equal(p.minCount,8);a.equal(p.ratio,4.3);
const tab=g(820,1050,false);a.equal(tab.defaultCount,14);a.equal(tab.ratio,3.35);
for(const [w,h,phone] of [[320,400,true],[844,220,true],[1366,800,false]]){let x=g(w,h,phone);a.ok(x.minCount<=x.defaultCount&&x.defaultCount<=x.maxCount);}
console.log('PASS contact timestamp repair, true simultaneous contacts, stable geometry');
