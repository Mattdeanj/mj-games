#!/usr/bin/env node
// The small model of each trail's land that rises off the paper map (js/land.js): the baked ground read on a coarse grid
// round the route. Run it after a trail is baked again; `tests/trip.mjs` fails when a trail has none or its route is outside.
//   node tools/rig-hero/relief.mjs [trail ids]
// Writes data/<id>/relief.png (16-bit heights above `base`, in steps of `q` metres) and data/relief.json (where each one lies).
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { ROOT, loadWorld } from "../../client/games/rig-hero/tests/harness.mjs";
const DATA = path.join(ROOT, "data"), LIST = path.join(DATA, "relief.json"), LONG = 144;
const all = fs.existsSync(LIST) ? JSON.parse(fs.readFileSync(LIST, "utf8")) : {}, want = process.argv.slice(2), crcT = new Int32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? -306674912 ^ (n >>> 1) : n >>> 1; return n; });
const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, "latin1"); data.copy(b, 8); let c = -1; for (let i = 4; i < 8 + data.length; i++) c = crcT[(c ^ b[i]) & 255] ^ (c >>> 8); b.writeInt32BE(~c, 8 + data.length); return b; };
function png16(w, h, v) {
  const raw = Buffer.alloc(w * 2 * h), line = w * 2; v.forEach((x, i) => raw.writeUInt16BE(x, i * 2)); const rows = [];
  for (let y = 0; y < h; y++) {      // the filter whose leftovers are smallest, row by row
    let best = null, sum = Infinity;
    for (const f of [0, 1, 2, 4]) { const r = Buffer.alloc(line + 1); r[0] = f; let s = 0; for (let i = 0; i < line; i++) { const o = y * line + i, a = i > 1 ? raw[o - 2] : 0, b = y ? raw[o - line] : 0, c = y && i > 1 ? raw[o - line - 2] : 0, p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c), q = f === 1 ? a : f === 2 ? b : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0, d = raw[o] - q & 255; r[i + 1] = d; s += d < 128 ? d : 256 - d; } if (s < sum) { sum = s; best = r; } }
    rows.push(best);
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 16;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(Buffer.concat(rows), { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
let bytes = 0;
for (const id of fs.readdirSync(DATA).filter(d => fs.existsSync(path.join(DATA, d, "meta.json"))).sort()) {
  if (want.length && !want.includes(id)) continue;
  const w = await loadWorld(id, false); let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < w.px.length; i++) { x0 = Math.min(x0, w.px[i]); x1 = Math.max(x1, w.px[i]); z0 = Math.min(z0, w.pz[i]); z1 = Math.max(z1, w.pz[i]); }
  // room round the route, and never a thin strip: the short side is at least half the long one
  const m = Math.max(60, 0.1 * Math.max(x1 - x0, z1 - z0)); let sx = x1 - x0 + 2 * m, sz = z1 - z0 + 2 * m; const long = Math.max(sx, sz); sx = Math.max(sx, long * 0.5); sz = Math.max(sz, long * 0.5);
  const res = Math.max(2, long / (LONG - 1)), W = Math.round(sx / res) + 1, H = Math.round(sz / res) + 1, ox = (x0 + x1) / 2 - (W - 1) * res / 2, oz = (z0 + z1) / 2 - (H - 1) * res / 2, h = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) h[j * W + i] = w.coarse(ox + i * res, oz + j * res);
  let lo = Infinity, hi = -Infinity; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); } const q = +Math.max(0.05, (hi - lo) / 6000).toFixed(3), base = Math.floor(lo);
  const buf = png16(W, H, Array.from(h, v => Math.round((v - base) / q))); fs.writeFileSync(path.join(DATA, id, "relief.png"), buf); bytes += buf.length;
  all[id] = { x0: +ox.toFixed(1), z0: +oz.toFixed(1), res: +res.toFixed(3), w: W, h: H, base, q, lo: Math.round(lo), hi: Math.round(hi) }; console.log(id, W + "x" + H, res.toFixed(1) + " m", Math.round(hi - lo) + " m high", buf.length);
}
fs.writeFileSync(LIST, "{\n" + Object.keys(all).sort().map(k => JSON.stringify(k) + ":" + JSON.stringify(all[k])).join(",\n") + "\n}\n"); console.log((bytes / 1e6).toFixed(2) + " MB");
