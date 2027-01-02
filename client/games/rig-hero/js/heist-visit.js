// Going in with the crew (owner, 2027-01-01: "I would like you to go into the bank, into the museum, and be able to watch them do the job").
// While the rig stands still and something is being loaded, the picture goes inside: js/heist-inside.js draws the room, this file decides when,
// and keeps what is on the glass: a tap is the next camera, a finger drags the view round, and a key goes back to the street and in again.
// Nothing stops for it. The bar with the radar, the pedals and the keys stay where they are, and the gas takes you straight back to the rig.
import { Inside, ROOM_NAMES, hasRoom } from "./heist-inside.js";
import { POCKET } from "./quality.js";
import { bigOf } from "./heist-big.js";
import { loadFigure } from "./driver.js";
import { Hands } from "./heist-hands.js";
import { HandsUI } from "./heist-hands-ui.js";
import { Spot } from "./free-spot.js";
const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; };
let outside = false;      // somebody who would rather stay outside is asked only once, until the game is opened again

export class Visit {
  constructor(heist) { this.h = heist; this.g = heist.g; this.room = null; this.on = false; this.k = 0; this.still = 0; this.stay = 0; this.last = null; this.job = heist.chase.jobId; this.gone = false; this.t = 0; this.hands = new Hands(heist.chase); const H = heist.g.app.save.heist; this.hands.like = H && H.inside || "play"; }
  // The room is made while the city loads, and its shaders with it, so that going in is not a stop.
  async make() {
    const h = this.h, g = this.g, c = h.chase; if (!hasRoom(this.job)) return; const figure = await loadFigure().catch(() => null); if (!figure || this.gone || h.chase !== c) return;
    const room = new Inside({ job: this.job, big: c.big && bigOf(c.big.city), props: h.props, figure, crew: c.crew, night: (g.city.night || 0) > 0.4, env: g.scene.environment, low: h.low, high: g.settings.quality === "high" && !POCKET }); try { await g.app.renderer.compileAsync(room.scene, room.cam); } catch (e) { /* then the first look makes them */ } if (this.gone) room.dispose(); else this.room = room;
  }
  // What is being emptied at this moment, if it is done indoors
  _pile() { const c = this.h.chase, J = c.job; if (c.over || c.shadow && !c.inside || this.h.riding) return null; if (J.id === "prison") return J.left > 0 && Math.hypot(this.g.veh.p[0] - J.bx, this.g.veh.p[2] - J.bz) < 17 && !J.lit ? J : null; const s = J.at; return s && !s.extra && (s.left > 0 || s === this.last) && (J.id !== "truck" || J.open) ? s : null; }
  update(dt) {
    if (!this.room) return; const g = this.g, c = this.h.chase, v = g.veh, s = this._pile(), sp = Math.hypot(v.v[0], v.v[2]), go = Math.abs(g.inp && g.inp.drive || 0) > 0.05; this.t += dt; this.still = s && sp < 1.8 && !go && !g.aim && !(g.busy > 0) ? this.still + dt : 0;
    if (s && s.left > 0) this.stay = 1.1; else this.stay -= dt;      // (the last one is seen out of the door)
    const can = this.still > 0.35 && this.stay > 0 && !g.done, shy = this.job === "prison" ? !this.ask : outside || this.hands.stage === "pick"; this.can = can; this.on = can && !shy; if (can) this.last = s; else { this.ask = false; if (this.still === 0) this.last = null; }
    { const H = this.hands, U = this.panel, in_ = can && s && !g.paused, was = in_ && (H.stage === "pick" || this.on && this.k); if (!g.paused) H.update(dt, in_ ? s : null, U && was ? U.input(g) : {}); for (const [k, x] of H.events) if (k === "chose") this._chose(x); if (U) { U.draw(dt, was && H.stage !== "watch"); U.heard(); } }      // (play, watch or skip, and the job in your own hands: js/heist-hands.js)
    const k = this.on ? 1 : 0; if (k !== this.want) { this.want = k; this.fade = 0.001; if (!k && (go || sp > 1.8 || c.over)) { this.fade = 0; this._cut(k); } } if (this.fade > 0) { this.fade += dt; if (this.fade > 0.16 && this.k !== this.want) this._cut(this.want); if (this.fade > 0.34) this.fade = 0; } this._glass(); if (this.k) { this._run(dt, c, c.job, this.last); this._sound(c, c.job); } else this._hush();
  }
  _cut(k) { if (this.k === k) return; this.k = k; this.h.g.hud.root.classList.toggle("is-indoors", !!k); if (k) { this.room.pile = null; this.room.yaw = this.room.tilt = 0; } }
  _run(dt, c, J, s) {
    const v = this.g.veh, near = c.on ? c.cops.reduce((m, q) => q.out || q.wreck ? m : Math.max(m, 1 - Math.hypot(q.veh.p[0] - v.p[0], q.veh.p[2] - v.p[2]) / 45), 0) : 0; if (this.g.paused) return;
    if (this.job === "prison") this.room.update(dt, { pile: J, alarm: c.on, near, runner: !!(J.runner && J.runner.go), left: J.left, lit: Math.hypot(J.beam.x - J.bx, J.beam.z - J.bz) < 9 });
    else this.room.update(dt, { pile: s, load: s && s.left > 0 ? J.held && (this.hands.mine || this.hands.stage === "watch") ? this._slowly(dt) : J.load : 0, alarm: c.on, near, kind: J.id === "museum" ? Math.max(0, J.piles.indexOf(s)) % 3 : 0 });
  }
  // (while you work, whoever is in there with you does too)
  _slowly(dt) { const H = this.hands; return H.stage === "cut" ? H.k * 0.42 : this.slow = ((this.slow || 0) + dt * 0.12) % 0.4; }
  // What was picked at the door is what is offered first the next time, and whoever skips it stays in the street
  _chose(m) { const A = this.g.app; (A.save.heist || (A.save.heist = {})).inside = this.hands.like = m; A.persist(); outside = m === "skip"; this._say = ""; }
  leave() { this.hands.leave(); this._say = ""; }
  // the picture, in place of the city's. True when it has drawn it.
  draw() { if (!this.k || !this.room) return false; const r = this.g.app.renderer, c = r.domElement; r.setRenderTarget(null); this.room.render(r, c.clientWidth || c.width, c.clientHeight || c.height); return true; }
  next() { if (!this.k) return false; this.room.next(); this._say = ""; return true; }
  flip() { if (this.job === "prison") this.ask = !this.on; else outside = this.on; }

  // ---------------------------------------------------------------- what is on the glass
  _glass() {
    const show = this.can || this.fade > 0; if (!this.pane) { if (!show) return; const g = this.g, p = this.pane = el("div", "indoors"), look = this.pad = el("div", "in-look"), tip = this.tip = el("div", "in-tip"), b = this.key = el("button", "in-key"); b.type = "button"; b.onclick = e => { e.stopPropagation(); this.flip(); }; this.dark = el("div", "in-dark"); this.name = el("b"); this.say = el("span"); tip.append(this.name, this.say); this.row = el("div", "in-bar"); this.row.append(b, tip); this.panel = new HandsUI(this.hands, { host: p, root: g.hud.root, sound: () => g.sound, leave: () => this.leave() }); p.append(el("div", "in-scan"), look, this.dark, this.row); const host = g.hud.root.parentNode; host.insertBefore(p, g.hud.root); this.spot = new Spot(this.row, g.hud.root, (w, h, R) => [innerWidth < 700 || innerHeight <= 520 ? R.l : (R.l + R.r - w) / 2, R.b - h]);
      let at = null; look.addEventListener("pointerdown", e => { at = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, far: false }; try { look.setPointerCapture(e.pointerId); } catch (_) { /* it is followed without */ } }); look.addEventListener("pointermove", e => { if (!at || at.id !== e.pointerId) return; if (Math.hypot(e.clientX - at.x0, e.clientY - at.y0) > 8) at.far = true; if (at.far) this.room.look((e.clientX - at.x) * 0.006, (e.clientY - at.y) * 0.005); at.x = e.clientX; at.y = e.clientY; }); const up = e => { if (at && at.id === e.pointerId) { if (!at.far && e.type === "pointerup") this.next(); at = null; } }; look.addEventListener("pointerup", up); look.addEventListener("pointercancel", up); }
    const P = this.pane; P.hidden = !show; if (!show) { this.spot.done(); return; } this._words(); if (this.key.hidden && this.tip.hidden) this.spot.done(); else this.spot.keep(this._say);
  }
  _words() {
    const P = this.pane; P.classList.toggle("in", !!this.k); P.classList.toggle("cctv", !!this.k && this.room.cctv); this.dark.style.opacity = this.fade > 0 ? 1 - Math.min(1, Math.abs(this.fade - 0.17) / 0.17) : 0; const R = this.room, s = (this.k ? 1 : 0) + "|" + R.view + "|" + this.on + "|" + innerWidth + this.can + this.hands.stage; if (s === this._say) return; this._say = s; this.name.textContent = this.k ? this.h.chase.big ? "Inside " + this.h.chase.job.def.name.toLowerCase() : ROOM_NAMES[this.job] : ""; this.say.textContent = this.k ? (R.cctv ? "Security camera" : "Camera " + (R.view + 1) + " of " + R.at.cams.length) + ". Tap for the next" : ""; this.tip.hidden = !this.k || !!this.hands.stage && this.hands.stage !== "watch"; this.key.textContent = this.on ? "Look outside" : this.job === "prison" ? "Look inside the bus" : "Look inside"; this.key.hidden = !this.can || this.hands.stage === "pick" || !!this.hands.stage && this.hands.stage !== "watch" && !!this.k;
  }
  // ---------------------------------------------------------------- what it sounds like in there: the bell, and the cutter on the glass
  _sound(c, J) {
    const s = this.g.sound, A = s.ctx; if (!A || !s.master || s.on === false) return; if (!this.snd || this.snd.A !== A) { this._hush(true); const v = A.createGain(), o = A.createOscillator(), q = A.createOscillator(), m = A.createGain(), l = A.createOscillator(), n = A.createBufferSource(), B = A.createBuffer(1, A.sampleRate, A.sampleRate), d = B.getChannelData(0), f = A.createBiquadFilter(), w = A.createGain(); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; v.gain.value = w.gain.value = 0; o.type = "triangle"; o.frequency.value = 1870; q.type = "sine"; q.frequency.value = 2790; l.type = "square"; l.frequency.value = 9; m.gain.value = 0.5; const g2 = A.createGain(); g2.gain.value = 0.5; l.connect(m).connect(g2.gain); o.connect(g2); q.connect(g2); g2.connect(v).connect(s.master); n.buffer = B; n.loop = true; f.type = "bandpass"; f.frequency.value = 4200; f.Q.value = 5; n.connect(f).connect(w).connect(s.master); for (const x of [o, q, l, n]) x.start(); this.snd = { A, v, w, all: [o, q, l, n] }; }
    const t = A.currentTime, quiet = this.g.paused, cut = this.job === "museum" && J.load > 0.02 && J.load < 0.42; this.snd.v.gain.setTargetAtTime(!quiet && c.on && this.job !== "truck" && this.job !== "prison" ? 0.022 : 0, t, 0.05); this.snd.w.gain.setTargetAtTime(!quiet && cut ? 0.07 : 0, t, 0.05);
  }
  _hush(end) { const S = this.snd; if (!S) return; const t = S.A.currentTime; if (!end) { if (!S.low) { S.v.gain.setTargetAtTime(0, t, 0.03); S.w.gain.setTargetAtTime(0, t, 0.03); } return; } for (const o of S.all) try { o.stop(); } catch (e) { /* already */ } S.v.disconnect(); S.w.disconnect(); this.snd = null; }
  dispose() { this.gone = true; this._hush(true); if (this.k) this._cut(0); if (this.panel) this.panel.dispose(); if (this.pane) this.pane.remove(); this.pane = this.panel = null; this.hands._drop(); if (this.room) this.room.dispose(); this.room = null; }
}
