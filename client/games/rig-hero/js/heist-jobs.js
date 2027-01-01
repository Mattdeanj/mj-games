// The heists (owner, 2027-01-01: "I really like the idea of the heist. I could see it becoming its own menu if we're able to beef it up
// enough", and "Go ahead and build all of those"). Five jobs, what each pays and weighs, the gadgets, the crew and the detective.
// The rules of the chase itself are js/heist-core.js, the ways to shake them off js/heist-ways.js. No pictures in here.
import { Vehicle } from "./physics.js";
import { trunks } from "./contact.js";
import { COPS } from "./police.js";
import { more, quiet } from "./heist-crew.js";
import { CITIES } from "./heist-cities.js";
import { bigOf, PAY } from "./heist-big.js";

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// icon: js/menu-parts.js · goal: the line under "Get to it" · bag: what is carried, one and many · kg of each · hot: how much heat each one after the first adds, in levels · slow: s to load one
export const JOBS = {
  bank: { id: "bank", name: "The bank", small: "push your luck", icon: "bank", bag: ["bag", "bags"], kg: 55, hot: 0.5, slow: 2.3, most: 8, note: "Eight bags, and each is worth more than the last. Every one makes you heavier and brings more police. Leave whenever you like." },
  truck: { id: "truck", name: "Armored truck", small: "ram it open", icon: "truck", bag: ["bag", "bags"], kg: 45, hot: 0.4, slow: 1.3, most: 6, note: "It is out on its round. Ram it until the doors give, then grab what falls out before the police get there." },
  museum: { id: "museum", name: "The museum", small: "drive gently", icon: "vase", bag: ["piece", "pieces"], kg: 90, hot: 1, slow: 4, most: 3, note: "Three pieces, all of them fragile. Every knock takes something off the price, so a clean getaway pays best." },
  tram: { id: "tram", name: "Night freight", small: "match its speed", icon: "tram", bag: ["crate", "crates"], kg: 50, hot: 0.4, slow: 1.7, most: 7, note: "A freight tram that does not stop. Pull alongside, hold its speed, and the crates come across one at a time." },
  prison: { id: "prison", name: "Prison pickup", small: "stay out of the light", icon: "light", bag: ["passenger", "passengers"], kg: 85, hot: 0.8, slow: 1, most: 3, note: "A prison bus has broken down. Park near it and stay out of the searchlight while your friends run for it." }
};
const WORTH = { bank: i => 150000 + 50000 * i, truck: () => 300000, museum: () => 850000, tram: i => 200000 + 25000 * i, prison: () => 600000, side: () => 250000 };
export const LEVEL_PAY = { easy: 0.8, medium: 1, hard: 1.5 };
const payIn = city => (CITIES[city] || {}).pay || 1;
export const jobOf = id => JOBS[id] || JOBS.bank;
export const mostOf = (id, level, city) => { let n = 0; for (let i = 0; i < jobOf(id).most; i++) n += WORTH[jobOf(id).id](i); return n * (LEVEL_PAY[level] || 1) * payIn(city); };
export const mostBig = (level, have = [], city) => { let n = 0; for (let i = 0; i < 8 + (have.includes("prison") ? 2 : 0); i++) n += WORTH.bank(i); return n * PAY * (LEVEL_PAY[level] || 1) * payIn(city); };

// One of these goes along on a job, in any rig. n: how many times · hold: s between two goes
export const GADGETS = {
  none: { id: "none", name: "Nothing", small: "travel light", n: 0, note: "Just you and the rig." },
  smoke: { id: "smoke", name: "Smoke", small: "3 goes", n: 3, hold: 4, icon: "smoke", note: "A thick cloud behind you. They cannot see through it, and drive into things." },
  oil: { id: "oil", name: "Oil", small: "3 goes", n: 3, hold: 4, icon: "oil", note: "A slick across the lane. Whoever follows you spins." },
  tacks: { id: "tacks", name: "Tacks", small: "3 goes", n: 3, hold: 4, icon: "tacks", note: "Flat tires for the nearest cars behind you." },
  jammer: { id: "jammer", name: "Radio jammer", small: "2 goes", n: 2, hold: 14, icon: "jammer", note: "Twelve seconds without police radio: only a car that can see you knows where you are, and nobody new is sent." }
};

// Who can come along: js/heist-crew.js

// How it is done (owner, 2027-01-01, on "quiet or loud": "I'm fine with all that"). slow: how long it takes to load one, against how it was before there was a choice
export const WAYS = { quiet: { name: "Quiet", slow: 1.25 }, loud: { name: "Loud", slow: 0.6 } };
const SAID = { quiet: { bank: "The first two bags leave without a sound, but each takes longer.", museum: "The first piece leaves without a sound, but each takes longer.", truck: "Stay right behind it while the crew picks the lock. No ramming.", tram: "The first two crates come across unseen, but each takes longer.", prison: "Keep out of the searchlight, and nobody knows until you leave." }, loud: { bank: "Every bag comes much quicker. The heat starts a level higher.", museum: "Every piece comes much quicker. The heat starts a level higher.", truck: "The doors are a third open before you start. The heat starts a level higher.", tram: "Every crate comes much quicker. The heat starts a level higher.", prison: "Forget the searchlight: they run for it at once, and the alarm goes. The heat starts a level higher." } };
export const waySaid = (way, job) => (SAID[way] || SAID.quiet)[jobOf(job).id];

// ---------------------------------------------------------------- the detective
// Each way of getting away that worked is written down. What you lean on most she has an answer for, once the chase is hot enough.
export const QUILL = "Detective Quill";
export const TRICKS = {
  paint: { name: "paint shops", said: "She has a car watching the paint shops." }, garage: { name: "parking garages", said: "She has the garage exits covered. They will be waiting." }, alley: { name: "alleys", said: "She has spikes in the alleys." },
  leap: { name: "jumps", said: "She has a roadblock waiting past the ramps." }, scaffold: { name: "scaffolding", said: "She had the scaffolding taken down." }, swap: { name: "swapping rigs", said: "She found your second rig." },
  gadget: { name: "gadgets", said: "Her drivers keep their distance from your gadgets." }, safe: { name: "the safe house", said: "She is watching the safe house. Lose them the old way." }
};
export const learned = habits => Object.entries(habits || {}).filter(([k, n]) => TRICKS[k] && n >= 1.5).sort((a, b) => b[1] - a[1]).map(([k]) => k);
// After each job: what was used counts, and the older things fade.
export function remember(habits, used) { const H = Object.assign({}, habits); for (const k in H) { H[k] = Math.round(H[k] * 72) / 100; if (H[k] < 0.2) delete H[k]; } for (const k of Object.keys(used || {})) if (TRICKS[k] && used[k]) H[k] = Math.round(((H[k] || 0) + 1) * 100) / 100; return H; }

// ---------------------------------------------------------------- the jobs as they run
// A job knows where its loot is and how it gets on board; the chase (c) does the rest. marks(): what the light and the radar point at.
// A place to stand and load: { name, x, z, tx, tz, r, n how many there are, left, first }.
const standing = (s, n, first) => Object.assign({}, s, { n, left: n, first: !!first, r: 7 });
class Job {
  constructor(c, lay) { this.c = c; this.def = jobOf(c.jobId); this.id = this.def.id; if (c.big) { const B = bigOf(c.big.city); this.def = { ...this.def, name: B.name, bag: B.bag, small: "the big score", slow: this.def.slow * (c.big.have.includes("tram") ? 0.8 : 1) }; this.hush0 = c.big.have.includes("truck") ? 2 : 0; } const way = c.plan.way; if (way) this.def = { ...this.def, slow: this.def.slow * WAYS[way].slow }; this.calmly = way === "quiet"; this.lay = lay; this.load = 0; this.at = null; this.got = 0; this.piles = []; this.extra = c.sk("muscle") ? more(c.sk("muscle")) : 0; this.hush = (c.sk("inside") ? quiet(c.sk("inside")) : 0) + (this.hush0 || 0); if (c.loud) this.hush = 0; else if (this.calmly) this.hush = Math.min(4, this.hush + (this.id === "museum" ? 1 : 2)); this.hushT = 0; }
  worth(i, kind) { return WORTH[kind || this.id](i) * (this.c.big ? PAY : 1) * (this.c.form ? this.c.form.pay : 1) * (LEVEL_PAY[this.c.L.id] || 1) * (this.c.town.pay || 1); }
  can(s) { return s.left > 0 && (s.first || this.c.on || this.got > 0); }
  marks() { return this.piles.filter(s => this.can(s)); }
  get bodies() { return []; }
  drives() { return []; }
  step() {} place() {} calm() {}
  // stopped beside a pile: one after another, each a little slower than the last
  stand(dt, x, z, sp, up) {
    let at = null; for (const s of this.marks()) if (Math.hypot(s.x - x, s.z - z) < s.r) at = s; if (at !== this.at) { this.at = at; this.load = 0; }
    if (!at || sp > 1.8 || up > 4) { this.load = Math.max(0, this.load - dt); return; } if (this.held || this.c.second && this.c.second.holds(at, dt)) { this.load = 0; return; }      // (held: you are doing it yourself, js/heist-hands.js)
    this.load += dt * (this.c.swift > 0 ? 3.5 : 1) / (this.def.slow * (1 + 0.06 * (at.n - at.left)) * (1 - 0.4 * this.c.sk("safe"))); if (this.load < 1) return; this.load = 0; at.left--; if (this.c.swift > 0) this.c.swift--; this.take(at); }
  take(at) { const side = at.extra ? "side" : null, i = side ? 0 : this.got; if (!side) this.got++; const S = this.c.second; this.c.bag(this.worth(i, side), this.def.kg, this.soft(at), S && S.turn(at)); }
  // the first few go without a sound when somebody who works there has let you in, but not for ever: it is found out when you leave, or a while after
  soft(at) { if (this.hush <= 0 || this.c.state !== "go") return at; this.hush--; this.hushT = this.hushT || 40; this.hx = this.c.me().p[0]; this.hz = this.c.me().p[2]; return Object.assign({}, at, { quiet: true, soft: true }); }
  hushed(dt, x, z) { if (this.hushT > 0 && this.c.state === "go" && ((this.hushT -= dt) <= 0 || !this.cars && Math.hypot(x - this.hx, z - this.hz) > 90)) { this.hushT = 0; this.c.alarm({ name: "the job", found: true }); } }
  update(dt, x, z, sp, up) { this.stand(dt, x, z, sp, up); this.hushed(dt, x, z); }
  text() { const c = this.c, s = this.at; if (s && s.left > 0) return this.load > 0 ? { text: "Loading " + this.def.bag[0] + " " + (c.bars + 1), k: this.load, cls: "gold" } : { text: this.held ? "The crew is inside" : "Stop here to load it", k: 0, cls: "gold" }; return null; }
  goal() { return this.marks()[0] || null; }
  save() { return { got: this.got, left: this.piles.map(s => s.left), cond: this.cond }; }
  resume(k) { this.got = k.got; this.piles.forEach((s, i) => { s.left = k.left[i] == null ? s.left : k.left[i]; }); if (k.cond != null) this.cond = k.cond; }
}
class Bank extends Job {
  constructor(c, lay) { super(c, lay); this.piles = [standing(lay.target, 8 + this.extra + (c.big ? c.big.have.includes("prison") ? 2 : 0 : 0), true), ...lay.sides.map(s => Object.assign(standing(s, 1), { extra: true }))]; }
}
// Three rooms of it, and what is on board breaks: a knock is a change of speed no engine or brake could make.
class Museum extends Job {
  constructor(c, lay) { super(c, lay); this.piles = [standing(lay.target, 1, true), ...lay.sides.map(s => standing(s, 1))]; this.cond = 1; this.last = null; this.hurtT = 0; }
  step(dt) {
    const v = this.c.me().v, L = this.last || (this.last = [v[0], v[1], v[2]]), d = Math.hypot(v[0] - L[0], v[1] - L[1], v[2] - L[2]); L[0] = v[0]; L[1] = v[1]; L[2] = v[2]; if (this.hurtT > 0) this.hurtT -= dt;
    if (!this.got || d > 40 || this.c.over) return; const k = Math.max(0, d * (1 / 60) / dt - 0.45) * 0.035 * (1 - 0.5 * this.c.sk("safe")); if (k <= 0) return; this.cond = Math.max(0.1, this.cond - Math.min(0.3, k)); this.lost = (this.lost || 0) + k; if (this.lost > 0.05 && this.hurtT <= 0) { this.hurtT = 2.5; this.lost = 0; this.c.tell("crack", this.cond); }
  }
}
// The truck: a heavy thing that keeps to the streets on its round, and runs for it once it is hit.
export const TRUCK = Object.assign({}, COPS.heavy, { id: "armored-truck", name: "Armored truck", mass: 5200, wb: 3.9, track: 1.9, tire: 36, kw: 260, hp: 349, tq: 21000, pave: 0.85, cg: 0.95, travel: 0.2, clr: 0.28, fo: 1.0, ro: 1.5, w: 2.3, hood: 1.5, belt: 1.6, roof: 2.75, vmax: 24, kind: "truck", hp100: 240 });
class Truck extends Job {
  constructor(c, lay) { super(c, lay); this.hurt = TRUCK.hp100 * (0.45 * c.sk("inside") + (c.loud ? 0.3 : 0)); this.pick = 0; this.hush = 0; this.open = false; this.path = []; this.look = 0; this.k = 0; this.back = 0; this.stuck = 0; this.stun = 0; this.veh = new Vehicle(TRUCK, new Set(), c.world, {}); this.veh.wideOwn = true; this.veh.loot = this; this.inp = { drive: 0, brake: 1, steer: 0 }; }
  place() { const s = this.lay.target, off = s.off || 0; this.veh.place(s.x - s.tz * off, s.z + s.tx * off, Math.atan2(s.tx, -s.tz)); this.veh.events.length = 0; }
  get bodies() { return [this.veh]; }
  drives() { return [this.veh]; }
  marks() { if (this.open) return super.marks(); const p = this.veh.p; return [{ x: p[0], z: p[2], name: "the truck", first: true, moving: true, left: 1, n: 1, r: 0 }]; }
  take_(k) { if (this.open) return; this.hit = true; if (this.c.state === "go") this.c.alarm({ name: "the truck", moving: true }); this.hurt += k; this.stun = Math.max(this.stun, Math.min(0.9, k * 0.012)); this.c.tell("dent", Math.max(0, 1 - this.hurt / TRUCK.hp100));
    if (this.hurt >= TRUCK.hp100) this._open(); }
  _open() { { this.open = true; const p = this.veh.p, m = this.veh.m, z = this.veh.tailZ + 1.6; this.spill = true; this.piles = [Object.assign(standing({ name: "the truck", x: p[0] + m[6] * z, z: p[2] + m[8] * z, tx: -m[6], tz: -m[8] }, 6 + this.extra, true), { r: 8 })]; this.c.tell("open"); } }
  step(dt) { const v = this.veh; this.inp = this.drive(dt); v.step(dt, this.inp); trunks(v, this.c.world); if (this.open) { const s = this.piles[0], m = v.m, z = v.tailZ + 1.6; if (Math.hypot(v.v[0], v.v[2]) > 0.4) { s.x = v.p[0] + m[6] * z; s.z = v.p[2] + m[8] * z; } } }
  drive(dt) {
    const c = this.c, v = this.veh, m = v.m, fl = Math.hypot(m[6], m[8]) || 1, fx = -m[6] / fl, fz = -m[8] / fl, sp = v.fwdSpeed, x = v.p[0], z = v.p[2]; if (this.open || c.over) return { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }; if (this.stun > 0) { this.stun -= dt; return { drive: 0, brake: 0.3, steer: this.inp.steer, reverse: false, handbrake: false }; }
    const stops = this.lay.round; if (Math.hypot(stops[this.k].x - x, stops[this.k].z - z) < 24) { this.k = (this.k + 1) % stops.length; this.look = 0; } if ((this.look -= dt) <= 0) { this.look = 0.9; c.go(stops[this.k], x, z, fx, fz, this.path, 3000); }
    if (!this.path.length) return { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: false }; const q = c.along(v, this.path, this.hit ? 14.5 : 9, 4.2), err = Math.atan2(Math.sin(Math.atan2(q.x - x, -(q.z - z)) - v.heading()), Math.cos(Math.atan2(q.x - x, -(q.z - z)) - v.heading())); let want = Math.abs(err) > 0.7 ? Math.min(q.want, 5) : q.want;
    if (this.back > 0) { this.back -= dt; return { drive: sp > 1 ? 0 : -1, brake: sp > 1 ? 1 : 0, steer: -Math.sign(err || 1), reverse: sp <= 1, handbrake: false }; } if (Math.abs(sp) < 0.7 && want > 2) { if ((this.stuck += dt) > 1.6) { this.stuck = 0; this.back = 1.6; } } else this.stuck = 0; return c.steerTo(v, err, Math.hypot(q.x - x, q.z - z), want);
  }
  // quietly: close behind it, at its speed, somebody leans out and picks the lock. A knock, and it is a chase like any other
  update(dt, x, z, sp, up) { if (this.open || !this.calmly || this.hit || this.c.state !== "go") return super.update(dt, x, z, sp, up); const v = this.veh, m = v.m, me = this.c.me(), dx = x - v.p[0], dz = z - v.p[2], a = dx * m[6] + dz * m[8] - v.tailZ - me.L / 2, s = Math.abs(dx * m[0] + dz * m[2]); this.close = a > -1 && a < 11 && s < 3.5 && up < 2; if (!this.close) { this.pick = Math.max(0, this.pick - dt / 20); return; } if ((this.pick += dt / (8 * (1 - 0.4 * this.c.sk("safe")))) >= 1) { this.pick = 1; this.hush = 2; this._open(); } }
  text() { if (this.open) return super.text(); if (this.calmly && !this.hit && (this.close || this.pick > 0)) return { text: this.close ? "Stay there: picking the lock" : "Closer, right behind it", k: this.pick, cls: "gold" }; if (this.hurt) return { text: "Ram it open", k: this.hurt / TRUCK.hp100, cls: "gold" }; return null; }
  save() { const p = this.veh.p; return Object.assign(super.save(), { hurt: this.hurt, open: this.open, at: [p[0], p[2], this.veh.heading()], pile: this.piles[0] && Object.assign({}, this.piles[0], { group: null }) }); }
  resume(k) { this.hurt = k.hurt; this.open = k.open; this.veh.place(...k.at); if (k.pile) this.piles = [k.pile]; super.resume(k); }
}
// The freight tram: three cars that go round the same streets and stop for nobody. Its weight is such that only you move when you touch.
export const TRAM = { cars: 3, len: 9.4, gap: 10.6, w: 2.5, h: 3.1, v: 9.5 };
class Tram extends Job {
  constructor(c, lay) {
    super(c, lay); this.s = 0; this.left = this.def.most + this.extra; this.v = TRAM.v * (1 - 0.18 * c.sk("inside")); this.near = null; const L = c.loop(lay.round); this.P = L; let s = 0; this.S = [0]; for (let i = 2; i < L.length; i += 2) this.S.push(s += Math.hypot(L[i] - L[i - 2], L[i + 1] - L[i - 1])); this.len = s;
    this.cars = Array.from({ length: TRAM.cars }, () => ({ tram: true, p: [0, 0, 0], v: [0, 0, 0], w: [0, 0, 0], yaw: 0, m: [1, 0, 0, 0, 1, 0, 0, 0, 1], body: [TRAM.len / 2, TRAM.len / 2, TRAM.w / 2], L: TRAM.len, halfTrack: 1.1, cgH: 1.1, a: 9, b: 9, rig: { id: "freight-tram", roof: TRAM.h, w: TRAM.w }, noseZ: -TRAM.len / 2, tailZ: TRAM.len / 2, mass: 30000, inv: 1 / 30000, Iy: 4e5, wheels: [] })); this._lay(0);
  }
  _at(s, o) { const S = this.S, n = S.length; s = ((s % this.len) + this.len) % this.len; let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (S[m] <= s) a = m; else b = m; } const u = (s - S[a]) / ((S[a + 1] - S[a]) || 1); o[0] = this.P[a * 2] + (this.P[a * 2 + 2] - this.P[a * 2]) * u; o[1] = this.P[a * 2 + 1] + (this.P[a * 2 + 3] - this.P[a * 2 + 1]) * u; return o; }
  _lay(v) { const A = [0, 0], B = [0, 0], h = TRAM.len * 0.36; this.cars.forEach((q, i) => { const s = this.s - i * TRAM.gap; this._at(s + h, A); this._at(s - h, B); const dx = A[0] - B[0], dz = A[1] - B[1], l = Math.hypot(dx, dz) || 1, yaw = Math.atan2(dx, -dz); q.p[0] = (A[0] + B[0]) / 2; q.p[2] = (A[1] + B[1]) / 2; q.p[1] = this.c.world.coarse(q.p[0], q.p[2]) + q.cgH; q.v[0] = dx / l * v; q.v[2] = dz / l * v; q.w[1] = 0; q.yaw = yaw; this.c._turn(q); }); }
  get bodies() { return this.cars; }
  step(dt) { const v = this.c.over ? 0 : this.v * (this.got ? 1.12 : 1); this.s += v * dt; this._lay(v); }
  marks() { if (this.left <= 0) return []; const p = this.cars[1].p; return [{ x: p[0], z: p[2], name: "the tram", first: true, moving: true, left: this.left, n: this.def.most, r: 0 }]; }
  update(dt, x, z) {
    this.hushed(dt, x, z); const v = this.c.me(); this.near = null; this.slip = 0; if (this.left <= 0) return; let best = null, bd = 9; for (const q of this.cars) { const dx = x - q.p[0], dz = z - q.p[2], a = dx * -q.m[6] + dz * -q.m[8], s = Math.abs(dx * q.m[0] + dz * q.m[2]); if (Math.abs(a) > TRAM.len / 2 + 1 || s > bd) continue; bd = s; best = q; } const gap = bd - TRAM.w / 2 - v.rig.w / 2; if (!best || gap > 4) { this.load = Math.max(0, this.load - dt * 0.5); return; }
    this.near = best; this.slip = (v.v[0] - best.v[0]) * -best.m[6] + (v.v[2] - best.v[2]) * -best.m[8]; if (Math.abs(this.slip) > 2.6) { this.load = Math.max(0, this.load - dt * 0.3); return; } this.load += dt / (this.def.slow * (1 - 0.4 * this.c.sk("safe"))); if (this.load >= 1) { this.load = 0; this.left--; this.take({ name: "the tram", moving: true }); }
  }
  text() { if (!this.near) return null; return Math.abs(this.slip) > 2.6 ? { text: this.slip > 0 ? "Slower: match the tram" : "Faster: match the tram", k: this.load, cls: "gold" } : { text: "Hold it there", k: this.load, cls: "gold" }; }
  save() { return { got: this.got, left: [], n: this.left, s: this.s }; }
  resume(k) { this.got = k.got; this.left = k.n; this.s = k.s; }
}
// The prison bus: a searchlight goes round it, and one at a time they run for your rig. In the light for a moment too long, and the alarm goes.
export const LIGHT = { r: 4.3, near: 7, far: 21, run: 3.4, see: 17 };
class Prison extends Job {
  calm() { this.caught = this.count = 0; }
  constructor(c, lay) { super(c, lay); this.bus = Object.assign({}, lay.target, { r: LIGHT.see }); this.left = 3; this.t = 0; this.caught = 0; this.runner = null; this.count = 0; this.beam = { x: this.bus.x, z: this.bus.z }; const s = lay.target, k = c.side(s), off = k * Math.max(1.5, s.w / 2 - 1.6); this.bx = s.x - s.tz * off; this.bz = s.z + s.tx * off; this.dx = s.x - s.tz * (off - k * 2.2); this.dz = s.z + s.tx * (off - k * 2.2);
    this.body = { tram: true, p: [this.bx, c.world.coarse(this.bx, this.bz) + 1.2, this.bz], v: [0, 0, 0], w: [0, 0, 0], yaw: Math.atan2(s.tx, -s.tz), m: [1, 0, 0, 0, 1, 0, 0, 0, 1], body: [5, 5, 1.25], L: 10, halfTrack: 1.1, cgH: 1.2, a: 9, b: 9, rig: { id: "prison-bus", roof: 3.1, w: 2.5 }, noseZ: -5, tailZ: 5, mass: 30000, inv: 1 / 30000, Iy: 4e5, wheels: [] }; c._turn(this.body); this._p = this.body.p.slice(); }
  get bodies() { return [this.body]; }
  step() { const q = this.body; q.p[0] = this._p[0]; q.p[2] = this._p[2]; q.v[0] = q.v[2] = q.w[1] = 0; }
  marks() { return this.left > 0 ? [{ x: this.dx, z: this.dz, name: "the bus", first: true, left: this.left, n: 3, r: 0 }] : []; }
  look(dt) { this.t += dt * (1 - 0.45 * this.c.sk("inside")); const fast = { easy: 0.34, medium: 0.46, hard: 0.6 }[this.c.L.id] || 0.46, a = this.t * fast, r = LIGHT.near + (LIGHT.far - LIGHT.near) * (0.5 + 0.5 * Math.sin(this.t * fast * 1.7)); this.beam.x = this.bx + Math.sin(a) * r; this.beam.z = this.bz - Math.cos(a) * r; }
  update(dt, x, z, sp, up) {
    this.look(dt); const c = this.c, d = Math.hypot(x - this.bx, z - this.bz); if (this.left <= 0) { this.runner = null; return; }
    this.lit = !c.loud && d < 30 && Math.hypot(x - this.beam.x, z - this.beam.z) < LIGHT.r + 0.8; if (c.state === "go") { this.caught = clamp(this.caught + (this.lit ? dt / 0.9 : -dt / 2), 0, 1); if (this.caught >= 1) c.alarm({ name: "the bus", lit: true }); else if (this.got && (this.count += dt) > 32) c.alarm({ name: "the bus", count: true }); }
    const R = this.runner, ok = d < LIGHT.see && sp < 1.8 && up < 3; if (!R) { if (ok && !this.lit && (this.load += dt / 0.8) >= 1) { this.load = 0; this.runner = { x: this.dx, z: this.dz, h: 0, go: true, t: 0 }; if (c.loud && c.state === "go") c.alarm({ name: "the bus", loud: true }); } else if (!ok) this.load = 0; return; }
    R.t += dt; const lit = !c.loud && Math.hypot(R.x - this.beam.x, R.z - this.beam.z) < LIGHT.r, home = !ok || lit && R.t < 1.2; R.down = lit && !home && c.state === "go"; R.go = !home; if (R.down) return; const tx = home ? this.dx : x, tz = home ? this.dz : z, dx = tx - R.x, dz = tz - R.z, l = Math.hypot(dx, dz); R.h = Math.atan2(dx, -dz); const st = Math.min(l, LIGHT.run * dt); R.x += dx / (l || 1) * st; R.z += dz / (l || 1) * st; if (home && l < 0.4) { this.runner = null; return; }
    if (!home && l < c.me().rig.w / 2 + 1.5) { this.runner = null; this.left--; this.got++; c.bag(this.worth(0), this.def.kg, { name: "the bus", quiet: this.left > 0 }); }
  }
  text() { const c = this.c, x = c.me().p[0], z = c.me().p[2], d = Math.hypot(x - this.bx, z - this.bz); if (this.left <= 0 || d > LIGHT.see + 6) return null; if (this.caught > 0.05 && c.state === "go") return { text: "Get out of the light!", k: this.caught, cls: "bust" }; if (this.runner) return { text: this.runner.down ? "Down, out of the light" : this.runner.go ? "Wait for them" : "They turned back", k: 0, cls: "gold" }; return { text: d < LIGHT.see ? "Stop, out of the light" : "Closer, out of the light", k: 0, cls: "gold" }; }
  save() { return { got: this.got, left: [], n: this.left }; }
  resume(k) { this.got = k.got; this.left = k.n; }
}
const KINDS = { bank: Bank, truck: Truck, museum: Museum, tram: Tram, prison: Prison };
export const makeJob = (c, lay) => new (KINDS[jobOf(c.jobId).id])(c, lay);

// Who does what in a round, by the order of the seats. cops: two sides that switch.
// inside: this job has an inside, so the next one along goes in, and has the second car (js/heist-second.js).
export const hasInside = id => id === "bank" || id === "museum" || id === "truck";
export function deal(n, round, cops, inside) {
  const o = new Array(n).fill(2), k = round - 1; if (n < 2) return n ? [1] : [];
  if (!cops) { o[k % n] = 1; if (n > 2) o[(k + 2) % n] = 3; if (inside) o[(k + 1) % n] = 5; return o; }
  const crew = []; for (let i = 0; i < n; i++) { if ((i + k) % 2) o[i] = 4; else crew.push(i); } const at = Math.floor(k / 2) % crew.length; if (inside && crew.length > 1) o[crew[(at + 1) % crew.length]] = 5; o[crew[at]] = 1; return o;
}
