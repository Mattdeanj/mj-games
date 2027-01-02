// The computer at the wheel of a race rig (js/race.js). It is out to reach the finish first, in the rig and with the gear
// it was given, by driving: it cannot skip anything.
//  - It reads the ground ahead the way the test driver does (tests/driver.mjs, which this file's ground reading is taken
//    from): for every line it could take it asks what the surveyed ground would do to the rig set down there, and takes
//    the cheapest line, not the middle of the trail.
//  - It plans its speed from the far end back. Every metre ahead has a speed the rig can carry there: what the bend allows
//    with the grip the tyres have now and without tipping a tall rig over, what a crest or a dip allows, what the rough
//    ground allows, what an obstacle is approached at. From those it works back to the speed it may hold now and still
//    brake in time for all of it. So it is flat out where the trail is open and slow where it has to be.
//  - At an obstacle it does what a good driver does: low range and the lockers before it is in trouble, a steady pedal on
//    a ledge, off the throttle when the tyres spin, and when it stops making ground it backs off and takes another line.
//  - It drives round a slower rig in front where the ground beside it is fit to drive on, and waits behind it where not.
// The level sets how much of what the rig could do the driver asks of it, not the rig: see LEVELS.
import { smokeAt } from "./slicks.js";
import { lineBow } from "./city-line.js";
import { SURFACES, SAND, MUD, SNOW, BED, ROCK } from "./surfaces.js";

// gas: the most throttle it gives on a paved road · pace: share of the speed a stretch could be taken at (a crawl stays a crawl) · grip: share of the tyres' grip used in a
// bend · brake: share of the tyres' grip it will plan to brake with · top: fastest it will go off pavement, m/s · react: seconds from the
// green to moving · prep: sets the rig up before an obstacle, or only once it is stuck · think: seconds it sits before
// another go at something · lift: every so
// often it eases off for a moment, as a cautious driver does · giveUp: seconds without making ground before it goes back to the trail for another run.
// A grade 5 obstacle stops a rig on 35s and who gets over is luck: with 45 for all, a Medium that did beat a Hard that did not (Hell's Gate)
// And the mistakes of an ordinary driver, which Hard hardly makes (Kid controls borrow this driver and make none: a level without
// these numbers has none). They are made at the lights, in the bends and at the obstacles, never by easing off along a straight:
// judge: how wrong it reads a bend, as [too slow by, give or take] shares of its pace; now and then too fast, and it runs wide · late:
// seconds after a bend before it is back on the gas · shift: seconds off the gas for a gear change · foot: seconds to get the pedal down at
// the start · wander: metres it drifts about on a road · forget: how often it comes to an obstacle without having set the rig up
export const LEVELS = {
  easy: { id: "easy", name: "Easy", pace: 0.68, grip: 0.5, brake: 0.4, top: 13, react: 1, prep: false, think: 3, lift: 0.25, bump: 8, spin: 2, tip: 0.4, gas: 0.7, aim: 0.12, judge: [0.05, 0.12], late: 0.55, shift: 0.3, foot: 1.4, wander: 0.7 },
  medium: { id: "medium", name: "Medium", pace: 0.86, grip: 0.76, brake: 0.62, top: 22, react: 0.5, prep: true, think: 1, lift: 0, bump: 12, spin: 1.5, tip: 0.52, gas: 0.88, aim: 0.12, giveUp: 32, judge: [0.04, 0.08], late: 0.25, shift: 0.1, foot: 0.6, wander: 0.35, forget: 0.3 },
  hard: { id: "hard", name: "Hard", pace: 1, grip: 0.9, brake: 0.8, top: 40, react: 0.25, prep: true, think: 0, lift: 0, bump: 20, spin: 1, tip: 0.62, gas: 1, aim: 0.12, giveUp: 20, judge: [0, 0.02] }
};
const OFFROAD = 0.72;
const CAMBER = 1;
const SHELF_KEEP = 0.3, SHELF_TOP = 11;      // metres kept from the drop; pace (m/s) where the drop starts to count
const EDGE = 2.4;
const NEAR = 0.45;
const BLOCK = 1.2;      // what a slower rig ahead costs the line, a metre: rougher ground than that beside it is not worth going round on      // loose, uneven ground gives less to lean on in a bend than its grip says
const LOOKS = [-1 / 3, 0, 1 / 3], LAT = 3, DSTEP = 0.25, ND = Math.round(2 * LAT / DSTEP) + 1, MID = (ND - 1) / 2;
const QUEUE = 5.5, PATIENCE = 9;      // in a big field: metres left behind a rig that is working at an obstacle, so that it can back off, and how long it waits there, s
const ROUGH_SLOW = 0.5, ROUGH_CRAWL = 1.6;        // what the plan costs per metre where the driver slows, and where it crawls
const SHIFTS = [0.5, -0.5, 1.0, -1.0, 0.25, -0.25, 1.4, -1.4, 0];      // where each new attempt aims, metres off the first line
// On a road. ROAD_GRIP: how much less of the grip than its level allows it plans a bend with, since going off a road costs more
// than it gains · ROAD_EDGE: metres of road left outside the outermost lane · LANE_BEND, LANE_OUT: what a lane up the inside or round
// the outside of a bend costs in pace · LANE_RATE: how fast it changes lanes, m/s
const ROAD_GRIP = 0.88, ROAD_EDGE = 1.5, LANE_BEND = 0.5, LANE_OUT = 2, LANE_RATE = 2.5;
const TOWN_GRIP = 0.6;      // the same between walls, posts and parked cars: there is nowhere to run wide to
const TOWN_BRAKE = 0.6;     // how much of its braking it counts on in a street, where it brakes into corners that turn in a few metres
const G = 9.81, OB_PACE = [0, 0, 7, 4.5, 3.4, 3];      // the speed an obstacle of each rating is come up to, m/s
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

const THREAD = { kid: 9, easy: 9, medium: 13, hard: 18 };      // m/s quicker than a city car it squeezes past
export class RaceDriver {
  // opts.others(): the other rigs in the race, as [{ veh, s }]; opts.finish: where the race ends, metres along the trail
  constructor(world, v, level, opts = {}) {
    this.w = world; this.v = v; this.L = typeof level === "string" ? LEVELS[level] || LEVELS.medium : level; this.i = 0;
    this.others = opts.others || null; this.room = opts.room || null; this.finish = opts.finish || world.length; this.paved = !!world.meta.paved;
    this.log = []; this.back = 0; this.recov = 0; this.charge = 0; this.tries = 0; this.stuckT = 0; this.wait = 0;
    this._cost = new Map(); this._pace_ = new Map(); this._bump_ = new Map(); this._plan = null; this._planT = 0; this._rough = 0;
    this._bestS = -1e9; this._bestT = 0; this._t = 0; this._push = 0; this._kitT = 0; this._smooth = 0; this._aim = 0; this._aimS = -1e9; this._spinT = 0;
    this.seed = (opts.seed || 0) + 1; this.temper = opts.temper || null; this._asideT = 0; this.crowd = !!opts.crowd; this.queued = false;      // (temper: who this is, and what that makes it do: js/rivals.js)
    this._lateT = 0; this._offT = 0; this._go = 0; this._o = {}; this._blocks = []; this._shelf_ = new Map(); this._q = {}; this._a = {}; this._b = {}; this._tv = 0; this._tvT = 0; this._pass = 0; this._liftT = 6 + ((opts.seed || 0) * 7.3) % 9; this._lift = 0; this._shoveT = 0; this._passT = 0;
    this.s = 0; this.off = 0; this.lat = 0; this._near = []; this._lane = 0;
    // how much of the grip it has been promised it believes: it comes down when the rig runs wide or goes over, and creeps back
    this.trust = 1; this._wideT = 0;
    // a tall rig on a narrow track goes over before its tyres let go: the sideways pull it can take without lifting a wheel
    this.tip = v.halfTrack / Math.max(0.3, v.cgH) * G;
    // and the lean it backs off at: 0.62 for most, sooner for one that would be over by then (a Unimog goes at 37 degrees)
    const over = Math.atan(v.halfTrack / Math.max(0.3, v.cgH)); this.edge = over < 0.4 ? 0.62 : Math.min(0.62, 0.8 * over);      // (a two-wheeler balances: this is not for it)
  }
  // The rig has been picked up and set down somewhere else: forget where it was getting to.
  // It went wrong at speed (ran wide, went over, left the trail): this rig on this ground has less to give than it thought.
  slipped(k = 0.85) { this.trust = Math.max(0.45, this.trust * k); }
  moved(s) { this.i = this.w.indexAt ? this.w.indexAt(s) : Math.round(Math.max(0, s) / this.w.meta.pathStep); this.back = this.charge = this.stuckT = 0; this._plan = null; this._planT = 0; this._bestS = s; this._bestT = this._t; this._push = 0; this._stuck = false; this._tvT = 0; }
  // What the ground does to the rig set down at s metres along, d metres to the right of the line. 0 is plain ground.
  // Looked at every third of a metre, keeping the worst of the three: with one look a metre a ledge could fall between two.
  cost(si, di) {
    const key = si * 64 + di; let c = this._cost.get(key); if (c !== undefined) return c;
    c = 0; let pace = 0, bump = 0; for (const q of LOOKS) { const r = this._look(si + q, di); c = Math.max(c, r[0]); pace = Math.max(pace, r[1]); bump = Math.max(bump, r[2]); }
    this._pace_.set(key, pace); this._bump_.set(key, bump); this._cost.set(key, c);
    if (this._cost.size > 60000) { this._cost.clear(); this._pace_.clear(); this._bump_.clear(); }      // a long trail: what is far behind is dropped
    return c;
  }
  _look(si, di) {
    const { w, v } = this, o = this._q, d = (di - MID) * DSTEP;
    w.pathAt(si, o); const hx = o.hx, hz = o.hz, cx = o.x - hz * d, cz = o.z + hx * d;
    const H = (f, l) => w.height(cx + hx * f - hz * l, cz + hz * f + hx * l);
    const ht = v.halfTrack, a = v.a, b = v.b, r = v.r;
    const fl = H(a, -ht), fr = H(a, ht), rl = H(-b, -ht), rr = H(-b, ht);
    const lean = Math.abs(((fr + rr) - (fl + rl)) / 2 / (2 * ht)), twist = Math.abs((fr - fl) - (rr - rl));
    // the belly: the ground between the axles against the line the wheels hold the rig on
    const plane = f => ((fl + fr) / 2 * (f + b) + (rl + rr) / 2 * (a - f)) / (a + b);
    let hang = -1;
    for (const f of [-b * 0.45, (a - b) / 2, a * 0.45]) for (const l of [-ht * 0.55, 0, ht * 0.55]) hang = Math.max(hang, H(f, l) - plane(f) - v.hBelly);
    // the diffs: the ground between the two tyres of an axle
    const diff = Math.max(H(a, 0) - (fl + fr) / 2, H(-b, 0) - (rl + rr) / 2) - v.clr;
    // the face the front tyres meet: how much the ground rises in the next half metre, against the size of the tyre
    const f1l = H(a + 0.5, -ht), f1r = H(a + 0.5, ht), face = Math.max(f1l - fl, f1r - fr) - 0.4 * r;
    // the body: rock standing beside the tyres that the sills, the doors or a bumper corner would meet
    let wall = 0;
    for (const f of [a + 0.7, a * 0.5, -b * 0.5, -b - 0.7]) for (const l of [-ht - 0.22, ht + 0.22]) wall = Math.max(wall, H(f, l) - plane(Math.max(-b, Math.min(a, f))) - v.clr - 0.12);
    // how sharply the ground under the front tyres bends: at speed that is what throws the rig about
    const bump = Math.max(Math.abs(f1l - 2 * fl + H(a - 0.5, -ht)), Math.abs(f1r - 2 * fr + H(a - 0.5, ht))) * 4;
    // what the rig has to slow for (rock under it, beside it and in front of it, and being twisted), and on top of
    // that what only matters to the choice of line (leaning: a side slope is no reason to crawl until it is steep)
    const pace = 25 * Math.max(0, wall) + 6 * Math.max(0, twist - 0.22) + 30 * Math.max(0, hang + 0.03) + 30 * Math.max(0, diff + 0.03) + 10 * Math.max(0, face) + 400 * Math.max(0, lean - 0.36) ** 2;
    return [pace + 400 * Math.max(0, lean - 0.16) ** 2 + 0.02 * bump, pace, bump];
  }
  // The cheapest line through the next stretch from where the rig is, as an offset for each metre. `aim`: an offset it
  // is asked to hold (another line at a ledge, or the way round a rig in front) and how much that matters.
  // A shelf road: the ground beside the trail falling away on one side. Returns how steeply (0 for none), and to which side
  // (+1: the drop is on the right). A rig that drifts that way at speed is gone, so the line keeps off it and the pace comes down.
  _shelf(s) {
    const key = Math.round(s / 4); let v = this._shelf_.get(key);
    if (v === undefined) { const w = this.w, a = this._q; w.pathAt(key * 4, a); const h = d => w.height(a.x - a.hz * d, a.z + a.hx * d), r = (h(1.5) - h(4)) / 2.5, l = (h(-1.5) - h(-4)) / 2.5; v = r > l ? r : -l; if (Math.abs(v) < 0.25) v = 0; this._shelf_.set(key, v); }
    return v;
  }
  plan(s, d, n) {
    const s0 = Math.max(1, Math.round(s)); n = Math.min(n, Math.floor(this.w.length - 2 - s0));
    if (n < 2 || this.paved) return this._plan = { s0, d: [this._pass], c: [0], b: [0] };      // a paved road is read by its bends alone
    const retry = s0 < this._aimS + 14, aim = retry ? this._aim : this._pass, wAim = retry ? 1.2 : this._pass ? 1.5 : 0.1;
    const best = [], from = [], B = this._blocks; const fast = Math.abs(this.v.fwdSpeed) > 6;
    for (let k = n; k >= 0; k--) {
      best[k] = new Float64Array(ND); from[k] = new Int8Array(ND);
      for (let j = 0; j < ND; j++) {
        const off = (j - MID) * DSTEP, sh = fast ? this._shelf(s0 + k) : 0; let own = this.cost(s0 + k, j) + wAim * (off - aim) ** 2;
        if (sh) { const out = off * Math.sign(sh) + SHELF_KEEP; if (out > 0) own += out * out * 0.6; }
        if (B.length && Math.abs(off) > EDGE) own += (Math.abs(off) - EDGE) * 6;      // going round another rig is done on the trail, not off the edge of it
        for (let q = 0; q < B.length; q += 4) if (s0 + k > B[q] && s0 + k < B[q + 1]) { const near = B[q + 3] - Math.abs(off - B[q + 2]); if (near > 0) own += BLOCK * Math.min(1, near * 2); }      // a rig in the way
        let m = 0, mj = j;
        if (k < n) { m = 1e9; for (let q = Math.max(0, j - 1); q <= Math.min(ND - 1, j + 1); q++) { const c = best[k + 1][q] + (q !== j ? 0.06 : 0); if (c < m) { m = c; mj = q; } } }
        best[k][j] = own + m; from[k][j] = mj;
      }
    }
    // start from the offset the rig is at now (it cannot jump sideways), then follow the cheapest way on
    let j = Math.max(0, Math.min(ND - 1, Math.round(d / DSTEP + MID)));
    const out = [], cs = [], bs = [];
    for (let k = 0; k <= n; k++) { const key = (s0 + k) * 64 + j; out.push((j - MID) * DSTEP); this.cost(s0 + k, j); cs.push(this._pace_.get(key)); bs.push(this._bump_.get(key)); j = from[k][j]; }
    return this._plan = { s0, d: out, c: cs, b: bs };
  }
  // The same chance every time for a place on the trail, -1 to 1: this driver's own idea of it.
  _luck(k) { const x = Math.sin(k * 127.1 + this.seed * 311.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; }
  // How a bend at `at` looks to it, as a share of the pace it could take there. Never too fast beside a drop or between walls.
  _judge(at) { const J = this.L.judge; if (!J) return 1; const k = 1 - J[0] + J[1] * this._luck(Math.floor(at / 70)); return k > 1 && (this.room || !this.paved && this._shelf(at)) ? 1 : k; }
  // The speed the rig may hold now and still be slow enough, in time, for everything ahead of it.
  _speed(s, sp, mu) {
    const { w, L } = this, P = this._plan, a = this._a, b = this._b, lv = this.paved ? 0.4 + 0.6 * L.pace : L.pace;      // (a road is read at a glance, so less is held back on one)
    const aLat = Math.min(mu * G * L.grip, this.tip * L.tip) * (this.temper ? this.temper.brave : 1) * this.trust * (this.room ? TOWN_GRIP : this.paved ? ROAD_GRIP : OFFROAD), top = this.paved ? 150 : L.top, brake = L.brake * (this.temper ? this.temper.late : 1) * mu * G * this.trust * (this.room ? TOWN_BRAKE : 1);
    const N = Math.min(520, Math.ceil(14 + sp * sp / (2 * brake) * 1.25 + sp * 0.8)), obs = w.obstacles;
    let v = Infinity, oi = obs.length - 1, why = "", cw = "";
    for (let k = N; k >= 0; k -= 2) {
      const at = s + k; let cap = top; cw = "top"; const C = (x, n) => { if (x < cap) { cap = x; cw = n; } };
      if (at > this.finish + 30) { v = Infinity; continue; }
      // the bend: how far the line turns over eight metres
      w.pathAt(at - 4, a); w.pathAt(at + 4, b);
      let tw = wrap(Math.atan2(b.hx, b.hz) - Math.atan2(a.hx, a.hz)), turn = Math.abs(tw) / 8;
      // (the points of a line are rounded, so a dead straight one reads as a bend for 80 mph over eight metres: a gentle one is read over forty)
      if (turn < 0.012) { w.pathAt(at - 20, a); w.pathAt(at + 20, b); const t = wrap(Math.atan2(b.hx, b.hz) - Math.atan2(a.hx, a.hz)); if (Math.abs(t) / 40 < turn) { tw = t; turn = Math.abs(t) / 40; } w.pathAt(at - 4, a); w.pathAt(at + 4, b); }
      // ground that falls away to one side: to the outside of a bend it takes from the grip there is to turn on (banked in,
      // it adds), and on the straight a rig at speed on loose ground slides down it and off the trail
      let right = 0;
      if (!this.paved) { w.pathAt(at, a); right = (w.height(a.x - a.hz * 1.5, a.z + a.hx * 1.5) - w.height(a.x + a.hz * 1.5, a.z - a.hx * 1.5)) / 3; w.pathAt(at - 4, a); const tilt = Math.abs(right); if (tilt > 0.1) C(Math.max(3.5, CAMBER / (tilt - 0.04) * L.grip), "camber"); }
      if (!this.paved) { const sh = Math.abs(this._shelf(at)); if (sh) C(Math.max(6, SHELF_TOP - 10 * (sh - 0.3)) * (0.55 + 0.5 * L.grip) * this.trust, "shelf"); }
      if (turn > 1e-4) C(Math.sqrt(Math.max(1.2, aLat - Math.max(-2, G * (tw > 0 ? -right : right))) / turn) * this._judge(at), "bend");
      // the lie of the ground: a crest it would fly off, a dip it would bottom out in, a steep way down
      const h0 = w.height(a.x, a.z), h2 = w.height(b.x, b.z); w.pathAt(at, a); const h1 = w.height(a.x, a.z), bend = (h0 + h2 - 2 * h1) / 16, grade = (h2 - h0) / 8;
      if (bend < -0.004) C(Math.sqrt(G * 0.75 / -bend), "crest"); else if (bend > 0.006) C(Math.sqrt(G * 1.6 / bend), "dip");
      if (grade < -0.2) C(Math.max(2.2, 7 + grade * 12), "descent");
      // a named obstacle is come up to at a pace that lets the ground be read
      while (oi >= 0 && obs[oi].s0 - 4 > at) oi--;
      if (oi >= 0 && at < obs[oi].s1 + 2) C(OB_PACE[Math.min(5, obs[oi].rating || 2)], "obstacle");
      // the ground as the plan read it
      const q = at - P.s0 | 0;
      if (q >= 0 && q < P.c.length) {
        const c = Math.max(P.c[q], P.c[Math.min(P.c.length - 1, q + 1)]), bu = Math.max(P.b[q], P.b[Math.min(P.b.length - 1, q + 1)]);
        if (c > ROUGH_CRAWL * 3) C(1.0, "rough"); else if (c > ROUGH_CRAWL) C(1.4, "rough"); else if (c > ROUGH_SLOW) C(2.0, "rough"); else if (c > 0.04) C(2.8 + (ROUGH_SLOW - c) * 14, "uneven");
        if (bu > 0.02) C(Math.max(2.4, Math.sqrt(L.bump / bu)), "bumps");
      }
      // a cautious driver takes less of all that, but a crawl is a crawl for everyone
      if (cap > 2.6) cap = Math.max(2.6, cap * lv);
      const roll = Math.sqrt(v * v + 2 * brake * 2 * Math.max(0.35, 1 + grade * 1.6));
      if (cap <= roll) { v = cap; why = cw; } else v = roll;
    }
    this.why = why; return v;
  }
  // Is the line `to` metres off the trail's own fit to drive at pace for the next `len` metres?
  _clear(s, to, len) {
    if (this.paved) {      // on a road: only where it runs near enough straight, so that going by does not mean leaving the line in a bend
      const a = this._a, b = this._b; for (let k = 0; k <= len + 20; k += 10) { this.w.pathAt(s + k, a); this.w.pathAt(s + k + 10, b); if (Math.abs(wrap(Math.atan2(b.hx, b.hz) - Math.atan2(a.hx, a.hz))) > 0.06) return false; }
      return true;
    }
    const j = Math.round(to / DSTEP + MID), s0 = Math.round(s); if (j < 0 || j >= ND) return false;
    for (let k = 0; k <= len; k += 2) { if (s0 + k > this.w.length - 3) break; this.cost(s0 + k, j); const key = (s0 + k) * 64 + j; if (this._pace_.get(key) > 0.3 || this._bump_.get(key) > 0.5) return false; }
    return true;
  }
  // The other rigs. One close in front and slower is driven round where the ground beside it is fit to drive on (the side
  // nearer the middle of the trail first), and followed at its own pace where it is not. Rigs that touch only push each
  // other, so it goes by close. Returns the pace the rigs in front allow.
  _traffic(s, lat, sp) {
    let cap = Infinity, pass = 0, any = false; const list = this.others ? this.others() : null; if (!list) { this._pass = 0; return cap; }
    const blocks = this._blocks; blocks.length = 0; this.queued = false; let tail = false, yielding = null;
    const o = this._o, w = this.w, me = this.v, lim = this.paved && w.halfAt ? Math.max(LAT, w.halfAt(Math.min(w.px.length - 1, this.i)) - 1.3) : LAT - 0.25;
    for (const q of list) {
      if (q.veh === me || !q.veh || q.done || this._t < this._shoveT) continue;      // (one over the line is no longer racing; one it has waited behind long enough is shouldered past)
      const ds = w.apart ? w.apart(q.s - s) : q.s - s;
      // one that has sat on this rig's tail is the quicker of the two: on a trail with no room to go by, it is waved through
      // (Hard waves nobody through but another computer rig: you have to find your own way past it)
      if (!this.paved && ds < -1 && ds > -11 && q.veh && (q.cpu || this.L.id !== "hard" && (!this.temper || this.temper.waves(q, this._t))) && this._t > (this._noYield || 0)) {
        const u = q.veh; w.pathAt(q.s, o); const ql = (u.p[0] - o.x) * -o.hz + (u.p[2] - o.z) * o.hx;
        if ((this._yield || Math.abs(ql - lat) < 1.9) && u.fwdSpeed > sp - 0.6 && sp > 1) { tail = true; if ((this._tailT = (this._tailT || 0) + 1 / 60) > 1.4 && !this._yield) { this._yield = lat > 0.3 || (Math.abs(lat) <= 0.3 && ql < lat) ? 1 : -1; this._yieldT = this._t + 9; } }
        if (this._yield) yielding = q;
      }
      if (ds < -4 || ds > 30) continue;
      const u = q.veh; w.pathAt(q.s, o); const ql = (u.p[0] - o.x) * -o.hz + (u.p[2] - o.z) * o.hx, gap = ds - (u.L + me.L) / 2, side = Math.abs(ql - lat), need = u.halfTrack + me.halfTrack + 0.45, osp = Math.max(0, u.fwdSpeed);
      if (!this.paved) {
        const need = u.halfTrack + me.halfTrack + NEAR, tight = need - 0.35;      // rigs that touch only push: it goes by close
        // off the road the line itself is planned round it (see plan): any ground that will take the rig is used, and where
        // none will, it is followed at its own pace
        if (ds > 1 && osp > sp + 0.5 && gap > 3) continue;
        if (ds > 1 && (this._tv || 0) < osp + 0.8 && gap > 2) { if (side < tight && gap < 10) cap = Math.min(cap, Math.max(0, osp + (gap - 1.2) * 0.8)); continue; }      // no quicker than it here: tuck in
        if (this.crowd && ds > 1 && osp < 0.5 && gap < 9 && side < need + 0.3 && this._atObstacle(q.s) && !(s > q.s - 3)) { this.queued = true; cap = Math.min(cap, Math.max(0, (gap - QUEUE) * 0.8)); continue; }
        blocks.push(q.s - 5, q.s + (u.L + me.L) / 2 + 3 + osp * 0.9, ql, need);
        if (ds > 1 && side < tight && gap < 10) cap = Math.min(cap, Math.max(0, osp + (gap - 1.2) * 0.8));
        continue;
      }
      if (ds < 1) { if (side < need + 1.2 && this._pass) { pass = this._pass; any = true; } continue; }      // alongside it: hold the line until clear
      if (osp > sp + 0.5 && gap > 3) continue;                               // pulling away: nothing to do
      any = true;
      const held = this._pass && gap < 7 && this._t < (this._commitT || 0) ? Math.sign(this._pass - ql) : 0;
      if (held) { const to = ql + held * (need + 0.2); pass = Math.abs(to) <= lim + 0.6 ? to : this._pass; }      // going by: it does not think again every metre
      else if (this._t >= this._passT || !this._pass) {
        this._passT = this._t + 0.6; const first = ql > 0.2 ? -1 : ql < -0.2 ? 1 : lat >= ql ? 1 : -1;
        for (const way of [first, -first]) { const to = ql + way * (need + 0.2); if (Math.abs(to) <= lim && this._clear(s, to, Math.min(40, ds + 16))) { pass = to; if (!this._pass) this._commitT = this._t + 9; break; } }
      } else pass = this._pass;
      if (side < need && gap < 10) cap = Math.min(cap, Math.max(0, osp + (gap - 1.2) * 0.8));      // right behind it: its pace, closing gently
    }
    if (!any && this._pass && this._t < this._passT) pass = this._pass;      // just clear of it: a moment more before tucking back in
    if (!tail) this._tailT = Math.max(0, (this._tailT || 0) - 1 / 30);
    if (this._yield) {      // over to one side and off the pace until it is by, or it has had its chance
      if (this._t > this._yieldT || !yielding && this._t > this._asideT) { this._yield = 0; this._noYield = this._t + 25; this._tailT = 0; }
      else { pass = this._yield * 1.2; cap = Math.min(cap, Math.max(1.8, (this._tv || 4) * 0.45)); }
    }
    if (pass !== this._pass) { this._pass = pass; this._planT = 0; }
    // stopped behind a rig that is not moving: that is not a race. After a few seconds it goes anyway and the two push past each other.
    if (cap < 0.6) { this._jamT = (this._jamT || 0) + 0.0167; if (this._jamT > (this.queued ? PATIENCE : 4)) { this._shoveT = this._t + 6; this._jamT = 0; } } else this._jamT = 0;
    return cap;
  }
  _atObstacle(s) { return this.w.obstacles.some(o => s > o.s0 - 4 && s < o.s1 + 3); }
  // Over to one side and off the pace for a while, whoever is or is not behind (rivals.js).
  stepAside(side, secs) { this._yield = side; this._yieldT = this._asideT = this._t + secs; }
  // The same on a road, which is wide enough to choose from: every quarter of a second it looks at the lanes across it, half a
  // metre apart, works out how fast each would let it go (the rigs in it, and the bends ahead), and takes the best one.
  _lanes(s, lat, sp) {
    const w = this.w, me = this.v, o = this._o, list = this.others ? this.others() : null; let cap = Infinity, behind = null; const wide = !(this.room && this.room.narrow);      // (in an old town's narrow streets there is no going round: there it pushes on through as it always did)
    const lim = w.halfAt ? Math.max(1, Math.min(Math.max(LAT, w.halfAt(Math.min(w.px.length - 1, this.i)) - ROAD_EDGE), w.halfAt(Math.min(w.px.length - 1, this.i)) - me.halfTrack - 0.3)) : LAT, near = this._near; near.length = 0;      // (on a narrow road never a lane with a wheel off the tarmac)
    if (list) for (const q of list) {
      if (q.veh === me || !q.veh || q.done || this._t < this._shoveT && (!wide || !q.car || !this._shoved || q === this._shoved)) continue;      // (a city car is shouldered past one at a time: the next in the queue is still stopped for)
      const ds = w.apart ? w.apart(q.s - s) : q.s - s, u = q.veh; if (ds < -7 || ds > (q.car ? Math.max(70, sp * sp / 10 + 14) : 45)) continue;      // (a long avenue is taken at 80 mph: a queue at the lights has to be seen in time to stop behind it)
      w.pathAt(q.s, o); const ql = (u.p[0] - o.x) * -o.hz + (u.p[2] - o.z) * o.hx, gap = Math.abs(ds) - (u.L + me.L) / 2, need = u.halfTrack + me.halfTrack + 0.45, v = Math.max(0, u.fwdSpeed);
      near.push({ ds, ql, gap, need, v, car: !!q.car });
      if (q.car && ds > 0 && (Math.abs(ql - lat) < need - 0.1 || gap > 0 && Math.abs(ql - this._pass) < need - 0.1)) cap = Math.min(cap, Math.sqrt(Math.max(0, v * v + 6 * (gap - 1.5 + Math.min(0, u.fwdSpeed) * 1.5))));      // a city car is slow or standing: in time to stop behind it, also when the street narrows and its lane is the only one
      if (wide && q.car && ds > 0 && Math.min(Math.abs(ql - lat), Math.abs(ql - this._pass)) < need + 0.9) cap = Math.min(cap, Math.sqrt((v + (THREAD[this.L.id] || THREAD.medium)) ** 2 + 6 * Math.max(0, gap)));      // close by a slower one: not at a speed where a twitch is a crash
      if (ds > 0 && Math.abs(ql - lat) < need - 0.1 && gap < 10) { if (gap < 3) behind = q; cap = Math.min(cap, Math.max(0, v + (gap - 1.2) * 0.8)); }      // right behind it: its pace, closing gently
    }
    let lo = -lim, hi = lim; if (this.room) { for (let k = 0; k <= 8 + sp * 1.2; k += 2) { const r = this.room(s + k); lo = Math.max(lo, me.halfTrack + 0.8 - r[0]); hi = Math.min(hi, r[1] - me.halfTrack - 0.8); } if (lo > hi) lo = hi = (lo + hi) / 2; }      // between the walls of a street
    if (this.room && !near.length && (this._pass < lo || this._pass > hi || lo > 0 || hi < 0)) { const to = Math.max(lo, Math.min(hi, 0)); if (to !== this._pass) { this._pass = to; this._planT = 0; } return cap; }
    if (!near.length) { if (this._pass && this._t >= this._passT) { this._pass = 0; this._planT = 0; } return cap; }
    if (this._t >= this._passT) {
      this._passT = this._t + 0.25;
      let turn = 0; const a = this._a, b = this._b, far = Math.max(16, Math.min(40, sp * 1.8));      // the sharpest bend it would be in that lane for, + to the right like the lanes
      for (let k = 0; k < far; k += 8) { w.pathAt(s + k, a); w.pathAt(s + k + 8, b); const c = (a.hx * b.hz - a.hz * b.hx) / 8; if (Math.abs(c) > Math.abs(turn)) turn = c; }
      const free = Math.max(sp, this._tv || 0); let best = -1e9, to = 0;
      for (let d = this.room ? lo : -Math.floor(lim * 2) / 2; d <= (this.room ? hi : lim) + 0.01; d += 0.5) {
        let v = free * (1 - Math.min(0.3, Math.abs(turn * d) * (turn * d > 0 ? LANE_BEND : LANE_OUT)));      // up the inside of a bend it is tighter, and round the outside a slip is off the road
        for (const q of near) {
          if (q.gap < 1 && Math.abs(q.ql - lat) >= q.need - 0.6) { if ((d - q.ql) * (lat - q.ql) <= 0 || Math.abs(d - q.ql) < q.need) v = -50; continue; }      // beside it: nowhere through it or onto it
          const over = (q.car || Math.abs(q.ql - lat) >= q.need - 0.1) && (d - q.ql) * (lat - q.ql) < 0 && q.gap < Math.max(0, sp - q.v) * (Math.abs(d - lat) / LANE_RATE + 0.4);      // no time left to cut across in front of it
          if (q.ds > 0 && (over || Math.abs(d - q.ql) < q.need)) v = Math.min(v, q.car ? Math.sqrt(q.v * q.v + 5 * Math.max(0, q.gap - 3)) : q.v + Math.max(0, q.gap - 4) * 0.15);
        }
        const score = v - 0.25 * Math.abs(d - lat) - 0.1 * Math.abs(d) + (Math.abs(d - this._pass) < 0.3 ? 0.8 : 0);
        if (score > best) { best = score; to = d; }
      }
      if (to !== this._pass) { this._pass = to; this._planT = 0; }
    }
    if (cap < 0.6) { this._jamT = (this._jamT || 0) + 0.0167; if (this._jamT > 4) { this._shoveT = this._t + 6; this._shoved = behind && behind.car ? behind : null; this._jamT = 0; } } else this._jamT = 0;
    return cap;
  }
  input(dt) {
    const { w, v, L } = this, o = this._o; this._t += dt;
    this.i = w.stayOnPath(v.p[0], v.p[2], this.i, 60);
    // where the rig is against the line: metres along, metres to the right
    w.pathAt(w.ns, o);
    const dx = v.p[0] - o.x, dz = v.p[2] - o.z, s = this.s = w.ns + dx * o.hx + dz * o.hz, lat = this.lat = -dx * o.hz + dz * o.hx, off = this.off = w.nd;
    const sp = v.fwdSpeed;
    if (this.wait > 0) { this.wait -= dt; this._bestT = this._t; return { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true, s, off }; }
    // ---- the other rigs, then read the ground and choose the line
    const T = this.temper; if (T) T.step(dt, this, s, lat, sp);
    const jam = (this.paved ? this._lanes(s, lat, sp) : this._traffic(s, lat, sp)), reach = Math.min(44, Math.round(16 + Math.abs(sp) * 1.7));
    if (!this._plan || this._t >= this._planT || Math.abs(s - this._plan.s0) > 3 + Math.abs(sp) * 0.2) { this.plan(s, Math.abs(lat) < LAT + 0.6 ? lat : 0, reach); this._planT = this._t + (sp > 8 ? 0.25 : 0.4); this._tvT = 0; }
    const P = this._plan, at = q => { const k = Math.max(0, Math.min(P.d.length - 1, q - P.s0)), i = Math.floor(k), f = k - i; return P.d[i] + ((P.d[Math.min(P.d.length - 1, i + 1)]) - P.d[i]) * f; };
    let rough = 0, near = 0;
    for (let k = 0; k < P.c.length; k++) { const ahead = P.s0 + k - s; if (ahead > -1 && ahead < 9) rough = Math.max(rough, P.c[k]); if (ahead > -1 && ahead < 4) near = Math.max(near, P.c[k]); }
    this._rough = rough;
    if (this.paved) { const to = T ? T.lane(this._pass) : this._pass; this._lane += Math.max(-LANE_RATE * dt, Math.min(LANE_RATE * dt, to - this._lane)); }      // where it should be by now, changing lanes at a steady rate (so that a change of mind is not taken for running wide)
    const ld = 3.2 + (this.room ? Math.abs(sp) * 0.5 + Math.max(0, Math.abs(sp) - 9) * 0.6 : Math.abs(sp) * 0.75), look = s + ld; w.pathAt(look, o);
    { const wide = Math.abs(lat - (this.paved ? this._lane : at(s))); if (wide > (this.paved ? 3.2 : 2.4) && Math.abs(sp) > 7 && this._t > this._wideT) { this.slipped(0.88); this._wideT = this._t + 3; } else if (this.trust < 1) this.trust = Math.min(1, this.trust + dt * 0.0015); }
    const drift = this.paved && !this.room && L.wander && !this._pass ? L.wander * Math.sin(s / 47 + this.seed) : 0, dl = drift + (this.room ? this._lane : Math.abs(lat) < LAT + 0.6 ? at(look) : 0), tx = o.x - o.hz * dl, tz = o.z + o.hx * dl;
    const err = wrap(Math.atan2(tx - v.p[0], -(tz - v.p[2])) - v.heading());
    // ---- pace
    let mu = 0, on = 0, spin = 0, lifted = 0; for (const wh of v.wheels) { if (wh.spin > spin) spin = wh.spin; if (wh.contact) { on++; mu += wh.mu || 0.7; } else lifted++; }
    mu = on ? mu / on : 0.7;
    if (this._t >= this._tvT) { this._tv = this._speed(s, Math.abs(sp), mu); this._tvT = this._t + 0.05; }
    const a = this._a, b = this._b; w.pathAt(s + 2, a); w.pathAt(s + 9, b);
    const grade = (w.height(b.x, b.z) - w.height(a.x, a.z)) / 7;
    // (in a steady bend the point it steers for is always off the nose: what counts is the rig against the line under it)
    w.pathAt(s + 2, a); const off2 = this.paved ? Math.abs(err) : Math.min(Math.abs(err), Math.abs(wrap(Math.atan2(a.hx, -a.hz) - v.heading())) + Math.abs(lat - at(s)) * 0.08);
    let target = this._tv / (1 + Math.max(0, off2 - (this.paved ? 0.4 : L.aim)) * 2.5);
    if (target < this._tv && !this.paved) target = Math.max(target, Math.min(this._tv, 1.2 + 2.2 * L.pace));      // but never a standstill: it has to keep moving to come round      // pointing well off the line: slow until it is sorted out
    // soft ground wants momentum: crawling into sand, mud or snow is how a rig gets bogged
    const surf = w.surface(v.p[0], v.p[2]), soft = SURFACES[surf].soft > 0.4;
    if (soft) target = Math.max(target, Math.min(L.top, 3.4));
    if (this.cap) target = Math.min(target, this.cap);      // Kid controls (js/kid.js): no faster than this, whatever the ground allows
    target = Math.min(target, jam); if (w.smokes && w.smokes.length) for (const a of [3, 6 + Math.max(0, sp) * 0.9]) if (smokeAt(w, v.p[0] - v.m[6] * a, v.p[1], v.p[2] - v.m[8] * a, v) > 0.4) target = Math.min(target, this.paved ? 8 : 2.5);      // into smoke: off the gas, feeling the way
    const lean = Math.abs(v.roll);
    if (lean > 0.4 && Math.abs(sp) < 6) target = Math.min(target, 0.7 + 0.8 * L.pace * Math.max(0, 1 - (lean - 0.4) * 5));      // on a side slope: gently, and at a crawl when it is near going over
    // a cautious driver eases off for a moment now and then
    if (L.lift) { this._liftT -= dt; if (this._liftT <= 0) { this._lift = 1.2; this._liftT = 9 + (this._t * 3.7) % 8; } if (this._lift > 0) { this._lift -= dt; target *= 1 - L.lift; } }
    // ---- the kit, used before it is needed by a driver who knows the trail, and only once stuck by one who does not
    const ob = L.forget ? w.obstacles.findIndex(q => s > q.s0 - 26 && s < q.s1 + 13) : -1, prep = L.prep && !(ob >= 0 && !this._stuck && this._luck(ob + 900) < L.forget * 2 - 1);
    const hard = rough > ROUGH_SLOW, knows = prep || this._stuck;
    if (hard && prep) {
      this._smooth = 0;
      if (Math.abs(sp) < 3.5) { if (v.tc !== "4L" && v.kit.ranges.indexOf("4L") >= 0) v.setTC("4L"); if (v.kit.sway && !v.kit.swayAuto && v.tc !== "2H") v.sway = true; }
      if (rough > ROUGH_CRAWL && Math.abs(sp) < 3 && v.canLock(false)) v.rearLock = true;
      if (v.pressure < 1) v.pressure = 1;
    } else if (rough < 0.05) {
      this._smooth += Math.abs(sp) * dt;
      if (this._smooth > 6 && !this._stuck) v.frontLock = false;
      if (this._smooth > 14 && !this._stuck && !v.kit.rlAuto) v.rearLock = false;
      // (Not while it is stuck: this undid low range and the locker as fast as the rules for a stuck rig put them in, so it never got
      // as far as backing off, and leaned on a wall in Boston until it was put back on the road.)
      if (this._smooth > 30 && !this._stuck && v.tc === "4L" && Math.abs(grade) < 0.18 && (Math.abs(sp) < 4 || L.prep) && v.kit.ranges.indexOf("4H") >= 0) {      // (one who knows the rig changes up on the move)
        v.setTC("4H"); if (!v.kit.swayAuto) v.sway = false; }
      // still in low range where it could be going faster than that will: change up on the move. (It used to wait until it was
      // down to a walk, which on an open road was never, and drove the whole race at 33 mph.)
      if (this.paved && this._smooth > 6 && v.tc === "4L" && Math.abs(sp) > 3 && this._tv > sp + 1 && v.kit.ranges.indexOf("4H") >= 0) { v.setTC("4H"); if (!v.kit.swayAuto) v.sway = false; v.frontLock = false; if (!v.kit.rlAuto) v.rearLock = false; this._stuck = false; }
      if (this._smooth > 40 && !soft && v.pressure) v.pressure = 0;
    }
    // soft ground: tyres aired down to float, and the terrain mode that suits it
    if (soft && v.pressure < 2) v.pressure = 2;
    if (v.kit.modes && knows) { const m = surf === SAND ? "sand" : surf === MUD ? "mud" : surf === SNOW || surf === BED ? "slippery" : hard && surf === ROCK ? "rock" : "auto"; if (m !== v.mode) v.mode = m; }
    // ---- throttle
    // the wheel: the lock that takes the rig to the point it is looking at, as a share of the lock the rig has at this speed
    // (above a walk the physics gives the wheel only what the front tyres can use: see Vehicle.step)
    let lock = v.rig.steer * Math.PI / 180 / (1 + Math.abs(sp) * 0.045), brake = 0; const tail = this.paved ? v.rearLockAt(Math.abs(sp)) : 0;      // Grave Digger steers with its rear wheels as well
    if (Math.abs(sp) > 6) lock = Math.min(lock, Math.atan((v.a + v.b) * Math.min(11.8, mu * G * 1.12) / (sp * sp)) + (this.paved ? 0.08 : 0.15));
    let bow = 2 * Math.sin(err) / ld;      // the curve that takes it there, 1/m
    if (this.room) bow = lineBow(w, v, s, this._lane, ld, sp);      // between walls: round the corners, not across them (js/city-line.js)
    let steer = Math.max(-1, Math.min(1, Math.atan((v.a + v.b) * bow) / (lock + tail)));
    // up on one side at a walk: never steer up the high side, turn it down off that before it goes over (and no run at anything)
    // (For a rig of ordinary height only at an obstacle, where it was measured. On a leaning stretch of plain trail it kept
    // a Wrangler turning off its line for half a minute: Peters Mill Run on Hard took 3:08, not 2:42.)
    const atOb = this.edge < 0.62 || w.obstacles.some(q => s > q.s0 - 26 && s < q.s1 + 13);
    const low = v.m[1] < 0 ? 1 : -1, tilt = atOb ? Math.max(0, Math.min(1, (lean / this.edge - 0.55) / 0.3)) : 0; if (tilt > 0 && Math.abs(sp) < 4 && this.back <= 0) steer = Math.max(-1, Math.min(1, (steer * low < 0 ? steer * (1 - tilt) : steer) + low * 0.5 * tilt));
    // leaning on something: add pedal while the rig is stopped, ease it when the tyres let go
    if (sp < 0.25 && this.back <= 0 && target > 0.3) this._push = Math.min(1, this._push + dt * 0.45); else this._push = Math.max(0, this._push - dt * (sp > target * 0.6 ? 1.5 : 0.4));
    let drive = Math.max(0, Math.min(1, (target - sp) * 0.9 + Math.max(0, grade) * 1.2));
    if (this.paved) drive = Math.min(drive, L.gas);      // on a road the rig's power sets the pace up a hill: how much of it the level uses
    if (sp < target * 0.5) drive = Math.max(drive, 0.25 + 0.75 * this._push);
    if (spin > 1.2 && sp < 0.6 && !soft) { this._spinT += dt; drive = Math.min(drive, spin > 3 ? 0.3 : 0.55); } else this._spinT = Math.max(0, this._spinT - dt * 0.5);
    // a spinning tyre digs into soft ground and grips less on any: feed the power in. A cautious driver is slower to.
    { const lim = spin > 2 * L.spin ? Math.max(0.3, Math.min(1, 3.2 * L.spin / spin)) : 1; this._feed = Math.min(lim, (this._feed ?? 1) + dt * 1.5); if (soft || sp < 9) drive = Math.min(drive, this._feed); }
    if (sp > target + 0.6) { brake = Math.min(1, (sp - target) * (sp > 8 ? 0.9 : 0.4)); drive = 0; }
    if (target < 0.1) { drive = 0; brake = 1; }
    if (this.charge > 0 && this.back <= 0) { this.charge -= dt; if (tilt > 0.3) this.charge = 0; else if (sp < this._pace) drive = Math.max(drive, 0.75); }      // take a run at it
    // off the line, out of a bend and through a gear change an ordinary foot is late
    if (L.foot && this._go < L.foot) { this._go += dt; drive = Math.min(drive, 0.35 + 0.65 * this._go / L.foot); }
    if (L.late && this.paved) { if (brake > 0.15) this._lateT = L.late; else if (this._lateT > 0) { this._lateT -= dt; drive = Math.min(drive, 0.15); } }
    if (L.shift && v.box) { if (v.box.n !== this._gears) { if (this._gears != null && v.box.dir > 0 && drive > 0.5 && v.tc !== "4L") this._offT = L.shift; this._gears = v.box.n; } if (this._offT > 0) { this._offT -= dt; drive = Math.min(drive, 0.2); } }
    if (T) drive = T.gas(drive);
    // nitrous, if the rig carries it: on an open stretch, by a driver who is trying
    if (L.pace >= 1 && this.gear && this.gear.has("nitrous") && !(v.nitro > 0) && !(this._nosT > this._t) && sp > 8 && this._tv > sp + 8 && Math.abs(err) < 0.08) { v.nitro = 6; this._nosT = this._t + 66; }
    // ---- making ground, or not
    if (jam < 1.5 && this.back <= 0) this._bestT = this._t;      // waiting behind another rig is not being stuck
    if (s > this._bestS + 0.25) { this._bestS = s; this._bestT = this._t; if (this._stuck && s > this._stuckS + 2.5) { this._stuck = false; this.tries = 0; } }
    const still = this._t - this._bestT;
    if (this.back > 0) {
      // back off down the way it came, wheels straight, then come again
      this.back -= dt; steer = Math.max(-1, Math.min(1, -err * 1.2)); this._push = 0;
      if (tilt > 0) steer = Math.max(-1, Math.min(1, steer * (1 - tilt) - low * 0.7 * tilt));      // leaning: bring the nose down off the high side as it goes back
      if (sp > (tilt > 0.5 ? -0.5 : -1.1)) { drive = -0.55; brake = 0; } else { drive = 0; brake = 0.5; }
      if (this.back <= 0) { this._bestT = this._t; this._bestS = Math.min(this._bestS, s + 0.6); this._planT = 0; if (L.think) this.wait = L.think; }
    } else if (lean > this.edge && Math.abs(sp) < 2.5) {
      // about to go over: stop, back down, take a line further over next time
      this._retry(s, this.edge < 0.62 ? low : 0); brake = 1; drive = 0;
    } else if (drive > 0.2 && sp < 0.3 && !(this.paved && jam < 1.5)) {      // under the 0.3 it eases to when the tyres spin, or it would sit there spinning
      this.stuckT += dt;
      // a wheel spinning or in the air and the rig not moving: lock up, rear first. Still not moving: the sway bar,
      // then air down, then back off and come again.
      if (this._t > this._kitT && (this._spinT > 0.4 || lifted && this.stuckT > 0.8 || still > 2)) {
        if (still > 2) { this._stuck = true; if (this._stuckS == null || Math.abs(s - this._stuckS) > 4) { this._stuckS = s; this.tries = 0; } }
        if (v.tc !== "4L" && v.kit.ranges.indexOf("4L") >= 0) v.setTC("4L");
        else if (!v.rearLock && v.canLock(false)) v.rearLock = true;
        else if (!v.frontLock && v.canLock(true)) v.frontLock = true;
        else if (!v.sway && v.kit.sway && !v.kit.swayAuto && v.tc !== "2H") v.sway = true;
        else if (still > 2.6) { if (v.pressure < 2) v.pressure = 2; else this._retry(s); }
        this._kitT = this._t + (L.prep ? 0.5 : 1.4);
      }
    } else this.stuckT = Math.max(0, this.stuckT - dt);
    this.still = still; this.target = target;
    return { drive, brake, steer, reverse: drive < 0, handbrake: false, s, off };
  }
  // Back off and come again on another line, a little quicker each time.
  // `low`: it was going over, and that is the side to come back on, 1 right, -1 left.
  _retry(s, low = 0) {
    if (this._stuckS == null || Math.abs(s - this._stuckS) > 4) { this._stuckS = s; this.tries = 0; }
    this._stuck = true;
    const k = this.tries++; this.recov++;
    this._aim = Math.max(-LAT, Math.min(LAT, (this._base ?? (this._base = this._plan ? this._plan.d[0] : 0)) + SHIFTS[k % SHIFTS.length]));
    if (low) this._aim = Math.max(-LAT, Math.min(LAT, this.lat + low * (0.5 + 0.25 * (k % 4))));
    if (k % SHIFTS.length === 0) this._base = this._plan ? this._plan.d[0] : 0;
    this._aimS = s - 4; this.back = 2.2 + 0.3 * Math.min(4, k); this._pace = Math.min(4.2, 1.8 + 0.5 * k); this.charge = this.back + 3.5; this._push = 0; this._planT = 0;
    this.log.push([Math.round(s), "retry", k, this._aim]);
  }
}

// ---------------------------------------------------------------- the drag strip
// The computer in the other lane (js/drag.js). In this file because the phone copy is all but full: a new file would not fit in it.
// It has the same rig as ever at every level: what differs is the driver. A good one is off the line with the green, on launch
// control, and changes up on the redline. An ordinary one is a little late, rolls the gas on, changes up early or runs into the
// limiter, breathes off the gas while the lever moves, and now and then lights the tyres up and has to lift.
// The numbers are set against an ordinary person with their foot flat (tests/person.mjs), not against the best run there is.
//
// react: seconds from the green to the foot moving, and how much that varies · foot: seconds until the pedal is on the floor ·
// launch: how often it stages on launch control · rev: where it means to change up, as a share of the redline · miss: how far off that it
// is · lift: seconds off the gas for each change · spin: how often it lights the tyres up · wander: metres it drifts about in its lane
export const DRAG_LEVELS = {
  easy: { id: "easy", name: "Easy", react: [0.75, 0.18], foot: 0.8, launch: 0, rev: 0.9, miss: 0.08, lift: 0.22, spin: 0.35, wander: 0.55 },
  medium: { id: "medium", name: "Medium", react: [0.4, 0.12], foot: 0.15, launch: 0, rev: 0.96, miss: 0.03, lift: 0.02, spin: 0.12, wander: 0.25 },
  hard: { id: "hard", name: "Hard", react: [0.3, 0.09], foot: 0, launch: 0.7, rev: 0, miss: 0, lift: 0, spin: 0, wander: 0 }
};
const QUICKEST = 0.14, LIMITER = 0.45;      // nobody is off the line sooner, s; the longest it sits on the limiter before it notices, s
export class DragDriver {
  constructor(veh, level, random = Math.random) {
    const L = this.L = DRAG_LEVELS[level] || DRAG_LEVELS.medium, r = this.r = random, bell = () => (r() + r() + r() - 1.5) / 0.75; this.v = veh;
    this.react = Math.max(QUICKEST, L.react[0] + bell() * L.react[1]); this.lc = r() < L.launch; this.lit = r() < L.spin; this.gas = 0; this.off = 0; this.on = 0; this.wave = r() * 6; this.gear = 0;
    veh.aidMode = this.lit ? 2 : 0; veh.launchOn = this.lc;
    const b = veh.box; this.hands = !!(L.rev && b && b.K && b.gears > 1); if (b && b.K) { b.manual = this.hands; b.gate = b.kind !== "seq" && !this.hands; b.g = b.lo; b.rev = false; b.shiftT = 0; }      // (it works the lever of the box the rig has: a twin-clutch stays a twin-clutch)
    this._aim();
  }
  _aim() { const r = this.r; this.at = this.L.rev + (r() + r() - 1) * this.L.miss; }
  // How far to the side of its lane's middle it is steering for.
  drift(t) { return this.L.wander * Math.sin(this.wave + t * 0.7); }
  // t: seconds since the green. Returns { drive, brake }, or null while it only holds the rig on the line.
  pedals(dt, t) {
    const v = this.v, b = v.box; if (t < this.react) return this.lc && t > -1.2 ? { drive: 1, brake: 1 } : null;
    const L = this.L, sp = v.fwdSpeed; this.gas = Math.min(1, this.gas + dt / Math.max(0.01, L.foot)); let drive = this.gas;
    if (this.lit) {      // the tyres have let go: a moment to notice, then off the gas until they bite
      let s = 0; for (const w of v.wheels) s = Math.max(s, w.spin); this.slipT = s > 2 ? (this.slipT || 0) + dt : 0;
      if (this.slipT > 0.35) { this.off = 0.3 + this.r() * 0.3; this.slipT = 0; } if (t - this.react > 2.2 || sp > 18) { this.lit = false; v.aidMode = 0; }
    }
    if (this.hands && b.g >= 1 && b.g < b.gears && b.shiftT <= 0 && this.off <= 0) {
      const x = b._v / b.vr(b.g, b._top); this.on = x > 0.985 ? this.on + dt : 0;
      if (x > Math.min(this.at, 0.985) && (this.at < 0.985 || this.on > LIMITER * Math.min(1, (this.at - 0.985) / 0.06 + 0.3))) { b.shiftBy(1); this.off = L.lift * (0.7 + this.r() * 0.6); this.on = 0; this._aim(); }
    }
    if (this.off > 0) { this.off -= dt; drive = Math.min(drive, 0.15); }
    return { drive, brake: 0 };
  }
}
