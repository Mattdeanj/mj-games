// Writes the ground of a made-up place (habitat.mjs, kingdom.mjs) in the form bake.py writes a surveyed trail. `ground(x, z)` gives { h, cls, veg, tread }.
import fs from "node:fs";
import path from "node:path";
import { png, png16 } from "./playground.mjs";

const NEAR = 128, MID = 2048, MIDRES = 8, HQ = 0.02;
// A smooth line through the points, a few metres at a time.
export function smooth(P, loop = false, step = 6) {
  const n = P.length, out = [], at = i => loop ? P[(i + n) % n] : P[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < (loop ? n : n - 1); i++) { const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), m = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < m; k++) { const t = k / m, t2 = t * t, t3 = t2 * t; out.push(b.map((_, e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t2 + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t3))); } }
  if (!loop) out.push(P[n - 1]); return out;
}
// How far a point is from a piece of line, and how far along it.
export const segD = (x, z, a, b) => { const ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez))); return [Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t), t]; };

// The near, mid and far pictures into `out`; returns what meta.json says of them. pack: near tiles to a picture.
export function writeGround(out, ground, pack = 18) {
  fs.mkdirSync(out, { recursive: true }); for (const f of fs.readdirSync(out)) fs.unlinkSync(path.join(out, f));
  const n1 = NEAR + 1, tiles = []; for (let tz = -3; tz <= 2; tz++) for (let tx = -3; tx <= 2; tx++) tiles.push([tx, tz]);
  const packs = [];
  for (let pi = 0; pi < tiles.length; pi += pack) {
    const part = tiles.slice(pi, pi + pack), cols = 6, rows = Math.ceil(part.length / cols), H = new Uint16Array(rows * n1 * cols * n1), S = Buffer.alloc(rows * n1 * cols * n1 * 3), list = [];
    part.forEach(([tx, tz], k) => {
      const g = new Array(n1 * n1); let lo = Infinity;
      for (let j = 0; j < n1; j++) for (let i = 0; i < n1; i++) { const q = g[j * n1 + i] = ground(tx * NEAR + i, tz * NEAR + j); if (q.h < lo) lo = q.h; }
      const base = Math.floor(lo), r = Math.floor(k / cols), c = k % cols;
      for (let j = 0; j < n1; j++) for (let i = 0; i < n1; i++) { const q = g[j * n1 + i], o = (r * n1 + j) * cols * n1 + c * n1 + i;
        H[o] = Math.max(0, Math.min(65535, Math.round((q.h - base) / HQ))); S[o * 3] = q.cls; S[o * 3 + 1] = Math.round(q.tread * 255); S[o * 3 + 2] = Math.round(Math.max(0, Math.min(1, q.veg)) * 255); }
      list.push([tx, tz, base]);
    });
    const name = "near-" + String(pi / pack).padStart(2, "0") + ".png", sname = "surf-" + String(pi / pack).padStart(2, "0") + ".png";
    fs.writeFileSync(path.join(out, name), png16(cols * n1, rows * n1, H)); fs.writeFileSync(path.join(out, sname), png(cols * n1, rows * n1, S, 8, 2));
    packs.push({ h: name, s: sname, cols, tiles: list, s0: 0 });
  }
  const n2 = MID / MIDRES + 1, midTiles = [[-1, -1], [0, -1], [-1, 0], [0, 0]], cols = 4, MH = new Uint16Array(n2 * cols * n2), mlist = [];
  midTiles.forEach(([tx, tz], k) => {
    const g = new Float32Array(n2 * n2); let lo = Infinity;
    for (let j = 0; j < n2; j++) for (let i = 0; i < n2; i++) { const h = g[j * n2 + i] = ground(tx * MID + i * MIDRES, tz * MID + j * MIDRES).h; if (h < lo) lo = h; }
    const base = Math.floor(lo); for (let j = 0; j < n2; j++) for (let i = 0; i < n2; i++) MH[j * cols * n2 + k * n2 + i] = Math.min(65535, Math.round((g[j * n2 + i] - base) / 0.1)); mlist.push([tx, tz, base]);
  });
  fs.writeFileSync(path.join(out, "mid-00.png"), png16(cols * n2, n2, MH));
  const fn = 257, fx0 = -MID - 14000, fsize = 2 * MID + 28000, fres = fsize / (fn - 1), FH = new Uint16Array(fn * fn), fh = new Float32Array(fn * fn); let fbase = Infinity;
  for (let j = 0; j < fn; j++) for (let i = 0; i < fn; i++) { const h = fh[j * fn + i] = ground(fx0 + i * fres, fx0 + j * fres).h; if (h < fbase) fbase = h; }
  fbase = Math.floor(fbase); for (let i = 0; i < fn * fn; i++) FH[i] = Math.min(65535, Math.round((fh[i] - fbase) / 0.1));
  fs.writeFileSync(path.join(out, "far.png"), png16(fn, fn, FH));
  return { tiles: tiles.length, near: { size: NEAR, n: n1, q: HQ, packs }, mid: { size: MID, n: n2, res: MIDRES, q: 0.1, packs: [{ h: "mid-00.png", cols, tiles: mlist }] }, far: { file: "far.png", x0: fx0, z0: fx0, size: fsize, n: fn, base: fbase, q: 0.1 } };
}
// A closed line walked in even steps of `step` metres: [[x, z] in tenths of a metre], and its length.
export function walk(fine, step = 2) {
  const pts = [[Math.round(fine[0][0] * 10), Math.round(fine[0][1] * 10)]]; let run = 0, len = 0;
  for (let i = 1; i < fine.length; i++) { const q = Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]); run += q; len += q; if (run >= step) { run -= step; pts.push([Math.round(fine[i][0] * 10), Math.round(fine[i][1] * 10)]); } }
  return { pts, len };
}
// meta.json, and the place's entry in index.json (bake.py's file: the entry goes in as text, as in playground.mjs). Returns the size in bytes.
export function writeMeta(out, meta, listed) {
  fs.writeFileSync(path.join(out, "meta.json"), JSON.stringify(meta));
  const bytes = fs.readdirSync(out).reduce((a, f) => a + fs.statSync(path.join(out, f)).size, 0), ID = meta.id;
  if (listed) {
    const ip = path.join(path.dirname(out), "index.json"), entry = { id: ID, length: meta.length, gain: 0, lidar: 0, bytes, lat: meta.origin.lat, lon: meta.origin.lon, biome: meta.biome, elevMax: meta.elevMax, approx: false };
    const text = JSON.stringify({ [ID]: entry }, null, 1).slice(2, -2), raw = fs.readFileSync(ip, "utf8"), at = raw.indexOf('\n "' + ID + '": {');
    fs.writeFileSync(ip, at < 0 ? raw.replace(/\n}\s*$/, ",\n" + text + "\n}") : raw.slice(0, at + 1) + text + raw.slice(raw.indexOf("\n }", at) + 3));
  }
  return bytes;
}
