// Shared by the Node checks: load a baked trail from disk and drive it with a simple autopilot.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { World } from "../js/world.js";
import { Vehicle } from "../js/physics.js";
import { RIG } from "../js/rigs.js";

export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export async function loadWorld(id, all = true) {
  const dir = path.join(ROOT, "data", id);
  const meta = JSON.parse(fs.readFileSync(path.join(dir, "meta.json"), "utf8"));
  const w = new World(meta, async f => fs.readFileSync(path.join(dir, f)));
  await w.init();
  if (all) await w.loadAll();
  return w;
}
export function makeRig(world, rigId = "jeep-wrangler-jl", gear = [], s = 0) {
  const v = new Vehicle(RIG[rigId], gear, world, { rockMu: world.meta.biome === "slickrock" ? 1.16 : 1 });
  const o = {}; world.pathAt(s, o);
  v.place(o.x, o.z, Math.atan2(o.hx, -o.hz));
  return v;
}
// A careful driver: follows the line, slows for steep and rough ground, and uses the rig card when it stops moving.
export class Autopilot {
  constructor(world, v, opts = {}) { this.w = world; this.v = v; this.i = 0; this.stuckT = 0; this.cruise = opts.cruise || 5; this.smart = opts.smart !== false; this.log = []; this.back = 0; this.recov = 0; }
  input(dt) {
    const { w, v } = this;
    this.i = w.nearestOnPath(v.p[0], v.p[2], this.i, 60);
    const s = w.ns, off = w.nd;
    const o = {}; w.pathAt(s + 4 + Math.abs(v.fwdSpeed) * 0.9, o);
    const hd = v.heading(), want = Math.atan2(o.x - v.p[0], -(o.z - v.p[2]));
    let err = want - hd; while (err > Math.PI) err -= 2 * Math.PI; while (err < -Math.PI) err += 2 * Math.PI;
    // slow down for grade and roughness ahead
    const a = {}, b = {}; w.pathAt(s + 2, a); w.pathAt(s + 9, b);
    const grade = (w.height(b.x, b.z) - w.height(a.x, a.z)) / 7;
    let target = this.cruise / (1 + Math.abs(grade) * 5 + Math.abs(err) * 2.5);
    if (grade < -0.2) target = Math.min(target, 2.2);
    let drive = Math.max(-1, Math.min(1, (target - v.fwdSpeed) * 0.9 + Math.max(0, grade) * 1.2)), brake = 0;
    if (v.fwdSpeed > target + 1.2) { brake = Math.min(1, (v.fwdSpeed - target) * 0.4); drive = 0; }
    let steer = Math.max(-1, Math.min(1, err * 2.2));
    if (this.back > 0) { this.back -= dt; drive = -0.6; steer = -steer; }
    else if (v.fwdSpeed < 0.3 && drive > 0.3) {
      this.stuckT += dt;
      if (this.smart && this.stuckT > 1.5) {
        if (v.tc !== "4L") v.setTC("4L");
        else if (!v.rearLock) v.rearLock = true;
        else if (!v.frontLock) v.frontLock = true;
        else if (!v.sway) v.sway = true;
        else if (v.pressure < 2) v.pressure = 2;
        else if (this.stuckT > 5) { this.back = 1.6; this.recov++; this.stuckT = 0; }
        if (this.stuckT <= 5 && this.back <= 0) this.stuckT = 0.6;
      }
    } else this.stuckT = Math.max(0, this.stuckT - dt);
    return { drive, brake, steer, reverse: drive < 0, handbrake: false, s, off };
  }
}
export function run(world, v, ap, seconds, until = Infinity, each = null) {
  const dt = 1 / 60; let s = 0, t = 0, maxOff = 0;
  for (; t < seconds; t += dt) {
    const inp = ap.input(dt); s = inp.s; maxOff = Math.max(maxOff, inp.off);
    v.step(dt, inp);
    if (each) each(t, inp);
    if (s >= until || !isFinite(v.p[1])) break;
  }
  return { s, t, maxOff };
}
