#!/usr/bin/env python3
"""Build a compact local multi-velocity sample bank from licensed isolated notes.
Usage: python scripts/build-sample-banks.py "/path/to/MS Basic.sf3" /path/to/Salamander/Samples
Requires FluidSynth 2.x shared library, numpy, ffmpeg. Never downloads songs.
"""
import base64, ctypes as C, hashlib, json, pathlib as P, subprocess as S, sys, concurrent.futures as F
import numpy as np
RATE=32000
ROOT=P.Path(__file__).resolve().parents[1]
OUT=ROOT/'dist'/'sounds'
MS_SHA='5ea2375e8bd7d8e71def1036978c1621e85b66934169b6a2744b27b9b3c2d99c'
PROGRAMS={'piano':0,'flute':73,'recorder':74,'ocarina':79,'clarinet':71,'alto-sax':65,'tenor-sax':66,'trumpet':56,'trombone':57,'oboe':68,'guitar':24,'violin':40,'cello':42,'xylophone':13,'marimba':12,'timpani':47,'bass':32,'bassoon':70,'french-horn':60,'tuba':58,'piccolo':72,'organ':19}
SUSTAIN={'flute','recorder','ocarina','clarinet','alto-sax','tenor-sax','trumpet','trombone','oboe','violin','cello','bassoon','french-horn','tuba','piccolo','organ'}
def duration(inst,n):
 if inst=='piano':return 5.5 if n<52 else 4.5 if n<80 else 3.2
 return 2.2 if inst in SUSTAIN else 2.7
def rms(a):return float(np.sqrt(np.mean(a[int(.045*RATE):int(.38*RATE)]**2)))
def fade(a,t=.17):
 end=max(2,min(len(a),int(t*RATE)));a[-end:]*=np.linspace(1,0,end,dtype=np.float32)[:,None]
 return a
def mp3(a,quality):
 # Preserve stereo piano; compact mono for other sampled instruments.
 p=S.run(['ffmpeg','-hide_banner','-loglevel','error','-threads','1','-f','f32le','-ar',str(RATE),'-ac',str(a.shape[1]),'-i','pipe:0','-c:a','libmp3lame','-b:a',quality,'-f','mp3','pipe:1'],input=np.ascontiguousarray(a,np.float32).tobytes(),stdout=S.PIPE,check=True)
 assert p.stdout and len(p.stdout)>500
 return base64.b64encode(p.stdout).decode()
def save(inst,bank,program,roots,layers,arrays,source,quality):
 # Normalize velocity layers at each pitch to the reference layer, preserving
 # natural timbre changes and written playback amplitude (no double scaling).
 ref=min(layers,key=lambda v:abs(v-88));norm={}
 for n in roots:
  ref_rms=rms(arrays[n,ref])
  if ref_rms<1e-6:raise RuntimeError(('silent reference',inst,n))
  for v in layers:
   a=arrays[n,v];r=rms(a)
   if r<1e-6:raise RuntimeError(('silent layer',inst,n,v))
   norm[n,v]=a*min(8,max(.125,ref_rms/r))
 # Global gain for all pitches/layers, never per-note peak normalization.
 # Typical attack RMS close to the legacy MP3 bank while preserving register.
 peak=max(float(np.max(np.abs(a))) for a in norm.values())
 median=float(np.median([rms(norm[n,ref]) for n in roots]))
 gain=min(.82/peak,.105/max(median,1e-8))
 with F.ThreadPoolExecutor(max_workers=8) as pool:
  jobs={(n,v):pool.submit(mp3,fade((a*gain).astype(np.float32),.18 if inst=='piano' else .08),quality) for (n,v),a in norm.items()}
  samples={str(n):[jobs[n,v].result() for v in layers] for n in roots}
 out=OUT/bank/(inst+'.json');out.parent.mkdir(parents=True,exist_ok=True)
 out.write_text(json.dumps({'format':'practica-samples-v1','source':source,'program':program,'layers':layers,'sampleRate':RATE,'samples':samples},separators=(',',':')))
 print(bank,inst,len(roots),len(layers),out.stat().st_size,flush=True)
 return {'file':str(out.relative_to(OUT)),'bytes':out.stat().st_size,'sha256':hashlib.sha256(out.read_bytes()).hexdigest(),'program':program,'roots':roots,'layers':layers,'source':source}
def build_ms(sf):
 if hashlib.sha256(sf.read_bytes()).hexdigest()!=MS_SHA:raise RuntimeError('Unexpected MS Basic bank hash')
 lib=C.CDLL('libfluidsynth.so.3')
 def f(n,r,args):o=getattr(lib,n);o.restype=r;o.argtypes=args;return o
 Ptr=C.c_void_p;Int=C.c_int;Double=C.c_double;Char=C.c_char_p
 new=f('new_fluid_settings',Ptr,[]);setnum=f('fluid_settings_setnum',Int,[Ptr,Char,Double]);setint=f('fluid_settings_setint',Int,[Ptr,Char,Int]);new_s=f('new_fluid_synth',Ptr,[Ptr])
 load=f('fluid_synth_sfload',Int,[Ptr,Char,Int]);program=f('fluid_synth_program_select',Int,[Ptr,Int,Int,Int,Int])
 on=f('fluid_synth_noteon',Int,[Ptr,Int,Int,Int]);off=f('fluid_synth_all_sounds_off',Int,[Ptr,Int])
 write=f('fluid_synth_write_float',Int,[Ptr,Int,Ptr,Int,Int,Ptr,Int,Int])
 settings=new();setnum(settings,b'synth.sample-rate',RATE);setnum(settings,b'synth.gain',.4);setint(settings,b'synth.reverb.active',0);setint(settings,b'synth.chorus.active',0)
 synth=new_s(settings);sid=load(synth,str(sf.resolve()).encode(),1);assert sid>=0
 manifest=[]
 for inst,pgm in PROGRAMS.items():
  assert program(synth,0,sid,0,pgm)==0
  roots=sorted(map(int,json.loads((OUT/(inst+'.json')).read_text())))
  if inst=='piano':roots=sorted(set(roots+[21,100,104,108]))
  layers=[52,88,112] if inst=='piano' else [64,100]
  arrays={}
  for n in roots:
   for v in layers:
    assert off(synth,0)==0
    assert on(synth,0,n,v)==0
    size=round(RATE*duration(inst,n));a=np.empty((size,2),np.float32)
    assert write(synth,size,a.ctypes.data,0,2,a.ctypes.data,1,2)==0
    assert np.isfinite(a).all()
    # Full stereo for acoustic piano. Keep monophonic instruments compact.
    if inst!='piano':a=a.mean(axis=1,keepdims=True)
    arrays[n,v]=a
  manifest.append(save(inst,'msbasic-v1',pgm,roots,layers,arrays,'MS Basic', '56k' if inst=='piano' else '48k'))
 f('delete_fluid_synth',None,[Ptr])(synth);f('delete_fluid_settings',None,[Ptr])(settings)
 return manifest
def build_salamander(samples):
 roots=list(range(21,109,6));roots.append(108);roots=sorted(set(roots))
 velocities=[40,78,110];layers=[4,10,14];arrays={}
 names=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']
 for n in roots:
  for v,l in zip(velocities,layers):
   fn=samples/f'{names[n%12]}{n//12-1}v{l}.flac'
   a=np.frombuffer(S.run(['ffmpeg','-hide_banner','-loglevel','error','-i',str(fn),'-t',str(duration('piano',n)),'-ar',str(RATE),'-ac','2','-f','f32le','pipe:1'],stdout=S.PIPE,check=True).stdout,np.float32).reshape(-1,2).copy()
   arrays[n,v]=a
 return [save('piano','salamander-v1',0,roots,velocities,arrays,'Salamander Grand Piano V3','64k')]
# Official SFZ velocity regions (Data/notes.txt, pinned upstream commit in ATTRIBUTION).
# Keep the already published light bank byte-for-byte, including its representative
# velocities. Each extension contains only additional original recorded layers.
SALAMANDER_VELOCITIES={1:14,2:30,3:35,4:40,5:45,6:49,7:54,8:61,9:69,10:78,11:85,12:93,13:101,14:110,15:117,16:124}
SALAMANDER_HIGH=[1,6,8,12,16]
SALAMANDER_FULL=[2,3,5,7,9,11,13,15]
def build_salamander_extensions(samples,only=None):
 roots=list(range(21,109,6))+[108];names=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']
 def load(n,l):
  fn=samples/f'{names[n%12]}{n//12-1}v{l}.flac'
  return np.frombuffer(S.run(['ffmpeg','-hide_banner','-loglevel','error','-i',str(fn),'-t',str(duration('piano',n)),'-ar',str(RATE),'-ac','2','-f','f32le','pipe:1'],stdout=S.PIPE,check=True).stdout,np.float32).reshape(-1,2).copy()
 # Recreate precisely the normalization used for the published light tier.
 with F.ThreadPoolExecutor(max_workers=8) as pool:
  old={(n,l):pool.submit(load,n,l) for n in roots for l in [4,10,14]}
  arrays={k:j.result() for k,j in old.items()}
  reference={n:rms(arrays[n,10]) for n in roots}
  norm={k:a*min(8,max(.125,reference[k[0]]/rms(a))) for k,a in arrays.items()}
  gain=min(.82/max(float(np.max(np.abs(a))) for a in norm.values()),.105/max(float(np.median([reference[n] for n in roots])),1e-8))
  del norm,arrays,old
  manifest=[]
  for file,layers in [('alta.json',SALAMANDER_HIGH),('completa.json',SALAMANDER_FULL)]:
   if only and file!=only+'.json':continue
   def encode(n,l):
    a=load(n,l);r=rms(a)
    if r<1e-6:raise RuntimeError(('silent layer',n,l))
    a=a*min(8,max(.125,reference[n]/r))
    a*=min(gain,.82/max(float(np.max(np.abs(a))),1e-8))
    return mp3(fade(a.astype(np.float32),.18),'64k')
   jobs={(n,l):pool.submit(encode,n,l) for n in roots for l in layers}
   velocities=[SALAMANDER_VELOCITIES[l] for l in layers]
   packed={str(n):[jobs[n,l].result() for l in layers] for n in roots}
   out=OUT/'salamander-v1'/file
   out.write_text(json.dumps({'format':'practica-samples-v1','source':'Salamander Grand Piano V3','program':0,'layers':velocities,'recordedLayers':layers,'sampleRate':RATE,'samples':packed},separators=(',',':')))
   manifest.append({'file':str(out.relative_to(OUT)),'bytes':out.stat().st_size,'sha256':hashlib.sha256(out.read_bytes()).hexdigest(),'program':0,'roots':roots,'layers':velocities,'recordedLayers':layers,'source':'Salamander Grand Piano V3'})
   print('extension',file,out.stat().st_size,flush=True)
 return manifest
if __name__=='__main__':
 manifest=build_salamander_extensions(P.Path(sys.argv[2]),sys.argv[3] if len(sys.argv)>3 else None) if len(sys.argv)>2 and sys.argv[1]=='--salamander-upgrades' else (build_ms(P.Path(sys.argv[1])) if len(sys.argv)>1 and sys.argv[1]!='-' else [])
 if len(sys.argv)>2 and sys.argv[1]!='--salamander-upgrades':
  manifest+=build_salamander(P.Path(sys.argv[2]))
 p=OUT/'sample-banks-v1.json'
 # Allow reproducible staged builds of the two banks.
 old=json.loads(p.read_text()) if p.exists() else []
 replaced={x['file'] for x in manifest}
 p.write_text(json.dumps([x for x in old if x['file'] not in replaced]+manifest,indent=2))
