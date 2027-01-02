// What Kestrel's Snare and Burst do to rigs driven by the derby's own computer drivers, in the real pit: how long they are held, what it costs them.
//   node tools/rig-hero/sling-webs.mjs        (REPORT=1: only the numbers)
import assert from 'node:assert/strict';
import {strike,Heat} from '../../client/games/rig-hero/js/derby-core.js';
import {Combat} from '../../client/games/rig-hero/js/sling-combat.js';
import {Sites} from '../../client/games/rig-hero/js/sling-sites.js';
import {pitWorld,field} from '../../client/games/rig-hero/tests/derby-sim.mjs';
const {w,pit}=await pitWorld(),only=!!process.env.REPORT,out={};
function bout(key,ids,level='hard',again=false){
  const cars=field(w,pit,['kestrel',...ids],level,11),[me,...them]=cars,v=me.veh,s=v.tracks,heat=new Heat(pit,cars);
  me.you=true;me.drv=null;s.sites=new Sites(w);s.targets=them.map(c=>c.veh);v.place(0,12,0);them.forEach((c,i)=>c.veh.place(i*5-(ids.length-1)*2.5,-8,0));
  const combat=new Combat(s),derby={setup:{weapons:true},state:'run',strike(h){me.idle=0;return strike(cars,h,heat.t);}};
  const rows=them.map(()=>({held:0,free:-1,up:0,from:null,far:0})),c0=them[0].veh;let at=-1;
  for(let n=0;n<(again?1500:720);n++){
    const t=n/60,c=c0,u={yaw:Math.atan2(c.p[0]-v.p[0],-(c.p[2]-v.p[2])),pitch:0};
    if(again||t>1.2&&at<0)u[key]=n%30<6;
    // (he stands aside: this is about the webs)
    v.step(1/60,{sling:u,way:{},drive:0,steer:0,brake:0});combat.step(1/60,u,derby);if(!again){v.p[1]=6;v.v.fill(0);}
    for(const q of them){const i=q.dmg.drive(q.drv.input(1/60,q,cars,pit));q.veh.step(1/60,i);q.veh.events.length=0;}
    heat.step(1/60);
    if(at<0&&(key==='cannon'?s.fire>.2:combat.flash?.life>.3)){at=t;rows.forEach((r,i)=>{r.from=[...them[i].veh.p];});}
    if(at>=0)rows.forEach((r,i)=>{const q=them[i].veh;r.up=Math.max(r.up,q.p[1]-r.from[1]);if(r.free<0){const sp=Math.hypot(q.v[0],q.v[2]);if(sp<1)r.held+=1/60;if(r.held>.3&&sp>2.5)r.free=t-at;r.far=Math.max(r.far,Math.hypot(q.p[0]-r.from[0],q.p[2]-r.from[2]));}});
  }
  return rows.map((r,i)=>({id:ids[i],away:+r.free.toFixed(1),moved:+r.far.toFixed(1),up:+r.up.toFixed(1),hurt:+them[i].dmg.taken.toFixed(0),hp:+them[i].dmg.health.toFixed(0)}));
}
for(const id of ['toyota-older','humvee','m1-abrams','t-rex'])console.log('snare',out[id]=bout('cannon',[id])[0]);
out.burst=bout('bomb',['toyota-older','humvee','ford-bronco']);for(const r of out.burst)console.log('burst',r);
console.log('burst, tank',out.tank=bout('bomb',['m1-abrams'])[0]);
if(!only){
  for(const id of ['toyota-older','humvee','t-rex'])assert(out[id].away>5&&out[id].moved<3,id+' is held');
  assert(out['m1-abrams'].away>3,'even the tank');
  for(const r of out.burst)assert(r.hurt>8&&r.away>2.2,r.id+' is hurt and held by the burst');assert(out.tank.hurt>5);
  // Snared again and again: it gets away in between.
  const loop=bout('cannon',['humvee'],'hard',true)[0];console.log('snared over and over',loop);
  // A friend's rig: nothing is done to the copy here but a picture of it, and the hit, when it gets to their game, holds and throws the rig itself.
  {
    const cars=field(w,pit,['kestrel','humvee'],'hard',5),[me,q]=cars,s=me.veh.tracks,told=[];me.veh.place(0,8,0);q.veh.place(0,-6,1);
    s.sites=new Sites(w);s.targets=[q.veh];s.theirs=new Set([q.veh]);s.web=[null,null];const C=new Combat(s),D={setup:{weapons:true},state:'run',strike:h=>told.push(h)},v0=[...q.veh.v];
    for(const key of ['cannon','bomb'])for(let i=0;i<50;i++)C.step(1/60,{yaw:0,pitch:0,[key]:i<4},D);
    assert.deepEqual(told.map(h=>h.kind),['web','burst']);assert(q.veh.webCopy&&q.veh.v.every((x,i)=>x===v0[i]),'the copy is only shown');
    q.veh.webbed=0;q.veh.webCopy=false;for(const h of told){q.veh.time+=10;strike(cars,h,q.veh.time);assert(q.veh.webbed>1.5,h.kind+' holds there: '+q.veh.webbed);}
    assert(q.veh.v[1]>2&&q.veh.v[2]<-2,'and throws it away from him');
  }
  console.log('webs hold');
}
