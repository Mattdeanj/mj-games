// The getaway as the evening news has it (the owner, 2027-01-01: "I'm fine with all that", of which a film of the escape from the news helicopter): how you
// left, the one or two best things that happened, and how it ended, about half a minute, from the air. Nobody has to watch it: it is a key on the result.
//
//  - While a chase goes on, ten times a second, `record` keeps where everything near you is. Only the last seconds of that, and what follows a good moment.
//  - To play it, each picture borrows the places of the cars (`show`) and gives them back (`back`), as in js/replay.js. The game stands still meanwhile.
//  - Alone only, and after a change of rig it begins with the new one: the city was loaded again in between.
import * as THREE from "../vendor/three.module.min.js";
import { N, read, Replay, write } from "./replay.js";
import { sees } from "./heist-core.js";
import { CITIES } from "./heist-cities.js";
import { groundOf } from "./net.js";
const CALM = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const EVERY = 0.1, BEFORE = 3, AFTER = 3, LONG = 9, LAST = 7, NEAR = 120;      // s between two places kept; s shown before a moment and after it; the longest piece, s; the end of it, s; how far off other traffic is kept, m
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }, clamp = (x, a, b) => x < a ? a : x > b ? b : x, turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
// what is worth showing, how much, and what the newsroom says about it
const NEWS = {
  quillout: [9, () => "The detective's own car is out of it"], leap: [7, () => "Over it, and nobody can follow"], "crash down": [7, () => "The scaffolding comes down behind them"], jet: [6, () => "A burst water main sends them flying"],
  wreck: [4, x => x.kind === "quill" ? null : x.by === "wall" ? "One patrol car finds a wall all by itself" : x.by === "own" || x.by === "roll" ? null : "Another patrol car is out of it"], quilltrap: [4, () => "Police were waiting on this street"], spiked: [4, () => "Four flat tires, and still going"], slip: [3, () => "Oil on the road. That does not help"], tacked: [3, () => "Flat tires, and not theirs"], crash: [2, x => x > 8 ? "That will need more than a polish" : null]
};

export class Film {
  constructor(heist) { this.h = heist; this.g = heist.g; this.t = 0; this.last = -9; this.buf = []; this.clips = []; this.cur = null; this.on = false; this.skip = false; }
  // ---------------------------------------------------------------- keeping it
  record(dt) {
    const c = this.h.chase, g = this.g; if (this.on || this.ended) return; if (!c.bars && !c.on) return; this.t += dt; if (this.t - this.last < EVERY && !c.over) return; this.last = this.t; const F = this._frame(c); this.buf.push(F); while (this.buf.length > 1 && this.buf[0].t < this.t - LAST) this.buf.shift();
    if (!this.left && c.on && Math.hypot(g.veh.v[0], g.veh.v[2]) > 4) { this.left = true; this._open(1.2, 6, 5, "Somebody is leaving in a hurry").first = true; } else if (this.cur) { this.cur.frames.push(F); if (this.t > this.cur.end) this.cur = null; }
    if (c.over) this._end(c);
  }
  _frame(c) {
    const g = this.g, v = g.veh, cars = [v, ...c.cops.filter(q => !q.out).map(q => q.veh), ...c.mates.filter(q => !q.out).map(q => q.veh), ...c.job.drives()], d = new Float32Array(cars.length * N), T = g.city.traffic, near = []; cars.forEach((q, i) => read(q, d, i * N)); if (T && T.cars) for (const q of T.cars) if (q.on && Math.abs(q.x - v.p[0]) < NEAR && Math.abs(q.z - v.p[2]) < NEAR) near.push(q, q.x, q.z, q.tx, q.tz, q.yaw || 0);
    const blocks = c.blocks.slice(), still = [...blocks.flatMap(b => b.cars), ...(c.jobId === "tram" ? c.job.cars : [])], p = g.model && g.model.paint; return { t: this.t, cars, d, wreck: cars.map(q => q.cop ? q.cop.wreck : 0), near, blocks, still, s: still.flatMap(q => [q.p[0], q.p[1], q.p[2], q.yaw]), chop: c.chop ? { ...c.chop, p: [...c.chop.p], v: [...c.chop.v] } : null, paint: p && p.color ? p.color.getHex() : null };
  }
  _open(before, after, score, say) { const C = { frames: this.buf.filter(f => f.t >= this.t - before), end: this.t + after, score, say, peak: this.t, t0: this.t - before }; this.clips.push(C); this.cur = C; if (this.clips.length > 5) { const k = this.clips.filter(q => !q.first && q !== C).sort((a, b) => a.score - b.score)[0]; if (k) this.clips.splice(this.clips.indexOf(k), 1); } return C; }
  // Something has happened (what js/heist.js is told)
  note(k, x) { const n = NEWS[k], c = this.h.chase; if (!n || !this.left || c.over || this.ended) return; const say = n[1](x); if (!say) return; const C = this.cur; if (C) { if (C.first) { if (this.t > C.peak + 1.5) { this.cur = null; this._open(1, AFTER, n[0], say); } return; } C.end = Math.min(C.t0 + LONG, this.t + AFTER); if (n[0] > C.top) { C.say = say; C.peak = this.t; C.top = n[0]; } C.score += n[0]; } else this._open(BEFORE, AFTER, n[0], say).top = n[0]; }
  _end(c) {
    this.ended = true; const won = c.state === "away", E = { frames: this.buf.slice(), score: 99, last: true, peak: -9, say: won ? "And that is the last anybody saw of them" : "Boxed in. That is the end of it" }, first = this.clips.find(q => q.first), best = this.clips.filter(q => !q.first).sort((a, b) => b.score - a.score).slice(0, 2).sort((a, b) => a.frames[0].t - b.frames[0].t); const L = [first, ...best, E].filter(Boolean); for (let i = 1; i < L.length; i++) { const p = L[i - 1].frames, t = p.length ? p[p.length - 1].t : 0; L[i].frames = L[i].frames.filter(f => f.t > t); }
    this.list = L.filter(q => q.frames.length > 8); this.buf = []; this.clips = []; this.cur = null; this.ready = this.list.length > 0; this.sum = { won, take: won ? c.take : c.haul == null ? c.take : c.haul, heat: c.top, big: c.big, at: (CITIES[groundOf(this.g.trailId)] || {}).name || "the city", job: c.job.def.name };
  }
  // ---------------------------------------------------------------- playing it
  play(done) {
    if (!this.ready || this.on) return false; const g = this.g; this.done = done; this.on = true; this.skip = false; this.real = 0; this.armed = undefined; this.n = -1; g.replay = this; g.hud.root.classList.add("is-replay"); this._screen(); this._next(); if (g.sound && g.sound.update) g.sound.update(g.veh, true); return true;
  }
  _next() { if (++this.n >= this.list.length) return this.finish(); const C = this.C = this.list[this.n]; this.at = C.frames[0].t; this.end = C.frames[C.frames.length - 1].t; this.i = 0; this.cam = null; this.look = 0; this.hold = 0; this.say.textContent = C.say; }
  get rate() { const d = Math.abs(this.at - this.C.peak - 0.15); return this.C.first || this.C.last ? 1 : 0.45 + 0.55 * clamp((d - 0.45) / 0.35, 0, 1); }
  tick(dt) {
    const g = this.g; if (this.skip || g.paused) return this.finish(); for (const k of g.input.take()) if (!/^(Arrow|Key[WASD]$|Shift)/.test(k)) return this.finish(); this.real += dt; if (g.input.pads && g.input.pads.read && Replay.prototype._pad.call(this)) return this.finish();
    this.dt = dt; this.at += dt * this.rate; this.h.kit.tick(dt); if (g.parts) g.parts.update(Math.min(dt, 0.05), g.app.canvas.height); this._rotor(0.3); const s = Math.floor(this.real); if (s !== this._s) { this._s = s; this.rec.textContent = "0:" + String(s).padStart(2, "0"); }
    if (this.at >= this.end) { this.hold += dt; if (this.hold > (this.C.last ? 1.1 : 0.12)) this._next(); } if (this.on) this.cut.style.opacity = CALM ? 0 : clamp(1 - (this.at - this.C.frames[0].t) / 0.25, 0, 1).toFixed(2);
  }
  _rotor(k) { const h = this.h; if (h.rotor && h.sc) h.rotor.v.gain.setTargetAtTime(k, h.sc.currentTime, 0.2); }
  show() {
    const F = this.C.frames, c = this.h.chase, g = this.g, T = g.city.traffic, t = Math.min(this.at, this.end), was = this.was = { cars: [], cops: [], still: [], near: [], blocks: c.blocks, chop: c.chop, paint: null }; while (this.i + 1 < F.length && F[this.i + 1].t < t) this.i++; const a = F[this.i], b = F[Math.min(F.length - 1, this.i + 1)], k = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 0, s = Math.max(1e-3, b.t - a.t);
    for (const q of [...c.cops, ...c.mates]) { was.cops.push([q, q.out, q.wreck]); q.out = true; }
    a.cars.forEach((v, i) => { const d = new Float64Array(N), j = b.cars.indexOf(v), A = i * N, B = j < 0 ? A : j * N, D = j < 0 ? a.d : b.d, far = Math.hypot(D[B] - a.d[A], D[B + 2] - a.d[A + 2]) > 12; read(v, d, 0); was.cars.push([v, d, [...v.v]]); this._mix(v, a.d, A, far ? a.d : D, far ? A : B, k); for (let n = 0; n < 3; n++) v.v[n] = far ? 0 : (D[B + n] - a.d[A + n]) / s; if (v.cop) { v.cop.out = false; v.cop.wreck = a.wreck[i]; } });
    a.still.forEach((q, i) => { was.still.push([q, [...q.p], q.yaw]); q.p[0] = a.s[i * 4]; q.p[1] = a.s[i * 4 + 1]; q.p[2] = a.s[i * 4 + 2]; q.yaw = a.s[i * 4 + 3]; if (c._turn && q.block) c._turn(q); }); c.blocks = a.blocks; const H = a.chop, H2 = b.chop; c.chop = H && H2 ? { ...H, p: H.p.map((x, n) => x + (H2.p[n] - x) * k), yaw: turn(H.yaw, H2.yaw, k) } : H;
    if (T && T.cars) { for (const q of T.cars) { was.near.push([q, q.on, q.x, q.z, q.tx, q.tz, q.yaw]); q.on = false; } const at = new Map(); for (let i = 0; i < b.near.length; i += 6) at.set(b.near[i], i); for (let i = 0; i < a.near.length; i += 6) { const q = a.near[i], j = at.get(q), m = n => { const x = a.near[i + n]; return j === undefined ? x : x + (b.near[j + n] - x) * k; }, jump = j !== undefined && Math.hypot(b.near[j + 1] - a.near[i + 1], b.near[j + 2] - a.near[i + 2]) > 8; q.on = true; q.x = jump ? a.near[i + 1] : m(1); q.z = jump ? a.near[i + 2] : m(2); q.tx = m(3); q.tz = m(4); q.yaw = a.near[i + 5]; } T._draw(g.veh.p[0], g.veh.p[2]); }
    const p = g.model && g.model.paint; if (p && p.color && a.paint != null) { was.paint = p.color.getHex(); p.color.setHex(a.paint); } const q = g.city; q.traffic = null; try { q.step(g, Math.min(this.dt || 0.016, 0.05)); } finally { q.traffic = T; }
  }
  // (from one row of numbers to the other, each at its own place)
  _mix(v, A, a, B, b, k) { const m = this._m || (this._m = [new Float64Array(N), new Float64Array(N)]); for (let i = 0; i < N; i++) { m[0][i] = A[a + i]; m[1][i] = B[b + i]; } write(v, m[0], m[1], 0, k); }
  back() {
    const W = this.was, c = this.h.chase, g = this.g; if (!W) return; this.was = null; for (const [q, on, x, z, tx, tz, yaw] of W.near) Object.assign(q, { on, x, z, tx, tz, yaw }); if (c) { c.blocks = W.blocks; c.chop = W.chop; } for (const [q, p, yaw] of W.still) { q.p[0] = p[0]; q.p[1] = p[1]; q.p[2] = p[2]; q.yaw = yaw; if (c && q.block) c._turn(q); } for (const [v, d, s] of W.cars) { write(v, d, d, 0, 0, true); for (let n = 0; n < 3; n++) v.v[n] = s[n]; } for (const [q, out, wreck] of W.cops) { q.out = out; q.wreck = wreck; } if (W.paint != null) g.model.paint.color.setHex(W.paint);
  }
  // The helicopter: round to wherever it can see the street from, and nearly overhead where the houses are too high for that.
  camera() {
    const g = this.g, cam = g.camera, v = g.veh, [x, , z] = v.p, y = v.p[1], dt = Math.min(this.dt || 0.016, 0.05), tall = innerHeight > innerWidth, C = this.cam || (this.cam = { a: v.heading() + Math.PI + 0.6, r: 46, h: 52, x, y, z, fresh: true }); cam.fov = tall ? 40 : 27; cam.updateProjectionMatrix();
    const ok = (a, r, h) => sees(g.city, x + Math.sin(a) * r, y + h, z - Math.cos(a) * r, x, y + 0.6, z); C.bad = C.fresh || ok(C.a, C.r, C.h) ? 0 : (C.bad || 0) + dt; if (C.bad > 0.35) { C.bad = 0; this.look = 0; C.fresh = true; }      // (a house in the way: another shot)
    if ((this.look -= dt) <= 0) { this.look = 0.5; let best = null; for (const [r, h] of [[46, 52], [34, 66], [20, 76]]) { for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) if (ok(C.a + k * 0.52, r, h)) { best = [C.a + k * 0.52, r, h]; break; } if (best) break; } this.to = best || [C.a, 7, 88]; }
    const k = C.fresh ? 1 : 1 - Math.exp(-dt * 1.5), q = C.fresh ? 1 : 1 - Math.exp(-dt * 6); C.fresh = false; C.a += (this.to[0] - C.a) * k + (CALM ? 0 : dt * 0.05); C.r += (this.to[1] - C.r) * k; C.h += (this.to[2] - C.h) * k; C.x += (x - C.x) * q; C.y += (y - C.y) * q; C.z += (z - C.z) * q; const w = CALM ? 0 : 1, t = this.real; cam.position.set(C.x + Math.sin(C.a) * C.r + w * Math.sin(t * 1.3) * 0.5, C.y + C.h + w * Math.sin(t * 0.9) * 0.6, C.z - Math.cos(C.a) * C.r + w * Math.cos(t * 1.1) * 0.5);
    AT.set(C.x + w * Math.sin(t * 2.1) * 0.25, C.y + 0.8, C.z + w * Math.cos(t * 1.7) * 0.25); cam.lookAt(AT); cam.updateMatrixWorld();
  }
  // What lies over the picture: a made-up station, what it is about, and a way past it
  _screen() {
    const S = this.sum, b = this.box = el("div", "newsfilm"), top = el("div", "nf-top"), low = el("div", "nf-low"), m = S.take >= 1e6 ? "$" + (S.take / 1e6).toFixed(1).replace(".0", "") + " million" : "$" + Math.round(S.take / 1000) + ",000"; b.setAttribute("role", "status"); this.rec = el("span", "nf-t", "0:00"); top.append(el("b", "nf-live", "Replay"), el("span", "nf-sky", "Sky 8 over " + S.at), this.rec);
    this.say = el("span", "nf-say"); const t = el("div", "nf-txt"); t.append(el("b", null, S.won ? S.take ? m + " gone" : "They got away" : "Chase ends in arrest"), this.say); low.append(el("i", "nf-logo", "8"), t); const k = el("button", "key key-small", "Skip"); k.type = "button"; k.onclick = () => { this.skip = true; }; this.cut = el("i", "nf-cut"); b.append(this.cut, top, k, low); b.addEventListener("pointerdown", e => { e.preventDefault(); this.skip = true; }); this.g.hud.root.parentNode.append(b); k.focus({ preventScroll: true });
  }
  finish() { if (!this.on) return; this._close(); if (this.done) this.done(); }
  _close() { this.on = false; this.back(); if (this.box) this.box.remove(); this.box = null; const g = this.g; g.hud.root.classList.remove("is-replay"); g._look = null; if (g.replay === this) g.replay = null; this._rotor(0); const T = g.city && g.city.traffic; if (T && T.cars) T._draw(g.veh.p[0], g.veh.p[2]); }
  dispose() { if (this.on) this._close(); this.ready = false; this.buf = []; this.clips = []; this.list = []; }
}
const AT = new THREE.Vector3();
