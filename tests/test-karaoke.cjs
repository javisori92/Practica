const A=require('../dist/karaoke.js'),assert=require('node:assert/strict');
const rows=[[0,'@metadata'],[.5,'/Sol'],[.8,' y '],[1.2,'lu'],[1.4,'na'],[2,'\\Una '],[2.5,'segunda '],[3,'línea'],[4,'\nFinal']];
const p=A.phrases(rows);assert.deepEqual(p.map(x=>x.map(y=>y.text).join('')),['Sol y luna','Una segunda línea','Final']);
const lines=A.layout(rows,30,s=>s.length);assert.equal(lines.length,3);assert.equal(A.lineAt(lines,0),0);assert.equal(A.lineAt(lines,1.9),0);assert.equal(A.lineAt(lines,2),1);assert.equal(A.lineAt(lines,4),2);assert.equal(A.lineAt(lines,1),0);
const narrow=A.layout(rows,8,s=>s.length);const normalized=x=>x.replace(/\s/g,'');assert.equal(normalized(narrow.flatMap(x=>x.tokens).map(t=>t.text).join('')),normalized(p.flat().map(t=>t.text).join('')));assert(narrow.every(x=>x.tokens.map(t=>t.text).join('').length<=8));assert(narrow.length>3);assert(narrow.every((x,i)=>!i||x.at>=narrow[i-1].at));
const long=A.layout([[0,'ABCDEFGHIJKLMNOPQRSTUVWXYZ']],6,s=>s.length);assert.equal(long.flatMap(x=>x.tokens).map(x=>x.text).join(''),'ABCDEFGHIJKLMNOPQRSTUVWXYZ');assert(long.every((l,i)=>!i||l.at>long[i-1].at));
console.log('PASS timed two-line karaoke: metadata ignored, line markers, narrow wrap without lost characters, seek and progressive timing');
