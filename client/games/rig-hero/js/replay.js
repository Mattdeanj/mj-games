// The last knockout again, slowly and from the side (the owner, 2026-12-31: "a replay of the final knockout"). When a heat is won by wrecking somebody, the last seconds
// are shown once more before the results; a tap, a key or a button skips it. In the derby and in a demolition on the spot, alone, on a split screen and online.
//
//  - While few rigs are left, `record` keeps where each of them was for the last few seconds, and what the metal looked like (`Wreck.save`) every now and then.
//  - To play it, the metal is set back to the last of those pictures before the blow, and the lines of the damage log since then are played again as their moment
//    comes. So it ends as bent as it was, with nothing to put back.
//  - Nothing of the game itself moves meanwhile. Each picture borrows the rigs' places (`show`) and gives them back (`back`), so what friends are told of this rig is true.
//  - Every game keeps its own. Nothing is sent.
import * as THREE from "../vendor/three.module.min.js";
const CALM = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const KEEP = 4.2, EVERY = 1.6, BEFORE = 1.25, AFTER = 0.95, SLOW = 0.28, FEW = 3;       // s kept; s between two pictures of the metal; s shown before the blow, and after it; how fast it runs round the blow; rigs still running when it starts to record
const WHEEL = ["cx", "cy", "cz", "px", "py", "pz", "roll", "steer", "c"];
const ARM = 12;      // what the Coppersmith is doing with his weapons (js/coppersmith-combat.js, film)
export const N = 17 + 4 * WHEEL.length + ARM;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

// A rig's place and the way it is turned, its wheels and its turret, as a row of numbers; and the same put back, part of the way (k) from one row to another.
export function read(v, o, at) { let i = at; for (let k = 0; k < 3; k++) o[i++] = v.p[k]; for (let k = 0; k < 9; k++) o[i++] = v.m[k]; const G = v.gun || v.sight; o[i++] = G ? G.yaw : 0; o[i++] = G ? G.el : 0; o[i++] = v.fwdSpeed || 0; o[i++] = v.steer || 0; o[i++] = v.time || 0; for (const w of v.wheels) for (const f of WHEEL) o[i++] = typeof w[f] === "number" ? w[f] : 0; if (v.tool && v.tool.film) v.tool.film(o, at + N - ARM); }
export function write(v, A, B, at, k, exact = false) {
  let i = at; const g = () => { const a = A[i], b = B[i]; i++; return a + (b - a) * k; }; for (let n = 0; n < 3; n++) v.p[n] = g(); const m = v.m; for (let n = 0; n < 9; n++) m[n] = g();
  if (!exact) { let l = 1 / (Math.hypot(m[3], m[4], m[5]) || 1); m[3] *= l; m[4] *= l; m[5] *= l; const d = m[0] * m[3] + m[1] * m[4] + m[2] * m[5]; m[0] -= d * m[3]; m[1] -= d * m[4]; m[2] -= d * m[5]; l = 1 / (Math.hypot(m[0], m[1], m[2]) || 1); m[0] *= l; m[1] *= l; m[2] *= l;
  m[6] = m[1] * m[5] - m[2] * m[4]; m[7] = m[2] * m[3] - m[0] * m[5]; m[8] = m[0] * m[4] - m[1] * m[3]; } const G = v.gun || v.sight, yaw = g(), up = g(); if (G) { G.yaw = yaw; G.el = up; } v.fwdSpeed = g(); v.steer = g(); v.time = g(); for (const w of v.wheels) for (const f of WHEEL) { const x = g(); if (typeof w[f] === "number") w[f] = x; } if (v.tool && v.tool.unfilm) v.tool.unfilm(A, B, at + N - ARM, k);
}

export class Replay {
  // o: { scrap, out(x, z): how far outside (negative: a camera may stand there), floor(x, z), hide(on): plates and rings that are not part of the picture }
  constructor(g, o) { this.g = g; this.o = o; this.t = 0; this.frames = []; this.spare = []; this.lines = []; this.metal = new Map(); this.on = false; this.snapAt = -9; }
  // A line of somebody's damage log has just been shown.
  note(c, e) { if (this.on || !this.going) return; this.lines.push({ t: this.t, c, e }); while (this.lines.length && this.lines[0].t < this.t - KEEP - EVERY * 2) this.lines.shift(); const M = this.metal.get(c); if (M) M.fresh = true; }
  // Once a frame while it is being fought out. cars: whoever is in it; left: how many still run; over: it has been decided, and the metal as it was
  // before that is what will be needed.
  record(dt, cars, left, over = false) {
    if (this.on) return; this.t += dt; if (left > FEW) { if (this.going) this.stop(); return; } this.going = true;
    const list = cars.filter(c => !c.gone && c.veh && c.model), F = this.spare.pop() || { at: [] }; F.t = this.t; F.n = this.o.scrap.n; F.who = list; F.models = list.map(c => c.model); F.forms = list.map(c => c.veh.form ? c.veh.form.k : 0); if (!F.d || F.d.length < list.length * N) F.d = new Float32Array(list.length * N); list.forEach((c, i) => read(c.veh, F.d, i * N));
    this.frames.push(F); while (this.frames.length > 2 && this.frames[1].t < this.t - KEEP) this.spare.push(this.frames.shift());
    if (!over && this.t - this.snapAt > EVERY) { this.snapAt = this.t; for (const c of list) { let M = this.metal.get(c); if (!M) this.metal.set(c, M = { old: null, last: null, fresh: true }); if (!M.fresh && M.last && M.last.of === (c.wreck || null)) { M.old = null; M.last.t = this.t; continue; } const into = M.old; M.old = M.last; M.last = { t: this.t, since: this.t, of: c.wreck || null, d: c.wreck && c.wreck.save ? c.wreck.save(into && into.of === c.wreck ? into.d : null) : null }; M.fresh = false; } }
  }
  stop() { this.going = false; this.frames.length = this.lines.length = this.spare.length = 0; this.metal.clear(); this.snapAt = -9; }
  // Was `c` finished by a blow that is still in here? Then play it. Returns whether it plays.
  play(c, words) {
    if (this.on || !this.going || this.frames.length < 20 || this.g.paused) return false; let hit = null, most = 0; const blow = e => e.t === "crush" && e.d > 2.5; for (const L of this.lines) if (L.c === c && blow(L.e) && L.t > this.t - KEEP + 0.4) { const k = L.e.d + (L.t - this.t) * 2; if (!hit || k > most) { hit = L; most = k; } } if (!hit) return false;
    const end = this.frames[this.frames.length - 1], first = this.frames[0], A = this.cars = end.who; if (!A.includes(c) || end.models.some((m, i) => m !== A[i].model)) return false; let t0 = Math.max(first.t, hit.t - BEFORE);
    const from = new Map(); for (const q of A) { const M = this.metal.get(q); if (!M) return false; let s = M.last && M.last.since <= t0 ? M.last : M.old && M.old.since <= t0 ? M.old : null; if (!s) s = M.old || M.last; if (!s || s.of && s.of !== q.wreck) return false; if (!this.lines.some(L => L.c === q && L.t > s.since)) { from.set(q, null); continue; } t0 = Math.max(t0, Math.min(hit.t - 0.3, s.since)); if (s.since > hit.t - 0.3) return false; from.set(q, s); }
    for (const f of this.frames) if (f.t >= t0 && (f.who.length !== A.length || f.who.some((q, i) => q !== A[i] || f.models[i] !== q.model || f.forms[i] !== end.forms[i]))) return false;      // (nor while the Coppersmith changed: its places are of the one form, and it is drawn in the other)
    const fr = this.frames.find(f => f.t >= t0) || first; this.o.scrap.since(fr.n); for (const [q, s] of from) if (s && q.wreck && q.wreck.load) q.wreck.load(s.d || q.wreck.whole); this.todo = this.lines.filter(L => { const s = from.get(L.c); return s && L.t > s.since; });
    this.live = new Float64Array(A.length * N); this.hit = hit; this.c = c; this.by = hit.e.by ? A.find(q => q.dmg === hit.e.by) || null : null; this.at = t0; this.end = Math.min(end.t, hit.t + AFTER); this.i = 0; this.real = 0; this.on = true; this.went = true; this._metal(t0, true); this._place(); this._screen(words); this.o.hide(true); return true;
  }
  // What has happened to the metal by now.
  _metal(t, quiet = false) { while (this.todo.length && this.todo[0].t <= t) { const { c, e } = this.todo.shift(); if (c.wreck && !c.gone) { c.wreck.play(e, quiet); if (!quiet && e.t === "crush" && e.d > 3) { this.g.derby ? this.g.derby.crunch(Math.min(1, e.d / 20), 4) : this.o.crunch(Math.min(1, e.d / 20), 4); if (/rocket|shell|mine|hydra/.test(e.kind)) this._blast(c.veh.toWorld(...e.at, [0, 0, 0])); } } } }
  _blast(p) { const P = this.g.parts; if (P) for (let i = 0; i < 60; i++) { const a = Math.random() * 6.28, s = 2 + Math.random() * 8; P.emit(p[0], p[1], p[2], Math.cos(a) * s, 1 + Math.random() * 6, Math.sin(a) * s, 1, 0.4 + Math.random() * 0.4, 0.1, 0.9, 0.2 + Math.random() * 0.4, 0.3 + Math.random() * 0.5, 3, 2); } }
  get rate() { const d = this.at - this.hit.t, a = d < -0.3 ? clamp((-d - 0.3) / 0.25, 0, 1) : d > 0.4 ? clamp((d - 0.4) / 0.3, 0, 1) * 0.75 : 0; return SLOW + (1 - SLOW) * a; }
  // One picture's worth of real time. The rest of the game stands still.
  tick(dt) {
    const g = this.g; if (this.skip || g.paused && !g.net) { this.finish(); return; } for (const code of g.input.take()) if (!/^(Arrow|Key[WASD]$|Shift)/.test(code)) { this.finish(); return; } { const P = g.input.pads && g.input.pads.read ? this._pad() : false; if (P) { this.finish(); return; } }
    const h = dt * this.rate; this.at += h; this.real += dt; this.show(); this._metal(this.at); if (g.parts) g.parts.update(h, g.app.canvas.height); this.o.scrap.update(Math.min(h, 0.05), this.cars); this.back(); if (this.at >= this.end) { this.hold = (this.hold || 0) + dt; if (this.hold > 0.35) this.finish(); }
  }
  // A button that was not down when it began.
  _pad() { let l = []; try { const P = this.g.input.pads; l = [...(P.source ? P.source() : navigator.getGamepads ? navigator.getGamepads() : [])].filter(Boolean); } catch (e) { /* no controllers in this frame */ } const down = l.some(p => p.buttons.slice(0, 4).some(b => b.pressed)); if (this.armed === undefined) this.armed = !down; if (!down) this.armed = true; return down && this.armed && this.real > 0.3; }
  show() {
    const F = this.frames, t = Math.min(this.at, this.end); while (this.i + 1 < F.length && F[this.i + 1].t < t) this.i++; const a = F[this.i], b = F[Math.min(F.length - 1, this.i + 1)], k = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 0, s = Math.max(1e-3, b.t - a.t);
    const d = Math.max(0, t - (this.was ?? t)); this.was = t; this.cars.forEach((c, i) => { const v = c.veh; read(v, this.live, i * N); c._v = c._v || [0, 0, 0]; for (let n = 0; n < 3; n++) { c._v[n] = v.v[n]; } write(v, a.d, b.d, i * N, k); for (let n = 0; n < 3; n++) v.v[n] = b.t > a.t ? (b.d[i * N + n] - a.d[i * N + n]) / s : 0; if (v.tool && v.tool.film) v.tool._pose(d); }); this.out = true;      // (the robot moves as he did)
  }
  back() { if (!this.out) return; this.out = false; this.cars.forEach((c, i) => { write(c.veh, this.live, this.live, i * N, 0, true); for (let n = 0; n < 3; n++) c.veh.v[n] = c._v[n]; }); }
  // Where it is seen from: beside the two, across the way the blow went, on the side with more room and nobody in front.
  _place() {
    const F = this.frames.reduce((a, f) => Math.abs(f.t - this.hit.t) < Math.abs(a.t - this.hit.t) ? f : a), i = this.cars.indexOf(this.c) * N, e = this.hit.e, m = F.d, d = e.dir, x = m[i + 3] * d[0] + m[i + 6] * d[1] + m[i + 9] * d[2], z = m[i + 5] * d[0] + m[i + 8] * d[1] + m[i + 11] * d[2], l = Math.hypot(x, z) || 1, w = e.at, k = e.kind === "ram" ? 1 : 0.4;
    this.mid = [m[i] + (m[i + 3] * w[0] + m[i + 9] * w[2]) * k, m[i + 1], m[i + 2] + (m[i + 5] * w[0] + m[i + 11] * w[2]) * k]; const ux = l > 0.2 ? x / l : 1, uz = l > 0.2 ? z / l : 0, big = Math.max(this.c.veh.L, this.by ? this.by.veh.L : 0), tall = innerHeight > innerWidth; this.far = big * 0.9 + (tall ? 7.2 : 3.6); let best = -1e9; this.yaw = 0;
    for (const s of [1, -1]) for (const lean of [0.45, -0.45, 0.9, -0.9, 0]) { const a = Math.atan2(-uz * s, ux * s) + Math.PI / 2 + lean, cx = this.mid[0] + Math.cos(a) * this.far, cz = this.mid[2] + Math.sin(a) * this.far; let q = -Math.max(0, this.o.out(cx, cz) + 1.2) * 3 - Math.abs(Math.abs(lean) - 0.45) * 2; this.cars.forEach((c, n) => { if (c === this.c || c === this.by) return; const px = F.d[n * N] - this.mid[0], pz = F.d[n * N + 2] - this.mid[2], f = (px * Math.cos(a) + pz * Math.sin(a)), o = Math.abs(px * Math.sin(a) - pz * Math.cos(a)); if (f > 0 && f < this.far + 3 && o < 3) q -= 6; }); if (q > best) { best = q; this.yaw = a; } }
  }
  camera() {
    const cam = this.g.camera, a = this.yaw + (CALM ? 0 : (this.at - this.hit.t) * 0.16), M = this.mid; let d = this.far; while (d > 3.2 && this.o.out(M[0] + Math.cos(a) * d, M[2] + Math.sin(a) * d) > -0.7) d -= 0.2; const x = M[0] + Math.cos(a) * d, z = M[2] + Math.sin(a) * d, y = Math.max(M[1] + (innerHeight > innerWidth ? 2.3 : 1.15) + (this.far - d) * 0.35, this.o.floor(x, z) + 0.9); cam.position.set(x, y, z); AT.set(M[0], M[1] + 0.05, M[2]); cam.lookAt(AT); cam.updateMatrixWorld();
  }
  _screen(words) {
    const g = this.g, root = g.hud.root, b = this.box = el("div", "replay"); b.setAttribute("role", "status"); const t = el("div", "replay-say"); t.append(el("b", null, "Knockout replay"), el("span", null, words)); const k = el("button", "key key-small", "Skip"); k.type = "button"; b.append(el("i"), t, k, el("i")); b.addEventListener("pointerdown", e => { e.preventDefault(); this.skip = true; }); k.addEventListener("click", () => { this.skip = true; }); root.parentNode.append(b); root.classList.add("is-replay"); if (g.sound && g.sound.update) g.sound.update(g.veh, true);
  }
  finish() { this.was = undefined; if (!this.on) return; this._metal(Infinity, true); this._close(); if (this.done) this.done(); }
  _close() { this.on = false; this.back(); if (this.box) this.box.remove(); this.box = null; this.g.hud.root.classList.remove("is-replay"); this.o.hide(false); this.g._look = null; this.stop(); if (!this.g.paused && this.g.sound && this.g.sound.update) this.g.sound.update(this.g.veh, false); }
  dispose() { if (this.on) this._close(); this.stop(); }
}
const AT = new THREE.Vector3();
