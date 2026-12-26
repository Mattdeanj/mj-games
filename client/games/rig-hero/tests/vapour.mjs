// node tests/vapour.mjs — no browser required. Test the renderer in isolation:
// there is deliberately no shared particle pool here to borrow from.
import assert from "node:assert/strict";
import * as THREE from "../vendor/three.module.min.js";
import { Vehicle } from "../js/physics.js";
import { RIG, jetPoints } from "../js/rigs.js";
import { Vapour } from "../js/vapour.js";
import { ASPHALT } from "../js/surfaces.js";

const rig = RIG["tesla-roadster"];
const world = { ground: (x, z) => 0.04 * x + 0.08 * z, surface: () => ASPHALT };
for (const [quality, budget] of [
  ["low", 400],
  ["medium", 1200],
  ["high", 2000],
]) {
  for (const reduced of [false, true]) {
    globalThis.matchMedia = () => ({ matches: reduced });
    const v = new Vehicle(rig, []);
    const scene = new THREE.Scene(),
      J = jetPoints(rig, v.noseZ, v.tailZ);
    const parts = { mat: { uniforms: { uTint: { value: new THREE.Color() } } } };
    const gas = new Vapour({ scene, veh: v, settings: { quality }, parts, world });
    assert.equal(gas.capacity, budget / (reduced ? 2 : 1));
    const run = (n, rear, lift, roll) => {
      for (let i = 0; i < n; i++) {
        gas.update(1 / 30, J, rear, lift, roll);
        assert.ok(gas.count <= gas.capacity);
      }
      assert.ok(gas.buffer.array.every(Number.isFinite));
    };
    v.p[1] = v.cgH + 2;
    v.man = { hover: true };
    run(90, false, true, false);
    assert.equal(scene.children.length, 1);
    assert.ok(gas.bank.length > 0 && gas.bank.length <= (reduced ? 34 : 68));
    for (const p of gas.bank) {
      assert.ok(!p.soil);
      assert.ok(Math.abs(p.y - world.ground(p.x, p.z)) < 0.6);
    }
    const parcel = gas.wake.at(-1);
    v.p[0] += 25;
    run(1, false, true, true);
    assert.ok(Math.abs(parcel.x) < 2, "old vapour followed the vehicle");
    run(180, false, true, true);
    v.man = null;
    run(1, false, false, false);
    assert.ok(
      gas.bank.some((p) => p.age === 0),
      "missing landing burst",
    );
    run(185, false, false, false);
    assert.ok(!gas.mesh.visible);
    run(20, true, false, false);
    run(60, false, false, false);
    assert.ok(gas.mesh.visible, "rear trail vanished too soon");
    run(100, false, false, false);
    assert.ok(!gas.mesh.visible);
    gas.dispose();
    assert.equal(scene.children.length, 0);
  }
}
delete globalThis.matchMedia;
console.log("Vapour checks passed.");
