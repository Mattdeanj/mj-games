// Gear sits on the rig it is fitted to: nothing hangs in the air. node tests/gear-fit.mjs [rig ids] [card ids]        ("Gear fit check passed.")
// Each card that shows is fitted alone on each rig. Its pieces are joined wherever they touch, and every group of pieces has to
// touch the rig's own model (or a wheel or an axle) somewhere. WITH=lift-3,tire-40 fits those as well each time. ALL=1 prints every card's figures. JOBS=n for how many at once.
import fs from "node:fs/promises";
import os from "node:os";
import { fork } from "node:child_process";
import * as T from "../vendor/three.module.min.js";
globalThis.self ??= globalThis; globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });      // (node has no image decoder)
const { RIGS, GEAR, fitsRig } = await import("../js/rigs.js");
(await import("../js/gear-weld.js")).WELD.on = false;
const NEAR = 0.022, CELL = 0.03, STEP = 0.014;      // m: how close counts as touching, and how finely surfaces are sampled
const also = (process.env.WITH || "").split(",").filter(Boolean), args = process.argv.slice(2), inside = !!process.env.GEAR_FIT_PART;
const rigs = RIGS.filter(r => !r.tracks && !r.slinger && !r.morph), some = rigs.filter(r => args.includes(r.id)), cards = [...GEAR.map(g => g.id), "ind-sc", "tread-mt", "tread-snow", "tread-sand", "tread-slick", "tread-perf"], picked = cards.filter(c => args.includes(c));
const key = (x, y, z) => (Math.floor(x / CELL) + 512) * 1048576 + (Math.floor(y / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512;
const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), P = new T.Vector3(), tri = new T.Box3();
// points all over a mesh's surface, no further apart than `step`
function samples(o, matrix, step, only = null, out = []) {
  const at = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : at.count;
  for (let i = 0; i < n; i += 3) {
    const q = k => ix ? ix.getX(i + k) : i + k; A.fromBufferAttribute(at, q(0)).applyMatrix4(matrix); B.fromBufferAttribute(at, q(1)).applyMatrix4(matrix); C.fromBufferAttribute(at, q(2)).applyMatrix4(matrix);
    if (only && !only.intersectsBox(tri.setFromPoints([A, B, C]))) continue;
    const m = Math.min(200, Math.max(1, Math.ceil(Math.max(A.distanceTo(B), B.distanceTo(C), C.distanceTo(A)) / step)));
    for (let u = 0; u <= m; u++) for (let v = 0; v <= m - u; v++) { P.set(0, 0, 0).addScaledVector(A, u / m).addScaledVector(B, v / m).addScaledVector(C, (m - u - v) / m); out.push(P.x, P.y, P.z); }
  }
  return out;
}
// kept by cells of CELL, one point to each 8 mm
const grid = pts => { const g = new Map(), had = new Set(); for (let i = 0; i < pts.length; i += 3) { const f = (Math.floor(pts[i] * 125) + 2048) * 16777216 + (Math.floor(pts[i + 1] * 125) + 2048) * 4096 + Math.floor(pts[i + 2] * 125) + 2048; if (had.has(f)) continue; had.add(f); const k = key(pts[i], pts[i + 1], pts[i + 2]); let c = g.get(k); if (!c) g.set(k, c = []); c.push(pts[i], pts[i + 1], pts[i + 2]); } return g; };
const flat = g => { const o = []; for (const c of g.values()) for (const x of c) o.push(x); return o; };
// do these points come within NEAR of those in the grid
function touches(pts, g) {
  for (let i = 0; i < pts.length; i += 3) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
    const cell = g.get(key(pts[i] + a * CELL, pts[i + 1] + b * CELL, pts[i + 2] + c * CELL)); if (!cell) continue;
    for (let j = 0; j < cell.length; j += 3) if ((cell[j] - pts[i]) ** 2 + (cell[j + 1] - pts[i + 1]) ** 2 + (cell[j + 2] - pts[i + 2]) ** 2 < NEAR * NEAR) return true;
  }
  return false;
}
const moved = (pts, m) => { const o = []; for (let i = 0; i < pts.length; i += 3) { P.set(pts[i], pts[i + 1], pts[i + 2]).applyMatrix4(m); o.push(P.x, P.y, P.z); } return o; };
// how far apart they are, for the report
function apart(pts, body) { let best = 1e9; const s = 3 * Math.max(1, Math.round(pts.length / 900)), t = 3 * Math.max(1, Math.round(body.length / 60000)); for (let i = 0; i < pts.length; i += s) for (let j = 0; j < body.length; j += t) { const d = (body[j] - pts[i]) ** 2 + (body[j + 1] - pts[i + 1]) ** 2 + (body[j + 2] - pts[i + 2]) ** 2; if (d < best) best = d; } return Math.sqrt(best); }
async function run(list) {
  const { MeshoptDecoder } = await import("../vendor/meshopt_decoder.module.js"), { GLTFLoader } = await import("../vendor/GLTFLoader.js"), { Vehicle } = await import("../js/physics.js"), { buildRig } = await import("../js/rig-model.js"), bad = [];
  for (const rig of list) {
    const f = await fs.readFile(new URL("../models/" + rig.id + ".glb", import.meta.url)), data = f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength), shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    const { scene: model } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data, ""); let still = null, stillPts = null;
    for (const card of picked.length ? picked : cards) {
      if (!fitsRig(rig, card)) continue;
      const scene = model.clone(true), gear = new Set([...also, card]), v = new Vehicle(rig, gear), m = buildRig(rig, v, gear, scene);
      v.p[1] = v.cgH; for (const w of v.wheels) { w.cx = w.lx; w.cy = v.r; w.cz = w.lz; } m.sync({ drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false }); m.root.updateMatrixWorld(true);
      const pieces = [], own = []; m.root.traverse(o => { if (!o.isMesh || !shown(o)) return; if (!o.userData.gear) { own.push(o); return; } if (!o.isInstancedMesh) pieces.push({ o, at: o.matrixWorld.clone() }); else for (let i = 0; i < o.count; i++) { const at = new T.Matrix4(); o.getMatrixAt(i, at); pieces.push({ o, at: at.premultiply(o.matrixWorld) }); } });
      if (!pieces.length) continue;
      const box = new T.Box3(); for (const p of pieces) { p.pts = samples(p.o, p.at, STEP); p.box = new T.Box3().setFromArray(p.pts); p.up = p; box.union(p.box); p.box.expandByScalar(NEAR / 2); } box.expandByScalar(0.3);
      // the body is sampled once for all the cards, in its own axes; the wheels and axles move, so they are done for each card, near the gear only
      const shell = m.root.getObjectByName("Body"), part = o => { for (; o; o = o.parent) if (o === shell) return true; return false; }, back = shell.matrixWorld.clone().invert();
      if (!still) { const pts = []; for (const o of own) if (part(o)) samples(o, back.clone().multiply(o.matrixWorld), STEP, null, pts); still = grid(pts); stillPts = flat(still); }
      const moving = []; for (const o of own) if (!part(o)) samples(o, o.matrixWorld, STEP, box, moving);
      const g = grid(moving), root = p => p.up === p ? p : (p.up = root(p.up)); for (const p of pieces) { p.grid = grid(p.pts); p.pts = flat(p.grid); p.held = touches(p.pts, g) || touches(p.loc = moved(p.pts, back), still); }
      for (let i = 0; i < pieces.length; i++) for (let j = 0; j < i; j++) { let a = pieces[i], b = pieces[j]; if (root(a) === root(b) || root(a).held && root(b).held || !a.box.intersectsBox(b.box)) continue; if (a.pts.length > b.pts.length) [a, b] = [b, a]; if (touches(a.pts, b.grid)) { a = root(a); b = root(b); b.held ||= a.held; a.up = b; } }
      const groups = new Map(); for (const p of pieces) { const r = root(p); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(p); }
      const near = flat(g);
      for (const [r, G] of groups) {
        if (r.held) continue; const far = Math.min(...G.map(p => Math.min(apart(p.pts, near), apart(p.loc, stillPts)))), b = new T.Box3(); for (const p of G) b.union(p.box); const c = b.getCenter(new T.Vector3()), s = b.getSize(new T.Vector3());
        bad.push(rig.id + " " + card + ": " + G.length + " piece" + (G.length > 1 ? "s" : "") + " hang " + Math.round(far * 100) + " cm clear, at " + c.toArray().map(x => x.toFixed(2)) + " size " + s.toArray().map(x => x.toFixed(2)));
      }
      if (process.env.ALL) bad.push("# " + rig.id + " " + card + ": " + pieces.length + " pieces, " + groups.size + " groups");
    }
  }
  return bad;
}
if (inside) process.on("message", async ids => { try { process.send(await run(rigs.filter(r => ids.includes(r.id)))); } catch (e) { console.error(e); process.exit(1); } process.exit(0); });
else {
  const list = some.length ? some : rigs, jobs = Math.min(list.length, +process.env.JOBS || os.cpus().length), share = Array.from({ length: jobs }, () => []); list.forEach((r, i) => share[i % jobs].push(r.id));
  const out = (await Promise.all(share.map(ids => new Promise((ok, no) => { const c = fork(new URL(import.meta.url), args, { env: { ...process.env, GEAR_FIT_PART: "1" } }); c.on("message", ok); c.on("exit", code => code && no(new Error("a part stopped"))); c.send(ids); })))).flat();
  const said = {}; for (const l of out.sort()) { const k = l.split(":")[0]; said[k] = (said[k] || 0) + 1; if (said[k] <= 4) console.log(l); else if (said[k] === 5) console.log(k + ": and more"); } const n = out.filter(l => l[0] !== "#").length;
  if (n) { console.log(n + " groups of pieces hang in the air."); process.exit(1); }
  console.log(list.length + " rigs. Gear fit check passed.");
}
