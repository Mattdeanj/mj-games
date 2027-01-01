// A heist with friends (the owner, 2027-01-01: "Go ahead and build all of those", of which "crew up with friends ... one drives the loot, one blocks
// police, one flies lookout" and "play as the police ... friends split into crew and cops, then switch sides"). A room on one of HEISTS (js/heist-cities.js).
//  - The host's game deals the parts and starts each round. Whoever drives the loot has the whole chase in their own game (js/heist-core.js) and tells
//    the others about it some ten times a second; everybody else has a Shadow of it, which shows the same police, job and roadblocks.
//  - One crew: the wheel goes round. Cops and robbers: the sides switch after every round. What you get away with adds up by the name of who was in the crew.
// Messages are numbers over the derby's line: [-10, what, ...].
import { Chase, Cop } from "./heist-core.js";
import { touch } from "./contact.js";
import { JOBS, GADGETS, jobOf, deal } from "./heist-jobs.js";
import { Heist, money } from "./heist.js";
import { standIn } from "./heist-crew.js";
import { RIG } from "./rigs.js";

const M = { begin: 1, fast: 2, slow: 3, block: 4, unblock: 5, thing: 6, over: 7, call: 8, tell: 9 }, IDS = Object.keys(JOBS), LEVELS = ["easy", "medium", "hard"], STATES = ["go", "chase", "search", "away", "busted"], KINDS = ["patrol", "suv", "pursuit", "heavy"], TOOLS = Object.keys(GADGETS);
export const ROLES = ["", "driver", "blocker", "lookout", "police"];
const CALL = { police: 35, lookout: 55 }, R1 = x => Math.round(x * 10), R2 = x => Math.round(x * 100), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; };

// The chase as somebody else's game runs it: what is here is where it was told to be, a moment ago, and carried on from there.
class Shadow extends Chase {
  constructor(o) { super(o); this.shadow = true; this.age = 0; for (const q of this.job.drives()) q.loot = { take_() {} }; }
  begin() { this.job.place(); }
  carry(q, T, dt) {
    const S = q.at || (q.at = { x: T.x, z: T.z, h: T.h }), a = Math.min(0.5, this.age), tx = T.x + T.vx * a, tz = T.z + T.vz * a; if (Math.hypot(tx - S.x, tz - S.z) > 14) { S.x = tx; S.z = tz; S.h = T.h; } const k = Math.min(1, dt * 7); S.x += T.vx * dt + (tx - S.x) * k; S.z += T.vz * dt + (tz - S.z) * k; S.h += wrap(T.h - S.h) * k;
    const v = q.veh, W = v.wheels, sp = Math.hypot(T.vx, T.vz), r = W.map(w => w.roll); v.place(S.x, S.z, S.h); v.v[0] = T.vx; v.v[2] = T.vz; v.step(dt, { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false }); v.events.length = 0; W.forEach((w, i) => { w.roll = (r[i] || 0) + sp / (v.r || 0.4) * dt; });
  }
  step(dt) {
    const v = this.me(), J = this.job; this.age += dt; this.ways.step(dt); if (J.id === "tram") J.step(dt); if (J.id === "truck" && J.to) this.carry(J, J.to, dt); if (J.body) J.step(dt);
    for (const c of this.cops) if (!c.out && c.to) this.carry(c, c.to, dt); for (const c of this.mates) if (!c.out && c.to) this.carry(c, c.to, dt);
    const hit = q => { const h = touch(v, q); if (h > 1.5) { v._hit((h - 1.5) * 3, "rig"); this.hits++; this.tell("crash", h); } }; for (const q of [...J.bodies, ...this.ways.junk, ...this.cops.filter(c => !c.out).map(c => c.veh), ...this.blocks.flatMap(b => b.cars)]) if (Math.abs(q.p[0] - v.p[0]) < 14 && Math.abs(q.p[2] - v.p[2]) < 14) hit(q); if (this.blocks.length && !this.police) this._spikes(v);
  }
  update(dt) { for (const q of this.clouds) q.t -= dt; for (const L of [this.clouds, this.oil, this.tacks]) for (let i = L.length - 1; i >= 0; i--) if (L[i].t != null && (L === this.clouds || (L[i].t -= dt) < 0) && L[i].t < 0) L.splice(i, 1); if (this.spiked > 0 && (this.spiked -= dt) <= 0) for (const w of this.me().wheels) if (w.spk) { w.spk = false; w.flat = false; } if (this.job.id === "prison") this.job.look(dt); const h = this.chop; if (h) for (let i = 0; i < 3; i++) h.p[i] += h.v[i] * dt; }
  struck() { return true; }
}

export class RoomHeist extends Heist {
  constructor(g, setup) { super(g, setup); this.online = true; this.round = 0; this.role = 0; this.phase = "wait"; this.wait = 5; this.bank = new Map(); this.ft = this.st = this.bt = 0; this.nb = 0; this.names = new Map(); this.ready = 0; }
  get on() { return this.phase === "run" && super.on; }
  make(o) { const c = this.role === 1 || !this.round ? new Chase(o) : new Shadow(o); c.police = this.role === 4; return c; }
  async load() { await super.load(); const n = this.g.net; n.onHeist = this._on = (from, a) => { try { this._heard(from, a); } catch (e) { console.error(e); } }; }
  place() { const g = this.g, c = this.chase, D = c.lay.doors[1] || c.lay.target, s = c.roads.near(D.x, D.z, [D.tx, D.tz]), e = s.e, R = c.roads, dx = (R.x[e.b] - R.x[e.a]) / e.len, dz = (R.z[e.b] - R.z[e.a]) / e.len, b = this.g.net.slot * 9; g.veh.place(s.x - dz * e.off - dx * b, s.z + dx * e.off - dz * b, Math.atan2(dx, -dz)); g.veh.events.length = 0; g.camYaw = g.veh.heading(); }
  begin() { this.g.hud.call("The crew meets here", "It starts when a friend is in. Room code " + this.g.net.code, 6); }
  _send(a) { this.g.net.pit([-10, ...a]); } _loose(a) { this.g.net.pit([-10, ...a], true); }
  ui() { super.ui(); const A = this.g.hud.act; for (const k of ["jump", "strap"]) if (A[k]) A[k].classList.add("no-hunt"); }
  _ids() { const n = this.g.net; return [n.you, ...n.drivers.map(d => d.id).filter(i => i !== n.you)].sort((a, b) => num(a) - num(b)); }
  _name(id) { if (id === this.g.net.you) return "You"; const r = this.g.remotes.get(id); return r ? r.name : (this.g.net.drivers.find(d => d.id === id) || {}).name || "A friend"; }
  roleOf(id) { return this.parts ? this.parts.get(id) || (this.cops ? 4 : 2) : 0; }
  get driverId() { for (const [id, r] of this.parts || []) if (r === 1) return id; return ""; }

  // ---------------------------------------------------------------- the rounds
  _deal() {
    const g = this.g, H = this.setup, ids = this._ids(), n = this.round + 1, r = deal(ids.length, n, H.cops), job = (IDS.indexOf(H.job) + n - 1) % IDS.length; const a = [M.begin, n, H.seed + n * 31, job, LEVELS.indexOf(H.level), H.cops ? 1 : 0, H.plan.door, H.plan.exit, TOOLS.indexOf(H.gadget), ids.length]; ids.forEach((id, i) => a.push(num(id), r[i])); this._deed = a; this._send(a); this._start(a);
  }
  _start(a) {
    const g = this.g, ids = new Map(this._ids().map(i => [num(i), i])); this.round = a[1]; this.cops = !!a[5]; this.parts = new Map(); for (let i = 0; i < a[9]; i++) { const id = ids.get(a[10 + i * 2]); if (id) this.parts.set(id, a[11 + i * 2]); } this.role = this.roleOf(g.net.you); this.phase = "run"; this.callT = 12; this.top = 0; this.saidDone = false;
    // whoever drives brings their own people; the wheel and the blocking are for friends, and so is the lookout when one of them is it
    const police = [...this.parts.values()].filter(r => r === 4).length; const spy = [...this.parts.values()].includes(3); this._unstage(); this.now = { ...this.setup, seed: a[2], job: IDS[a[3]] || "bank", level: LEVELS[a[4]] || "medium", plan: { door: a[6], exit: a[7], swap: -1, second: "" }, gadget: TOOLS[a[8]] || "none", crew: [...(this.role === 1 ? (this.setup.crew || []).filter(m => m && !["driver", "blocker", spy ? "lookout" : ""].includes(m.role)) : []), ...(this.role === 1 && !spy ? [] : [standIn("lookout")])], habits: {}, back: null }; this._open(this.now);
    const c = this.chase; if (this.role === 1) { c.posse = () => this._vehs(4); c.friends = () => this._vehs(2).concat(this._vehs(3)); c.L = { ...c.L, fewer: c.L.fewer + police }; c.begin(); this._tap(c); } else c.begin();
    const s = this.role === 4 ? c.lay.exits[g.net.slot % c.lay.exits.length] || c.lay.target : c.from(), T = this.role === 4 ? c.roads.near(s.x, s.z) : null; if (T) { const e = T.e, R = c.roads, k = g.net.slot * 6, dx = (R.x[e.b] - R.x[e.a]) / e.len, dz = (R.z[e.b] - R.z[e.a]) / e.len; g.veh.place(T.x - dz * e.off - dx * k, T.z + dx * e.off - dz * k, Math.atan2(dx, -dz)); } else { const b = this.role === 1 ? 0 : 9 + [...this.parts.keys()].filter(i => this.roleOf(i) !== 4 && this.roleOf(i) !== 1).indexOf(g.net.you) * 8; const q = c.roads.near(s.x - Math.sin(s.h) * b, s.z + Math.cos(s.h) * b, [Math.sin(s.h), -Math.cos(s.h)]), e = q.e, R = c.roads; g.veh.place(b ? q.x - (R.z[e.b] - R.z[e.a]) / e.len * e.off : s.x, b ? q.z + (R.x[e.b] - R.x[e.a]) / e.len * e.off : s.z, s.h); }
    g.veh.events.length = 0; g.veh._wall = null; g.camYaw = g.veh.heading(); for (const r of g.remotes.values()) if (r) r.buf.length = 0; if (g.running) { g._camera(1, true); g.hud.sync(); } this._key(); this._bk = ""; const who = this._name(this.driverId), j = jobOf(c.jobId);
    g.hud.call(["", "You drive", "You block", "You are the lookout", "You are the police"][this.role], ["", j.name + ". " + j.small[0].toUpperCase() + j.small.slice(1) + ".", "Keep the police off " + who, "Warn " + who + ", and jam their radios. Best from a rig that flies.", "Wait for the alarm, then box them in"][this.role], 6);
  }
  _vehs(role) { const o = []; for (const [id, r] of this.g.remotes) if (r && r.seen && this.roleOf(id) === role) o.push(r.veh); return o; }
  _done(how, take) {
    if (this.phase !== "run") return; this.phase = "over"; this.wait = 11; if (this.chase.shadow) this.chase.state = how; const won = how === "away", mine = this.role !== 4, n = [...this.parts.values()].filter(r => r !== 4).length; if (won) for (const [id, r] of this.parts) if (r !== 4) this.bank.set(id, (this.bank.get(id) || 0) + take / n); if (won && mine && !this.g.settings.kid) this.g.app.heistShare(take / n);
    const L = [...this.parts.keys()].map(i => this._name(i) + " " + money(this.bank.get(i) || 0)).join(" · "); this.g.hud.call(mine ? won ? "You got away" : "Busted" : won ? "They got away" : "You got them", won ? money(take) + (n > 1 ? ", split " + n + " ways" : "") : "Nobody gets a cent", 5); setTimeout(() => { if (!this.g.gone && this.phase === "over") this.g.hud.call(L, this.cops ? "Now the sides switch" : "Someone else drives next", 5); }, 5200);
  }
  update(dt) {
    const g = this.g, n = g.net; for (const [id, r] of g.remotes) if (r && r.tag && this.role === 4 && this.roleOf(id) !== 4) r.tag.visible = false;
    if (this.phase === "run" && this.driverId !== n.you && !n.drivers.some(d => d.id === this.driverId)) { this.phase = "over"; this.wait = 5; g.hud.call("The driver has left", "A new round starts in a moment", 4); }
    if (this.phase !== "run") { const all = this._ids().length > 1 && g.remotes.size && [...g.remotes.values()].every(r => r && r.seen); this.wait = all ? this.wait - dt : Math.max(this.wait, 4); if (n.isHost && this.wait <= 0) this._deal(); if (this.phase === "wait") { if ((this._r -= dt) <= 0) { this._r = 0.1; this._radar(); this._bar(); } return; } }
    else { if (n.isHost && this._deed && (this.dt2 = (this.dt2 || 0) + dt) > 3) { this.dt2 = 0; this._send(this._deed); } if (this.role === 1) this._cast(dt); this.callT = Math.max(0, this.callT - dt); }
    super.update(dt); if (this.key && CALL[ROLES[this.role]]) { const s = this.callT > 0 ? Math.ceil(this.callT) + " s" : "ready"; if (s !== this._ks) { this._ks = s; this.key.lastChild.textContent = s; this.key.disabled = this.callT > 0; } }
  }
  // The round button, for what you are this time
  _key() { const r = ROLES[this.role], h = this.g.hud; if (this.key) this.key.remove(); this.key = null; this._ks = ""; if (r === "driver") return this._tool(); if (!CALL[r]) return; const k = this.key = el("button", "nosb lightk"); k.type = "button"; k.title = r === "police" ? "A roadblock in front of them (0)" : "Twelve seconds without police radio (0)"; k.append(el("b", null, r === "police" ? "Block" : "Jam"), el("i", null, "")); k.onclick = () => this.press(); h.feet.prepend(k); }
  press() { const r = ROLES[this.role]; if (this.phase !== "run") return false; if (r === "driver") return super.press(); if (!CALL[r]) return false; if (this.callT > 0) return true; const c = this.chase; if (!c.on) { this.g.hud.say("Nothing to do until the alarm goes.", 2); return true; } this.callT = CALL[r]; this.g.sound.clunk(); this.g.hud.say(r === "police" ? "Roadblock on its way." : "Their radios are out.", 2.5); this._send([M.call, r === "police" ? 1 : 2]); return true; }

  // ---------------------------------------------------------------- the driver's game tells the rest
  _tap(c) {
    const was = c.tell, me = this; c.tell = (k, x) => { was(k, x);
      if (k === "block") { x.id = ++me.nb; me._send([M.block, x.id, R1(x.x), R1(x.z), R2(x.tx), R2(x.tz), x.spikes ? 1 : 0, x.cars.length, ...x.cars.flatMap(q => [KINDS.indexOf(q.kind), R1(q.p[0]), R1(q.p[2]), R2(q.yaw)]), ...(x.strip ? [x.strip.ax, x.strip.az, x.strip.bx, x.strip.bz].map(R1) : [])]); } else if (k === "unblock") me._send([M.unblock, x.id | 0]);
      else if (k === "scaffold") me._send([M.thing, 1, c.ways.scaffolds.indexOf(x)]); else if (k === "painted" || k === "paintknown") me._send([M.thing, 4, me.g.model.paint ? me.g.model.paint.color.getHex() : 0]); else if (k === "gadget" && x !== "smoke") { const q = x === "oil" ? c.oil[c.oil.length - 1] : x === "tacks" ? c.tacks[c.tacks.length - 1] : null; me._send(q ? [M.thing, x === "oil" ? 2 : 3, R1(q.x), R1(q.z), R2(q.h || 0)] : [M.thing, 5]); }
      else if (k === "alarm") me._send([M.tell, 1]); else if (k === "bag") me._send([M.tell, 2, Math.round(x.worth / 1000)]); else if (k === "open") me._send([M.tell, 3]); else if (k === "garage") me._send([M.tell, 4]); else if (k === "lost") me._send([M.tell, 5]); else if (k === "spotted") me._send([M.tell, 6]); else if (k === "away" || k === "busted") { me._send([M.over, k === "away" ? 1 : 0, Math.round(c.take / 1000)]); me._done(k, c.take); } };
  }
  _cast(dt) {
    const c = this.chase, J = c.job; if ((this.ft -= dt) < 0) { this.ft = 0.11; const K = c.known, L = [...c.cops, ...c.mates].filter(q => !q.out).slice(0, 7), h = c.chop, T = J.id === "truck" ? J.veh : null, S = c.clouds.filter(q => q.t > 1).slice(-3);
      this._loose([M.fast, this.round, STATES.indexOf(c.state), R2(c.heat), Math.round(c.take / 1000), c.bars, c.seen ? 1 : 0, R1(K.x), R1(K.z), R2(c.cool), R2(c.bust), L.length, ...L.flatMap(q => { const v = q.veh; return [q.n, q.mate ? 9 : KINDS.indexOf(q.kind), R1(v.p[0]), R1(v.p[2]), R2(v.heading()), R1(v.v[0]), R1(v.v[2]), q.wreck ? 1 : 0]; }), h ? 1 : 0, ...(h ? [R1(h.p[0]), R1(h.p[1]), R1(h.p[2]), R2(h.yaw), R1(h.v[0]), R1(h.v[2]), h.home ? 1 : 0] : []), T ? 1 : J.id === "tram" ? 2 : J.id === "prison" ? 3 : 0, ...(T ? [R1(T.p[0]), R1(T.p[2]), R2(T.heading()), R1(T.v[0]), R1(T.v[2]), R2(J.hurt), J.open ? 1 : 0] : J.id === "tram" ? [R1(J.s), J.got] : J.id === "prison" ? [R2(J.t), J.runner ? 1 : 0, J.runner ? R1(J.runner.x) : 0, J.runner ? R1(J.runner.z) : 0] : []), S.length, ...S.flatMap(q => [R1(q.x), R1(q.y), R1(q.z), R1(q.r), R1(q.t)])]); }
    if ((this.st -= dt) < 0) { this.st = 0.7; const spill = J.id === "truck" && J.open ? J.piles[0] : null; this._loose([M.slow, this.round, J.left == null ? -1 : J.left, J.piles.length, ...J.piles.map(s => s.left), ...(spill ? [R1(spill.x), R1(spill.z), R2(spill.tx), R2(spill.tz)] : [])]); }
  }
  // ---------------------------------------------------------------- and what the rest make of it
  _heard(from, a) {
    const g = this.g, k = a[1], c = this.chase, b = a.slice(1); if (k === M.begin) { if (from === g.net.host && a[2] !== this.round) this._start(b); return; } if (this.phase !== "run") return; if (k === M.call) { if (this.role !== 1 || !c.on) return; if (a[2] === 1) { c.trap = true; c.blockT = 0; } else { c.jam = 12; c.calls = c.calls.map(t => t + 12); g.hud.say(this._name(from) + " has jammed their radios.", 3); } return; }
    if (from !== this.driverId || !c.shadow) return; if (k === M.fast && a[2] === this.round) return this._fast(a); if (k === M.slow && a[2] === this.round) return this._slow(a);
    if (k === M.over) return this._done(a[2] ? "away" : "busted", a[3] * 1000);
    if (k === M.block) { const x = a[3] / 10, z = a[4] / 10, n = a[8], B = { id: a[2], x, z, tx: a[5] / 100, tz: a[6] / 100, spikes: !!a[7], t: 0, cars: [], strip: null }; let i = 9; for (let j = 0; j < n; j++, i += 4) { const q = c._parked(a[i + 1] / 10, a[i + 2] / 10, a[i + 3] / 100, a[i] === 3); q.kind = KINDS[a[i]] || "patrol"; B.cars.push(q); } if (a.length >= i + 4) B.strip = { ax: a[i] / 10, az: a[i + 1] / 10, bx: a[i + 2] / 10, bz: a[i + 3] / 10 }; c.blocks.push(B); if (this.role !== 4) c.tell("block", B); }
    else if (k === M.unblock) c.blocks = c.blocks.filter(q => q.id !== a[2]); else if (k === M.thing) { const w = a[2]; if (w === 1) { const s = c.ways.scaffolds[a[3]]; if (s) s.t = 0; } else if (w === 2) c.oil.push({ x: a[3] / 10, z: a[4] / 10, r: 2.8, t: 45 }); else if (w === 3) c.tacks.push({ x: a[3] / 10, z: a[4] / 10, h: a[5] / 100, r: 2.5, t: 40, n: 3 }); else if (w === 4) { const r = g.remotes.get(from); if (r && r.model && r.model.paint) r.model.paint.color.setHex(a[3]); if (this.role === 4) g.hud.say("They have changed color.", 4); } }
    else if (k === M.tell) { const w = a[2], h = g.hud, P = this.role === 4; if (w === 1) { h.call("The alarm is on", P ? jobOf(c.jobId).name + ". Go!" : "Here they come", 4); g.sound.clunk(); } else if (w === 2) { if (!P) h.news("+" + money(a[3] * 1000), 2); } else if (w === 3) h.say("The truck is open.", 3); else if (w === 4) { if (P) h.say("They went into a garage.", 3); } else if (w === 5) h.say(P ? "Lost them. Search round the last place they were seen." : "Out of sight. Lie low.", 4); else if (w === 6) h.say(P ? "There they are!" : "They see us again!", 3); }
  }
  _fast(a) {
    const c = this.chase, J = c.job; let i = 3; c.age = 0; const was = c.level; c.state = STATES[a[i++]] || "go"; c.heat = a[i++] / 100; c.take = a[i++] * 1000; c.bars = a[i++]; c.seen = !!a[i++]; c.known.x = a[i++] / 10; c.known.z = a[i++] / 10; c.cool = a[i++] / 100; c.bust = a[i++] / 100; c.unseen = c.seen ? 0 : 2; c.top = Math.max(c.top, c.level); if (c.level > was && was) c.tell("heat", "More of them are coming"); const on = new Set();
    for (let n = a[i++]; n > 0; n--, i += 8) { const mate = a[i + 1] === 9, L = mate ? c.mates : c.cops; let q = L.find(q => q.nid === a[i]); if (!q) { q = new Cop(c, mate ? "suv" : KINDS[a[i + 1]] || "patrol", mate ? RIG["ford-bronco"] : undefined); q.nid = a[i]; q.mate = mate; q.take = () => false; L.push(q); } on.add(q); q.out = false; q.wreck = a[i + 7] ? (q.wreck || 0.01) : 0; q.to = { x: a[i + 2] / 10, z: a[i + 3] / 10, h: a[i + 4] / 100, vx: a[i + 5] / 10, vz: a[i + 6] / 10 }; } for (const q of [...c.cops, ...c.mates]) if (!on.has(q)) { q.out = true; q.at = null; }
    if (a[i++]) { const h = c.chop || (c.chop = { p: [0, 0, 0], v: [0, 0, 0], yaw: 0, tilt: -0.1, lean: 0, hurt: 0 }); h.p[0] = a[i] / 10; h.p[1] = a[i + 1] / 10; h.p[2] = a[i + 2] / 10; h.yaw = a[i + 3] / 100; h.v[0] = a[i + 4] / 10; h.v[2] = a[i + 5] / 10; h.home = !!a[i + 6]; i += 7; } else c.chop = null;
    const w = a[i++]; if (w === 1 && J.id === "truck") { J.to = { x: a[i] / 10, z: a[i + 1] / 10, h: a[i + 2] / 100, vx: a[i + 3] / 10, vz: a[i + 4] / 10 }; J.hurt = a[i + 5] / 100; J.open = !!a[i + 6]; i += 7; } else if (w === 2) { const s = a[i] / 10; J.got = a[i + 1]; let d = s - J.s; d -= Math.round(d / J.len) * J.len; J.s += Math.abs(d) > 6 ? d : d * 0.3; i += 2; } else if (w === 3) { J.t = a[i] / 100; J.runner = a[i + 1] ? Object.assign(J.runner || { h: 0, go: true, t: 0 }, { x: a[i + 2] / 10, z: a[i + 3] / 10 }) : null; i += 4; }
    c.clouds = []; for (let n = a[i++] | 0; n > 0; n--, i += 5) c.clouds.push({ x: a[i] / 10, y: a[i + 1] / 10, z: a[i + 2] / 10, r: a[i + 3] / 10, t: a[i + 4] / 10 });
  }
  _slow(a) { const J = this.chase.job, n = a[4]; if (a[3] >= 0) J.left = a[3]; if (J.id === "truck" && J.open && n && a.length > 5 + n) J.piles = [Object.assign(J.piles[0] || { n: 6, first: true, r: 8, name: "the truck" }, { x: a[5 + n] / 10, z: a[6 + n] / 10, tx: a[7 + n] / 100, tz: a[8 + n] / 100 })]; J.piles.forEach((s, i) => { if (a[5 + i] != null) s.left = a[5 + i]; }); }

  // ---------------------------------------------------------------- the bar and the radar, for who you are
  line_() {
    const c = this.chase, g = this.g, n = g.net, far = m => this.far_(m), D = this.driverId, r = g.remotes.get(D), d = r && r.seen ? Math.hypot(r.veh.p[0] - g.veh.p[0], r.veh.p[2] - g.veh.p[2]) : null, who = this._name(D); if (this.phase !== "run") return { text: this._ids().length < 2 ? "Room " + n.code + ": waiting for friends" : "Starting soon", k: 0, cls: "cool" }; if (this.role === 1) return null;
    if (this.role === 4) return c.state === "go" ? { text: "On patrol. No alarm yet", k: 0, cls: "cool" } : c.state === "search" ? { text: "Last seen " + far(Math.hypot(c.known.x - g.veh.p[0], c.known.z - g.veh.p[2])) + " off", k: c.cool, cls: "bust" } : c.bust > 0.02 ? { text: "Hold them there!", k: c.bust, cls: "gold" } : { text: c.seen ? "Stop them: " + far(Math.hypot(c.known.x - g.veh.p[0], c.known.z - g.veh.p[2])) : "Out of sight…", k: 0, cls: "lose" };
    return c.bust > 0.02 ? { text: who + " is boxed in!", k: c.bust, cls: "bust" } : c.state === "search" ? { text: "Out of sight. Lie low", k: c.cool, cls: "cool" } : { text: c.state === "go" ? "With " + who + (d == null ? "" : ": " + far(d)) : this.role === 3 ? "Watch over " + who : "Cover " + who + (d == null ? "" : ": " + far(d)), k: 0, cls: c.state === "go" ? "gold" : "lose" };
  }
  others_(dot) { for (const [id, r] of this.g.remotes) { if (!r || !r.seen) continue; const q = this.roleOf(id), P = this.role === 4; if (!this.parts) dot(r.veh.p[0], r.veh.p[2], 7, "#59d98a", true); else if (q === 4) { if (P || this.role === 3 || Math.hypot(r.veh.p[0] - this.g.veh.p[0], r.veh.p[2] - this.g.veh.p[2]) < 150) dot(r.veh.p[0], r.veh.p[2], 7.5, P ? "#5b8cff" : "#ff8a3c", true); } else if (!P) dot(r.veh.p[0], r.veh.p[2], q === 1 ? 9 : 7, q === 1 ? "#ffe08a" : "#59d98a", true); } const c = this.chase; if (this.role === 4 && c.state === "chase") dot(c.known.x, c.known.z, 9, "#ffb02e", true); }
  // what the police may see of it: not the ways out, and not the job before the alarm
  get blind() { return this.role === 4; }
  result() { return null; }
  dispose() { const n = this.g.net; if (n && n.onHeist === this._on) n.onHeist = null; super.dispose(); }
}
const num = id => +String(id).replace(/\D/g, "") || 0;
