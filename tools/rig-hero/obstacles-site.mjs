// Put each named obstacle where the ground asks for it, and bed it into its surroundings. Works on the baked trail
// (data/<id>/meta.json) in place, so no bake is needed:  node tools/rig-hero/obstacles-site.mjs [t34 t8 ...]
//
//  1. Where. A real obstacle with a published position (GUIDE below: miles from the trailhead in a named guide)
//     goes there. Every climbing obstacle (ledges, waterfall, notch, hump) is then slid, within reach, onto the
//     stretch of the surveyed ground that climbs like one: a steady pitch on a straight bit, rock underfoot if there
//     is any. Obstacles made of water, mud, sand or snow stay put: their ground is part of the baked tiles.
//  2. No go-around lane. The shapes are the full width again and the rocks fill both wheel tracks. The country is
//     open, so anyone who wants round an obstacle can drive round it.
//  3. Surroundings. Boulders and broken rock beside each obstacle, thickest close in, so it reads as an outcrop the
//     trail crosses and not a thing set down on the trail. (The shapes themselves now run out into the ground
//     beside the trail: `_fade` in js/world.js.)
// It marks the trail (`meta.sited`) and will not run twice on one.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { World } from "../../client/games/rig-hero/js/world.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../client/games/rig-hero/data");
// Published positions: [miles from the trailhead, the guide's whole length in miles]. Hell's Revenge from the
// csginger.com trail guide (Hell's Gate turn-off at mile 3, the Escalator at mile 5, Tip-Over Challenge at 5.2).
const GUIDE = { t34: { "Hell's Gate": [3.3, 6.5], "The Escalator": [5.0, 6.5], "Tip-Over Challenge": [5.2, 6.5] } };
const CLIMB = new Set(["ledges", "waterfall", "notch", "hump"]), FIXED = new Set(["creek", "bog", "wash", "drift"]);
const ROCK = 1;

function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

async function site(id) {
  const dir = path.join(ROOT, id), file = path.join(dir, "meta.json"), meta = JSON.parse(fs.readFileSync(file, "utf8"));
  if (meta.sited) { console.log(id, "already sited"); return; }
  if (!meta.obstacles || !meta.obstacles.length) { console.log(id, "no obstacles"); return; }
  const w = new World(JSON.parse(JSON.stringify(meta)), async f => fs.readFileSync(path.join(dir, f)));
  await w.init(); await w.loadAll();
  const L = w.length, n = Math.floor(L), o = {};
  // the surveyed ground along the line, a metre at a time (the bare tiles: no rocks, no shapes)
  const gx = new Float64Array(n), gz = new Float64Array(n), gy = new Float64Array(n), hx = new Float64Array(n), hz = new Float64Array(n), rock = new Uint8Array(n);
  const save = [w.rocks, w.rockGrid, w.featGrid]; w.rockGrid = new Map(); w.featGrid = new Map();
  for (let s = 0; s < n; s++) { w.pathAt(s, o); gx[s] = o.x; gz[s] = o.z; hx[s] = o.hx; hz[s] = o.hz; gy[s] = w.height(o.x, o.z); rock[s] = w.surface(o.x, o.z) === ROCK ? 1 : 0; }
  [w.rocks, w.rockGrid, w.featGrid] = save;
  const at = (s, d) => { const i = Math.min(n - 1, Math.max(0, Math.round(s))), f = s - i; return [gx[i] + hx[i] * f - hz[i] * d, gz[i] + hz[i] * f + hx[i] * d, Math.atan2(hz[i], hx[i])]; };
  // where a point sits against the line near s: [metres along, metres to the side]
  const sd = (x, z, s) => { let b = 0, bd = 1e9; for (let i = Math.max(0, Math.floor(s) - 70); i < Math.min(n, s + 70); i++) { const d = (gx[i] - x) ** 2 + (gz[i] - z) ** 2; if (d < bd) { bd = d; b = i; } } const dx = x - gx[b], dz = z - gz[b]; return [b + dx * hx[b] + dz * hz[b], -dx * hz[b] + dz * hx[b]]; };
  const offTrail = (x, z, s) => { for (let i = Math.max(0, Math.floor(s) - 260); i < Math.min(n, s + 260); i += 2) if ((gx[i] - x) ** 2 + (gz[i] - z) ** 2 < 3.7 * 3.7) return false; return true; };
  const zones = meta.zones || [], obs = meta.obstacles, slot = L / obs.length;
  const rocks = meta.rocks.map(r => [r[0] / 10, r[1] / 10, r[2] / 100, r[3] / 100]), feats = meta.feats;
  const report = [];
  // published positions first, so the order along the trail is the real one before anything is slid about
  obs.forEach((ob, k) => { const g = GUIDE[id] && GUIDE[id][ob.name]; ob._k = k; ob._c0 = (ob.s0 + ob.s1) / 2; ob._c = g ? g[0] / g[1] * L : ob._c0; });
  obs.sort((a, b) => a._c - b._c);
  obs.forEach((ob, k) => {
    const len = ob.s1 - ob.s0, c0 = ob._c0, R = rng(1000 * Number(id.slice(1)) + ob._k);
    // --- where
    let c = ob._c, why = "kept", reach = Math.min(320, slot * 0.3);
    const g = GUIDE[id] && GUIDE[id][ob.name];
    if (meta.biome === "polar") reach = 0;      // (Antarctica's stand where they were planned on the survey: antarctica.py `PLAN`)
    if (g) { why = "guide"; reach = 260; }
    if (reach && !FIXED.has(ob.kind) && (CLIMB.has(ob.kind) || g)) {
      const lo = Math.max(60 + len / 2, c - reach, k ? (obs[k - 1].s1 + 50 + len / 2) : 0), hi = Math.min(L - 60 - len / 2, c + reach, k + 1 < obs.length ? obs[k + 1]._c - (obs[k + 1].s1 - obs[k + 1].s0) / 2 - 50 - len / 2 : L);
      let best = null, bs = -1e9;
      for (let q = lo; q <= hi; q += 5) {
        const a = Math.max(0, Math.round(q - len / 2)), b = Math.min(n - 1, Math.round(q + len / 2));
        if (zones.some(z => "WMN".includes(z.kind) && a < z.s1 + 8 && b > z.s0 - 8)) continue;
        const rise = (gy[b] - gy[a]) / (b - a);
        let steepest = 0, bendMax = 0, rk = 0;
        for (let i = a; i < b; i += 2) { steepest = Math.max(steepest, Math.abs(gy[Math.min(n - 1, i + 6)] - gy[i]) / 6); rk += rock[i]; }
        const m = Math.round(q), tx = hx[m], tz = hz[m]; for (let i = a; i < b; i += 3) bendMax = Math.max(bendMax, Math.abs((gx[i] - gx[m]) * -tz + (gz[i] - gz[m]) * tx));
        // a climb of about one in eight, nowhere savage, straight, on rock; and not far from where it was meant to be
        const sc = -Math.abs(rise - 0.12) * 9 - Math.max(0, steepest - 0.3) * 14 - bendMax * 0.22 + rk / ((b - a) / 2) * 0.6 - Math.abs(q - c) / reach * (g ? 0.5 : 0.25);
        if (sc > bs) { bs = sc; best = q; }
      }
      if (best != null) { c = best; why = g ? "guide, set on the nearest climb" : CLIMB.has(ob.kind) ? "moved to a climb" : why; }
    }
    const delta = Math.round(c - c0);
    // --- this obstacle's own shapes and rocks
    const mine = feats.filter(f => { const [s, d] = sd(f[1], f[2], c0); return Math.abs(d) < 1.5 && s > ob.s0 - 14 && s < ob.s1 + 14; });
    const idx = []; rocks.forEach((r, i) => { const [s, d] = sd(r[0], r[1], c0); if (Math.hypot(r[0] - gx[Math.round(Math.min(n - 1, Math.max(0, s)))], r[1] - gz[Math.round(Math.min(n - 1, Math.max(0, s)))]) < 8 && Math.abs(d) < 4.6 && s > ob.s0 - 1.5 && s < ob.s1 + 1.5) idx.push([i, s, d]); });
    if (ob.bypass) {
      for (const f of mine) { if (f[0] === "S") f[5] = Math.max(f[5], 3.0); else f[5] = Math.max(f[5], 3.2); }
      // the rocks the go-around lane was cleared of: mirror the ones on the other side
      for (const [i, s, d] of [...idx]) { const r = rocks[i]; if (d * ob.bypass < -(2.4 - r[2] * 1.25)) { rocks.push([0, 0, r[2] * (0.85 + 0.3 * R()), r[3] * (0.85 + 0.3 * R())]); idx.push([rocks.length - 1, s + 0.95, -d * (0.9 + 0.2 * R())]); } }
      delete ob.bypass;
    }
    for (const f of mine) { const [s] = sd(f[1], f[2], c0), p = at(s + delta, 0); f[1] = +p[0].toFixed(1); f[2] = +p[1].toFixed(1); f[3] = +p[2].toFixed(3); }
    for (const [i, s, d] of idx) { const p = at(s + delta, d); rocks[i][0] = p[0]; rocks[i][1] = p[1]; }
    ob.s0 = +(ob.s0 + delta).toFixed(1); ob.s1 = +(ob.s1 + delta).toFixed(1); delete ob._k; delete ob._c; delete ob._c0;
    // --- surroundings: broken rock beside the obstacle, big close in and at the ends, thinning away from it
    if (!FIXED.has(ob.kind)) {
      const m = Math.round((ob.s0 + ob.s1) / 2), white = meta.biome === "polar" && [4, 9, 10].includes(w.surface(gx[m], gz[m])), want = Math.round((14 + len * 0.55) * (white ? 0.45 : 1));      // (on snow, a few broken blocks of ice)
      let made = 0;
      for (let t = 0; t < want * 4 && made < want; t++) {
        const s = ob.s0 - 6 + R() * (len + 12), far = R() * R(), d = (R() < 0.5 ? -1 : 1) * (4.1 + far * 13), p = at(s, d);
        if (!offTrail(p[0], p[1], s)) continue;
        const big = R() < 0.22 * (1 - far), r = big ? 0.9 + R() * 0.8 : 0.3 + R() * 0.5;
        rocks.push([p[0], p[1], r, r * (big ? 0.55 + R() * 0.4 : 0.4 + R() * 0.35)]); made++;
      }
    }
    report.push(`${ob.name} (${ob.kind}): ${why}, ${delta >= 0 ? "+" : ""}${delta} m, now at ${(ob.s0 / 1609.34).toFixed(2)} mi`);
  });
  meta.rocks = rocks.map(r => [Math.round(r[0] * 10), Math.round(r[1] * 10), Math.round(r[2] * 100), Math.round(r[3] * 100)]);
  meta.sited = 1;
  fs.writeFileSync(file, JSON.stringify(meta));
  console.log(id, meta.name + "\n  " + report.join("\n  "));
}

const ids = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(ROOT).filter(d => fs.existsSync(path.join(ROOT, d, "meta.json"))).sort((a, b) => a.slice(1) - b.slice(1));
for (const id of ids) await site(id);
