// node tests/mechanic.mjs : the driver out of the rig, mending it (js/mechanic.js), beside every rig: round it and never
// through it, feet on the ground, hands on the job with its own tool in them, the toolbox down beside it, and back in the seat with nothing left behind. What sets `harm.fix` is played here by hand.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import * as T from "../vendor/three.module.min.js";
import { GLTFLoader } from "../vendor/GLTFLoader.js";
import { MeshoptDecoder } from "../vendor/meshopt_decoder.module.js";
import { RIGS } from "../js/rigs.js";
import { Vehicle } from "../js/physics.js";
import { fit, readDriver, SEATS } from "../js/driver.js";
import { Mechanic, door, wayRound } from "../js/mechanic.js";
globalThis.self ??= globalThis;
const b = await fs.readFile(new URL("../models/driver.glb", import.meta.url)), model = readDriver((await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), "")).scene);
const world = { height: (x, z) => 0.08 * x - 0.05 * z }, bad = [], DT = 1 / 30;      // a slope both ways
for (const rig of RIGS) {
  const veh = new Vehicle(rig, []), say = t => bad.push(rig.id + ": " + t), scene = new T.Scene(), man = new Mechanic({ world, scene }, model), p = n => man.group.localToWorld(man.bones[n].position.clone());
  const turn = new T.Matrix4().makeRotationFromEuler(new T.Euler(0.05, 2.1, 0.08, "YXZ")).elements; veh.m = [turn[0], turn[1], turn[2], turn[4], turn[5], turn[6], turn[8], turn[9], turn[10]]; veh.p = [40, world.height(40, 30) + veh.cgH, 30];
  if (man.lod.levels[0].object.geometry.index.count >= model.near.geometry.index.count) say("still has the seat belt on");
  const W = rig.w / 2, F = veh.a + rig.fo, R = veh.b + rig.ro, H = y => y - veh.cgH, jobs = [
    { id: "engine", at: [0, H(Math.min(1.45, rig.hood)), -F + 0.2], stand: [0, -F - 0.4], pose: "stand" }, { id: "wheel", at: [veh.halfTrack + (veh.monster ? 0.4 * veh.r : 0.12), H(Math.min(0.75, veh.r)), veh.b], stand: [W + 0.45, veh.b], pose: "crouch" },
    ...(rig.tracks && rig.tracks.rotor ? [] : [{ id: "body", at: [0.2, H(1), R], stand: [0.2, R + 0.45], pose: "stand" }]), { id: "panel", at: [-W, H(1), 0], stand: [-W - 0.45, 0], pose: "stand" }];
  for (const w of veh.wheels) [w.cx, w.cy, w.cz] = veh.toWorld(w.lx, veh.r - veh.cgH, w.lz, []);
  const step = fix => { man.sync(fix, veh, DT); man.group.updateMatrixWorld(true); for (const n in man.bones) if (!Number.isFinite(p(n).x + man.bones[n].quaternion.x)) throw new Error(rig.id + " " + n + " is nowhere"); };
  const through = () => { const [x, z] = man.at; if (Math.abs(x) < W && z > -F && z < R) say(`walks through the rig at ${x.toFixed(1)}, ${z.toFixed(1)}`); };
  for (let k = 0; k < 1; k += DT / 1.2) { step({ phase: "out", k }); if (!k && SEATS[rig.id]) { const h = fit(SEATS[rig.id]).hip, w = veh.toWorld(h[0], h[1] - veh.cgH, h[2], []); if (man.group.position.distanceTo(new T.Vector3(...w)) > 0.02) say("does not start in the seat"); } }
  for (const j of jobs) {
    const way = wayRound(veh, man.at, j.stand); assert.ok(way.len < 2 * (W + F + R) + 4, rig.id + ": the short way round");
    for (let t = 0; t < 4; t += DT) { step({ phase: "work", k: t / 4, walk: 1.4, ...j }); through(); }
    const at = new T.Vector3(...veh.toWorld(...j.at, [])), hands = p("handL").add(p("handR")).multiplyScalar(0.5).distanceTo(at); if (hands > (rig.hood > 1.6 || rig.tracks ? 0.7 : 0.4)) say(`hands ${hands.toFixed(2)} m from the ${j.id}`);      // (a giant's is higher than anybody reaches)
    const K = man.kit, held = K.g.children.filter(o => o.visible && o.isGroup), box = K.made.toolbox; if (!held.length) say("nothing in the hands at the " + j.id); for (const o of held) { const d = Math.min(...["handL", "handR"].map(n => p(n).distanceTo(o.getWorldPosition(new T.Vector3())))); if (!(d < 0.6)) say(`the ${o.name} is ${d.toFixed(2)} m from a hand at the ${j.id}`); }
    if (!box.visible || Math.abs(box.position.y - world.height(box.position.x, box.position.z)) > 0.02) say("the toolbox is not on the ground at the " + j.id);
    for (const k of ["L", "R"]) { const f = p("foot" + k), off = f.y - world.height(f.x, f.z); if (off < 0.07 || off > (j.pose === "crouch" && k === "R" ? 0.24 : 0.13)) say(`foot ${k} is ${off.toFixed(2)} m over the ground at the ${j.id}`); }
    const knee = p("shinR"), hang = knee.y - world.height(knee.x, knee.z); if (j.pose === "crouch" && (hang < 0 || hang > 0.16)) say(`the knee is ${hang.toFixed(2)} m over the ground`);
  }
  man.sync({ phase: "work", k: 0, walk: 1, ...jobs[0] }, veh, DT);      // let go on the way to the next job
  for (let k = 0; k <= 1; k += DT) { step({ phase: "in", k }); if (k < man.share) through(); } if (Math.hypot(man.at[0] - door(veh)[0], man.at[1] - door(veh)[1]) > 0.05) say("does not get back to the door");
  step(null); if (man.group.visible || Object.values(man.kit.made).some(o => o.visible && o.parent === man.kit.w)) say("still there when the repair is over"); man.dispose();
}
if (bad.length) { console.log(bad.join("\n")); process.exit(1); }
console.log("Trail repair figure check passed: " + RIGS.length + " rigs.");
