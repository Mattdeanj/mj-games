// Run with node tests/trees.mjs. Exercise the same cache and seed mapping as Forest.add.
import assert from "node:assert/strict";
import { Forest, TREE_VARIANTS } from "../js/scenery.js";

const f = Object.create(Forest.prototype);
f.geo = {};
const trees = "spruce fir aspen pine oak pinyon juniper stonepine snag saguaro palm street".split(" ");
const plants = "sage rabbitbrush bush manzanita tuft reed clump fern yucca pricklypear palmetto".split(" ");
const start = performance.now();
let maxTree = 0, maxFar = 0, maxPlant = 0, worst = 0;
for (const kind of [...trees, ...plants]) {
  const small = plants.includes(kind), heights = new Set();
  for (let v = 0; v < (small ? 3 : TREE_VARIANTS); v++) {
    const pair = [false, true].map(low => {
      const geo = f._geo(kind, v, low), n = geo.attributes.position.count;
      const name = kind + " " + v + (low ? " far" : " near");
      assert.equal(geo, f._geo(kind, v, low), name);
      for (const attr of ["position", "normal", "color", "luv"]) {
        const a = geo.attributes[attr];
        assert.equal(a.count, n, name);
        assert.equal(a.itemSize, attr === "luv" ? 2 : 3);
        assert(a.array.every(Number.isFinite), name);
      }
      assert(geo.index.array.every(i => i < n), name);
      const tris = geo.index.count / 3;
      assert(tris <= (low ? 60 : small ? 120 : 2500), name + " " + tris);
      if (low) maxFar = Math.max(maxFar, tris);
      else if (small) maxPlant = Math.max(maxPlant, tris);
      else maxTree = Math.max(maxTree, tris);
      geo.computeBoundingBox();
      return geo.boundingBox.max.y;
    });
    if (!small) {
      heights.add(pair[0]);
      const delta = Math.abs(pair[0] / pair[1] - 1);
      worst = Math.max(worst, delta);
      assert(delta < 0.00001, kind + " " + v + " " + pair);
    }
  }
  if (!small) assert(heights.size >= 5, kind);
}
console.log({ maxTree, maxPlant, maxFar, worst, testMs: Math.round(performance.now() - start) });
