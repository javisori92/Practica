/* Bounded noise-floor estimator. Does not adjust timing, pitch or gain;
   only detection thresholds. Never learn sustained detected notes as noise. */
(function(root){
function create(base,{min=.00010,max=.025}={}){
 let gate=base,noise=0,quiet=0,soft=0;
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 return {get gate(){return gate},update(level,{pitched=false,active=false,dt=.02}={}){
  if(!Number.isFinite(level)||level<0)return gate;
  dt=Number.isFinite(dt)?clamp(dt,.001,.25):.02;
  const alpha=k=>1-Math.pow(1-k,dt/.02);
  if(pitched){quiet=0;soft=level>0?(soft?Math.min(soft*Math.pow(1.004,dt/.02),soft+(level-soft)*alpha(.08)):level):soft}
  else if(!active){quiet+=dt;if(quiet>=.16)noise=noise?noise+(level-noise)*alpha(level>noise?.025:.12):level}
  else quiet=0;
  let desired=Math.max(min,noise*2.7,soft?Math.min(base,soft*.38):base*.35);
  // A persistent loud floor must not make the device deaf to all future notes.
  desired=clamp(desired,min,max);
  gate+= (desired-gate)*alpha(desired>gate?.055:.12);
  return gate;
 },reset(){gate=base;noise=quiet=soft=0}};
}
root.PracticaAdaptiveMic={create};
if(typeof module!=='undefined')module.exports={create};
})(typeof globalThis!=='undefined'?globalThis:this);
