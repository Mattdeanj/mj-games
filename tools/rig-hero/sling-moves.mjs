// Kestrel's dive, wall run and perch: on made-up streets where the right answer is known, then on the real walls, roofs and poles
// of both cities.
//   node tools/rig-hero/sling-moves.mjs
import fs from "node:fs";
import assert from "node:assert/strict";
import {loadWorld,ROOT} from "../../client/games/rig-hero/tests/harness.mjs";
import {Vehicle} from "../../client/games/rig-hero/js/physics.js";
import {RIG} from "../../client/games/rig-hero/js/rigs.js";
import {Sites,inside} from "../../client/games/rig-hero/js/sling-sites.js";
import {Slinger} from "../../client/games/rig-hero/js/sling.js";
import {pack,RemoteRig} from "../../client/games/rig-hero/js/remote.js";
import {buildRig} from "../../client/games/rig-hero/js/rig-model.js";
const {hypot}=Math,box=(x,z,w,d,h)=>({h,p:[x*10,z*10,(x+w)*10,z*10,(x+w)*10,(z+d)*10,x*10,(z+d)*10]});
function street(buildings,p,v){
  const b={heading:()=>0,p:[...p],v:[...v],cgH:1,q:[],_basis(){},wheels:[],world:{height:()=>0}},s=new Slinger(b);
  s.sites=new Sites(b.world,{Y:()=>0,data:{buildings}});s.targets=[];
  const go=(t,u={},way={})=>{for(let i=0;i<t*240;i++)s.sub(1/240,{way,sling:{yaw:0,pitch:.18,...u}});};
  return {b,s,go};
}
const canyon=[box(8,-900,20,920,90),box(-28,-900,20,920,90)];
// Dive: hold Jump, then a web. The fall becomes speed, and he clears the street.
{
  const {b,s,go}=street(canyon,[0,60,0],[0,0,-20]);
  go(.15,{jump:true});assert(!s.dive,"a tap is not a dive");
  go(1.35,{jump:true});assert(s.dive);const fall=b.v[1],high=b.p[1],flat=hypot(b.v[0],b.v[2]);assert(fall<-35,"fast: "+fall);
  let low=99,fast=0;for(let i=0;i<300;i++){go(1/240,{left:1},{y:1});low=Math.min(low,b.p[1]);fast=Math.max(fast,hypot(b.v[0],b.v[2]));}
  console.log("dive",{from:+high.toFixed(1),fall:+fall.toFixed(1),low:+low.toFixed(1),before:+flat.toFixed(1),after:+fast.toFixed(1),vy:+b.v[1].toFixed(1)});
  assert(low>2,"clears the street");assert(fast>flat+18,"the fall turns into speed");assert(b.v[1]>0);assert(!s.plunge);
  const plain=street(canyon,[0,60,0],[0,0,-20]);plain.go(1.5);assert(plain.b.v[1]>fall+8,"faster than falling");
  // Caught at the last moment, from every height.
  for(let h=12;h<85;h+=6)for(const t of [.5,1,1.6,2.2]){
    const q=street(canyon,[0,h,0],[0,0,-15]);q.go(t,{jump:true});if(q.s.ground||!q.s.dive||q.b.p[1]<6)continue;
    let l=99;for(let i=0;i<480;i++){q.go(1/240,{right:1},{y:1});l=Math.min(l,q.b.p[1]);}assert(l>1.01,"dive from "+h+" after "+t+" s ends in the street "+l);
  }
}
// Wall run: met at an angle he runs along it, keeps going, and leaps off; head on he takes hold, as before.
{
  const met=(vx,vz,u={},way={y:1})=>{const q=street(canyon,[6.5,20,0],[vx,0,vz]);q.s.free=0;q.go(.4,u,way);return q;};
  const q=met(8,-22);assert(q.s.wallrun,"runs");const z=q.b.p[2],y=q.b.p[1];q.go(1,{},{y:1});
  console.log("wall run",{t:+q.s.wallrun?.t.toFixed(2),moved:+(z-q.b.p[2]).toFixed(1),rose:+(q.b.p[1]-y).toFixed(1),gap:+(8-q.b.p[0]).toFixed(2)});
  assert(z-q.b.p[2]>14&&q.b.p[1]>y-4&&Math.abs(8-q.b.p[0]-.72)<.02);
  q.go(.02,{jump:true},{y:1});q.go(.1,{},{y:1});assert(!q.s.wallrun&&q.b.v[0]<-5&&q.b.v[1]>9,"leaps off");
  const w=met(8,-22);w.go(.3,{left:1},{y:1});assert(!w.s.wallrun&&w.s.web[0],"a web swings off it");
  const c=met(8,-22);c.go(.3,{},{y:-1});assert(c.s.wall,"stick back holds on");
  assert(met(20,-5).s.wall,"head on he takes hold");
  const l=met(8,-22);l.go(3,{},{y:1});assert(!l.s.wallrun,"it runs out");
  const e=street([box(8,-20,20,21,90)],[6.5,20,0],[8,0,-22]);e.go(1.3,{},{y:1});assert(!e.s.wallrun&&!e.s.wall&&e.b.v[2]<-12&&e.b.p[2]<-20,"off the end of the wall, still flying");
  const t=street([box(8,-90,20,91,21)],[6.5,18.8,0],[8,4,-22]);let top=0;for(let i=0;i<480;i++){t.go(1/240,{},{y:1});top=Math.max(top,t.b.p[1]);}assert(top>22,"over the top");
}
// Perch: let go of the stick near an edge or a pole. Not with a key held, and not between two webs.
{
  const block=[box(-10,-40,20,30,20)],near=(u,way,v=[0,-2,-4])=>{const q=street(block,[0,22.5,-9],v);q.go(1,u,way);return q;};
  const q=near();assert(q.s.perch&&q.s.ground,"sits");assert(Math.abs(q.b.p[1]-21)<.01&&Math.abs(q.b.p[2]+10.17)<.01);const at=[...q.b.p];q.go(3);assert.deepEqual(q.b.p,at,"stays");
  assert(!near({},{y:1}).s.perch,"stick held: no");
  q.go(.03,{jump:true});q.go(.05);assert(!q.s.perch&&q.b.v[1]>10&&hypot(q.b.v[0],q.b.v[2])>17,"launches");
  const w=near();w.go(1,{left:1,right:1});assert(w.s.perch||w.s.ground,"both webs charge from the perch");
  const k=near();k.go(.8,{},{y:1});assert(!k.s.perch&&k.s.ground,"walks in off the edge");
  const o=near();o.go(.1,{},{y:-1});assert(!o.s.perch&&!o.s.ground&&o.b.v[1]>2,"hops off outwards");
  const m=street(canyon,[0,40,0],[0,0,-30]);for(let i=0;i<12;i++){m.go(.3,{[i%2?"left":"right"]:1});m.go(.2);assert(!m.s.perch,"not between webs");}
  // A lamp post, and a tap on it from the street.
  const pole=()=>{const r=street([],[0,1,0],[0,0,0]);r.s.sites.add(0,-1,{point:[3,7.65,-14],post:true});r.s.sites.add(-1,-1,{point:[3,7.65,-14],post:true});r.s.sites.id=null;return r;};
  const r=pole();r.b.p=[2,10,-12];r.b.v=[0,-1,0];r.s.ground=false;r.go(.9);assert(r.s.perch?.post&&Math.abs(r.b.p[1]-9)<.01,"on the pole");
  const a=pole();a.go(.1);const d=[3,7.95-1,-14],L=hypot(...d),aim={yaw:Math.atan2(d[0],-d[2]),pitch:Math.asin(d[1]/L)};a.go(1.6,{left:1,aim:[aim]});assert(a.s.perch?.post,"tapped pole: up it and sits");
  // And on the edge of a roof, from the street: a tap is enough, no need to hold.
  const f=street([box(-10,-40,20,20,24)],[0,1,0],[0,0,0]);f.go(.1);const to={yaw:0,pitch:Math.atan2(22.7,20)};to.hit=f.s.sites.ray(f.b.p,[0,1+22.7*1.1,-22]);to.tap=true;
  f.go(.2,{left:1,aim:[to]});assert.equal(f.s.web[0]?.mode,"zip");f.go(2);assert(f.s.perch&&!f.s.perch.post,"tapped roof edge: up to it and sits");
}
// A friend sees the same pose: the numbers that go over the wire, and back.
{
  const w={height:()=>0,meta:{id:"k20"},normal:(x,z,n)=>{n[0]=n[2]=0;n[1]=1;}},rig=RIG.kestrel,a=new Vehicle(rig,new Set(),w),c=new Vehicle(rig,new Set(),w);a.place(0,0,0);c.place(0,0,0);
  const copy={kick:[0,0,0],off:[0,0,0],veh:c,w:{...w,waters:[],surface:()=>0},inp:{}},t=a.tracks,k=c.tracks,model=buildRig(rig,c,new Set(),null);
  const tell=f=>{t.wallrun=t.perch=null;t.dive=false;f?.();const m=pack(a,0,{},1);RemoteRig.prototype._pose.call(copy,m,m,0,0);model.sync();assert(model.hands.every(h=>h.matrixWorld.elements.every(Number.isFinite)));};
  tell(()=>{t.wallrun={nx:-1,nz:0};});assert.equal(k.wallrun?.side,1);tell(()=>{t.wallrun={nx:1,nz:0};});assert.equal(k.wallrun?.side,-1);
  tell(()=>{t.dive=true;});assert(k.dive&&!k.wallrun);tell(()=>{t.perch={t:1};});assert(k.perch&&!k.dive);tell();assert(!k.perch&&!k.dive&&!k.wallrun);model.dispose();
}
console.log("Made-up streets passed");
let seed=5;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
for(const id of ["k20","k21"]){
  const w=await loadWorld(id,false),data=JSON.parse(fs.readFileSync(ROOT+"/data/"+id+"/city.json"));w.height=(x,z)=>w.coarse(x,z);
  const S=new Sites(w,{data,Y:(x,z)=>w.coarse(x,z)}),v=new Vehicle(RIG.kestrel,new Set(),w),s=v.tracks;s.sites=S;s.targets=[];
  const all=[...new Set([...S.grid.values()].flat())].filter(b=>b.edges&&b.top-b.bottom>9),step=(way,u={})=>v.step(1/60,{drive:0,brake:0,steer:0,way,sling:{yaw:s.yaw,pitch:.18,...u}});
  const deep=()=>{for(const y of [-.6,0,.55])for(const b of S.blocks)if(y+v.p[1]<b.peak&&y+v.p[1]>b.bottom&&inside(b,v.p[0],v.p[2])&&y+v.p[1]<b.deck(v.p[0],v.p[2])-.05)return true;};
  let runs=0,frames=0,bad=0,far=0,sat=0,tried=0,off=0,ends={};
  for(let n=0;n<2500&&runs<150;n++){
    const b=all[Math.floor(rnd()*all.length)],e=b.edges[Math.floor(rnd()*b.edges.length)];if(e.L<6)continue;
    const dir=rnd()<.5?-1:1,k=dir>0?.15:.85,x=e.x+e.dx*k+e.nx*1.2,z=e.z+e.dz*k+e.nz*1.2,g=w.height(x,z),y=g+4+rnd()*Math.max(1,b.top-g-6);
    S.refresh([x,y,z]);if(y>b.top-2||S.filled(x,z,y-.9,y+.8)||S.filled(x+e.nx,z+e.nz,y-.9,y+.8))continue;
    s.reset();v.p[0]=x;v.p[1]=y;v.p[2]=z;const tx=e.dx/e.L*dir,tz=e.dz/e.L*dir;v.v[0]=tx*20-e.nx*6;v.v[1]=0;v.v[2]=tz*20-e.nz*6;s.free=0;
    let was=false,d=0;for(let i=0;i<150;i++){const px=v.p[0],pz=v.p[2];step({x:0,y:1},{yaw:Math.atan2(tx,-tz)});assert(v.p.every(Number.isFinite));if(s.wallrun){was=true;frames++;d+=hypot(v.p[0]-px,v.p[2]-pz);S.refresh(v.p);if(deep())bad++;}else if(was){const q=s.wall?"holds":s.ground?"ground":"flies";ends[q]=(ends[q]||0)+1;break;}}
    if(was){runs++;far+=d;}
  }
  // Coming down beside roof edges with the stick let go.
  for(let n=0;n<2500&&tried<150;n++){
    const b=all[Math.floor(rnd()*all.length)],e=b.edges[Math.floor(rnd()*b.edges.length)];if(e.L<3||!b.flat)continue;
    const x=e.x+e.dx*.5+e.nx*.9,z=e.z+e.dz*.5+e.nz*.9,y=b.top+2.6;S.refresh([x,y,z]);if(b.top-w.height(x,z)<4||S.filled(x,z,b.top-1,y+1)||S.filled(x-e.nx*1.1,z-e.nz*1.1,b.top+.2,y+1))continue;
    tried++;s.reset();v.p[0]=x;v.p[1]=y;v.p[2]=z;v.v.fill(0);s.free=0;for(let i=0;i<100;i++)step({x:0,y:0});
    if(s.perch){sat++;S.refresh(v.p);const under=S.blocks.some(o=>inside(o,v.p[0],v.p[2])&&Math.abs(o.top-(v.p[1]-v.cgH))<.35);if(!under)off++;}
  }
  console.log(id,{runs,metres:Math.round(far/runs),"in a wall":(100*bad/frames).toFixed(2)+"%",ends,perched:sat+"/"+tried,"not on a roof":off});
  assert(runs>100&&far/runs>8&&bad/frames<.01&&sat/tried>.9&&off===0);
}
console.log("Moves check passed.");
