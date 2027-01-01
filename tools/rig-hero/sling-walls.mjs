// Kestrel against the real buildings of both cities: crawls in every direction on a few hundred walls, and stands on roofs of every
// kind. Counts how long any of him is inside a building, and how far his feet are from the roof that is drawn.
//   node tools/rig-hero/sling-walls.mjs [walls per city]
import fs from "node:fs";
import assert from "node:assert/strict";
import {loadWorld,ROOT} from "../../client/games/rig-hero/tests/harness.mjs";
import {Vehicle} from "../../client/games/rig-hero/js/physics.js";
import {RIG} from "../../client/games/rig-hero/js/rigs.js";
import {Sites,inside} from "../../client/games/rig-hero/js/sling-sites.js";
import {roofOf} from "../../client/games/rig-hero/js/roofs.js";
const N=+process.argv[2]||150;
let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
for(const id of ["k20","k21"]){
  const w=await loadWorld(id,false),data=JSON.parse(fs.readFileSync(ROOT+"/data/"+id+"/city.json"));
  const city={data,Y:(x,z)=>w.coarse(x,z)},S=new Sites(w,city);w.height=(x,z)=>w.coarse(x,z);
  const v=new Vehicle(RIG.kestrel,new Set(),w),s=v.tracks;s.sites=S;s.targets=[];
  const all=[...new Set([...S.grid.values()].flat())].filter(b=>b.edges&&b.top-b.bottom>6);
  const step=way=>v.step(1/60,{drive:0,brake:0,steer:0,way,sling:{yaw:s.yaw,pitch:0}});
  let frames=0,inBody=0,stuck=0,tried=0,roofs=0,crossed=0;const worst=[];
  const deep=()=>{let d=0;for(const y of [-.6,0,.55]){for(const b of S.blocks)if(y+v.p[1]<b.peak&&y+v.p[1]>b.bottom&&inside(b,v.p[0],v.p[2])&&y+v.p[1]<b.deck(v.p[0],v.p[2])-.05)d++;}return d;};
  while(tried<N){
    const b=all[Math.floor(rnd()*all.length)],e=b.edges[Math.floor(rnd()*b.edges.length)];
    if(e.L<2)continue;
    const k=.5,x=e.x+e.dx*k+e.nx*.415,z=e.z+e.dz*k+e.nz*.415,g=w.height(x,z),y=g+2+rnd()*Math.max(1,b.top-g-4);
    S.refresh([x,y,z]);if(b.top-g<6||S.filled(x,z,y-.85,y+.75)||S.filled(x+e.nx,z+e.nz,y-.85,y+.75))continue;
    tried++;
    for(const way of [{x:1,y:0},{x:-1,y:0},{x:.6,y:.8},{x:0,y:1},{x:0,y:-1}]){
      s.reset();v.p[0]=x;v.p[1]=y;v.p[2]=z;v.v.fill(0);S.refresh(v.p);s.wall={e,k,nx:e.nx,nz:e.nz};let run=0,from=v.p.slice(),start=e.block,other=false;
      for(let i=0;i<300;i++){step(way);if(!s.wall)break;S.refresh(v.p);frames++;if(s.wall.e.block!==start)other=true;if(!s.wall.mantle&&deep()){inBody++;run++;}}
      if(other)crossed++;
      if(run>3)worst.push([e.x|0,e.z|0,way,run]);
      if(s.wall&&Math.hypot(v.p[0]-from[0],v.p[1]-from[1],v.p[2]-from[2])<.3)stuck++;
    }
  }
  // Roofs, by kind: dropped on from just above, he comes to rest on what is drawn.
  const kinds={};
  for(const b of data.buildings){const r=roofOf(b,city.Y),n=b.r||"flat";if((kinds[n]||0)>=8)continue;
    const x=r.cx,z=r.cz;S.refresh([x,0,z]);if(S.blocks.filter(o=>inside(o,x,z)).length!==1||b.h<5||r.wd<1.5)continue;
    const want=r.at(x,z);s.reset();v.p[0]=x;v.p[1]=want+2.5;v.p[2]=z;v.v.fill(0);s.idle=-9;for(let i=0;i<90;i++)step({x:0,y:0});      // (idle: not looking for an edge to perch on)
   
    kinds[n]=(kinds[n]||0)+1;roofs++;assert(s.ground,n+" holds him");assert(Math.abs(v.p[1]-v.cgH-want)<.06,n+" roof "+(v.p[1]-v.cgH-want).toFixed(2)+" m off");
  }
  console.log(id,{walls:tried,frames,insidePct:+(inBody/frames*100).toFixed(2),stuck,crossed,roofs,kinds},worst.slice(0,6).map(q=>JSON.stringify(q)).join(" "));
  assert(inBody/frames<.005,"he goes into a building");
}
console.log("Kestrel wall and roof check passed.");
