import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {World} from '../../client/games/rig-hero/js/world.js';
import {Sites} from '../../client/games/rig-hero/js/sling-sites.js';
import {RIGS,RIG} from '../../client/games/rig-hero/js/rigs.js';
import {Vehicle} from '../../client/games/rig-hero/js/physics.js';
import {buildRig,loadRig} from '../../client/games/rig-hero/js/rig-model.js';
import {pack,RemoteRig} from '../../client/games/rig-hero/js/remote.js';
import {Filaments} from '../../client/games/rig-hero/js/sling-fx.js';
import * as T from '../../client/games/rig-hero/vendor/three.module.min.js';
for(const id of ['k20','k21']){
  const read=async f=>new Uint8Array(await readFile(new URL('../../client/games/rig-hero/data/'+id+'/'+f,import.meta.url)));
  const json=async f=>JSON.parse(new TextDecoder().decode(await read(f)));
  const meta=await json('meta.json'),data=await json(meta.city.file);
  const w=new World(meta,read);await w.init();await w.loadPack(0);
  const sites=new Sites(w,{data,Y:(x,z)=>w.coarse(x,z)});
  const rig=RIG.kestrel,b=new Vehicle(rig,new Set(),w),s=b.tracks;s.sites=sites;
  const p=meta.path[0],yaw=meta.startHeading;
  function spawn(){ b.place(p[0]/10,p[1]/10,yaw); }
  spawn();
  const remote=new Vehicle(rig,new Set(),w);remote.place(0,0,0);
  const copy={kick:[0,0,0],off:[0,0,0],veh:remote,w,inp:{}};
  let attached=0,air=0,roof=0,wall=0;
  for(const quality of ['low','medium','high']){
    spawn();
    const low=quality==='low',m=buildRig(rig,b,new Set(),await loadRig(rig,{low})),scene=new T.Scene(),fx=new Filaments(scene,low);
    scene.add(m.root);
    for(let i=0;i<540;i++){
      const u={yaw,pitch:.31,left:i%120<46?1:0,right:i%120>=60&&i%120<106?1:0,sprint:true};
      const input={drive:0,brake:0,steer:0,way:{x:0,y:1},sling:u};
      b.step(1/60,input);
      if(s.web.some(Boolean) && i%60===0)attached++;
      if(s.wall)wall++;else if(!s.ground)air++;else if(b.p[1]>w.height(b.p[0],b.p[2])+2)roof++;
      if(i%4===0){
        m.sync();fx.draw(m,s);const packet=pack(b,0,input,b.time);
        assert(packet.every(Number.isFinite));RemoteRig.prototype._pose.call(copy,packet,packet,0,0);
        assert(Math.abs(b.p[1]-remote.p[1])<.002);
        assert.deepEqual(s.web.map(Boolean),remote.tracks.web.map(Boolean));assert.equal(!!s.wall,!!remote.tracks.wall);
        for(const h of m.hands)assert(h.matrixWorld.elements.every(Number.isFinite));
        assert(fx.pos.array.slice(0,fx.n*3).every(Number.isFinite));
      }
      assert(Number.isFinite(b.speed)&&b.speed<54.01);
    }
    console.log(id,quality,b.p.map(Math.round),{attached,air,roof,wall});
    fx.dispose();m.dispose();
  }
  assert(air && attached);
  if(id==='k20')for(const r of RIGS){
    const car=new Vehicle(r,new Set(),w);car.place(b.p[0],b.p[2],yaw);
    for(let i=0;i<30;i++)car.step(1/60,{drive:.4,steer:0,brake:0});
    assert(Number.isFinite(car.speed),r.id);
  }
}
