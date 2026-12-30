// Actual rig masses, contact solver, arena, damage, web physics and pose.
import assert from 'node:assert/strict';
import {pack,RemoteRig} from '../../client/games/rig-hero/js/remote.js';
import {Vehicle} from '../../client/games/rig-hero/js/physics.js';
import {RIG} from '../../client/games/rig-hero/js/rigs.js';
import {Damage,Heat,Pit,strike,clash} from '../../client/games/rig-hero/js/derby-core.js';
import {Combat} from '../../client/games/rig-hero/js/sling-combat.js';
import {Sites} from '../../client/games/rig-hero/js/sling-sites.js';
import {buildKestrel} from '../../client/games/rig-hero/js/sling-model.js';
const world={meta:{id:'k4'},height:()=>0,normal(x,z,n){n[0]=n[2]=0;n[1]=1;}};
function make(id,z=0){
  const rig=RIG[id],veh=new Vehicle(rig,new Set(),world);
  veh.place(0,z,0);
  return {rig,veh,dmg:new Damage(rig,veh)};
}
function arena(id,z=-18){
  const hero=make('kestrel'),target=make(id,z),v=hero.veh,c=target.veh;
  const cars=[hero,target],heat=new Heat(new Pit(65,65,7,0),cars);
  const s=v.tracks;s.sites=new Sites(world);s.targets=[c];
  const combat=new Combat(s),derby={setup:{weapons:true},state:"run",
    strike(hit){hero.idle=0;return strike(cars,hit,heat.t);}};
  function step(input={},frames=1){
    const u={yaw:0,pitch:.18,...input};
    for(let i=0;i<frames;i++){
      v.step(1/60,{sling:u,way:{},drive:0,steer:0,brake:0});
      combat.step(1/60,u,derby);
      c.p[0]+=c.v[0]/60;c.p[2]+=c.v[2]/60;
      heat.step(1/60);
      assert(v.p.every(Number.isFinite));
    }
  }
  step({},15);
  return {v,c,s,hero,target,step,derby,heat};
}
{
  const hero=make('kestrel'),truck=make('humvee'),v=truck.veh;
  v.p[2]=v.a+v.rig.fo+.1;v.v[2]=-50;
  clash([hero,truck],1);
  assert.equal(hero.dmg.health,82);
  const hit={kind:'wall',dmg:2000,at:[0,0,0],dir:[0,0,-1]};
  assert.equal(hero.dmg.take(hit,1.25),0);
  for(let t=2;t<=6;t++)hero.dmg.take(hit,t);
  assert.equal(hero.dmg.dead,'Knocked out');
  hero.dmg.reset();assert.equal(hero.dmg.health,100);
  assert(hero.dmg.take({...hit,kind:'shell'},1)<=22);
}
for(const id of ['toyota-supra-mk4','humvee','m1-abrams']){
  const {v,c,s,hero,target,step}=arena(id);
  c.v[0]=5;
  for(let n=0;n<130&&!s.ride;n++)step({right:1});
  assert.equal(s.ride===c,true,id+' board');
  step({},60);
  assert(Math.abs(v.p[0]-c.p[0])<.11);
  assert(Math.abs(v.p[1]-v.cgH-c.p[1]+c.cgH-c.rig.roof)<.03);
  assert.equal(hero.dmg.health,100);assert.equal(target.dmg.health,100);
  const model=buildKestrel(v);
  for(let i=0;i<60;i++){
    step({melee:true});model.sync();
    if(i===14){
      const packet=pack(v,0,{},v.time),copy={kick:[0,0,0],off:[0,0,0],veh:make("kestrel").veh,w:world,inp:{}};
      RemoteRig.prototype._pose.call(copy,packet,packet,0,0);
      assert(copy.veh.tracks.onRoof && Math.abs(copy.veh.tracks.punch-s.punch)<.01);
    }
  }
  const skin=model.body.children.find(o=>o.isSkinnedMesh);skin.skeleton.update();
  assert(skin.skeleton.boneMatrices.every(Number.isFinite));model.dispose();
  assert(target.dmg.health<100 && s.ride===c);
  console.log(id,'after two punches',target.dmg.health);
  step({jump:true});assert(!s.ride && v.v[1]>8 && v.v[0]>4);
}
function launch(id,frames=65){
  const {v,c,s,hero,target,step}=arena(id);
  step({left:1},2);step({left:1,right:1},frames);
  assert(s.charge>.2 && s.web[0].point[0]!==s.web[1].point[0]);
  step({right:1},3);step();
  assert(s.burst>0);
  for(let n=0;n<50&&!target.dmg.taken;n++)step();
  console.log(id,'kick',target.dmg.taken,'knockback',-c.v[2],'HP',hero.dmg.health);
  assert(target.dmg.taken>0 && !target.dmg.dead && v.v[1]>5 && v.v[2]>0);
  assert.equal(hero.dmg.health,100);
  return -c.v[2];
}
const light=launch('toyota-supra-mk4');
assert(light>launch('humvee') && light>launch('m1-abrams')*5);
assert(light>launch('toyota-supra-mk4',22));

// Drive against the real pit AI, including the opponent's chassis physics.
import {pitWorld,field} from '../../client/games/rig-hero/tests/derby-sim.mjs';
const {w,pit}=await pitWorld();
for(const kick of [false,true]){
  const cars=field(w,pit,['kestrel','humvee'],'medium',27);
  const [me,rival]=cars, v=me.veh, c=rival.veh, s=v.tracks;
  me.you=true;me.drv=null;
  s.sites=new Sites(w);s.targets=[c];
  const combat=new Combat(s),heat=new Heat(pit,cars);
  const derby={setup:{weapons:true},state:'run',strike(hit){me.idle=0;return strike(cars,hit,heat.t);}};
  let rode=0,hit=0,started=-1;
  for(let n=0;n<600&&!heat.done;n++){
    const dx=c.p[0]-v.p[0],dz=c.p[2]-v.p[2];
    if(started<0 && Math.hypot(dx,dz)<34)started=n;
    const age=n-started;
    const u={yaw:Math.atan2(dx,-dz),pitch:.15,melee:!!s.ride,
      left:+(started>=0&&kick&&age<42),right:+(started>=0&&age<(kick?42:150)),
      jump:rode>=120};
    v.step(1/60,{sling:u,way:{},drive:0,brake:0,steer:0});
    combat.step(1/60,u,derby);
    const input=rival.dmg.drive(rival.drv.input(1/60,rival,cars,pit));
    c.step(1/60,input);heat.step(1/60);
    if(s.ride)rode++;
    if(s.kick>0 && combat.hit>0)hit++;

  }
  console.log('k4', {kick,rode,hit,hp:me.dmg.health,damage:rival.dmg.taken});
  assert(me.dmg.health>0 && rival.dmg.taken>0 && (kick?hit>0:rode>=120));
}

// Leave the roof directly on a web and keep the host's forward momentum.
{
  const {s,c,v,step}=arena('humvee');
  c.v[2]=-4;
  step({right:1},95);assert(s.ride===c);
  step();
  s.sites=new Sites(world,{Y:()=>0,data:{buildings:[{h:35,p:[-180,-650,-90,-650,-90,-100,-180,-100]}]}});
  step({left:1});
  assert(!s.ride && s.web[0]?.mode==='swing' && v.v[1]>8 && v.v[2]<-3);
}
// Changing direction after release can dodge the kick. No target means no hit.
{
  const {s,c,step,target}=arena('humvee',-27);
  step({left:1,right:1},60);step();assert(s.burst>0);
  c.v[0]=17;step({},55);
  assert.equal(target.dmg.taken,0);
  assert(!s.ride);
}
{
  const {s,c,step,v,target}=arena('humvee');
  step({right:1},90);assert(s.ride===c);
  target.gone=true;s.targets=[];step({},60);assert(!s.ride && s.ground && v.p.every(Number.isFinite));
}

for(const tap of [false,true]){
  const {s,c,step}=arena('humvee',-26);
  step(tap?{right:1,aim:[null,{car:c,tap:true}]}:{strike:true});
  step({},110);
  assert(s.ride===c && s.web.every(w=>!w));
}
