const assert=require('node:assert/strict');
const S=require('../dist/arcade-sequencer.js');
let count=0; const uid=()=>String(++count), n=(beat,duration,midi=60,cuts=[])=>({uid:uid(),row:'@arcade',beat,duration,midi,cuts});
let sample=n(0,1,60,[{trackId:'P1',eventId:'original',lo:0,hi:1}]),occupied=n(1,1,62),later=n(5,1,64);
let rows=[sample,occupied,later],res=S.repeatSelection(rows,[sample],null,[0,4,8],uid);
assert.equal(res.at,2);assert.equal(res.incoming[0].beat,2);assert.equal(res.incoming[0].autoMatch,true);assert.deepEqual(res.incoming[0].cuts,[]);assert.deepEqual(sample.cuts,[{trackId:'P1',eventId:'original',lo:0,hi:1}]);assert.equal(rows.length,3);assert.equal(res.rows.length,4);
let group=[n(0,1,60),n(2,1,64)],block=n(4,1,66);
res=S.repeatSelection([...group,block],group,null,[0,4,8,12],uid);assert.equal(res.at,5);assert.deepEqual(res.incoming.map(x=>[x.beat,x.duration]),[[5,1],[7,1]]);
// Measure repeat preserves intentional silent beats. A shorter 3/4 destination is skipped.
res=S.repeatSelection([...group,n(4,1)],group,[0,4],[0,4,7,11,15],uid);assert.equal(res.at,7);assert.equal(res.span,4);assert.deepEqual(res.incoming.map(x=>x.beat),[7,9]);
assert.throws(()=>S.repeatSelection([n(0,4)], [n(0,4)], [0,4], [0,4],uid),/No hay espacio/);
console.log('PASS repeat core, cuts, occupied gap, measure durations, end-of-score');
