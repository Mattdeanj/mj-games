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
  assert(!s.web.some(Boolean));assert(Math.abs(Math.hypot(...b.v)-Math.hypot(...speed))<.1);assert(b.v[1]>=speed[1]-.1);      // letting go turns him upward, at the speed he had
 
}
b.p=[0,1,0];b.v=[0,0,0];s.reset();step(10);step(250,{left:1,right:1});
assert(s.charge>.99);assert(s.web[0].point[0]<0 && s.web[1].point[0]>0);
step(20,{right:1});step(1);assert(b.v[2]<-39 && b.v[1]>9);console.log('launch',b.v);
b.p=[0,1,0];b.v.fill(0);s.reset();step(380,{},{x:1});
assert(s.wall);step(220,{},{y:1});assert(b.p[1]>4);
step(780,{},{x:1});console.log('corner',b.p,s.wall?.nx,s.wall?.nz);assert(s.wall && Math.abs(s.wall.nz)>.99);
step(1500,{},{y:1});assert(s.ground && Math.abs(b.p[1]-30.2)<.01);
step(400,{},{y:1});assert(Math.abs(b.p[1]-30.2)<.01);
import {Combat} from '../../client/games/rig-hero/js/sling-combat.js';
import {controls} from '../../client/games/rig-hero/js/sling-play.js';
const car={mass:1450,p:[0,1,-15],v:[1,0,0],L:4.4},truck={mass:6800,p:[4,1,-18],v:[0,0,0],L:5};
const combat=new Combat(s);
function reset(){s.reset();b.p=[0,1,0];b.v.fill(0);s.targets=[car,truck];step(10);}
reset();let damage=0;
const derby={state:"run",setup:{weapons:true},strike:({power})=>damage+=power};
const tick=(opts={},n=1)=>{while(n--){const u={yaw:0,pitch:0,...opts};step(4,u);combat.step(1/60,u,derby);}};
for(let i=0;i<80&&!damage;i++){car.p[0]+=1/60;tick({right:1});if(i===10)assert.equal(s.web[1]?.car,car);}
assert.equal(s.ride,car);assert.equal(damage,0);
tick({melee:true});assert.equal(damage,0);tick({},16);assert(damage>0 && s.ride===car);
tick({jump:true});assert(b.v[1]>8 && !s.ride);
console.log("Ride, punch and jump passed");
reset();tick({cannon:true});tick();assert(combat.lines.length===3&&car.webbed>5);      // (tied down on both sides, and to something near)
const l=combat.lines[0];assert(l.car===car);
car.p[2]+=2;tick();assert(combat.lines.some(q=>q.load>0));
car.p[2]+=5;tick();assert.equal(combat.lines.length,3);car.p[2]+=12;tick();assert.equal(combat.lines.length,0);car.p[2]=-15;
tick({bomb:true});tick({},28);assert(combat.lines.some(l=>l.to===truck)&&truck.webbed>1);assert(combat.reload>7);
const pads={connected:true,held:{handbrake:1,special:1,turn:1,down:1,up:1,winch:1,camera:1,lookback:1},pad:{buttons:Array.from({length:12},()=>({pressed:true}))},squeezeL:.56,squeezeR:.83};
const inp=controls({keys:new Set(),pads},{},0,0);
assert(inp.left===.56&&inp.right===.83);assert(inp.jump&&inp.dodge&&inp.sprint&&inp.cannon&&inp.bomb&&inp.melee&&inp.strike&&inp.centre);
console.log('snare, break, burst and simulated buttons OK');
// A slack rope cannot add or subtract momentum. Check the actual solver,
// staggered press on the ground, an airborne pair and a jump off a wall.
reset();b.p=[0,8,0];b.v=[4,-1,-2];s.ground=false;
s.web[0]={point:[-10,21,-17],len:40,age:0,mode:"swing"};s.held[0]=true;
step(1,{left:.3});assert.equal(s.web[0].tension,0);assert.equal(b.v[0],4);assert(Math.abs(b.v[1]+1+17/240)<1e-7);
step(1);step(140,{left:1,right:1});assert(s.charge>.5&&!s.ground);
step(1);assert(s.burst>.8 && b.v[2]<-22);
reset();step(8,{left:1});step(160,{left:1,right:1});assert(s.ground&&s.charge>.6);
reset();step(380,{},{x:1});assert(s.wall);step(40,{},{y:1});step(1,{jump:true});assert(!s.wall&&b.v[0]<-7&&b.v[1]>7);
reset();step(130,{yaw:Math.PI/2,pitch:0,left:1});assert(s.wall);
reset();b.p=[0,10,0];s.ground=false;step(1800,{left:1,right:1});assert(s.charge<=1&&b.v.every(Number.isFinite));
console.log("Slack, airborne launch, staggered squeeze, jump off, web to wall and sustained dual hold passed");
