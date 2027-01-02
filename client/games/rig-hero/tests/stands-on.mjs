// node tests/stands-on.mjs [trail,trail...] [rig]
// A rig must stand on what is drawn, not in it. Some surfaces are drawn above the ground the rig drives on: a paved
// track's asphalt, the Playground's road, a city's pavements. `World.shown` says by how much at a spot, and the rig's
// model is raised by it, wheel by wheel (`sync` in js/rig-model.js). This looks straight down at the scene at points
// along and beside each trail, finds the surface that is drawn there, and checks it against the ground plus `shown`.
// Then it parks the rig across a kerb or a road edge and checks that each tyre's foot is at the surface drawn under it.
// Without arguments: both cities, every paved track and road, the Playground and the drag strip (about six minutes).
// It is no use on a trail: rocks and water are drawn by other means and read as ground that is not there.
// Ends "Stands-on check passed."
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const trails = (process.argv[2] || "k20,k21,k1,k2,k3,k5,k6,k7,k11,k12,p1,k4").split(","), rig = process.argv[3] || "toyota-supra-mk4";
const SINK = 0.045, FLOAT = 0.045;      // m a drawn surface may stand over, or under, where the model's tyres are put
const SHARE = 0.03;                     // the share of spots that may be out by more (a kerb's own face, a road's edge, a rock)
const WORST = 0.12;                     // m: and none of them by more than this
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let failed = 0;
for (const trail of trails) {
  const page = await (await b.newContext({ viewport: { width: 400, height: 300 } })).newPage();
  page.on("pageerror", e => { console.log("pageerror", e.message); failed++; });
  await page.goto(s.url + "?trail=" + trail + "&rig=" + rig + "&hook=1&convoy=");
  await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 180000 });
  const r = await page.evaluate(async () => {
    const g = window.__rh.game, w = g.world, v = g.veh, THREE = await import("./vendor/three.module.min.js");
    g.running = false; await w.loadAll();
    const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), o = {}, skip = new Set(), meshes = [];
    g.model.root.traverse(x => skip.add(x));
    // what is ground to look at: solid meshes that are not the rig (no dust, shadows, glass, tyre marks or crowds)
    const collect = () => { meshes.length = 0; g.scene.updateMatrixWorld(true); g.scene.traverse(x => { if (!x.isMesh || skip.has(x) || x.isInstancedMesh) return; for (let p = x; p; p = p.parent) if (!p.visible) return; const m = Array.isArray(x.material) ? x.material[0] : x.material; if (m && !(m.transparent && m.depthWrite === false)) meshes.push(x); }); };
    const drawn = (x, z, y) => { ray.set(new THREE.Vector3(x, y + 0.6, z), down); ray.far = 3; const h = ray.intersectObjects(meshes, false)[0]; return h ? h.point.y : NaN; };
    // in a city the street is looked at as far as its walls and a bridge as far as its rail: nothing is stood on the ledge outside
    const walled = (ax, az, bx, bz) => { const G = g.city && g.city.grid; if (!G) return false; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = G.get((Math.floor(ax / 16) + i + 32768) * 65536 + Math.floor(az / 16) + j + 32768); if (!c) continue; const q = c.seg; for (let n = 0; n < q.length; n += 7) { const ex = q[n + 2] - q[n], ez = q[n + 3] - q[n + 1], dx = bx - ax, dz = bz - az, d = dx * ez - dz * ex; if (!d) continue; const t = ((q[n] - ax) * ez - (q[n + 1] - az) * ex) / d, u = ((q[n] - ax) * dz - (q[n + 1] - az) * dx) / d; if (t > 0 && t < 1 && u >= 0 && u <= 1) return true; } } return false; };
    const res = [], N = Math.max(12, Math.min(40, Math.round(w.length / 150)));
    let edge = null;      // a place where the surface drawn steps up beside the trail: the rig is parked across it afterwards
    for (let k = 0; k < N; k++) {
      const sv = 8 + (w.length - 16) * k / (N - 1); w.pathAt(sv, o);
      for (let i = 0; i < 60; i++) if (!g.view.update(o.x, o.z, 8, g.q)) break;
      collect();
      let last = null; const P = w.meta.paved, reach = P && w.halfAt ? w.halfAt(w.nearestOnPath(o.x, o.z)) + (P.rail ?? 3.3) - 0.5 : 0;
      for (let off = -9; off <= 9; off += 0.75) {
        const x = o.x - o.hz * off, z = o.z + o.hx * off; if (!w.nearTile(x, z)) continue;
        if (reach && Math.abs(off) > reach) continue;      // a road is looked at as far as its barriers
        const ph = w.height(x, z), sh = w.shown(x, z, w.surface(x, z)), y = drawn(x, z, ph + sh); if (!(y === y)) continue;
        if (walled(o.x, o.z, x, z)) continue;
        if (w.walkY && w.walkY(x, z) - ph > 0.3) continue;      // a paved deck over a sunk road: not a kerb, and nothing is stood on it
        res.push({ s: Math.round(sv), off, d: y - ph - sh });
        if (last !== null && Math.abs(off) < 7 && Math.abs(sh - last) > 0.04 && (!edge || Math.abs(off) < Math.abs(edge.off))) edge = { s: sv, off: off - 0.375 };
        last = sh;
      }
    }
    // park across the edge: the left wheels one side of it, the right wheels the other
    let park = null;
    if (edge) {
      w.pathAt(edge.s, o); const x = o.x - o.hz * edge.off, z = o.z + o.hx * edge.off;
      for (let i = 0; i < 60; i++) if (!g.view.update(x, z, 8, g.q)) break;
      v.place(x, z, Math.atan2(o.hx, -o.hz));
      window.__rh.hooks = { input: () => ({ gas: 0, brake: 1, steer: 0, handbrake: true }) };
      for (let i = 0; i < 90; i++) g.tick(1 / 30);
      collect(); g.model.root.updateMatrixWorld(true);
      park = { s: Math.round(edge.s), off: edge.off, wheels: v.wheels.map((wh, i) => { const sh = w.shown(wh.cx, wh.cz, wh.surf), y = drawn(wh.cx, wh.cz, w.height(wh.cx, wh.cz) + sh); return { shown: +sh.toFixed(3), foot: +(wh.cy - v.r + sh - y).toFixed(3) }; }) };
    }
    return { res, park, len: Math.round(w.length) };
  });
  await page.close();
  const d = r.res.map(x => x.d).sort((p, q) => p - q), out = r.res.filter(x => x.d > SINK || x.d < -FLOAT), worst = r.res.reduce((m, x) => Math.abs(x.d) > Math.abs(m.d) ? x : m, { d: 0 });
  const bad = out.length > SHARE * d.length || Math.abs(worst.d) > WORST;
  console.log(trail.padEnd(4), d.length + " spots, drawn surface against where the tyres are put: middle " + (d[d.length >> 1] * 100).toFixed(1) + " cm, " + out.length + " out by more than 4.5 cm, worst " + (worst.d * 100).toFixed(1) + " cm at " + worst.s + " m" + (bad ? "  FAIL" : ""));
  if (bad) { failed++; console.log("     " + out.slice(0, 12).map(x => x.s + "m/" + x.off + ":" + (x.d * 100).toFixed(0)).join(" ")); }
  if (r.park) {
    // a tyre's foot is its centre less its radius: on its own weight it squashes a centimetre or two into the surface
    const f = r.park.wheels.map(x => x.foot), badP = f.some(x => x > 0.03 || x < -0.07);
    console.log("     parked across an edge at " + r.park.s + " m: raised " + r.park.wheels.map(x => (x.shown * 100).toFixed(0)).join(", ") + " cm; tyre feet over the drawn surface " + f.map(x => (x * 100).toFixed(1)).join(", ") + " cm" + (badP ? "  FAIL" : ""));
    if (badP) failed++;
  }
}
await b.close(); s.close();
console.log(failed ? failed + " FAILED" : "Stands-on check passed.");
process.exit(failed ? 1 : 0);
