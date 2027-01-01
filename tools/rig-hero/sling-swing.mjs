// Kestrel swinging along the streets of both cities the way a person on a phone does: one web, then the other, nothing clever.
// Measures how much of the way he is in the air, how high above the street, and how fast.
//   node tools/rig-hero/sling-swing.mjs [starts per city] [show]
import fs from "node:fs";
import assert from "node:assert/strict";
import {loadWorld,ROOT} from "../../client/games/rig-hero/tests/harness.mjs";
import {Vehicle} from "../../client/games/rig-hero/js/physics.js";
import {RIG} from "../../client/games/rig-hero/js/rigs.js";
import {Sites} from "../../client/games/rig-hero/js/sling-sites.js";
const N=+process.argv[2]||12,show=process.argv[3]==="show",{hypot,atan2,sin,cos}=Math;
// hold and gap in seconds; pitch is the camera's (.18 is where it rests). off: how far the aim wanders.
const PLAYERS={steady:{hold:.95,gap:.14,pitch:.18,off:.12},quick:{hold:.55,gap:.1,pitch:.18,off:.12},long:{hold:1.5,gap:.25,pitch:.3,off:.12},mash:{hold:.3,gap:.2,pitch:.18,off:.25},
  // Presses the next web before letting go of the last, as thumbs do.
  overlap:{hold:1.05,gap:-.15,pitch:.18,off:.12},
  up:{hold:.95,gap:.14,pitch:.6,off:.12},down:{hold:.95,gap:.14,pitch:-.3,off:.12}};
const only=process.argv[4];
const med=a=>a.sort((x,y)=>x-y)[a.length>>1]??0;
for(const id of ["k20","k21"]){
  const w=await loadWorld(id,false),data=JSON.parse(fs.readFileSync(ROOT+"/data/"+id+"/city.json"));
  w.height=(x,z)=>w.coarse(x,z);
  const S=new Sites(w,{data,Y:(x,z)=>w.coarse(x,z)}),path=w.path||w.meta.path,P=path.map(q=>Array.isArray(q)?[q[0]/10,q[1]/10]:[q.x,q.z]);
  for(const [name,o] of Object.entries(PLAYERS)){
    if(only && only!==name)continue;
    let seed=11;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
    const H=[],V=[],best=[],low=[];let air=0,ground=0,wall=0,walls=0,lands=0,far=0,miss=0,tries=0,time=0,hang=0;
    for(let n=0;n<N;n++){
      const v=new Vehicle(RIG.kestrel,new Set(),w),s=v.tracks;s.sites=S;s.targets=[];
      let i=Math.floor((n+.5)/N*(P.length*.85)),top=0;
      v.place(P[i][0],P[i][1],0);
      let t=0,hand=0,was=false,wasG=true,wander=0;let jump=.5,from=v.p.slice();
      for(let f=0;f<20*60;f++){
        // Looks 45 m on along the street.
        let bd=1e9;for(let k=i;k<Math.min(P.length,i+60);k++){const d=hypot(P[k][0]-v.p[0],P[k][1]-v.p[2]);if(d<bd){bd=d;i=k;}}
        let j=i;while(j<P.length-1&&hypot(P[j][0]-v.p[0],P[j][1]-v.p[2])<45)j++;
        if(f%40===0)wander=(rnd()-.5)*2*o.off;
        const yaw=atan2(P[j][0]-v.p[0],-(P[j][1]-v.p[2]))+wander;
        t+=1/60;const on=t<o.hold;if(t>o.hold+o.gap){t=0;hand=1-hand;}const late=o.gap<0&&t<-o.gap;
        const u={yaw,pitch:o.pitch,sprint:true,left:+(on&&!hand||late&&!!hand),right:+(on&&!!hand||late&&!hand),jump:!!s.wall&&f%20<3||s.ground&&f%30<3};
        v.step(1/60,{drive:0,brake:0,steer:0,way:{x:0,y:1},sling:u});
        if(on&&!was){tries++;}if(o.gap>0&&on&&t>.1&&t<.12&&!s.web.some(Boolean)&&!s.wall)miss++;was=on;
        const h=v.p[1]-v.cgH-w.height(v.p[0],v.p[2]);time++;
        if(s.wall){wall++;}else if(s.ground)ground++;else{air++;H.push(h);}
        if(s.ground&&!wasG)lands++;wasG=s.ground;
        for(const e of s.events.splice(0))if(e.type==="grip")walls++;
        V.push(v.speed);top=Math.max(top,h);
        if(show&&n===1&&f%15===0)console.log((f/60).toFixed(2),"h",h.toFixed(1),"v",v.speed.toFixed(1),"vy",v.v[1].toFixed(1),s.wall?"WALL":s.ground?"ground":"",s.web.map(q=>q?q.mode+" +"+(q.point[1]-v.p[1]).toFixed(0)+" d"+hypot(q.point[0]-v.p[0],q.point[2]-v.p[2]).toFixed(0)+" len"+q.len.toFixed(0):"-").join(" "));
      }
      best.push(top);far+=hypot(v.p[0]-from[0],v.p[2]-from[2]);
    }
    const m=N*20/60,r={air:Math.round(100*air/time)+"%",street:Math.round(100*ground/time)+"%",wall:Math.round(100*wall/time)+"%",height:+med(H).toFixed(1),low:+H[Math.floor(H.length*.1)]?.toFixed(1),top:+med(best).toFixed(0),speed:+med(V).toFixed(1),"landings/min":+(lands/m).toFixed(1),"walls/min":+(walls/m).toFixed(1),"no web":Math.round(100*miss/tries)+"%","made m":Math.round(far/N)};
    // Before swings carried him: 2.5 to 3.5 m up, and in the street 23 to 34 times a minute.
    if(N>=10){assert(r.height>(name==="down"||name==="mash"?5:name==="quick"?11:13),id+" "+name+" keeps his height: "+r.height);assert(r["landings/min"]<12,id+" "+name+" stays out of the street");}
    console.log(id,name.padEnd(7),JSON.stringify(r));
  }
}
// Looking down brings him down, and Jump in the middle of a swing throws him higher than letting go does.
{
  const w={height:()=>0},b={heading:()=>0,p:[0,20,0],v:[0,0,-25],cgH:1,q:[],_basis(){},wheels:[],world:w},{Slinger}=await import("../../client/games/rig-hero/js/sling.js");
  const s=new Slinger(b),run=(end,pitch)=>{s.reset();b.p=[0,20,0];b.v=[0,0,-25];s.sites=new Sites(w,{Y:()=>0,data:{buildings:[10,-30].map(x=>({h:60,p:[x*10,-4000,(x+20)*10,-4000,(x+20)*10,100,x*10,100]}))}});
    const go=(n,u)=>{while(n--)s.sub(1/240,{way:{y:1},sling:{yaw:0,pitch,...u}});};go(200,{left:1});go(2,end);const vy=b.v[1];let top=b.p[1];for(let i=0;i<240;i++){go(1,{});top=Math.max(top,b.p[1]);}return {vy,top};};
  const off=run({},.18),leap=run({left:1,jump:true},.18),up=run({},.6),down=run({},-.4);
  console.log("let go",off,"leap",leap,"looking up",up,"looking down",down);
  assert(leap.top>off.top+2 && up.top>off.top+2 && down.top<off.top-1);
}
// Driving past underneath, a car does not catch the web meant for a building; looking down at it does.
{
  const w={height:()=>0},b={heading:()=>0,p:[0,20,0],v:[0,0,-25],cgH:1,q:[],_basis(){},wheels:[],world:w},{Slinger}=await import("../../client/games/rig-hero/js/sling.js"),s=new Slinger(b);
  const car={mass:1450,p:[0,1,-30],v:[0,0,0],L:4.4},on=(peace,pitch)=>{s.reset();b.p=[0,20,0];b.v=[0,0,-25];s.targets=[car];s.peace=peace;s.sites=new Sites(w,{Y:()=>0,data:{buildings:[]}});s.sub(1/240,{way:{y:1},sling:{yaw:0,pitch,left:1}});return s.web[0]?.car===car;};
  assert(!on(true,.18));assert(on(true,-.5));assert(on(false,-.5));
}
console.log("Swing check passed.");
