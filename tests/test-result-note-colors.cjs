'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('dist/index.html','utf8');
const ctx={};vm.createContext(ctx);vm.runInContext(html.slice(html.indexOf('function resultReviewEntries('),html.indexOf('function resultReviewLoader(')),ctx);
const detailNotes=Array.from({length:6},(_,i)=>({beat:i,midi:60+i})),details=[
 {index:0,status:'hit'},{index:1,status:'hit',corrected:true},{index:2,status:'miss'},
 {index:3,status:'wrong'},{index:4,status:'late',durationScore:40},{index:5,status:'hit',durationScore:20}];
const r={segment:'all',inst:'piano',mode:'notes',detailNotes,result:{details}};
function values(mode){return Array.from(ctx.resultReviewEntries({...r,mode},{},4,1),x=>[x.index,x.value])}
assert.deepEqual(JSON.parse(JSON.stringify(values('notes'))),[[0,'hit'],[1,'corrected'],[4,'hit'],[5,'hit']]);
for(const mode of ['pulse','rhythm'])assert.deepEqual(JSON.parse(JSON.stringify(values(mode))),[[0,'hit'],[1,'corrected'],[2,'miss'],[3,'miss'],[4,'timing'],[5,'timing']]);
assert.deepEqual(Array.from(ctx.resultReviewLegend('notes'),a=>a[2]),['Acierto','Corregida']);
assert.equal(ctx.resultReviewLegend('pulse').length,4);
console.log('PASS Solo notas shows only hit and corrected; no red or timing for unplayed notes; rhythm and recital unchanged.');
