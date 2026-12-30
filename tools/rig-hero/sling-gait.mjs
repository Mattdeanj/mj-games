// Run the actual controller and sample the skinned boots on a flat street.
import assert from 'node:assert/strict';
import {Vector3} from '../../client/games/rig-hero/vendor/three.module.min.js';
import {Vehicle} from '../../client/games/rig-hero/js/physics.js';
import {RIG} from '../../client/games/rig-hero/js/rigs.js';
import {buildKestrel} from '../../client/games/rig-hero/js/sling-model.js';

const world={height:()=>0, normal(x,z,n){n[0]=n[2]=0;n[1]=1;}};
for(const low of [true,false])for(const fps of [30,60]){
  const v=new Vehicle(RIG.kestrel,new Set(),world);
  v.place(0,0,0);
  const model=buildKestrel(v,low), mesh=model.body.children.find(o=>o.isSkinnedMesh);
  const bones=mesh.skeleton.bones, skin=mesh.geometry.attributes.skinIndex;
  const feet=bones.filter(b=>b.position.y===-.428);
  assert.equal(feet.length,2);
  const boots=feet.map(f=>Array.from({length:skin.count},(_,k)=>k)
    .filter(k=>skin.getX(k)===bones.indexOf(f)));
  const p=new Vector3();
  for(const speed of [0,1.5,7,12,0]){
    const input={steer:0,drive:0,brake:0,way:{x:0,y:speed/(speed>7?12:7)},sling:{sprint:speed>7,yaw:0}};
    let cross=0,armPower=0,legPower=0;
    let previous,drift=0,contacts=0,flight=0,lastSupport=-1,changes=0;
    const plants=[0,0];
    for(let frame=0;frame<fps*2;frame++){
      for(let j=0;j<60/fps;j++)v.step(1/60,input);
      model.sync();
      mesh.skeleton.update();
      assert(mesh.skeleton.boneMatrices.every(Number.isFinite));
      if(frame<fps/2)continue;
      const h=boots.map(indices=>{
        let min=Infinity;
        for(const k of indices)min=Math.min(min,mesh.getVertexPosition(k,p).applyMatrix4(mesh.matrixWorld).y);
        return min;
      });
      const z=feet.map(f=>f.getWorldPosition(p).z);
      // Compare left-right separation along the direction of travel.
      // An arm should drive forward with the opposite knee.
      const wrists=model.hands.map(f=>f.getWorldPosition(p).z);
      const knees=feet.map(f=>f.parent.getWorldPosition(p).z);
      const arm=wrists[0]-wrists[1],leg=knees[0]-knees[1];
      cross+=arm*leg;
      armPower+=arm*arm;
      legPower+=leg*leg;
      assert(Math.min(...h)>-.005,'sole penetrates ground');
      if(Math.min(...h)>.03)flight++;
      if((h[0]<.016)!==(h[1]<.016)){
        const support=h[0]<.016?0:1;
        if(lastSupport>=0 && support!==lastSupport)changes++;
        lastSupport=support;
      }
      if(!speed){
        assert(Math.abs(z[1]-z[0])>.12,'idle feet should be staggered');
        assert(Math.max(...h)<.003,'both boots grounded at rest');
      }
      for(let i=0;i<2;i++){
        if(h[i]>=.016)continue;
        plants[i]++;
        if(previous && previous.h[i]<.016){
          drift+=Math.abs(z[i]-previous.z[i]);
          contacts++;
        }
      }
      previous={h,z};
    }
    assert(plants.every(n=>n>=fps*.12) && contacts,'both legs need sustained contact');
    if(speed)assert(cross/Math.sqrt(armPower*legPower)<-.8,"opposite hand and knee should lead together");
    if(speed)assert(changes>=2,"feet should alternate");
    assert(drift/contacts*fps<.42,'ankle sliding during support');
    assert(speed>=7 ? flight>0 : flight===0,'flight only while running');
    console.log({low,fps,speed,plants,flight,driftCm:+(100*drift/contacts).toFixed(2)});
  }
  model.dispose();
}
