// What you see and touch of the inside job (the rules: js/heist-hands.js): a small panel over the room, drawn on a canvas. A finger, a mouse, the
// steering keys with the handbrake, or a controller's stick with its handbrake button all work it.
import { WIRES, STILL, CUTTER } from "./heist-hands.js";
const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; };
const W = 300, H = 186, INK = "#f1e8d6", AMBER = "#ffb02e", RED = "#ff6a55", GREEN = "#59d98a", TAU = Math.PI * 2;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export class HandsUI {
  constructor(hands, o) {      // o: { host (the .indoors pane), root (the hud), sound(), auto(on) }
    this.H = hands; this.o = o; this.inp = {}; this.t = 0; this.noteT = 0; const p = this.el = el("div", "in-hands"); p.hidden = true; p.setAttribute("role", "group"); p.setAttribute("aria-label", "The inside job");
    const top = el("div", "ih-top"); this.title = el("b"); this.hint = el("span"); const say = el("div", "ih-say"); say.append(this.title, this.hint); top.append(say);
    const c = this.cv = el("canvas"); c.width = W * 2; c.height = H * 2; c.setAttribute("aria-hidden", "true"); this.x = c.getContext("2d"); const k = this.key = el("button", "ih-key", "Leave it to the crew"); k.type = "button"; k.onclick = e => { e.stopPropagation(); this.o.auto(true); }; p.append(top, c, k); o.host.append(p); this._touch(c);
  }
  _touch(c) {
    let id = null, last = 0; const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * c.height / 2]; };
    c.addEventListener("pointerdown", e => { e.stopPropagation(); if (id != null) return; id = e.pointerId; try { c.setPointerCapture(id); } catch (_) { /* followed without */ } const [x, y] = at(e), h = this.H; h.key = false; if (h.stage === "wires") { const n = WIRES; this.inp.tap = Math.max(0, Math.min(n - 1, Math.floor((x - 10) / ((W - 20) / n)))); } else if (h.stage === "grab") this.inp.tap = Math.max(0, Math.min(2, Math.floor(x / (W / 3)))); else if (h.stage === "dial") { last = Math.atan2(y - H / 2, x - W / 2); this.inp.turn = (this.inp.turn || 0) + 1e-4; } else if (h.stage === "cut") { this.finger = x; this.inp.push = 0.01; } });
    c.addEventListener("pointermove", e => { if (e.pointerId !== id) return; const [x, y] = at(e), h = this.H; if (h.stage === "dial") { const a = Math.atan2(y - H / 2, x - W / 2); if (Math.hypot(x - W / 2, y - H / 2) > 14) this.inp.turn = (this.inp.turn || 0) + wrap(a - last); last = a; } else if (h.stage === "cut") this.finger = x; });
    const up = e => { if (e.pointerId === id) { id = null; this.finger = null; } }; c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up); c.addEventListener("lostpointercapture", up);
  }
  // what was done since the last frame, with the keys or the stick
  input(g) { const i = this.inp, G = g.inp || {}, hb = !!G.handbrake; i.steer = G.steer || 0; i.go = hb && !this.hb; this.hb = hb; if (this.H.stage === "cut" && this.finger != null) i.push = Math.max(-1, Math.min(1, (this.finger - W / 2 - this.H.x * 118) / 34)) || 0.001; this.inp = {}; return i; }
  tick(f, v, type, len) { const s = this.o.sound(), A = s && s.ctx; if (!A || !s.master || s.on === false) return; const o = A.createOscillator(), q = A.createGain(), t = A.currentTime; o.type = type || "square"; o.frequency.value = f; q.gain.setValueAtTime(v, t); q.gain.exponentialRampToValueAtTime(1e-4, t + (len || 0.03)); o.connect(q).connect(s.master); o.start(t); o.stop(t + (len || 0.03) + 0.02); }
  buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* not on this phone */ } }
  heard() {
    for (const [k, x] of this.H.events.splice(0)) {
      if (k === "snip") { this.tick(1500, 0.08, "triangle", 0.06); this.buzz(20); } else if (k === "wrong") { this._pop("Not that one. Have another go", "#ffb9ab"); this.tick(190, 0.06, "triangle", 0.15); this.buzz(40); } else if (k === "pin") { this.tick(420, 0.14, "triangle", 0.12); this.buzz(40); } else if (k === "got") { this.tick(260 + 60 * (this.up = ((this.up || 0) + 1) % 4), 0.06, "triangle", 0.07); this.buzz(15); }
      else if (k === "done") this._pop({ wires: "Not a sound out of it", dial: "It is open", cut: "A perfect circle" }[x] || "", GREEN);
    }
  }
  _pop(s, col) { this.note = s; this.noteT = 2; this.noteC = col; }
  // once a frame
  draw(dt, show) {
    const h = this.H, on = show && !!h.stage, R = this.o.root.classList, loud = h.stage === "grab"; if (this.el.hidden === on) { this.el.hidden = !on; R.toggle("is-hands", on); } R.toggle("is-loud", on && loud); this.noteT -= dt; if (!on) { this._k = ""; return; } this.t += dt;
    const [a, b] = h.text, hint = this.noteT > 0 ? this.note : h.mine || loud ? b : b + ". Or wait, and the crew will", k = a + hint; if (k !== this._k) { this._k = k; this.title.textContent = a; this.hint.textContent = hint; this.hint.style.color = this.noteT > 0 ? this.noteC : ""; } const x = this.x, tall = loud ? 104 : H; if (this.cv.height !== tall * 2) { this.cv.height = tall * 2; this.cv.style.aspectRatio = W + " / " + tall; } x.setTransform(2, 0, 0, 2, 0, 0); x.clearRect(0, 0, W, H); x.lineCap = "round"; x.lineJoin = "round"; x.textAlign = "center"; x.textBaseline = "middle"; this["_" + h.stage](x, h, dt);
  }
  _wires(x, h) {
    const n = WIRES, w = (W - 20) / n, X = i => 10 + w * (i + 0.5), COL = ["#c9a15a", "#a9b3bd"]; for (let i = 0; i < n; i++) { const a = X(i), b = X(h.to[i]), off = h.snipped.has(i), s = 18 + h.sag[i] * 22; for (const [c, l] of [["#08090a", 8], [off ? "#5c5f64" : COL[i % 2], 4.5]]) { x.strokeStyle = c; x.lineWidth = l; x.beginPath(); x.moveTo(a, 30); x.bezierCurveTo(a + (b - a) * 0.1, 30 + s * 1.9, b - (b - a) * 0.1, 128 - s * 1.5, b, off ? 112 : 136); x.stroke(); } }
    for (let i = 0; i < n; i++) { const a = X(i), bell = i === h.bell, r = bell ? 11 : 6; x.fillStyle = bell ? RED : "#3a3e44"; x.strokeStyle = "#08090a"; x.lineWidth = 2; x.beginPath(); x.arc(a, 20, r, 0, TAU); x.fill(); x.stroke(); if (bell) { x.fillStyle = "#1a0d0a"; x.beginPath(); x.moveTo(a - 5, 24); x.quadraticCurveTo(a - 4, 13.5, a, 13.5); x.quadraticCurveTo(a + 4, 13.5, a + 5, 24); x.closePath(); x.fill(); x.beginPath(); x.arc(a, 25, 1.6, 0, TAU); x.fill(); } }
    for (let i = 0; i < n; i++) { const a = X(i), q = h.to.indexOf(i), off = h.snipped.has(q), sel = h.key && h.sel === i, u = Math.min(36, w - 6); x.fillStyle = off ? "#1a1c1f" : "#2b2f34"; x.strokeStyle = sel ? AMBER : off ? "#33363a" : "#7b8088"; x.lineWidth = sel ? 3 : 1.5; x.beginPath(); x.roundRect(a - u / 2, 138, u, 42, 7); x.fill(); x.stroke(); if (off) continue; x.strokeStyle = INK; x.lineWidth = 2.4; x.beginPath(); x.moveTo(a - 6, 150); x.lineTo(a + 5, 164); x.moveTo(a + 6, 150); x.lineTo(a - 5, 164); x.stroke(); for (const s of [-1, 1]) { x.beginPath(); x.arc(a + s * 6.5, 167.5, 3.6, 0, TAU); x.stroke(); } }
  }
  _dial(x, h, dt) {
    const cx = W / 2, cy = H / 2, f = h.feel, shake = f > 0.15 && !h.still ? (Math.random() - 0.5) * f * 2.4 : 0, step = Math.round(h.at / (TAU / 50)); if (step !== this._st) { if (this._st != null) { this.tick(700 + 900 * f, 0.012 + 0.11 * f); if (f > 0.3) this.buzz(6); } this._st = step; }
    // the ring round it fills with what you feel
    x.lineWidth = 9; x.strokeStyle = "#24272b"; x.beginPath(); x.arc(cx, cy, 82, 0, TAU); x.stroke(); x.strokeStyle = h.on ? GREEN : AMBER; x.globalAlpha = 0.25 + 0.75 * f; x.beginPath(); x.arc(cx, cy, 82, -Math.PI / 2 - Math.PI * f, -Math.PI / 2 + Math.PI * f); x.stroke(); x.globalAlpha = 1; x.save(); x.translate(cx + shake, cy + shake); const g = x.createRadialGradient(-18, -24, 6, 0, 0, 74); g.addColorStop(0, "#5a6068"); g.addColorStop(1, "#1c1f23"); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 73, 0, TAU); x.fill(); x.rotate(h.at); x.fillStyle = INK; x.font = "600 11px system-ui, sans-serif"; for (let i = 0; i < 50; i++) { const a = i / 50 * TAU, big = i % 5 === 0; x.save(); x.rotate(a); x.fillRect(-0.8, -70, big ? 2 : 1.2, big ? 10 : 6); if (i % 10 === 0) x.fillText(i * 2, 0, -52); x.restore(); } x.fillStyle = "#2e3338"; x.beginPath(); x.arc(0, 0, 32, 0, TAU); x.fill(); x.strokeStyle = "#888e96"; x.lineWidth = 2; x.stroke(); x.fillStyle = "#9aa0a8"; x.beginPath(); x.roundRect(-5, -27, 10, 54, 5); x.fill(); x.restore();
    x.fillStyle = RED; x.beginPath(); x.moveTo(cx - 7, 3); x.lineTo(cx + 7, 3); x.lineTo(cx, 18); x.closePath(); x.fill(); for (let i = 0; i < h.spots.length; i++) { const y = cy + (i - 0.5) * 32, on = i < h.pins, now = i === h.pins; x.fillStyle = on ? GREEN : "#24272b"; x.strokeStyle = now ? AMBER : "#5c6168"; x.lineWidth = 2.5; x.beginPath(); x.arc(W - 24, y, 10, 0, TAU); x.fill(); x.stroke(); if (on) { x.strokeStyle = "#0c1a10"; x.lineWidth = 2.6; x.beginPath(); x.moveTo(W - 29, y); x.lineTo(W - 25, y + 4); x.lineTo(W - 18.5, y - 4); x.stroke(); } else if (now && h.still > 0) { x.strokeStyle = GREEN; x.lineWidth = 4; x.beginPath(); x.arc(W - 24, y, 10, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, h.still / STILL)); x.stroke(); } }
  }
  _cut(x, h) {
    const cx = W / 2, cy = 88, b = CUTTER * 112; x.strokeStyle = "rgba(190,215,225,.5)"; x.lineWidth = 2; x.beginPath(); x.arc(cx, cy - 8, 62, 0, TAU); x.stroke(); x.strokeStyle = h.ok ? GREEN : RED; x.lineWidth = 4; x.beginPath(); x.arc(cx, cy - 8, 62, -Math.PI / 2, -Math.PI / 2 + TAU * h.k); x.stroke(); const a = -Math.PI / 2 + TAU * h.k; x.fillStyle = INK; x.beginPath(); x.arc(cx + Math.cos(a) * 62, cy - 8 + Math.sin(a) * 62, 6, 0, TAU); x.fill(); x.font = "700 24px system-ui, sans-serif"; x.fillText(Math.round(h.k * 100) + "%", cx, cy - 8);
    x.fillStyle = "#24272b"; x.beginPath(); x.roundRect(cx - 124, 156, 248, 24, 12); x.fill(); x.fillStyle = "rgba(89,217,138,.35)"; x.beginPath(); x.roundRect(cx - b, 156, b * 2, 24, 8); x.fill(); x.fillStyle = h.ok ? INK : RED; x.strokeStyle = "#08090a"; x.lineWidth = 2; x.beginPath(); x.arc(cx + h.x * 112, 168, 11, 0, TAU); x.fill(); x.stroke();
  }
  _grab(x, h) {
    const w = W / 3, n = h.pile ? h.pile.left : 0; for (let i = 0; i < 3; i++) { const a = w * (i + 0.5), up = h.hit === i && h.hitT > 0 ? Math.sin(h.hitT / 0.25 * Math.PI) * 8 : 0, sel = h.key && h.sel === i; if (i >= n) continue; x.save(); x.translate(a, 42 - up); x.fillStyle = "#c59a3f"; x.strokeStyle = sel ? AMBER : "#08090a"; x.lineWidth = 3; x.beginPath(); x.moveTo(-11, -24); x.bezierCurveTo(-38, 0, -34, 36, 0, 36); x.bezierCurveTo(34, 36, 38, 0, 11, -24); x.closePath(); x.fill(); x.stroke(); x.fillStyle = "#8d6a22"; x.beginPath(); x.roundRect(-14, -33, 28, 11, 4); x.fill(); x.stroke(); x.fillStyle = "#1a1408"; x.font = "800 27px system-ui, sans-serif"; x.fillText("$", 0, 9); x.restore(); }
    x.fillStyle = INK; x.font = "600 15px system-ui, sans-serif"; x.fillText(n + (n === 1 ? " bag" : " bags") + " left. Go whenever you like", W / 2, 92);
  }
  dispose() { this.el.remove(); this.o.root.classList.remove("is-hands", "is-loud"); }
}
