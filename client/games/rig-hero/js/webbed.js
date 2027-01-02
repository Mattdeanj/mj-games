// Webbed: a rig Kestrel's Snare or Burst has tied to the ground (the owner, 2027-01-02: "They break out of snare way too easy and I don't
// even know if burst does anything"). For as long as `veh.webbed` runs the rig stands where it was caught, gives no gas, turns no wheel and fires
// nothing. Before this a web was one elastic line, which any car at a run stretched and broke. No drawing in here: js/sling-fx.js, `Ties`.
//  - Whoever drives a rig is the one who holds it: here at once, or in a friend's game when the hit arrives there (`Damage.take`).
//  - Heavier rigs tear loose sooner, and one that has just got free is held half as long, so nobody is tied down for good.
const {min,max,exp,hypot}=Math;
export const SNARED=6.5,BURST=3.6;      // seconds, for a rig of LIGHT kg
export const REACH=12.5;                  // m of the burst
const LIGHT=2600,AGAIN=4,GRIP=6,THROW=9.5,LIFT=6;
// Everything that is tied up, in whichever game: each draws those it has on its own screen.
export const TIED=new Set();
export const holds=(mass,secs)=>secs*max(.5,min(1.1,(LIGHT/max(600,mass||LIGHT))**.25));
// k: how well it caught, 0 to 1 · wait: seconds before it holds (a rig that is flying through the air lands first)
export function web(v,secs,k=1,wait=0){
  const now=v.time||0;
  if(v.webAt===now&&v.webbed>0)return;      // (the same one, told twice)
  const again=v.webbed>0||now-(v.webFree??-99)<AGAIN;
  v.webAt=now;v.webbed=max(v.webbed||0,holds(v.mass,secs)*k*(again?.5:1)+wait);v.webWait=wait;v.webCopy=false;TIED.add(v);
}
// What another game holds, or a car of the city's: shown here, and counted down by whoever draws it.
export function shown(v,secs,k=1){v.webbed=max(v.webbed||0,holds(v.mass,secs)*k);v.webCopy=true;TIED.add(v);}
export function loose(v){v.webbed=0;v.webWait=0;TIED.delete(v);}
// Away from the burst, and up. dir: in the world.
export function thrown(v,dir,power){
  const now=v.time||0;if(v.blownAt===now)return;v.blownAt=now;
  const k=power*max(.12,min(1.15,1900/max(600,v.mass))),l=hypot(dir[0],dir[2])||1;
  v.v[0]+=dir[0]/l*THROW*k;v.v[2]+=dir[2]/l*THROW*k;v.v[1]+=LIFT*k;
  if(v.w){v.w[0]+=dir[2]/l*1.1*k;v.w[2]-=dir[0]/l*1.1*k;v.w[1]+=(dir[0]>0?1:-1)*1.2*k;}
}
const STILL={drive:0,brake:1,steer:0,reverse:false,handbrake:true},SINK={...STILL,climb:-1};
// Each step of the physics, before it: what the driver asks for is not what the rig does.
export function held(v,input,dt){
  v.webbed-=dt;
  if(v.webbed<=0){loose(v);v.webFree=v.time;return input;}
  if((v.webWait-=dt)>0)return STILL;
  const k=exp(-dt*GRIP*max(.3,min(1,9000/v.mass)));
  v.v[0]*=k;v.v[2]*=k;if(v.v[1]>0)v.v[1]*=k;
  for(let i=0;i<3;i++)v.w[i]*=k;
  const T=v.tracks;if(T&&T.rotor!==false&&T.cap<99)T.cap=max(.3,T.cap-dt*7);      // (a helicopter in a derby is pulled down to the ground)
  return T&&T.wings?SINK:STILL;      // (and so is a dragon: its wings are tied)
}
