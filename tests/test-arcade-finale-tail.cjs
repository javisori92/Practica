const A=require('../dist/piano-arcade.js'),assert=require('node:assert/strict');
assert.equal(A.ARCADE_TAIL_SECONDS,2.30);assert.equal(A.arcadeTailEnd(4),6.3);assert.equal(A.arcadeTailEnd(4,[{end:5}],[{end:6}]),8.3);
const original=[[0,0x90,60,90],[.5,0xb0,64,127],[1,0x80,60,20],[1.5,0x91,65,75],[1.8,0xb1,66,127]],plan={events:original};const before=JSON.stringify(plan);
const rows=A.arcadeTailMidiEvents(plan,2);assert.equal(JSON.stringify(plan),before);assert.deepEqual(rows.slice(0,original.length),original);assert.deepEqual(rows.slice(original.length),[[2,0xb0,64,0],[2,0xb1,66,0],[2,0xb1,123,0]]);
assert.equal(A.arcadeTailMidiEvents({events:[[0,0x90,60,90],[1,0x80,60,64]]},1).length,2);
assert.equal(A.arcadeTailMidiEvents({events:[[0,0xb0,64,127],[1,0xb0,64,0]]},1).length,2);
console.log('PASS natural tail: two seconds beyond prior scoring window, preserve MIDI original, release only active pedals and dangling notes');
