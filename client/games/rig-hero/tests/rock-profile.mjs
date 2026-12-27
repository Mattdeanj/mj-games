// Sample every cap at the height of a tall obstacle, independent of ground slope.
import assert from "node:assert/strict";
import * as T from "../vendor/three.module.min.js";
import { Rocks } from "../js/scenery.js";
import { BED, ROCK } from "../js/surfaces.js";
let worst = 0;
for (const biome of ["sierra","slickrock","pine","creek"]) {
  const tile = { tx:0,tz:0,s:new Uint8Array(129*129*3).fill(biome === "creek" ? BED : ROCK) };
  const ground = (x,z) => x*.21 - z*.08;
  const w = { meta:{biome}, NS:128, NN:129, rocks:[], feats:[], moved:[], ground, cutAt:()=>0 };
  const scene = new T.Scene(), rocks = new Rocks(scene,w,null,{trailDetail:true,rockMaterial:()=>new T.MeshBasicMaterial()});
  const ray = new T.Raycaster(), down = new T.Vector3(0,-1,0);
  for (let i=0;i<100 && Object.keys(rocks.shapes).length<8;i++) {
    const r = [i+3,5,1.8,3.25];
    rocks._garden(tile,[r]);
    const mesh=rocks.tiles.get(tile);
    for (let j=0;j<96;j++) for (let d=0;d<=.7001;d+=.025) {
      const x=r[0]+r[2]*d*Math.cos(j*Math.PI/48), z=r[1]+r[2]*d*Math.sin(j*Math.PI/48);
      ray.set(new T.Vector3(x,40,z),down);
      const y=ray.intersectObject(mesh)[0].point.y;
      worst=Math.max(worst,Math.abs(y-ground(x,z)-r[3]*(1-d**2.4)));
    }
    r.home=r.slice(); r[0]+=.5; w.moved.push(r); rocks.sync();
    assert.ok(Math.abs(mesh.geometry.attributes.position.getX(0)-r[0])<.001);
    rocks.remove(tile);
  }
  assert.equal(Object.keys(rocks.shapes).length,8);
  rocks.dispose();
}
console.log("Maximum cap error (m)",worst);
assert.ok(worst<.05);
