// Keeping friends together, in an online room, in a split screen, and in both at once:
//  - Regroup (the owner's yes, 2026-12-27: "one press brings everyone to the lead rig or the next obstacle, so a little one
//    is never left behind"). Whoever presses it works out a place for everyone and sends the places, so that every screen
//    agrees; each game then sets its own rig down.
//  - ReadyCheck ("a ready check and shared countdown, so a race starts only when all four are set"). Race, Demolition (js/brawl.js), or Start on the
//    drag strip, asks everyone; each answers Ready or Sit out; when nobody is left to answer the lights start for all.
// Both use only the room's short messages (net.js, `event`): the server passes them on and knows nothing about them.
// The third part, the host's pick of the next trail, is in app.js (pickNext, moved) and net.js (move).
import { TEAMS } from "./derby-core.js";
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const GAP = 11, NEAR = 35, CLEAR = 8;      // metres: between two rigs set down in line, how close to the lead counts as with it, and the least between a new place and a rig that stays
const num = id => +String(id).replace(/\D/g, "") || 0;      // a driver's id as a number, for messages that carry numbers only

// Places for n rigs in line behind `at`, nearest first; none inside an obstacle, none on a rig that stays (`taken`).
// Where there is no trail left behind, in front. `w`: length and obstacles are all it needs of a world.
export function places(w, at, n, taken = []) {
  const out = [], obs = w.obstacles || [], lo = w.startS ? w.startS - 40 : 2, hi = w.length - 12, inside = s => obs.find(o => s > o.s0 - 6 && s < o.s1 + 8);
  for (const way of [-1, 1]) {
    let s = at;
    for (let k = 0; k < 400 && out.length < n; k++) {
      s += way * (k ? 1 : GAP); const o = inside(s); if (o) { s = way < 0 ? o.s0 - 9 : o.s1 + 9; if (inside(s)) continue; }
      if (s < lo || s > hi) break;
      if (taken.some(t => Math.abs(t - s) < CLEAR) || out.some(t => Math.abs(t - s) < GAP - 0.01)) continue;
      out.push(s);
    }
  }
  while (out.length < n) out.push(Math.max(0, Math.min(hi, at)));      // (a trail shorter than its drivers' line)
  return out;
}
// What one press does. all: [{ id, s }], everyone still driving. Returns { kind: "lead" | "next" | "", lead, ob, to: Map(id -> metres) }.
export function plan(w, all) {
  const order = [...all].sort((a, b) => b.s - a.s || num(a.id) - num(b.id)), lead = order[0], rest = order.slice(1), to = new Map(); if (!rest.length) return { kind: "", to };
  const obs = w.obstacles || [], at = obs.find(o => lead.s > o.s0 - 4 && lead.s < o.s1 + 6);
  // with the lead: close to it, or waiting their turn at the start of the obstacle it is in
  const near = q => lead.s - q.s <= NEAR || (at && q.s <= at.s0 && at.s0 - q.s < 12 + GAP * rest.length), far = rest.filter(q => !near(q));
  if (far.length) { const spot = places(w, lead.s, far.length, rest.filter(near).map(q => q.s)); far.forEach((q, i) => to.set(q.id, spot[i])); return { kind: "lead", lead, to }; }
  const ob = obs.find(o => o.s0 - 14 > lead.s); if (!ob) return { kind: "", to };
  const first = Math.max(0, ob.s0 - 9), spot = places(w, first, rest.length); to.set(lead.id, first); rest.forEach((q, i) => to.set(q.id, spot[i]));
  return { kind: "next", lead, ob, to };
}

export class Regroup {
  constructor(g) {
    this.g = g; this.n = 0; this.last = -1e9; const hud = g.hud, b = this.key = el("button", "key"); b.type = "button"; b.append(el("span", null, "Regroup"), el("kbd", null, "6")); b.hidden = true; b.onclick = () => this.press();
    hud.act.jump.before(b); hud.act.regroup = b;
  }
  // everyone who can be moved: not those past the finish, and not those out of sight on another trail
  _all() { const g = this.g, all = g.done ? [] : [{ id: g.net.you, s: g.s, me: true }]; for (const r of g.remotes.values()) if (r && r.seen && !r.over) all.push({ id: r.id, s: r.s, r }); return all; }
  // twice a second: is the key wanted, and what would it do
  show() {
    const g = this.g, all = this._all(), on = all.length > 1 && !g.done && !(g.race && g.race.holding) && !(g.race && g.race.on) && !(g.brawl && g.brawl.on), b = this.key; if (b.hidden === on) { b.hidden = !on; }
    if (!on) return; const next = !g.play && plan(g.world, all).kind === "next", t = next ? "Next obstacle" : "Regroup"; if (this._t === t) return; this._t = t;
    b.firstChild.textContent = t; b.title = (next ? "Everyone is together: set all of you down at the start of the next obstacle" : g.play ? "Bring everyone here, round your rig" : "Bring everyone to the rig in front") + " (6)";
  }
  press() {
    const g = this.g, all = this._all(), now = performance.now(), say = t => g.hud.say(t, 3); this.show(); if (g.done || g.busy > 0 || this.key.hidden) return;
    if (now - this.last < 4000) return;      // (a second press of an impatient thumb is not a jump to the next obstacle)
    if (all.length < 2) return say("Nobody else is on the trail yet.");
    if (g.play) return this._round(all, now);
    const p = plan(g.world, all); if (!p.kind) return say(all.length > 1 && (g.world.obstacles || []).length ? "Everyone is together, and no obstacle is left ahead." : "Everyone is together.");
    this.last = now; const n = [p.kind === "next" ? 1 : 0]; for (const [id, s] of p.to) n.push(num(id), Math.round(s * 10) / 10);
    g.net.event("regroup", { n }); this._told(p.kind === "next", "", p.to.get(g.net.you), p.lead);
    if (!p.to.has(g.net.you)) say(p.to.size > 1 ? "Everyone is coming to " + (p.lead.me ? "you." : p.lead.r.name + ".") : "They are on their way to " + (p.lead.me ? "you." : p.lead.r.name + "."));
  }
  // The Playground has no trail to line up on: they stand in a ring round whoever pressed, facing the same way.
  _round(all, now) {
    const g = this.g, v = g.veh, hd = v.heading(), fx = Math.sin(hd), fz = -Math.cos(hd), n = [2, Math.round(hd * 1000) / 1000]; this.last = now;
    all.filter(q => !q.me).forEach((q, i) => { const [f, r] = [[-10, 0], [0, 7], [0, -7]][i] || [-20, 0]; n.push(num(q.id), Math.round((v.p[0] + fx * f - fz * r) * 10) / 10, Math.round((v.p[2] + fz * f + fx * r) * 10) / 10); });
    g.net.event("regroup", { n }); g.hud.say("Everyone is coming to you.", 3);
  }
  // Someone pressed it.
  event(e, r) {
    const g = this.g, n = e.n; if (!n || (g.race && g.race.on) || g.brawl && g.brawl.on) return; this.last = performance.now(); const me = num(g.net.you);
    if (n[0] === 2) { if (g.play && !g.done) for (let i = 2; i + 2 < n.length; i += 3) if (n[i] === me) { g.play._put(n[i + 1], n[i + 2], n[1]); g.play.armed = null; g.hud.say(r.name + " called everyone over.", 4); g.hud.sync(); g.sound.click(); } return; }
    if (g.play) return; let s; for (let i = 1; i + 1 < n.length; i += 2) if (n[i] === me) s = n[i + 1];
    let lead = null; for (const q of this._all()) if (!lead || q.s > lead.s) lead = q;
    this._told(n[0] === 1, r.name, s, lead); if (s === undefined) g.hud.say(r.name + " called a regroup" + (n[0] ? "." : ": the others are coming to " + (lead && !lead.me ? lead.r.name : "you") + "."), 4);
  }
  async _told(next, by, s, lead) {
    const g = this.g, w = g.world, my = ++this.n; if (s === undefined || g.done) return;
    s = Math.max(0, Math.min(w.length - 10, s)); try { await w.want(s); } catch (e) { console.error(e); }
    while (g.busy > 0 && !g.gone) await new Promise(f => setTimeout(f, 200));      // (a tire being changed is finished first)
    if (g.gone || g.done || my !== this.n || (g.race && g.race.on) || g.brawl && g.brawl.on) return;
    if (g.convoy && g.convoy.strap) g.convoy.unstrap(true);
    if (g.veh.man) { g.veh.man = null; if (g.gadgets) g.gadgets.set("fly", false); }
    if (s > g.s + 5) g.skipped = true;      // moved ahead: the run is not a time, and what was jumped over is not conquered
    for (let ob; (ob = w.obstacles[g.obNext]) && ob.s1 < s;) { if (g.obState[g.obNext] !== "done" && g.obState[g.obNext] !== "byp") g.obState[g.obNext] = "skip"; g.obNext++; }
    g.obHelp = false; g.obIn = 0; g.obLane = 0; g.retries = 0; g.obTold = -1;
    g._spawn(s, true, next ? -1 : 0);
    if (w.sections) { let k = 0; while (k < w.sections.length && w.sections[k].s0 - 5 <= g.s) k++; g.secNext = k; }
    if (g.view) for (let i = 0; i < 12; i++) if (!g.view.update(g.veh.p[0], g.veh.p[2], 6)) break;
    g._camera(0.1, true); g.hud.sync(); g.sound.click();
    const ob = next && w.obstacles[g.obNext], who = by || "You"; g.hud.say(ob ? who + (by ? " took everyone to " : " brought everyone to ") + ob.name + "." : who + " called a regroup: you are with " + (lead && !lead.me ? lead.r.name : "the others") + ".", 4);
  }
  dispose() { this.n++; }
}

// ---------------------------------------------------------------- is everyone set?
// The caller's screen repeats the call every BEAT seconds, and each driver's repeats its answer to it. So a driver who is still
// loading, comes back from a dropped connection in a new seat, or missed a message is asked again, and nothing is kept on the
// server. A call nobody has heard for QUIET seconds is over (its caller has gone).
const BEAT = 2, QUIET = 8, LATE = 12;      // LATE: after this long the caller may start with those who are set
const SET = 1, OUT = 2, RACING = 3;
export class ReadyCheck {
  // o: { what(data) what is called, in a few words · more(numbers) the rest of it, in a line of its own · go(data, ids) everyone is set: start · can() may it be called now · busy() this driver is in the middle of one }
  constructor(g, o) { this.g = g; this.o = o; this.c = null; this._t = 0; }
  get open() { return !!this.c; }
  // Race, or Start: calls it, or says Ready to somebody else's call.
  // more: up to nine more numbers that go with the call, for the card and for go().
  press(data, more = []) {
    const g = this.g; if (this.c) { if (!this.c.mine) this.answer(SET); return; }
    if (![...g.remotes.values()].some(r => r && r.seen)) return this._say(g.net.local ? "The other driver is not here yet." : "Nobody else is on the trail yet. Give a friend the code " + g.net.code + ".");
    this.c = { by: g.net.you, mine: true, data, more, me: SET, said: new Map(), at: this._now(), since: this._now(), sent: -9 }; this.beat();
  }
  answer(a) { const c = this.c; if (!c || c.mine) return; c.me = a; this.g.net.event("ready", { n: [a] }); this.draw(); this.g.sound.click(); }
  callOff() { const c = this.c; if (!c) return; if (c.mine) this.g.net.event("call", { n: [0] }); this.close(); }
  close(why) { if (!this.c) return; this.c = null; this.draw(); if (why) this._say(why); }
  _now() { return performance.now() / 1000; }
  _say(t) { const a = this.g.app; if (this.g.paused || !a.sheet.hidden || !a.menu.hidden) a.padUI.say(t); else this.g.hud.say(t, 4); }
  // everyone else: [{ id, name, said, r }]; said "" while they have not answered, "load" while they are not on this trail yet, "away" when nothing comes from them
  others() {
    const g = this.g, c = this.c, out = [];
    for (const [id, r] of g.remotes) { const d = r || (g.net.drivers || []).find(x => x.id === id) || {}; out.push({ id, r, name: d.name || "A friend", said: !r || !r.seen ? "load" : c.said.get(id) || (id === c.by ? SET : r.quiet > 5 ? "away" : "") }); }
    return out;
  }
  event(e, r) {
    const g = this.g, c = this.c, n = e.n || [];
    if (e.kind === "call") {
      if (!n[0]) { if (c && c.by === r.id) this.close(r.name + " called it off."); return true; }
      if (this.o.busy()) { g.net.event("ready", { n: [RACING] }); return true; }
      if (c && c.by !== r.id && num(c.by) < num(r.id)) return true;      // two calls at once: the lower seat's stands, on every screen
      if (!c || c.by !== r.id) { this.c = { by: r.id, name: r.name, data: n[1] || 0, more: n.slice(2), me: c && (c.mine || c.me === SET) ? SET : g.kid ? (n[1] < 0 ? OUT : SET) : 0, said: new Map(), at: 0, since: this._now() }; g.sound.clunk(); }
      this.c.at = this._now(); this.c.data = n[1] || 0; this.c.more = n.slice(2); if (this.c.me) g.net.event("ready", { n: [this.c.me] }); this.draw(); return true;
    }
    if (e.kind === "ready") { if (c) { c.said.set(r.id, n[0]); this.beat(); } return true; }
    return false;
  }
  // Twice a second, and at each answer.
  beat() {
    const c = this.c, g = this.g, now = this._now(); if (!c) return;
    if (!c.mine) { if (now - c.at > QUIET || !g.remotes.has(c.by)) this.close("The call is off."); else this.draw(); return; }
    if (!g.net.up) { this.draw(); return; }
    if (now - c.sent >= BEAT) { c.sent = now; g.net.event("call", { n: [1, c.data, ...c.more].slice(0, 12) }); }
    const all = this.others(), set = all.filter(q => q.said === SET); if (!all.length) return this.close("Everyone else has left.");
    if (all.every(q => q.said === SET || q.said === OUT)) { if (set.length || this._cpu(c)) return this.start(); return this.callOff(), this._say("Nobody else is in for this one."); }
    this.draw();
  }
  start() { const c = this.c; if (!c || !c.mine) return; const ids = [this.g.net.you, ...this.others().filter(q => q.said === SET).map(q => q.id)]; this.close(); if (ids.length > 1 || this._cpu(c)) this.o.go(c.data, ids.map(num).sort((a, b) => a - b), c.more); }
  _cpu(c) { return c.data < 0 && c.more[0] > 0; }      // (a demolition with computers in it goes ahead whoever sits out)

  // ---------------------------------------------------------------- the card
  // On the driving screen it stands among the messages; with a menu open it moves to the top of that, so nobody misses it.
  draw() {
    const g = this.g, c = this.c, a = g.app; if (!c || (g.kid && a.sheet.hidden)) { if (this.box) { this.box.remove(); this.box = null; this._sig = ""; g.hud.msg.classList.remove("asking"); g.hud.fit(true); } this._keys(); return; }
    const home = !a.sheet.hidden ? a.sheet.querySelector(".sheet-box") : !a.menu.hidden ? a.menu.firstElementChild : g.hud.msg; if (!home) return;
    const all = this.others(), late = c.mine && this._now() - c.since > LATE && (all.some(q => q.said === SET) || this._cpu(c)), T = {}, sig = JSON.stringify([c.by, c.data, c.more, c.me, late, all.map(q => [q.id, q.name, q.said])]);
    if (this.box && this.box.parentNode === home && sig === this._sig) return;
    const had = this.box && this.box.contains(document.activeElement) ? document.activeElement.textContent : ""; if (this.box) this.box.remove(); this._sig = sig;
    const box = this.box = el("div", "readycard panel"), key = (t, cls, tip, fn) => { const b = el("button", "key key-small " + cls); b.type = "button"; b.title = tip; b.append(el("span", null, t)); b.onclick = fn; return b; }, P = a.padUI;
    box.setAttribute("role", "status"); box.append(el("b", null, (c.mine ? "You call " : c.name + " calls ") + this.o.what(c.data, c.more))); if (c.data < 0) for (let i = 1; i + 1 < c.more.length; i += 2) T[c.more[i]] = c.more[i + 1];
    { const m = c.data < 0 && this.o.more ? this.o.more(c.more) : ""; if (m) box.append(el("p", "rc-more", m + ".")); }
    const list = el("ul"), row = (name, said, id) => { const s = { [SET]: ["Ready", "yes"], [OUT]: ["Sitting out", "no"], [RACING]: [c.data < 0 ? "Busy" : "Still racing", ""], load: ["Loading", ""], away: ["Away", ""] }[said] || ["Not yet", ""], li = el("li", s[1]); const t = T[num(id)]; li.append(el("span", t ? "t" + t : null, name + (t ? ", " + TEAMS[t].name : "")), el("i", null, s[0])); list.append(li); };
    row("You", c.me, g.net.you); for (const q of all) row(q.name, q.said, q.id); box.append(list);
    { const wait = [...(c.me ? [] : ["you"]), ...all.filter(q => q.said !== SET && q.said !== OUT).map(q => q.name)], yes = all.filter(q => q.said === SET).length + (c.me === SET ? 1 : 0); box.append(el("p", "rc-sum", yes + " of " + (all.length + 1) + " ready" + (wait.length ? " · waiting for " + (wait.length > 1 ? wait.slice(0, -1).join(", ") + " and " + wait[wait.length - 1] : wait[0]) : ""))); }      // the same in one line, for a small screen (css)
    const keys = el("div", "rc-keys");
    if (c.mine) { if (late) keys.append(key("Start without them", "key-amber", "Start with everyone who is ready", () => this.start())); keys.append(key("Call it off", "", "Take the call back", () => this.callOff())); }
    else { if (c.me !== SET) keys.append(key("Ready", "key-amber", "You are set: the lights start when everyone is (Enter)", () => this.answer(SET))); if (c.me !== OUT) keys.append(key("Sit out", "", "Drive on without joining this time", () => this.answer(OUT))); }
    box.append(keys);
    if (home === g.hud.msg && P.on && !g.kid && (!c.me || late)) box.append(el("small", null, "Tap " + P.pads.label("rig") + ", then " + P.pads.label("handbrake")));      // (a controller's way to the keys above: the rig wheel, which opens on them)
    home.prepend(box); g.hud.msg.classList.toggle("asking", home === g.hud.msg); if (had) { const b = [...box.querySelectorAll("button")].find(x => x.textContent === had) || box.querySelector("button"); if (b) b.focus({ preventScroll: true }); } if (home === g.hud.msg) g.hud.fit(true); this._keys();
  }
  _keys() { const g = this.g; if (g.race) g.race.keyShow(); if (g.brawl) g.brawl.keyShow(); }
  dispose() { if (this.c && this.c.mine) this.callOff(); if (this.box) { this.box.remove(); this.g.hud.msg.classList.remove("asking"); } this.box = null; this.c = null; }
}
