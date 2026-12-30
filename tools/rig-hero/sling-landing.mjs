// Include the post-sync vehicle effects that standalone skeleton tests miss.
import assert from 'node:assert/strict';
import {Vehicle} from '../../client/games/rig-hero/js/physics.js';
import {RIG} from '../../client/games/rig-hero/js/rigs.js';
import {Sites} from '../../client/games/rig-hero/js/sling-sites.js';
import {buildKestrel} from '../../client/games/rig-hero/js/sling-model.js';

// hud-lean reads these prototypes at module load. No HUD is constructed here.
globalThis.Node=globalThis.Element=class {};
const {Game}=await import('../../client/games/rig-hero/js/game.js');
delete globalThis.Node;
delete globalThis.Element;

const world={height:()=>0,normal(x,z,n){n[0]=n[2]=0;n[1]=1;}};
const buildings=[{h:30,p:[100,-600,300,-600,300,600,100,600]}];
for(const fps of [30,60]){
  const v=new Vehicle(RIG.kestrel,new Set(),world),s=v.tracks;
  s.sites=new Sites(world,{Y:()=>0,data:{buildings}});
  v.place(0,0,0);
  const game={veh:v,model:buildKestrel(v)};
  const body=game.model.body;
  const step=(seconds,way={},sling={})=>{
    for(let i=0;i<seconds*fps;i++){
      for(let j=0;j<60/fps;j++)v.step(1/60,{steer:0,drive:0,brake:0,way,sling:{yaw:0,...sling}});
      game.model.sync();
      Game.prototype._nod.call(game,1/fps);
    }
    return body.rotation.x*180/Math.PI;
  };
  step(.5);
  // A long sequence can leave the old body pitched nearly 40° at rest.
  for(let i=0;i<16;i++){
    step(2,{x:1},{sprint:true});
    assert(s.wall);
    step(1,{y:1});
    step(.1,{},{jump:true});
    assert(!s.wall&&!s.ground);
    step(1.45,{x:-1},{sprint:true});
    const pitch=step(2);
    assert(s.ground && v.speed===0);
    assert(Math.abs(pitch)<1e-6,'residual pitch after landing '+(i+1));
  }
  v.place(0,0,0);
  step(.5);
  step(.65,{x:1},{sprint:true});
  step(.6,{x:1},{jump:true,sprint:true});
  assert(s.wall);
  step(1,{y:1});
  assert(v.p[1]>4);
  step(.1,{},{jump:true});
  assert(!s.wall&&!s.ground);
  const idle=step(4);
  assert(s.ground);
  const running=step(1,{y:1});
  const stopped=step(3);
  console.log({fps,idle,running,stopped});
  assert([idle,running,stopped].every(deg=>Math.abs(deg)<1e-6),'vehicle pitch leaked into Kestrel');
  game.model.dispose();
}

// A normal rig still gets the visual suspension response under acceleration.
const car={veh:{rig:{},wheels:Array(4).fill({contact:true}),fwdSpeed:0},model:{body:{rotateX(a){this.pitch=a;}}}};
Game.prototype._nod.call(car,1/60);
car.veh.fwdSpeed=1;
for(let i=0;i<10;i++)Game.prototype._nod.call(car,1/60);
assert(car.model.body.pitch>0);
