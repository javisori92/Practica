const assert=require('node:assert/strict'),A=require('../dist/piano-arcade.js');
const notes=Array.from({length:8000},(_,i)=>({i,at:i*.1,end:i*.1+.09,midi:60+i%12}));
notes[9].end=10;
const game=A.judge({notes});
for(const t of [0,1,6,10,10.01,798,800,3]){
 const i=notes.findIndex(n=>n.end>=t);
 assert.equal(game.firstVisible(t),i<0?notes.length:i);
}
