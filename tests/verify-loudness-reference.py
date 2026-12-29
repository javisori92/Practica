"""Compare local PCM loudness estimator against FFmpeg's EBU R128 implementation.
Synthetic signals only, independent reference rather than a second copy of the JS algorithm.
Arguments: path to dist/audio-output.js.
"""
import subprocess,tempfile,math,array,os,json,re,sys
from pathlib import Path
rate=48000; scripts=Path(sys.argv[1]).resolve(); temp=tempfile.TemporaryDirectory(); directory=Path(temp.name)
node=directory/'probe.cjs';node.write_text('''const fs=require('node:fs');const vm=require('node:vm');const ctx={};vm.runInNewContext(fs.readFileSync(process.argv[2],'utf8'),ctx);const data=fs.readFileSync(process.argv[3]),arr=new Float32Array(data.buffer,data.byteOffset,data.length/4);const res=ctx.PracticaOutput.analyzePCM(arr,+process.argv[4]);console.log(JSON.stringify({analysis:res,plan:ctx.PracticaOutput.pcmPlan(res),scale:ctx.PracticaOutput.pcmScale(res,{volume:75,automatic:true})}));''')
for label, freq, gain, var in [('tone1k',1000,.10,False),('low100',100,.10,False),('high8k',8000,.40,False),('dynamic',400,.15,True),('quiet',1000,.012,False),('intersample',12000,.99,False)]:
 data=array.array('f',(gain*(1 if not var or t<3 else .1 if t<5 else 0)*math.sin(2*math.pi*freq*t+(.785398163 if label=='intersample' else 0)) for i in range(rate*7) for t in (i/rate,)))
 raw=directory/(label+'.raw'); raw.write_bytes(data.tobytes());js=json.loads(subprocess.check_output(['node',str(node),str(scripts),str(raw),str(rate)]))
 def ff(p):
  r=subprocess.run(['ffmpeg','-hide_banner','-nostats','-f','f32le','-ar',str(rate),'-ac','1','-i',str(p),'-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True,check=True).stderr
  return float(re.findall(r'I:\s+(-?[0-9.]+) LUFS',r)[-1]),float(re.findall(r'Peak:\s+(-?[0-9.]+) dBFS',r)[-1])
 lf,pk=ff(raw); la=js['analysis']['loudness']; peak=js['analysis']['truePeakDb']; scale=js['scale']; dst=directory/(label+'-norm.raw'); dst.write_bytes(array.array('f',(x*scale for x in data)).tobytes());ln,pn=ff(dst)
 print(label,'reference',lf,pk,'js',round(la,2),round(peak,2),'norm',ln,pn,'gain',round(20*math.log10(scale),2),flush=True)
 assert abs(la-lf)<.5,(label,la,lf); assert abs(peak-pk)<.8,(label,peak,pk);assert pn<=-1+0.1,(label,pn);assert scale<=10**(12/20)+1e-6
 if label in ['tone1k','low100','dynamic']:assert abs(ln+16)<1,(label,ln)
print('PASS independent EBU R128 comparison; true-peak protection, quiet boost cap, no time-varying gain.',flush=True)
