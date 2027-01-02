// node tests/driver-seat.mjs : the person at the wheel (js/driver.js) against every rig's real model. Run it after a rig is
// remodelled: it says when the seat or the steering wheel is no longer where SEATS has it, or a head goes through a roof.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import * as T from "../vendor/three.module.min.js";
import { GLTFLoader } from "../vendor/GLTFLoader.js";
import { MeshoptDecoder } from "../vendor/meshopt_decoder.module.js";
globalThis.self ??= globalThis; globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });
import { RIGS } from "../js/rigs.js";
import { Vehicle } from "../js/physics.js";
import { buildRig } from "../js/rig-model.js";
import { SEATS, fit, readDriver, slideSeat } from "../js/driver.js";

const read = async id => { const b = await fs.readFile(new URL("../models/" + id + ".glb", import.meta.url)); return (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), "")).scene; };
const figure = readDriver(await read("driver")), tris = m => m.geometry.index.count / 3, bad = [];
assert.ok(tris(figure.near) < 26000 && tris(figure.far) < 5500, "the figure's budget");
// Nobody is seen in these: the Tumbler (and the tank), the bulldozer and the excavator (dark glass), the Apache (its own crew of two), the Coppersmith, Kestrel and Meridian (they are their own drivers), the F1 car has its own helmet, and the living cars drive themselves.
const EMPTY = ["cherry-bomb", "hitch", "tumbler", "red-bull-rb1", "m1-abrams", "ibex-walker", "t-rex", "utahraptor", "hippo", "crocodile", "princess", "cowboy", "tamarack", "caldera", "undertow", "bulldozer", "excavator", "apache", "coppersmith", "kestrel", "meridian"];
for (const rig of RIGS) assert.equal(!!SEATS[rig.id], !EMPTY.includes(rig.id), rig.id + ": a seat, or a reason not to have one");
for (const rig of RIGS) {
  const S = SEATS[rig.id]; if (!S) continue; const say = t => bad.push(rig.id + ": " + t), f = fit(S);
  const scene = await read(rig.id), shell = scene.getObjectByName("Body"); slideSeat(rig.id, shell); shell.position.set(0, 0, 0); shell.updateMatrixWorld(true);
  // headroom: what is over the crown of the head
  const over = [], z = f.hip[2] + 0.545 * f.size * Math.sin(f.lean) - 0.02, ray = new T.Raycaster(new T.Vector3(S.seat[0], f.crown - 0.12, z), new T.Vector3(0, 1, 0), 0, 0.9);
  shell.traverse(o => { if (o.isMesh && o.parent.name !== "Passenger") { o.material.side = T.DoubleSide; over.push(o); } }); const hit = ray.intersectObjects(over, false)[0];
  if (hit && hit.point.y < f.crown - 0.012) say(`the head (${f.crown.toFixed(2)}) is through ${hit.object.material.name} at ${hit.point.y.toFixed(2)}`);
  if (f.size < 0.84) say("the cabin is too low: drawn at " + f.size.toFixed(2)); if (f.reach > 0.53) say("the wheel is out of reach: " + f.reach.toFixed(2));
  // the steering wheel is where SEATS has it: points round its rim have the model's own within 4 cm (the Cybertruck's is squared off)
  const [wx, wy, wz, rad] = S.wheel, at = [], p = new T.Vector3(), c = Math.cos(f.tilt), s = Math.sin(f.tilt); for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * Math.PI, u = Math.sin(a) * rad; at.push([wx + Math.cos(a) * rad, wy + u * c, wz - u * s, 9]); }
  for (const o of over) { const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); if (Math.abs(p.x - wx) > 0.3 || Math.abs(p.y - wy) > 0.3 || Math.abs(p.z - wz) > 0.3) continue; for (const q of at) q[3] = Math.min(q[3], Math.hypot(p.x - q[0], p.y - q[1], p.z - q[2])); } }
  const near = at.filter(q => q[3] < 0.04).length; if (near < (rig.id === "cybertruck" ? 4 : 9)) say(`no steering wheel at [${S.wheel}]: ${near} of 12 points of its rim are there`);
  // in the rig: hands on the rim straight ahead and at full lock, elbows and knees in one piece
  scene.userData.driver = figure; const veh = new Vehicle(rig, []), model = buildRig(rig, veh, new Set(), scene), g = model.root.getObjectByName("Driver"); assert.ok(g, rig.id + " has a driver");
  for (const turn of [0, 1, -1]) {
    veh.steer = turn * rig.steer * Math.PI / 180; for (let i = 0; i < 40; i++) { veh.time += 1 / 30; model.sync({}); }
    const B = n => g.getObjectByName(n).position, wheel = new T.Vector3(...S.wheel).sub(g.position).divideScalar(f.size);
    for (const k of ["L", "R"]) {
      const d = B("hand" + k).distanceTo(wheel), want = Math.hypot(rad / f.size + 0.046, 0.013, 0.112); if (Math.abs(d - want) > 0.02) say(`hand ${k} is ${(d - want).toFixed(2)} m off the rim with the wheel at ${turn}`);
      for (const [a, b, l] of [["arm", "fore", 0.305], ["fore", "hand", 0.275], ["thigh", "shin", 0.46], ["shin", "foot", 0.45]]) assert.ok(Math.abs(B(a + k).distanceTo(B(b + k)) - l) < 0.004, rig.id + " " + a + k);
      for (const n of ["hand", "arm", "fore", "thigh", "shin"]) assert.ok(Number.isFinite(g.getObjectByName(n + k).quaternion.x));
    }
  }
  model.dispose();
}
if (bad.length) { console.log(bad.join("\n")); process.exit(1); }
console.log("Driver seat check passed: " + Object.keys(SEATS).length + " rigs.");
