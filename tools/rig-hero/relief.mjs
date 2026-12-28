#!/usr/bin/env node
// The small model of each trail's land that rises off the paper map (js/land.js), everything it needs in one file of about
// 25 KB: the baked ground read on a coarse grid round the route, its colours, the route and the places along it. Run it
// after a trail is baked again or its obstacles change; `tests/trip.mjs` fails when a file is missing or no longer matches.
//   node tools/rig-hero/relief.mjs [trail ids]          (needs Playwright, to read and write pictures)
// Writes art/land/<id>.bin: the length of a JSON head (32 bits), the head, the route as 16-bit x and z across the grid, a PNG
// of 16-bit heights above `base` in steps of `q` metres, and a WebP of the colours.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { ROOT, loadWorld } from "../../client/games/rig-hero/tests/harness.mjs";
const DATA = path.join(ROOT, "data"), OUT = path.join(ROOT, "art/land"), LONG = 144, POINTS = 520; fs.mkdirSync(OUT, { recursive: true });
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), browser = await (pw.default || pw).chromium.launch(), page = await browser.newPage();
const want = process.argv.slice(2), crcT = new Int32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? -306674912 ^ (n >>> 1) : n >>> 1; return n; });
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
const BARE = { boreal: ["#47653f", "#74785a"], slickrock: ["#a8623c", "#c98a5a"], desert: ["#a98c62", "#cdb58a"], alpine: ["#66734e", "#938c80"], forest: ["#4f6a3c", "#7d7a58"], jungle: ["#3f6b33", "#8f6a45"], pine: ["#556b42", "#8a7d5a"], sierra: ["#6f7550", "#a39a86"], prairie: ["#7d8a4a", "#a59a63"], polar: ["#dfe6ee", "#5a4d44"] };
// The places along the way: a trail's obstacles, or the named parts of a road, a circuit or a city.
function stops(meta) {
  if (meta.obstacles && meta.obstacles.length) return meta.obstacles.map(o => ({ name: o.name, s: (o.s0 + o.s1) / 2, rating: o.rating || 0, note: o.needs || o.note || "" }));
  return ((meta.paved && meta.paved.sections) || []).map(q => ({ name: q.name, s: q.s, rating: 0, note: "" }));
}
// The part of a survey picture that is a picture. Where the satellite's own ended, a few trails' files go on with its last
// line drawn out to the edge (Black Bear Pass, for one): those rows or columns are all alike.
// [left, top, right, bottom], or null where it is all one colour (the drag strip) and shows nothing.
function real({ data: d, w, h }) {
  const run = (n, m, at) => { let k = 0; for (; k < n - 1; k++) { let e = 0, c = 0; for (let i = 0; i < m; i += 5) { const a = at(0, i), b = at(k + 1, i); e += Math.abs(d[a] - d[b]) + Math.abs(d[a + 1] - d[b + 1]) + Math.abs(d[a + 2] - d[b + 2]); c += 3; } if (e / c > 6) break; } return k > 8 ? k : 0; };
  const u0 = run(w, h, (k, i) => (i * w + k) * 4), v0 = run(h, w, (k, i) => (k * w + i) * 4), u1 = w - 1 - run(w, h, (k, i) => (i * w + w - 1 - k) * 4), v1 = h - 1 - run(h, w, (k, i) => ((h - 1 - k) * w + i) * 4);
  return u1 - u0 < 40 || v1 - v0 < 40 ? null : [u0, v0, u1, v1];
}
// One colour to each point of the grid, as sRGB bytes: the survey picture where there is one, livened a little, since it is
// dull seen this small. Past its edges the ground goes on in the picture's own colours, darker on the slopes.
function tints(meta, R, h, pic) {
  const out = new Uint8Array(R.w * R.h * 3), box = pic && meta.color && real(pic), C = box && meta.color, span = Math.max(1, R.hi - R.lo), bare = (BARE[meta.biome] || BARE.forest).map(c => [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)));
  const steep = (i, j) => { const dx = h[j * R.w + Math.min(R.w - 1, i + 1)] - h[j * R.w + Math.max(0, i - 1)], dz = h[Math.min(R.h - 1, j + 1) * R.w + i] - h[Math.max(0, j - 1) * R.w + i]; return Math.hypot(dx, dz) / (2 * R.res); };
  const seen = (u, v, c) => { const q = (v * pic.w + u) * 4, d = pic.data, m = (d[q] + d[q + 1] + d[q + 2]) / 3; for (let k = 0; k < 3; k++) c[k] = (m + (d[q + k] - m) * 1.35) * gain; return c; }, c = [0, 0, 0];
  const [u0, v0, u1, v1] = box || [0, 0, 0, 0]; let gain = 1;
  if (C) { const mean = [0, 0, 0]; let n = 0; for (let v = v0; v < v1; v += 9) for (let u = u0; u < u1; u += 9) { seen(u, v, c); for (let k = 0; k < 3; k++) mean[k] += c[k]; n++; } gain = Math.max(1, Math.min(1.9, 92 * 3 * n / (mean[0] + mean[1] + mean[2])));      // deep forest is nearly black from up there
    for (let k = 0; k < 3; k++) { bare[0][k] = mean[k] / n * gain; bare[1][k] = bare[0][k] * 0.8 + bare[1][k] * 0.12; } }
  const EDGE = 14;      // points of the picture over which the one fades into the other
  for (let j = 0, k = 0; j < R.h; j++) for (let i = 0; i < R.w; i++, k++) {
    let on = 0; if (C) { const u = (R.x0 + i * R.res - C.x0) / C.res, v = (R.z0 + j * R.res - C.z0) / C.res; on = Math.max(0, Math.min(1, Math.min(u - u0, v - v0, u1 - u, v1 - v) / EDGE)); if (on) seen(Math.round(u), Math.round(v), c); }
    const t = on < 1 ? Math.min(1, steep(i, j) * (C ? 1.1 : 1.6) + (C ? 0 : 0.35 * (h[k] - R.lo) / span)) : 0;
    for (let q = 0; q < 3; q++) { const plain = bare[0][q] + (bare[1][q] - bare[0][q]) * t; out[k * 3 + q] = Math.max(0, Math.min(255, plain + ((on ? c[q] : 0) - plain) * on)); }
  }
  return out;
}

// (run in the page: pictures are read and written there)
async function paint({ meta, R, h, jpg }) {
  const surface = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d", { willReadFrequently: true })]; }; let pic = null;
  if (jpg) { const i = new Image(); i.src = "data:image/jpeg;base64," + jpg; await i.decode(); const [c, g] = surface(i.width, i.height); g.drawImage(i, 0, 0); pic = { data: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }; }
  const t = tints(meta, R, h, pic), [c, g] = surface(R.w, R.h), d = g.createImageData(R.w, R.h); for (let i = 0; i < R.w * R.h; i++) { d.data.set(t.subarray(i * 3, i * 3 + 3), i * 4); d.data[i * 4 + 3] = 255; } g.putImageData(d, 0, 0); return c.toDataURL("image/webp", 0.86).split(",")[1];
}
await page.addScriptTag({ content: "const BARE = " + JSON.stringify(BARE) + ";\n" + [real, tints, paint].join("\n") });
let bytes = 0;
for (const id of fs.readdirSync(DATA).filter(d => fs.existsSync(path.join(DATA, d, "meta.json"))).sort()) {
  if (want.length && !want.includes(id)) continue;
  const w = await loadWorld(id, false); let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < w.px.length; i++) { x0 = Math.min(x0, w.px[i]); x1 = Math.max(x1, w.px[i]); z0 = Math.min(z0, w.pz[i]); z1 = Math.max(z1, w.pz[i]); }
  // room round the route, and never a thin strip: the short side is at least half the long one
  const m = Math.max(60, 0.1 * Math.max(x1 - x0, z1 - z0)); let sx = x1 - x0 + 2 * m, sz = z1 - z0 + 2 * m; const long = Math.max(sx, sz); sx = Math.max(sx, long * 0.5); sz = Math.max(sz, long * 0.5);
  const res = Math.max(2, long / (LONG - 1)), W = Math.round(sx / res) + 1, H = Math.round(sz / res) + 1, ox = (x0 + x1) / 2 - (W - 1) * res / 2, oz = (z0 + z1) / 2 - (H - 1) * res / 2, h = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) h[j * W + i] = w.coarse(ox + i * res, oz + j * res);
  let lo = Infinity, hi = -Infinity; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); } const q = +Math.max(0.05, (hi - lo) / 6000).toFixed(3), base = Math.floor(lo);
  const png = png16(W, H, Array.from(h, v => Math.round((v - base) / q))), R = { x0: +ox.toFixed(1), z0: +oz.toFixed(1), res: +res.toFixed(3), w: W, h: H, base, q, lo: Math.round(lo), hi: Math.round(hi) }, m0 = w.meta;
  const jpg = m0.color ? fs.readFileSync(path.join(DATA, id, m0.color.file)).toString("base64") : null, webp = Buffer.from(await page.evaluate(a => paint(a), { meta: { biome: m0.biome, color: m0.color }, R, h: Array.from(h), jpg }), "base64");
  const along = s => { let i = 0; while (i < w.px.length - 1 && w.ps[i] < s) i++; return i; }, places = stops(m0).map(({ s, ...o }) => { const i = along(s); return { ...o, x: +w.px[i].toFixed(1), z: +w.pz[i].toFixed(1) }; });
  const n = Math.min(POINTS, w.px.length), line = Buffer.alloc(n * 4), part = (v, a, L) => Math.round(Math.max(0, Math.min(1, (v - a) / L)) * 65535); for (let i = 0; i < n; i++) { const k = Math.round(i / (n - 1) * (w.px.length - 1)); line.writeUInt16LE(part(w.px[k], R.x0, (W - 1) * R.res), i * 4); line.writeUInt16LE(part(w.pz[k], R.z0, (H - 1) * R.res), i * 4 + 2); }
  const head = Buffer.from(JSON.stringify({ id, biome: m0.biome, arena: m0.arena ? 1 : 0, ...(m0.dunes ? { dunes: 1 } : {}), loop: m0.paved && m0.paved.loop ? 1 : 0, R, n, stops: places, png: png.length })), size = Buffer.alloc(4); size.writeUInt32LE(head.length);
  const buf = Buffer.concat([size, head, line, png, webp]); fs.writeFileSync(path.join(OUT, id + ".bin"), buf); bytes += buf.length; console.log(id, W + "x" + H, res.toFixed(1) + " m", Math.round(hi - lo) + " m high", "png " + png.length, "webp " + webp.length, "in all " + buf.length);
}
await browser.close(); console.log((bytes / 1e6).toFixed(2) + " MB");
