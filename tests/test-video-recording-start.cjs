'use strict';
// Mock an encoder that refuses to emit start until both a silent audio
// stream and several freshly requested video frames are present.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
let now=0,sourceActive=false,sourceStopped=false,sourceConnected=false,requestCount=0,recorderStarted=false,requestTime=null,recorder=null;const starts=[];
const track=()=>({stopped:false,stop(){this.stopped=true}});
const picture=track(),audio=track();picture.requestFrame=()=>{requestCount++;if(recorderStarted&&sourceActive&&sourceConnected&&requestCount>=4&&!recorder.notified){recorder.notified=true;queueMicrotask(()=>recorder.onstart?.())}};
const destination={stream:{getAudioTracks:()=>[audio]},disconnect(){}};
const context={state:'running',get currentTime(){return now},createMediaStreamDestination:()=>destination,createConstantSource:()=>({connect(){},start(){sourceActive=true},stop(){sourceStopped=true},disconnect(){}}),createGain:()=>({gain:{value:1},connect(d){assert.equal(d,destination);assert.equal(this.gain.value,0);sourceConnected=true},disconnect(){}}),addEventListener(){},removeEventListener(){}};
class FakeRecorder{
 static isTypeSupported(v){return v.includes('webm')||v.includes('mp4')}
 constructor(stream,opts){recorder=this;this.state='inactive';this.mimeType=opts.mimeType}
 start(){requestTime=now;starts.push(this.mimeType);recorderStarted=true;this.state='recording'}
 stop(){this.state='inactive';this.ondataavailable?.({data:new Blob(this.mimeType.includes('mp4')?[Uint8Array.from([0,0,0,8]),'ftyp']:[Uint8Array.from([0x1a,0x45,0xdf,0xa3]),'V_VP8 A_OPUS'],{type:this.mimeType})});queueMicrotask(()=>this.onstop?.())}
}
const canvas={width:1280,height:720,getContext:()=>({}),captureStream:()=>({getVideoTracks:()=>[picture]})};
const played=[],painted=[],ctx={module:{exports:{}},console,MediaRecorder:FakeRecorder,MediaStream:class{constructor(t){this.t=t}getTracks(){return this.t}},Blob,TextDecoder,DOMException,AbortController,document:{hidden:false,addEventListener(){},removeEventListener(){}},setTimeout,clearTimeout,setInterval,clearInterval,requestAnimationFrame:fn=>setTimeout(()=>{now+=1/30;fn()},0),cancelAnimationFrame:clearTimeout,painted};
vm.createContext(ctx);
const code=fs.readFileSync('dist/video-export.js','utf8').replace('function drawFrame(g,canvas,render,seconds){','function drawFrame(g,canvas,render,seconds){painted.push(seconds);return;').replace('Object.freeze({dimensions,scaledClock','Object.freeze({recordVideo,recordPreferred,dimensions,scaledClock');
vm.runInContext(code,ctx);
(async()=>{
 const args={bridge:{play(_context,_destination,_timbre,_pitch,when){played.push(when);return {o:{stop(){}}}}},canvas,context,model:{timbre:'piano',transpose:0},timeline:{events:[{on:0,end:.2,note:{midi:60}}],total:10.2},render:{options:{codec:'webm'}},signal:new AbortController().signal,progress(){}};const result=await ctx.module.exports.recordVideo(args);
 assert.equal(result.format.ext,'webm');assert.equal(played.length,1);assert(Math.abs(played[0]-requestTime-5)<1e-10);
 assert(painted.filter(t=>t===0).length>=3);assert(painted.at(-1)===10.2);
 assert(sourceStopped&&picture.stopped&&audio.stopped);
 const notices=[];starts.length=0;played.length=0;painted.length=0;
 const fallback=await ctx.module.exports.recordPreferred({...args,render:{options:{codec:'auto'}}},text=>notices.push(text));
 assert.equal(fallback.format.ext,'webm');assert.equal(starts.length,2);assert(starts[0].includes('mp4')&&starts[1].includes('webm'));
 assert.equal(played.length,1);assert(Math.abs(played[0]-requestTime-5)<1e-10);assert(notices.some(s=>s.includes('una sola vez')));
 console.log('MP4 incompatible probe: one silent probe, one full WebM, no duplicated musical attack; explicit status.');
 console.log('Recording startup: waits for silent audio and warmup video frames; title origin preserved, first attack at +5 s, tail/cleanup verified.');
})().catch(e=>{console.error(e);process.exitCode=1});
