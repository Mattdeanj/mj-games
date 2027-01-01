// Detective Quill. What you did on earlier jobs she is ready for on this one, and it gets personal (the owner, 2027-01-01, "I'm fine with all that"):
//  - She calls you in the middle of a chase. Nothing has to be done about it. But keep her on the line and she talks too much: the radar then shows where
//    she is waiting. While you talk she hears where you are, so the heat does not go down.
//  - She has noticed the streets you keep driving, and waits in one of them with a roadblock. Another way round, and it was for nothing.
//  - For the big score she comes herself, in her own car. Put it out of action, or get away in spite of it: then she is beaten, her notebook goes in the
//    bin and for three jobs nobody is ready for you, a big score in another city included.
// Alone only: in a room (js/heist-net.js) she still has her notebook on whoever drives, and nothing else. No pictures here.
import { learned, QUILL, TRICKS } from "./heist-jobs.js";

const CELL = 64, FIRST = 16, TALK = 6, GAP = 34, KNOWN = 1.6, REST = 3;      // m of a street remembered as one place; s after the alarm that she may call; s on the line until she lets it slip; s between two calls; how often a place was used (older jobs count less) before she waits there; jobs she is away after she was beaten
const key = (x, z) => Math.floor(x / CELL) + "," + Math.floor(z / CELL), times = n => n === 1 ? "once" : n === 2 ? "twice" : n + " times";

// ---------------------------------------------------------------- what is kept between jobs: { away, got, beat, rest, roads: { city: { place: how often } } }
export function quillOf(H) { const Q = H.quill && typeof H.quill === "object" && !Array.isArray(H.quill) ? H.quill : H.quill = {}; for (const k of ["away", "got", "beat", "rest"]) if (!(Q[k] >= 0)) Q[k] = 0; if (!Q.roads || typeof Q.roads !== "object" || Array.isArray(Q.roads)) Q.roads = {}; return Q; }
// for one job: what she knows of this city
export const fileOf = (H, city) => { const Q = quillOf(H); return { away: Q.away, got: Q.got, beat: Q.beat, rest: Q.rest, places: Object.entries(Q.roads[city] || {}).filter(e => e[1] >= KNOWN).sort((a, b) => b[1] - a[1]) }; };
export const watches = (H, city) => !quillOf(H).rest && fileOf(H, city).places.length > 0;
// After a job that counts. Returns what to say about it, or "".
export function quillAfter(H, R, city, won) {
  const Q = quillOf(H), off = Q.rest > 0; if (off) Q.rest--;
  if (!won) { Q.got++; return Q.rest ? "" : QUILL + ": \"" + ["Told you so.", "Same time next week?", "I will keep the cuffs warm."][Q.got % 3] + "\""; }
  if (R.big && !off) { Q.beat++; Q.away = 0; Q.rest = REST; Q.roads = {}; H.habits = {}; return QUILL + (R.quillOut ? " walked home, and her notebook is in the bin." : " came herself and still lost you. Her notebook is in the bin.") + " Nobody is ready for you for the next three jobs."; }
  Q.away++; const was = Q.roads[city] || {}, now = {}; for (const k in was) { const n = Math.round(was[k] * 70) / 100; if (n >= 0.3) now[k] = n; } for (const k of R.trod || []) now[k] = Math.round(((now[k] || 0) + 1) * 100) / 100; Q.roads[city] = Object.fromEntries(Object.entries(now).sort((a, b) => b[1] - a[1]).slice(0, 160)); return R.big ? QUILL + " was still off the case, and read about it in the paper." : "";
}

// ---------------------------------------------------------------- on the job
export class Quill {
  // file: from fileOf, or null (in a room, with Kid controls)
  constructor(c, habits, file) { this.c = c; this.file = file || null; this.away = !!file && file.rest > 0; this.list = this.away ? [] : learned(habits).slice(0, 3); this.said = new Set(); this.sly = 0; this.calls = 0; this.call = null; this.quiet = FIRST; this.traps = null; this.car = null; this.out = false; this.carT = 45; this.trod = new Set(); }
  get name() { return QUILL; }
  // has she an answer to that, at this point of the chase? One from level 3, two from level 4, all she knows at level 5; a level sooner on Hard.
  on(k) { const i = this.list.indexOf(k); return i >= 0 && this.c.top + (this.c.L.id === "hard" ? 1 : 0) - 2 > i; }
  // you can hear her: what you do is known while you talk
  get tracing() { return !!this.call && this.call.on; }
  update(dt, x, z) {
    const c = this.c; if (c.take > 0) this.trod.add(key(x, z));
    for (const k of this.list) if (this.on(k) && !this.said.has(k)) { this.said.add(k); c.tell("quill", TRICKS[k].said); if (k === "scaffold") c.ways.scaffolds.forEach((s, i) => { if (i % 2 === 0 && s.t < 0) s.gone = true; }); return; }
    if (c.inAlley && this.on("alley") && c.state === "chase" && (this.sly -= dt) <= 0) { this.sly = 20; c.trap = true; c.blockT = 0; }
    if (!this.file) return; if (!this.traps) this._lay(); this._spring(x, z); this._car(dt, x, z); this._phone(dt);
  }
  // ---- the street you use too often
  _lay() {
    const c = this.c, R = c.roads, T = c.job.goal() || c.lay.target, E = c.ways.exit, n = this.away ? 0 : this.file.away >= 4 ? 2 : 1, L = this.traps = [];
    for (const [k] of this.file.places) { if (L.length >= n) break; const [i, j] = k.split(",").map(Number), x = (i + 0.5) * CELL, z = (j + 0.5) * CELL, q = R.near(x, z); if (!q || q.d > CELL * 0.6) continue; const e = q.e, mx = (R.x[e.a] + R.x[e.b]) / 2, mz = (R.z[e.a] + R.z[e.b]) / 2;
      if (e.shut || e.w < 7 || e.len < 24 || Math.hypot(mx - T.x, mz - T.z) < 170 || E && Math.hypot(mx - E.x, mz - E.z) < 70 || L.some(t => Math.hypot(t.x - mx, t.z - mz) < 220)) continue; L.push({ x: mx, z: mz, tx: (R.x[e.b] - R.x[e.a]) / e.len, tz: (R.z[e.b] - R.z[e.a]) / e.len, w: e.w, lo: e.lo, hi: e.hi, known: !!(this.slip), done: false }); }
  }
  // she has her people there by the time the second light is on; they pull across when you come
  _spring(x, z) { const c = this.c; if (c.state !== "chase" || c.top < 2 || c.jam > 0 || c.flying) return; for (const t of this.traps) { if (t.done) continue; const d = Math.hypot(t.x - x, t.z - z); if (d < 80 || d > 190) continue; t.done = true; c.wall(t, false, t.known); } }
  get shown() { return (this.traps || []).filter(t => t.known && !t.done); }
  // ---- her own car, for the big score
  _car(dt, x, z) {
    const c = this.c; if (!c.big || this.out || this.away) return; const q = this.car; if (q && q.wreck) { this.out = true; c.tell("quillout", q); return; } if (q && !q.out || (this.carT -= dt) > 0 || c.top < 3) return;
    if (!q) this.car = c.hire("quill"); this.carT = c._send(this.car, x, z) ? 9 : 0.7; if (!this.car.out && !this.came) { this.came = true; c.tell("quillcar", this.car); }
  }
  // ---- the phone
  _phone(dt) {
    const c = this.c, F = this.file, C = this.call; if (C) {
      C.t += dt; if (C.on) { C.talk += dt; if (C.talk >= TALK && !this.slip) { this.slip = true; for (const t of this.traps) t.known = true; C.on = false; C.t = 0; C.for = 5; C.text = "...and when you turn into that street, I will be... Oh. I should not have said that."; c.tell("quillslip", C); } }
      else if (C.t > C.for) this.hang(); return;
    }
    this.quiet -= dt; if (this.away || this.calls >= 2 || c.bust > 0 || this.quiet > 0) return; const text = this.calls ? this._again() : this._first(); if (!text) return;
    this.calls++; this.quiet = GAP; this.call = { text, t: 0, for: 7.5, on: false, talk: 0, ask: this.traps.some(t => !t.done && !t.known) }; c.tell("quillcall", this.call);
  }
  _first() { const c = this.c, F = this.file; if (c.big) return "A big one tonight? Then I am coming myself."; if (this.traps.length) return "You do love the same streets. I have taken a seat in one of them."; if (F.beat && !F.away) return "I bought a new notebook. You are on page one."; if (F.away) return "You have got away from me " + times(F.away) + ". I do count."; if (F.got) return "Back so soon? I kept your cell warm."; return "We have not met. I am the one who writes everything down."; }
  _again() { const c = this.c; if (c.wrecks >= 3) return "That is " + c.wrecks + " of my cars. They come out of my budget."; if (c.state === "search" && c.cool > 0.35 && c.cool < 0.7) return "You have gone quiet. Quiet people make mistakes."; if (c.level >= 5) return "Look up. That one is for you."; return ""; }
  talk() { const C = this.call; if (!C || !C.ask || C.on || this.slip) return false; C.on = true; C.text = "Good. I like to hear you drive. Where are you off to, then?"; this.c.tell("quilltalk", C); return true; }
  hang() { if (!this.call) return; this.call = null; this.c.tell("quillhang"); }
  save() { return { said: [...this.said], calls: this.calls, slip: this.slip, out: this.out, came: this.came, trod: [...this.trod], traps: this.traps && this.traps.map(t => ({ ...t })) }; }
  load(k) { this.said = new Set(k.said); this.calls = k.calls; this.slip = k.slip; this.out = k.out; this.came = k.came; this.trod = new Set(k.trod); if (this.file && k.traps) this.traps = k.traps.map(t => ({ ...t })); }      // (the streets she had picked, not picked again: the way home is another by now)
}
