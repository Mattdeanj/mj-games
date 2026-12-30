import assert from 'node:assert/strict';
import {Slinger} from '../../client/games/rig-hero/js/sling.js';
import {Sites} from '../../client/games/rig-hero/js/sling-sites.js';
const b={heading:()=>0,p:[0,1,0],v:[0,0,0],cgH:1,q:[],_basis(){},wheels:[],world:{height:()=>0}};
const s=new Slinger(b),step=(n,u={},way={})=>{while(n--)s.sub(1/240,{way,sling:{yaw:0,...u}})};
const buildings=[-30,10].map(x=>({h:30,p:[x*10,-600,(x+20)*10,-600,(x+20)*10,100,x*10,100]}));
s.sites=new Sites(b.world,{Y:()=>0,data:{buildings}});
step(20);step(70,{jump:true},{y:1});assert(b.p[1]>2);step(300);assert(s.ground);
assert(s.sites.ray(b.p,[40,6,-10]).t<.4);
for(const hand of ['left','right']){
  b.p=[0,10,0];b.v=[0,0,-15];s.reset();step(70,{[hand]:1});
  assert(s.web[+(hand==='right')]);const speed=b.v.slice();step(1);
  assert(!s.web.some(Boolean));assert(Math.hypot(...b.v.map((n,i)=>n-speed[i]))<.1);
}
b.p=[0,1,0];b.v=[0,0,0];s.reset();step(10);step(250,{left:1,right:1});
assert(s.charge>.99);assert(s.web[0].point[0]<0 && s.web[1].point[0]>0);
step(20,{right:1});step(1);assert(b.v[2]<-39 && b.v[1]>9);console.log('launch',b.v);
b.p=[0,1,0];b.v.fill(0);s.reset();step(380,{},{x:1});
assert(s.wall);step(220,{},{y:1});assert(b.p[1]>4);
step(780,{},{x:1});console.log('corner',b.p,s.wall?.nx,s.wall?.nz);assert(s.wall && Math.abs(s.wall.nz)>.99);
step(1500,{},{y:1});assert(s.ground && b.p[1]===31);
step(400,{},{y:1});assert(b.p[1]===31);
