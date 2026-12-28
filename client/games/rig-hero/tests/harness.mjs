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
  world.restore();      // every drive starts on the ground as it was baked: no ruts, no rocks out of place
  const v = new Vehicle(RIG[rigId], gear, world, { rockMu: world.meta.biome === "slickrock" ? 1.16 : 1 });
  const o = {}; world.pathAt(s, o);
  v.place(o.x, o.z, Math.atan2(o.hx, -o.hz));
  return v;
}
// The test driver is in driver.mjs. This is the plain one it replaced: it follows the middle of the line, slows for steep
// ground, and works through the rig card when it stops moving. Kept to compare against.
export { Autopilot } from "./driver.mjs";
export class SimpleAutopilot {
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
    // creep round hairpins
    const c1 = {}, c2 = {}; w.pathAt(s + 1, c1); w.pathAt(s + 10, c2);
    const bend = Math.abs(Math.atan2(c1.hx * c2.hz - c1.hz * c2.hx, c1.hx * c2.hx + c1.hz * c2.hz));
    if (bend > 0.6) target = Math.min(target, 1.3);
    let drive = Math.max(-1, Math.min(1, (target - v.fwdSpeed) * 0.9 + Math.max(0, grade) * 1.2)), brake = 0;
    if (v.fwdSpeed > target + 1.2) { brake = Math.min(1, (v.fwdSpeed - target) * 0.4); drive = 0; }
    let steer = Math.max(-1, Math.min(1, err * 2.2));
    if (this.charge > 0 && this.back <= 0) { this.charge -= dt; drive = Math.max(drive, 0.6); }   // take a run at it
    if (this.back > 0) { this.back -= dt; steer = -steer; if (v.fwdSpeed > -1.2) { drive = -0.5; brake = 0; } else { drive = 0; brake = 0.6; } }
    else if (v.fwdSpeed < 0.3 && drive > 0.3) {
      this.stuckT += dt;
      if (this.smart && this.stuckT > 1.5) {
        if (v.tc !== "4L") v.setTC("4L");
        else if (!v.rearLock) v.rearLock = true;
        else if (!v.frontLock) v.frontLock = true;
        else if (!v.sway) v.sway = true;
        else if (v.pressure < 2) v.pressure = 2;
        else { this.tries = (this.tries || 0) + 1; if (this.tries > 3) { this.back = 2.0; this.charge = 2.5; this.recov++; this.tries = 0; } }
        this.stuckT = 0.6;
      }
    } else this.stuckT = Math.max(0, this.stuckT - dt);
    return { drive, brake, steer, reverse: drive < 0, handbrake: false, s, off };
  }
}
export function run(world, v, ap, seconds, until = Infinity, each = null, opts = {}) {
  const dt = 1 / 60; let s = 0, t = 0, maxOff = 0;
  for (; t < seconds; t += dt) {
    if (world.cross) world.cross.update(dt, [v]);      // a trail with a ferry: it carries the rig over, and holds it while it does
    const sail = world.cross && world.cross.holding, inp = sail ? { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true, s: world.ns, off: 0 } : ap.input(dt); s = inp.s; maxOff = Math.max(maxOff, inp.off);
    v.step(dt, inp); if (sail) { world.nearestOnPath(v.p[0], v.p[2], Math.max(0, ap.i)); ap.i = Math.round(world.ns / world.meta.pathStep); }
    if (opts.help) {
      // what a player does: "Back to trail" when the rig is on its side or has sat still for a while.
      // The third try at the same spot sets the rig down just past it, and is counted as a place it could not drive.
      const h = opts.help;
      if (s > (h.bestS || 0) + 1) { h.bestS = s; h.bestT = t; }
      h.downT = v.upY < 0.35 ? (h.downT || 0) + dt : 0;
      if (h.downT > 2 || t - (h.bestT || 0) > 45) {
        h.resets = (h.resets || 0) + 1; h.here = Math.abs(s - (h.lastS ?? -99)) < 12 ? (h.here || 0) + 1 : 0; h.lastS = s;
        let to = Math.max(s, h.bestS || 0) - 4;
        if (h.here >= 2) { to = Math.max(s, h.bestS || 0) + 10; (h.skips = h.skips || []).push(Math.round(to)); h.here = 0; }
        if (world.cross) to = world.cross.safe(to); const o = {}; world.pathAt(Math.max(0, to), o); if (world.cross) world.cross.meet(o.x, o.z); v.place(o.x, o.z, Math.atan2(o.hx, -o.hz));
        ap.i = Math.round(Math.max(0, to) / world.meta.pathStep); ap.back = 0; ap.charge = 0; ap.stuckT = 0;
        h.bestS = Math.max(h.bestS || 0, to); h.bestT = t; h.downT = 0;
      }
    }
    if (each) each(t, inp);
    if (s >= until || !isFinite(v.p[1])) break;
  }
  return { s, t, maxOff };
}

// The shapes and rocks one named obstacle is made of (the same reach as tools/rig-hero/obstacles-ease.mjs), and a way
// to try it taller or lower in the loaded world: set(k) makes it k times its baked height, rounded as the trail file
// rounds (shapes to the centimetre, rocks to the centimetre), so a test of a height is a test of what would be saved.
export function obstacleParts(w, o, meta = w.meta) {
  const st = meta.pathStep, P = meta.path.map(p => [p[0] / 10, p[1] / 10]);
  const a = Math.max(0, Math.floor((o.s0 - 16) / st)), b = Math.min(P.length - 1, Math.ceil((o.s1 + 16) / st));
  const near = (x, z, lim) => { for (let i = a; i <= b; i++) if ((P[i][0] - x) ** 2 + (P[i][1] - z) ** 2 < lim * lim) return true; return false; };
  const fi = [], ri = [];
  meta.feats.forEach((f, i) => { if (near(f[1], f[2], 2.5)) fi.push(i); }); meta.rocks.forEach((r, i) => { if (near(r[0] / 10, r[1] / 10, 3.4)) ri.push(i); });
  const f0 = fi.map(i => meta.feats[i][4]), r0 = ri.map(i => meta.rocks[i][3]);
  const fk = k => f0.map(h => +(h * k).toFixed(2)), rk = k => r0.map(h => Math.round(h * k));
  return { fi, ri, fk, rk, set(k) { const F = fk(k), R = rk(k); fi.forEach((i, j) => { w.feats[i].p[0] = F[j]; }); ri.forEach((i, j) => { w.rocks[i][3] = R[j] / 100; }); } };
}
