// A rally stage as an event of its own (Ouninpohja, trail k50; the owner, 2026-12-28: "You can have that stage optimized for
// rallying, just like you have the arena optimized for the Gravedigger"). One car against the clock:
//   the start    held on the line until the gas is pressed, then the starter counts five down and the clock starts itself
//   the notes    a co-driver's pace notes (pace-notes.js), on screen and read out, each called in time for the speed you do
//   the splits   four times on the way, against your own best run and a real winner's average pace
//   the jumps    how far each one threw the car, and the longest of the run
//   the finish   a flying one: the clock stops as you cross at full speed, and the result stands beside the real record
// Racing rivals or friends on the stage keeps the race's own lights; the notes, splits and jumps are there all the same.
import { paceNotes, noteText, noteSpoken } from "./pace-notes.js";

const COUNT = 5, LEAD = 3.4, NEAR = 45;      // the countdown (s), how long before a bend its note is read out (s), and never nearer than this (m)
const FAR_JUMP = 9;                          // shorter hops than this are not worth a word, m
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
export const fmtStage = t => { t = Math.max(0, Math.round(t * 10) / 10); const m = Math.floor(t / 60), s = t - m * 60; return m + ":" + (s < 10 ? "0" : "") + s.toFixed(1); };
const gapText = d => (d < 0 ? "−" : "+") + (Math.abs(d) < 60 ? Math.abs(d).toFixed(1) + " s" : fmtStage(Math.abs(d)));
// The stage's own cars, offered first when it is picked (app.js).
export const RALLY_CARS = ["audi-quattro-s1", "lancia-delta-s4"];

export class Rally {
  constructor(game) {
    this.g = game; const w = this.w = game.world, R = this.R = w.meta.paved.rally; this.start = w.startS; this.finish = w.finishS;
    this.notes = paceNotes(w, this.start + 5, this.finish - 5); this.next = 0; this.said = 0; this.k = 0; this.times = []; this.jump = null; this.best = 0; this.shown = "";
    this.state = game.net ? "run" : "wait"; this.t = 0; this.tick = 9;      // wait · count · run. With friends, in a room or on a split screen, nobody is held: the clock starts with the gas
    const all = (game.app.save && game.app.save.rally) || {}; this.old = all[game.trailId] || null;
    // iPhones only let a page speak once it has spoken inside a touch
    this._wake = () => { removeEventListener("pointerdown", this._wake); removeEventListener("keydown", this._wake); this._speak(" "); };
    addEventListener("pointerdown", this._wake); addEventListener("keydown", this._wake);
  }
  get racing() { const r = this.g.race; return !!(r && r.state !== "idle"); }
  get holding() { return this.state !== "run" && !this.racing; }
  get mode() { const m = this.g.settings.coDriver || "voice"; return m === "voice" && this.g.net && this.g.net.local ? "notes" : m; }      // voice · notes · off (Settings); two co-drivers in one room would talk over each other

  ui() {
    const hud = this.g.hud, box = this.box = el("div", "pacenotes"); box.setAttribute("role", "status"); box.setAttribute("aria-label", "Pace notes"); this.cells = [0, 1, 2].map(k => { const c = el("div", "pn" + (k ? "" : " now")); c.innerHTML = "<svg viewBox='0 0 24 24' aria-hidden='true'><path/></svg><b></b><span></span>"; box.append(c); return c; });
    hud.msg.prepend(box); hud.root.classList.add("is-rally");
    const lamp = this.lamp = el("div", "racelamps rallycount"); lamp.hidden = true; lamp.setAttribute("role", "status"); lamp.append(this.count = el("b", null, "")); hud.msg.prepend(lamp);
    // splits on the progress bar
    this.R.splits.forEach(s => { const m = el("b", "rv-split"); m.style.left = (s / this.w.length * 100).toFixed(2) + "%"; hud.bar.append(m); });
    this._draw(true);
  }
  // Called instead of the usual greeting.
  greet() {
    const g = this.g; if (this.racing) return; const km = ((this.finish - this.start) / 1000).toFixed(1);
    g.hud.flash("Ouninpohja", km + " km against the clock");
    g.hud.say(g.kid ? "On the start line." : g.net ? "The clock starts when you do." : "Press the gas when you are ready. The starter counts down from five; keep the gas down for a launch.", 9);
  }
  // Held on the brakes on the line. The gas still reaches the car, so launch control sits on its revs (as on a race's grid).
  hold(inp) {
    if (!this.holding) return inp; const gas = inp.reverse ? 0 : Math.max(0, inp.drive);
    if (this.state === "wait" && gas > 0.12) { this.state = "count"; this.t = -COUNT - 0.5; this.tick = 9; }
    return Object.assign({}, inp, { drive: gas, brake: 1, reverse: false, handbrake: gas < 0.5 });
  }
  update(dt) {
    const g = this.g, v = g.veh;
    if (this.holding) {
      if (Math.abs(g.s - this.start) > 30) { this.state = "run"; this.lamp.hidden = true; }      // set down somewhere else by the map: no start to wait for
      else {
        g.clock = 0;
        if (this.state === "count") {
          this.t += dt; const n = Math.ceil(-this.t);
          if (n !== this.tick && n <= COUNT) { this.tick = n; this.lamp.hidden = false; this.count.textContent = n > 0 ? String(n) : "GO"; this.lamp.classList.toggle("go", n <= 0); if (n > 0) { g.sound.click(); this._speak(String(n)); } else { g.sound.clunk(); this._speak("go", true); } }
          if (this.t >= 0) { this.state = "run"; g.started = true; g.clock = this.t; this.goT = 1.4; }
        }
      }
    } else if (this.goT > 0 && (this.goT -= dt) <= 0) this.lamp.hidden = true;
    if (g.done) return;
    // the notes: skip what is behind, read out what is coming up
    const N = this.notes; if (this._s != null && Math.abs(g.s - this._s) > 60) { this.next = 0; while (N[this.next] && N[this.next].end < g.s) this.next++; this.said = this.next; } this._s = g.s;
    while (N[this.next] && N[this.next].end < g.s) this.next++;
    this.said = Math.max(this.said, this.next); const q = N[this.said], lead = Math.max(NEAR, v.fwdSpeed * LEAD);
    if (q && !this.holding && q.s - g.s < lead) { this._call(); }
    this._draw(false);
    // the splits
    for (const at = this.R.splits; this.k < at.length && g.s >= at[this.k]; this.k++) { this.times[this.k] = g.clock; if (!g.skipped && !this.racing) this._split(this.k); }
    // the jumps: from where the last wheel leaves the road to where the first comes back
    const fly = g.gadgets && g.gadgets.flying;
    if (v.airborne > 0 && !fly) { if (!this.air) this.air = [v.p[0], v.p[2]]; }
    else if (this.air) { const d = Math.hypot(v.p[0] - this.air[0], v.p[2] - this.air[1]); this.air = null; if (d >= FAR_JUMP && v.upY > 0.7 && !fly) { this.best = Math.max(this.best, d); g.hud.news("Jump: " + this._len(d) + (d >= this.best && this.jump ? ", your longest yet." : "."), 2.2); this.jump = d; } }
  }
  _len(m) { return this.g.settings.units === "km" ? Math.round(m) + " m" : Math.round(m * 3.281) + " ft"; }
  // Read the next note, and with it any that follow too close behind to be read alone.
  _call() {
    const N = this.notes, bits = []; let q;
    do { q = N[this.said++]; bits.push(noteSpoken(q, this.said >= N.length)); } while (q.gap < 25 && N[this.said] && bits.length < 3);
    this._speak(bits.join(" ").replace(/into$/, "").trim());
  }
  _speak(t, now) {
    const S = window.speechSynthesis; if (!S || this.mode !== "voice" || !this.g.settings.sound || this.gone || this.g.sound.away) return;
    if (now || S.pending) S.cancel();      // a co-driver who is behind is no use: drop what is waiting
    const u = new SpeechSynthesisUtterance(t); u.rate = 1.28; u.volume = t === " " ? 0 : 1; u.lang = "en-GB"; S.speak(u);
  }
  _split(k) {
    const g = this.g, at = this.R.splits[k], t = this.times[k], old = this.old && this.old.splits && this.old.splits[k], rec = this.R.record, pace = rec.time * (at - this.start) / (this.finish - this.start);
    g.hud.call("Split " + (k + 1) + " · " + fmtStage(t), old ? gapText(t - old) + " on your best" : gapText(t - pace) + " on the record's average", 3.6);
  }
  // Where the crew stands against its best at this moment, for the line under the clock.
  line(km) { const left = Math.max(0, this.finish - this.g.s); return km ? (left / 1000).toFixed(1) + " km to go" : (left / 1609.34).toFixed(1) + " mi to go"; }

  _draw(all) {
    const N = this.notes, off = this.mode === "off", key = off ? "off" : this.next + ":" + Math.round((N[this.next] ? N[this.next].s - this.g.s : 0) / 10) + ":" + (this.g.settings.units === "km"); if (!all && key === this.shown) return; this.shown = key;
    this.box.hidden = off; if (off) return; const metric = this.g.settings.units === "km";
    this.cells.forEach((c, k) => {
      const q = N[this.next + k]; c.style.visibility = q ? "" : "hidden"; if (!q) return; const id = this.next + k;
      if (c._id !== id) { c._id = id; c.firstChild.firstChild.setAttribute("d", icon(q)); c.firstChild.style.transform = q.dir < 0 ? "scaleX(-1)" : ""; c.children[1].textContent = q.dir ? q.grade === "hairpin" ? "HP" : String(q.grade) : q.crest === "jump" ? "Jump" : "Crest"; c.classList.toggle("slow", q.grade === "hairpin" || q.grade > 0 && q.grade <= 3); c.title = noteText(q); }
      const d = q.s - this.g.s, dist = d < 8 ? "now" : metric ? Math.round(d / 10) * 10 + " m" : Math.round(d * 1.0936 / 10) * 10 + " yd", more = [q.long && "long", q.tightens && "tightens", q.dir && q.crest].filter(Boolean).join(" ");
      c.lastChild.textContent = k ? more : dist + (more ? " · " + more : "");
    });
  }
  // The stage is over: what goes on the result sheet, and into the save if it is the best yet.
  result() {
    const g = this.g, ok = !g.skipped && this.times.length === this.R.splits.length && this.times.every(t => t >= 0), r = { time: g.clock, splits: ok ? this.times.map(t => +t.toFixed(2)) : null, jump: this.best, record: this.R.record, old: this.old };
    if (ok && !g.kidRun && !(this.old && this.old.time <= g.clock)) { const s = g.app.save; if (s) { (s.rally || (s.rally = {}))[g.trailId] = { time: +g.clock.toFixed(2), splits: r.splits, rig: g.rig.id }; g.app.persist && g.app.persist(); } r.best = true; }
    this._speak("finish", true); return r;
  }
  dispose() { this.gone = true; removeEventListener("pointerdown", this._wake); removeEventListener("keydown", this._wake); if (window.speechSynthesis) speechSynthesis.cancel(); }
}
// The picture for a note, turned as a right-hander: the slower the bend, the farther round the arrow goes.
function icon(q) {
  if (!q.dir) return q.crest === "jump" ? "M2 19 10 9 M12.500 7.500 21 5 M17 3 21 5 18.500 8.500" : "M2 18C7 18 8 8 12 8S17 18 22 18";
  const A = q.grade === "hairpin" ? 172 : [0, 125, 96, 74, 54, 36, 20][q.grade], n = 9, R = q.grade === "hairpin" ? 4.6 : 7 + (6 - (6 - q.grade) * 0.4) * 0.8, P = [[0, 0]];
  let x = 0, y = 0, a = 0; for (let i = 0; i < 2; i++) { y -= 2.6; P.push([x, y]); } for (let i = 0; i < n; i++) { const da = A / n * Math.PI / 180, l = R * da; a += da; x += Math.sin(a) * l; y -= Math.cos(a) * l; P.push([x, y]); }
  { x += Math.sin(a) * 4; y -= Math.cos(a) * 4; P.push([x, y]); }
  const h = 4.2, H = [2.5, -2.5].map(o => [x + Math.sin(a + o) * h, y - Math.cos(a + o) * h]), all = [...P, ...H], x0 = Math.min(...all.map(p => p[0])), x1 = Math.max(...all.map(p => p[0])), y0 = Math.min(...all.map(p => p[1])), y1 = Math.max(...all.map(p => p[1])), k = 19 / Math.max(x1 - x0, y1 - y0, 1), F = p => (12 + (p[0] - (x0 + x1) / 2) * k).toFixed(1) + " " + (12 + (p[1] - (y0 + y1) / 2) * k).toFixed(1);
  return "M" + P.map(F).join("L") + "M" + F(H[0]) + "L" + F([x, y]) + "L" + F(H[1]);
}
