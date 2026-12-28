// Pace notes for a rally stage (js/rally.js): what a co-driver reads out, worked out from the road itself. The bends come
// from the mapped centre line and the crests from the surveyed height of the road, so a note is never about something that
// is not there. These are the game's own notes, not a real crew's. No three.js in here: tests/rally.mjs reads it in Node.
//
// A bend is called by its number, the way most crews do it: 1 is the slowest, 6 is nearly flat out.
const R_MAX = 420, TURN_MIN = 0.12;                                  // the gentlest radius (m) and the least turn in all (rad) that is a bend at all
const GRADE = [[17, "hairpin"], [27, 1], [44, 2], [70, 3], [115, 4], [190, 5], [R_MAX, 6]];      // up to this radius (m) it is called this
export const CREST = 0.0032, JUMP = 0.0075;                          // how sharply the road falls away (1/m): a crest you can feel at speed, and one that throws a rally car
const WORD = ["", "one", "two", "three", "four", "five", "six"];

const grade = r => (GRADE.find(g => r <= g[0]) || [0, 6])[1];

// How hard the road bends (1/m, positive to the driver's right) at each path point, over about 10 m either side.
export function bendsOf(w) {
  const n = w.px.length, st = w.meta.pathStep || 2, h = Math.max(1, Math.round(9 / st)), k = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - h), b = Math.min(n - 1, i + h); if (i === a || i === b) continue;
    const ux = w.px[i] - w.px[a], uz = w.pz[i] - w.pz[a], vx = w.px[b] - w.px[i], vz = w.pz[b] - w.pz[i], lu = Math.hypot(ux, uz) || 1, lv = Math.hypot(vx, vz) || 1;
    k[i] = Math.asin(Math.max(-1, Math.min(1, (ux * vz - uz * vx) / (lu * lv)))) / ((lu + lv) / 2);
  }
  return k;
}
// Where the road drops away: [{ s, k }], k the sharpest fall-away over about 8 m either side.
export function crestsOf(w, y = w.meta.paved.y) {
  const st = w.meta.pathStep || 2, h = Math.max(1, Math.round(8 / st)), n = y.length, d = h * st, out = [];
  let best = null;
  for (let i = h; i < n - h; i++) {
    const k = (2 * y[i] - y[i - h] - y[i + h]) / 100 / (d * d);
    if (k > CREST) { if (!best || k > best.k) best = { i, k }; }
    if (best && (k <= CREST * 0.6 || i - best.i > 30 / st)) { out.push({ s: best.i * st, k: best.k }); best = null; }
  }
  return out.filter((c, i) => !(out[i - 1] && c.s - out[i - 1].s < 25 && out[i - 1].k >= c.k) && !(out[i + 1] && out[i + 1].s - c.s < 25 && out[i + 1].k > c.k));
}

// The notes between two places on the road, in the order they are met:
// { s, end, dir (-1 left, 1 right, 0 no bend), grade ("hairpin", 1..6 or 0), long, tightens, opens, crest: "" | "crest" | "jump", gap: metres of nothing after it }
export function paceNotes(w, from = 0, to = w.length) {
  const st = w.meta.pathStep || 2, K = bendsOf(w), n = K.length, list = [];
  for (let i = Math.floor(from / st); i < Math.min(n, to / st);) {
    const sg = Math.sign(K[i]); if (Math.abs(K[i]) < 1 / R_MAX) { i++; continue; }
    let j = i, turn = 0, top = 0; const on = q => q < n && Math.sign(K[q]) === sg && Math.abs(K[q]) >= 1 / R_MAX, join = Math.round(14 / st);
    for (;;) { while (on(j)) { turn += Math.abs(K[j]) * st; top = Math.max(top, Math.abs(K[j])); j++; } let q = j; while (q < j + join && !on(q)) q++; if (!on(q)) break; j = q; }      // two bends the same way with hardly a car's length between them are one
    if (turn > TURN_MIN) {
      const m = j - i, third = Math.max(1, Math.floor(m / 3)), peak = (a, b) => { let v = 0; for (let q = a; q < b; q++) v = Math.max(v, Math.abs(K[q])); return v; }, a = peak(i, i + third), b = peak(j - third, j);
      // a short kink is not as slow as its radius says: what counts is how far it turns the car as well
      const r = 1 / top * (turn < 0.35 ? 1.45 : 1), g = grade(r), dist = m * st;
      list.push({ s: i * st, end: j * st, dir: sg, grade: g, long: dist > 90 && turn > 0.9 || dist > 160, tightens: dist > 40 && b > a * 1.7 && b > 0.8 * top, opens: false, crest: "" });
    }
    i = j;
  }
  for (const c of crestsOf(w)) {
    if (c.s < from || c.s > to) continue; const kind = c.k >= JUMP ? "jump" : "crest";
    const on = list.find(q => c.s > q.s - 18 && c.s < q.end + 6);
    if (on) { if (on.crest !== "jump") on.crest = kind; on.lip = c.s; } else list.push({ s: c.s, end: c.s + 4, dir: 0, grade: 0, crest: kind, lip: c.s });
  }
  list.sort((a, b) => a.s - b.s);
  // a flat-out six with nothing about it is left out where it only fills the air between two real calls
  const out = list.filter((q, i) => !(q.grade === 6 && !q.crest && !q.long && list[i + 1] && list[i + 1].s - q.end < 60 && list[i + 1].grade !== 6));
  out.forEach((q, i) => { q.gap = Math.max(0, (out[i + 1] ? out[i + 1].s : to) - q.end); });
  return out;
}

const round = m => m < 25 ? 0 : m < 100 ? Math.round(m / 10) * 10 : m < 400 ? Math.round(m / 50) * 50 : Math.round(m / 100) * 100;
// One note as it is shown: a short line, and its parts for the picture.
export function noteText(q) {
  const bits = [];
  if (q.dir) bits.push((q.grade === "hairpin" ? "Hairpin " + (q.dir > 0 ? "right" : "left") : (q.dir > 0 ? "Right " : "Left ") + q.grade));
  if (q.long) bits.push("long"); if (q.tightens) bits.push("tightens");
  if (q.crest) bits.push(q.dir ? "over " + q.crest : q.crest[0].toUpperCase() + q.crest.slice(1));
  return bits.join(" ");
}
// The same as it is spoken, with the distance to the next one ("into" when there is none).
export function noteSpoken(q, last) {
  const t = noteText(q).toLowerCase().replace(/\d/, d => WORD[+d]), g = round(q.gap); return t + (last ? "" : g ? ", " + g : ", into");
}
