// node tests/qr.mjs : the QR code maker (js/qr.js) and the connection bars (js/link.js), without a browser. ("QR and link check passed.")
// Every length from 1 to 213 bytes was read back with a separate reader (jsQR) when this was written, 2026-12-27; the prints below
// are of codes that reader took. After a change to js/qr.js, read them back again: with jsqr installed in <dir>, JSQR=<dir> does it.
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";
import { qr } from "../js/qr.js";
import { LinkMeter, tripLevel } from "../js/link.js";
let bad = 0; const ok = (c, what, v) => { if (!c) bad++; console.log((c ? "  ok   " : "  FAIL ") + what + (v === undefined ? "" : "  " + JSON.stringify(v))); };
const print = t => createHash("sha256").update(qr(t).map(r => r.join("")).join("\n")).digest("hex").slice(0, 16), link = "https://mj-games.vercel.app/client/games/rig-hero/?room=WKHW";
ok(qr(link).length === 33 && print(link) === "94fffd302971fcb7", "a link to a room", print(link)); ok(qr("a".repeat(200)).length === 57 && print("a".repeat(200)) === "7fc27d216fc2a9d2", "a long one"); ok(qr("a".repeat(214)) === null, "too long is refused");
if (process.env.JSQR) {
  const read = createRequire(path.resolve(process.env.JSQR) + "/")("jsqr"); let wrong = 0;
  for (let n = 1; n <= 213; n++) {
    const t = (link + "&server=https://é.example/").padEnd(230, "x9-Z").slice(0, n).replace(/é/g, "e"), m = qr(t), W = (m.length + 8) * 4, d = new Uint8ClampedArray(W * W * 4).fill(255);
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const r = m[(y >> 2) - 4]; if (r && r[(x >> 2) - 4]) d.fill(0, (y * W + x) * 4, (y * W + x) * 4 + 3); }
    const r = read(d, W, W); if (!r || r.data !== t) wrong++;
  }
  ok(!wrong, "read back at every length", wrong);
}
// ---- the bars: reports 15 a second, then rough ones, then none
const run = (gaps, ms) => { const m = new LinkMeter(); let t = 100; m.heard(t, ms); for (const g of gaps) m.heard(t += g, ms); return [m, t]; }, even = Array(90).fill(1 / 15);
{ const [m, t] = run(even, 60); ok(m.level(t) === 3, "even reports: three bars"); ok(m.level(t + 0.5) === 2 && m.level(t + 1.5) === 1 && m.level(t + 3.5) === 0, "then none: two, one, no signal"); ok(m.level(t + 1.5, 1.4) === 3, "unless it was this device that stood still"); }
{ const [m, t] = run([...even, 0.9, ...Array(20).fill(1 / 15)], 60); ok(m.level(t) === 1, "a gap of 0.9 s: one bar"); for (let i = 1; i <= 75; i++) m.heard(t + i / 15, 60); ok(m.level(t + 5) === 3, "and back to three once that is behind"); }
{ const [m, t] = run(even, 300); ok(m.level(t) === 2, "a slow round trip: two"); const [k, u] = run(even, 900); ok(k.level(u) === 1, "a very slow one: one"); const [q, w] = run(even, undefined); ok(q.level(w) === 3, "a friend on an older copy, who sends none, is judged by the reports alone"); }
ok(new LinkMeter().level(1) === null && tripLevel(0) === 0, "nothing is said before the first report");
if (bad) { console.log(bad + " failed."); process.exit(1); } console.log("QR and link check passed.");
