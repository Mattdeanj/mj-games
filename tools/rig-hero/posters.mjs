// The fight posters of the demolition menu (js/bill.js), printed from real crashes: art/posters.webp, all of them on one sheet in the order of
// ARENAS, torn edges and all, and art/posters.json, where each one is. They hang on the wall, and are the small pictures in the list.
//   node tools/rig-hero/poster-shots.mjs SHOTS        (the crashes, one picture an arena)
//   node tools/rig-hero/posters.mjs SHOTS
// A new arena needs a line in INK, and a picture. tests/bill.mjs says so if one is missing.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "../../client/games/rig-hero/tests/serve.mjs";
import { ARENAS } from "../../client/games/rig-hero/js/derby-picks.js";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw, ART = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../client/games/rig-hero/art");
// paper, dark ink, spot color, how it is laid out (0 title over the picture, 1 under it, 2 across it on a slant), the line at the top, the title's lines
const INK = {
  pit: ["#e9d9ae", "#1d1512", "#d33a20", 0, "TONIGHT! SIX RIGS, ONE WINNER", ["THE PIT"]], jumps: ["#efdfb4", "#1a1f33", "#f08a1c", 1, "SEE THEM FLY! SEE THEM LAND!", ["JUMP", "YARD"]],
  yard: ["#ddd2b4", "#171a19", "#3f8f6b", 2, "NOWHERE TO RUN, PLENTY TO HIT", ["SCRAPYARD"]], mud: ["#e6cf9d", "#2a170c", "#a8651f", 0, "BRING BOOTS. BRING A TOWEL.", ["MUD BOWL"]],
  crusher: ["#ecd88f", "#15130f", "#e0a800", 1, "STEEL AGAINST STEEL", ["CRUSHERS"]], squeeze: ["#e4d6b6", "#1b1420", "#c02a55", 2, "THE WALLS WANT YOU", ["CLOSING", "WALLS"]],
  lake: ["#dfe3dc", "#14263a", "#3d9fc4", 0, "WINTER SPECTACULAR", ["FROZEN", "LAKE"]], roof: ["#e8d6b9", "#1c1a2e", "#8e4fb8", 1, "TEN FLOORS UP, NO RAILS", ["ROOFTOP"]],
  carrier: ["#dcdcc8", "#122031", "#d4452b", 0, "ALL HANDS ON DECK", ["AIRCRAFT", "CARRIER"]], volcano: ["#edcf98", "#1f0e0a", "#ee4a12", 2, "HOTTEST TICKET ON EARTH", ["VOLCANO"]],
  coliseum: ["#eddcb2", "#2a1608", "#c9781e", 1, "2,000 YEARS IN THE MAKING", ["ANCIENT", "COLISEUM"]], quarry: ["#dcdabd", "#12241f", "#1f9a8e", 2, "SWIM TRUNKS NOT INCLUDED", ["FLOODED", "QUARRY"]]
};
const W = 384, H = 536, COLS = 4, shots = process.argv[2] || "/tmp/posters", ids = ARENAS.map(a => a.id), miss = ids.filter(id => !INK[id] || !fs.existsSync(path.join(shots, id + ".png"))); if (miss.length) { console.error("No ink or no picture for: " + miss.join(", ")); process.exit(1); }
const s = await serve(), b = await chromium.launch(), p = await b.newPage(); p.on("pageerror", e => console.log(e.stack)); await p.goto(s.url + "css/menus.css"); const todo = ARENAS.map(a => ({ id: a.id, small: a.small.toUpperCase(), ink: INK[a.id], pic: "data:image/png;base64," + fs.readFileSync(path.join(shots, a.id + ".png")).toString("base64") }));
const out = await p.evaluate(async ({ todo, W, H, COLS, url }) => {
  for (const w of [600, 700]) document.fonts.add(await new FontFace("Barlow Condensed", "url(" + url + "vendor/fonts/barlow-condensed-" + w + ".woff2)", { weight: String(w) }).load());
  const F = (px, w = 700) => w + " " + px + "px 'Barlow Condensed'", K = 2, sheet = document.createElement("canvas"); sheet.width = W * COLS; sheet.height = H * Math.ceil(todo.length / COLS); const S = sheet.getContext("2d"); S.imageSmoothingQuality = "high";
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d", { willReadFrequently: true })]; }, rgb = q => [1, 3, 5].map(i => parseInt(q.slice(i, i + 2), 16)), rnd = k => () => (k = (k * 16807) % 2147483647) / 2147483647;
  for (const [n, t] of todo.entries()) {
    const [paper, ink, spot, kind, top, title] = t.ink, R = rnd(911 + n * 71), w = W * K, h = H * K, [c, g] = canvas(w, h), m = 26 * K, A = rgb(ink), B = rgb(spot), P = rgb(paper), iw = w - m * 2;
    g.fillStyle = paper; g.fillRect(0, 0, w, h); g.textAlign = "center"; g.textBaseline = "alphabetic";
    // where things go
    const slim = kind === 2 && title.length > 1, big = slim ? 84 * K : title.length > 1 ? 116 * K : 132 * K, fit = (s, px, wide) => { g.font = F(px); const k = g.measureText(s).width; return [px, wide / k]; }, tall = slim ? 65 * K : title.length > 1 ? 88 * K : 118 * K, block = tall * title.length, head = 54 * K, foot = 66 * K;
    const py = kind === 0 ? head + block + 16 * K : head, ph = kind === 2 ? h - head - foot : h - head - foot - block - 16 * K;
    // the picture: the spot color under a dot screen in the dark ink, light parts left as paper
    const im = new Image(); im.src = t.pic; await im.decode(); const [q, G] = canvas(iw, ph), low = kind === 2 ? ph * 0.62 : ph, k = Math.max(iw / im.width, low / im.height) * 1.04, dw = im.width * k, dh = im.height * k; G.drawImage(im, (iw - dw) / 2, ph - low + Math.min(0, low - dh) * (kind === 2 ? 0.25 : 0.42), dw, dh); if (kind === 2) { G.fillStyle = "#fff"; G.fillRect(0, 0, iw, ph - low); G.fillStyle = "#777"; for (let i = 0; i < 24; i += 2) { const a = Math.PI + i * Math.PI / 24, e = a + Math.PI / 24, y = ph - low; G.beginPath(); G.moveTo(iw / 2, y); G.lineTo(iw / 2 + Math.cos(a) * 2000, y + Math.sin(a) * 2000); G.lineTo(iw / 2 + Math.cos(e) * 2000, y + Math.sin(e) * 2000); G.fill(); } } const D = G.getImageData(0, 0, iw, ph), d = D.data, cell = 5.2, L = new Float32Array(iw * ph), hist = []; for (let i = 0; i < L.length; i++) { L[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255; if (i % 97 === 0) hist.push(L[i]); } hist.sort((a, b) => a - b); const lo = hist[hist.length * 0.03 | 0], hi = hist[hist.length * 0.93 | 0];
    for (let y = 0; y < ph; y++) for (let x = 0; x < iw; x++) { const i = y * iw + x, l = Math.pow(Math.max(0, Math.min(1, (L[i] - lo) / (hi - lo))), 0.85), u = (x * 0.707 + y * 0.707) / cell, v = (-x * 0.707 + y * 0.707) / cell, dot = 0.5 + 0.25 * (Math.cos(u * 6.283) + Math.cos(v * 6.283)), r = d[i * 4], e = d[i * 4 + 2], warm = Math.max(0, (Math.max(r, d[i * 4 + 1], e) - Math.min(r, d[i * 4 + 1], e)) / 255 - 0.16) * 1.9;
      const dark = Math.max(0, Math.min(1, ((1 - l) * 1.18 - dot) * 3.4 + 0.5)), col = Math.max(0, Math.min(0.96, 0.3 + (1 - y / ph) * 0.42 * (l < 0.97 ? 1 : 0.55) + warm)) * (l > 0.985 ? 0.5 : 1); for (let j = 0; j < 3; j++) { const a = P[j] + (B[j] - P[j]) * col; d[i * 4 + j] = a + (A[j] - a) * dark * 0.95; } d[i * 4 + 3] = 255; }
    G.putImageData(D, 0, 0); g.drawImage(q, m, py); g.strokeStyle = ink; g.lineWidth = 4 * K; g.strokeRect(m, py, iw, ph);
    // the line at the top, the title, the foot
    const put = (s, y, px, wide, fill, max = 1.45) => { const [f, sx] = fit(s, px, wide); g.save(); g.translate(w / 2, y); g.scale(Math.min(max, sx), 1); g.font = F(f); g.fillStyle = fill; g.fillText(s, 0, 0); g.restore(); };
    g.fillStyle = ink; g.fillRect(m, 18 * K, iw, 30 * K); put(top, 41 * K, 25 * K, iw - 14 * K, paper, 1.15);
    const words = (y0, back) => title.forEach((s, i) => { const y = y0 + tall * (i + 1) - 9 * K; if (!back) put(s, y + 5 * K, big, iw - 10 * K, ink, 2.1); g.save(); g.translate(back ? 0 : -4 * K, 0); put(s, y, big, iw - 10 * K, back ? paper : spot, 2.1); g.restore(); });
    if (kind === 0) words(head + 4 * K); else if (kind === 1) words(py + ph + 6 * K); else { g.save(); g.translate(w / 2, h * 0.215); g.rotate(-0.1); g.translate(-w / 2, 0); g.fillStyle = ink; g.fillRect(-40, -8 * K, w + 80, block + 22 * K); g.fillStyle = spot; g.fillRect(-40, -3 * K, w + 80, block + 12 * K); g.beginPath(); words(-4 * K, true); g.restore(); g.fillStyle = paper; g.fillRect(0, 0, m - 2 * K, h); g.fillRect(w - m + 2 * K, 0, m, h); }
    g.fillStyle = spot; g.fillRect(m, h - foot + 12 * K, iw, 36 * K); put(t.small, h - foot + 40 * K, 31 * K, iw - 20 * K, B[0] * 0.3 + B[1] * 0.59 + B[2] * 0.11 > 125 ? ink : paper, 1.25); g.fillStyle = ink; g.font = F(12 * K, 600); g.fillText("DEMOLITION   ·   NO REFUNDS   ·   NO MERCY", w / 2, h - 5 * K);
    // age: folds, stains, rubbed ink, specks
    const X = g.getImageData(0, 0, w, h), x = X.data, folds = [[0, h * (0.47 + R() * 0.06)], [1, w * (0.47 + R() * 0.06)]], spots = Array.from({ length: 5 }, () => [R() * w, R() * h, (30 + R() * 90) * K, R() < 0.5]), noise = (a, b) => Math.sin(a * 0.013 + n) * Math.sin(b * 0.017 + n * 2) + 0.6 * Math.sin(a * 0.041 + b * 0.031 + n * 3) + 0.35 * Math.sin(a * 0.11 - b * 0.093 + 3 * Math.sin(a * 0.007 + b * 0.019)) + 0.3 * Math.sin(a * 0.23 + b * 0.19 + 4 * Math.sin(b * 0.011 - a * 0.023));
    for (let y = 0; y < h; y++) for (let a = 0; a < w; a++) { const i = (y * w + a) * 4, N = noise(a, y), r = Math.random(); let wear = Math.max(0, N - 1.3) * 1.1 * (r > 0.35 ? 1 : 0.2) + (r < 0.012 ? 0.5 : 0), sh = 1 + (r - 0.5) * 0.07 - 0.04 * N; for (const [v, at] of folds) { const o = Math.abs((v ? a : y) - at + N * 1.5); if (o < 2.6) wear = Math.max(wear, 0.75 - o * 0.2 + r * 0.2); else if (o < 9) sh *= 0.93 + o * 0.007; } for (const [sx, sy, sr, ring] of spots) { const o = Math.hypot(a - sx, y - sy) + N * 9; if (o < sr) sh *= ring ? 1 - 0.13 * Math.max(0, 1 - Math.abs(o - sr * 0.93) / 7) - 0.03 : 1 - 0.1 * (1 - o / sr); } const ed = Math.min(a, y, w - a, h - y); sh *= 1 - 0.2 * Math.exp(-ed / 34); wear = Math.min(0.9, wear); for (let j = 0; j < 3; j++) x[i + j] = (x[i + j] + (P[j] * 1.03 - x[i + j]) * wear) * sh * [1, 0.985, 0.94][j]; }
    g.putImageData(X, 0, 0);
    // torn: the paper's own pale edge shows round the print
    const edge = (inset, rough) => { const r = rnd(77 + n * 31), pts = [], J = () => (r() - 0.5) * rough * 2, side = (x0, y0, x1, y1, ox, oy) => { for (let i = 0; i < 40; i++) { const u = i / 40, bite = Math.max(0, Math.sin(u * 9 + n * 2 + ox * 3 + oy * 5) - 0.72) * 46 * K; pts.push([x0 + (x1 - x0) * u + ox * (inset + bite) + J(), y0 + (y1 - y0) * u + oy * (inset + bite) + J()]); } }; side(0, 0, w, 0, 0, 1); side(w, 0, w, h, -1, 0); side(w, h, 0, h, 0, -1); side(0, h, 0, 0, 1, 0);
      const cut = n % 4, z = (26 + 16 * Math.abs(Math.sin(n * 7))) * K + inset * 1.4; const C = [[0, 0], [w, 0], [w, h], [0, h]][cut]; for (const q of pts) { const dx = Math.abs(q[0] - C[0]), dy = Math.abs(q[1] - C[1]), o = z - dx - dy; if (o > 0) { q[0] += Math.sign(w / 2 - C[0]) * (o / 2 + J()); q[1] += Math.sign(h / 2 - C[1]) * (o / 2 + J()); } } return pts; }, trace = (z, pts) => { z.beginPath(); pts.forEach((q, i) => i ? z.lineTo(...q) : z.moveTo(...q)); z.closePath(); };
    const [o, O] = canvas(w, h); trace(O, edge(2 * K, 1.6 * K)); O.fillStyle = "#f4ecd8"; O.fill(); O.save(); trace(O, edge(5 * K, 2.4 * K)); O.clip(); O.drawImage(c, 0, 0); O.restore();
    S.drawImage(o, (n % COLS) * W + 2, Math.floor(n / COLS) * H + 2, W - 4, H - 4);
  }
  return sheet.toDataURL("image/webp", 0.66);
}, { todo, W, H, COLS, url: s.url });
fs.writeFileSync(path.join(ART, "posters.webp"), Buffer.from(out.split(",")[1], "base64")); fs.writeFileSync(path.join(ART, "posters.json"), JSON.stringify({ w: W, h: H, cols: COLS, rows: Math.ceil(ids.length / COLS), ids }) + "\n"); console.log("posters", Math.round(fs.statSync(path.join(ART, "posters.webp")).size / 1024) + " KB"); await b.close(); s.close();
