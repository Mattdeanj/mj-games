import { Filaments } from "./sling-fx.js";
import { distance } from "./sling-sites.js";
import { shown, SNARED, BURST } from "./webbed.js";
import { mates } from "./derby-core.js";
const SNARE=20, WEB_KICK=21, SLACK=12;      // (SLACK: m a web stretches before it breaks, as in js/sling-combat.js)
// The demolition derby with other people: the two halves of a split screen, or friends in a room, or both (the owner,
// 2026-12-28: "split screen and online derby play"). One way of working serves them all, because LocalNet, RoomNet (split.js)
// and Net (net.js) carry the same messages; between two halves they arrive at once, from the room server a moment later.
//
//  - Every rig belongs to one game, which drives it and alone decides what is broken on it. A player's rig is their own; the
//    computer's rigs belong to the lead, the game of whoever hosts the room (player 1's half in a split screen).
//  - What a rig's owner has worked out goes to the others as the damage log js/wreck.js already plays: each game bends its own
//    copy of the metal the same way. With it goes a short status (sides, engine, wheels), for the plates and the results.
//  - Two rigs meet: each game moves and hurts only its own, and tells the other. A hit only one of them saw (each sees the
//    other a moment late) is still felt by both, once (`rammed` in js/derby-core.js).
//  - A weapon is worked out by whoever fired it; what it hit is told what landed. The others see it fired, for show.
//  - The lead says who is in, starts the countdown and keeps the result. If the lead goes, the next one takes it over, with
//    the computer's rigs. Who arrives in the middle of a heat watches it, and is in the next.
//
// A message is a row of plain numbers: which visit to the pit (net.leg), then records, each [what, how many numbers, ...numbers].
import { ARENAS, GAMES, arenaOf, gameOf } from "./derby-picks.js";
import { DerbyDriver, DERBY_LEVELS, WILD, PARTS, WAIT_OF, rammed } from "./derby-core.js";

const HI = 1, RIVAL = 2, SETUP = 3, READY = 4, GO = 5, LOG = 6, STATUS = 7, RAM = 8, STRIKE = 9, ARM = 10, BOOM = 11, SHELL = 12, OVER = 13, WHERE = 14, KILL = 15, LEAD = 16, START = 17, BIKE = 18, SIDES_ARE = 19, HOOK = 22, FREE = 23, GAME = 25, BACK = 26, PATCH = 27, FELL = 28;      // (20 and 21 are taken above, 24 is free)
const CRUSH = 0, PART = 1, TIRE = 2, WHEEL = 3, TRACK = 4, FAIL = 5, DEAD = 6;
const KINDS = ["ram", "wall", "mini", "gun", "cannon", "rocket", "mine", "shell", "slash", "fire", "smash", "crush", "thrown", "chin", "hydra", "fist", "rip", "toss", "punch", "bite", "tail", "stomp", "claw", "roll", "tusk", "wrist", "rope", "star", "kick", "maul", "scald", "web", "burst", "rake", "blaze"], SIDES = ["front", "rear", "left", "right", "top"], FAILS = ["radiator", "steering", "weapons", "heat"], ARMS = Object.keys(WAIT_OF);
export const LEFT = "Left the derby", AWAY = "Lost connection";
const ENDS = ["Engine dead", "Gearbox dead", "No wheels left", "Overheated", "Counted out: no hits", LEFT, AWAY, "Legs gone", "Left the ring", "Dropped out", "Knocked out", "Off the edge", "Through the ice", "Melted down", "Drowned", "Beaten"], credit = i => i < 4 || i === 7 || i >= 10;      // (the first four and the last are somebody's doing, if anybody hurt it)
const MOST = 380, GAP = 0.055, WHERE_HZ = 12, SEATS = 6;      // numbers in a message (the server takes 400), seconds between two, the computer's rigs a second, rigs in the pit
const GATHER = 25, READY_BY = 15, QUIET = 12;      // seconds: for everyone to load after "Again", for their rigs to be built, and without a word before a driver is counted out
const no = id => +String(id).replace(/\D/g, "") || 0, i2 = x => Math.round(x * 100), codes = s => [...s].map(c => c.charCodeAt(0)), words = a => String.fromCharCode(...a);

// Two rigs caught on each other (js/tangle.js), as numbers: who, where on each, how long it holds, which bumpers.
export const BUMPS = ["", "bumperF", "bumperR"], hooked = (h, id) => [id(h.a), id(h.b), ...h.la.map(i2), ...h.lb.map(i2), i2(h.hold), BUMPS.indexOf(h.pa), BUMPS.indexOf(h.pb)];

export class DerbyLink {
  constructor(derby) {
    this.d = derby; this.g = derby.g; const net = this.net = this.g.net; this.leg = net.leg; this.phase = "wait"; this.t = 0; this.out = []; this.sentAt = -1; this.hits = new Map(); this.here = new Set(); this.ready = new Set(); this.rivals = []; this.early = []; this.lead = ""; this.whereAt = 0; this.checked = false; this.old = false;
    this.auto = net.local || !!this.g.inLine;      // two on one screen, and a room that goes again, start by themselves; a room just opened waits for its host to say so
    net.onPit = this._on = (from, a) => { try { this.take(from, a); } catch (e) { console.error(e); } };
  }
  get you() { return this.net.you; }
  get ids() { return [this.you, ...this.net.drivers.map(d => d.id)]; }
  // Who starts things: the host of the room; if the host is not to be seen, whoever has been here longest.
  get boss() { const ids = this.ids, h = this.net.host; return ids.includes(h) ? h : ids.sort((a, b) => no(a) - no(b))[0]; }
  get leads() { return this.lead === this.you; }
  // Everyone in the room who is not in the pit yet.
  get missing() { return this.net.drivers.filter(d => !this.here.has(d.id)); }
  rec(what, ...n) { this.out.push([what, n.length, ...n]); }
  // Each driver integrates only their own vehicles. A tether describes the
  // two ends and its starting length, never a stream of velocity overrides.
  snare(v,to,life) {
    const a=this.d.cars.find(c=>c.veh===v),b=this.d.cars.find(c=>c.veh===to);
    if(!a)return;
    const q=b?b.veh.p:to;
    this.rec(SNARE,a.k,b?b.k:-1,i2(life),i2(distance(v.p,q)+.35),...q.map(i2));
  }
  webKick(v,dir,force){
    const c=this.d.cars.find(c=>c.veh===v);
    if(c?.far)this.rec(WEB_KICK,c.k,i2(force),...dir.map(i2));
  }
  webEvent(from,kind,r){
    const d=this.d,by=d.cars.find(o=>o.id===from),a=this.car(r[0]);
    if(!by?.far || !by.rig.slinger || by.gone || by.dmg.dead || !a || a===by ||
       a.gone || mates(a,by) || !d.setup.weapons || d.state!=="run" || !r.every(Number.isFinite))return;
    if(kind===WEB_KICK){
      if(r.length!==5 || !a.veh || a.far || distance(a.veh.p,by.veh.p)>16 || this.t<by.nextKick)return;
      by.nextKick=this.t+.85;
      const f=Math.max(0,Math.min(12900,r[1]/100))/Math.max(620,a.veh.mass);
      const n=Math.max(100,Math.hypot(...r.slice(2)));
      a.veh.v[0]+=f*r[2]/n;a.veh.v[1]+=f*.16;a.veh.v[2]+=f*r[4]/n;return;
    }
    if(r.length!==7 || distance(by.veh.p,a.veh.p)>105)return;
    const other=this.car(r[1]),q=other?other.veh.p:r.slice(4).map(x=>x/100);
    if(other && (other===by||other===a||mates(other,by)) || distance(a.veh.p,q)>40)return;
    const lines=this.snared ||= [];
    if(lines.length>=32 || lines.filter(l=>l.by===by).length>=12)return;
    lines.push({by,a,other,car:a.veh,to:other?other.veh:q,life:Math.min(8,r[2]/100),len:Math.max(.35,r[3]/100),load:0});
  }
  strands(dt){
    const lines=this.snared;if(!lines)return;
    for(let i=lines.length-1;i>=0;i--){
      const l=lines[i],p=l.car.p,q=l.to.p||l.to,d=distance(p,q),stretch=Math.max(0,d-l.len);
      l.load=stretch/4;l.life-=dt;
      if(l.a.gone||l.other?.gone||l.by.gone||l.life<=0||stretch>SLACK){lines.splice(i,1);continue;}
      const f=dt*Math.min(26000,11000*stretch)/Math.max(.01,d);
      for(let j=0;j<3;j++){
        const push=(q[j]-p[j])*f;
        if(!l.a.far)l.car.v[j]+=push/Math.max(620,l.car.mass);
        if(l.other&&!l.other.far)l.to.v[j]-=push/Math.max(620,l.to.mass);
      }
    }
    if(!this.netFx&&lines.length)this.netFx=new Filaments(this.g.scene,true);
    this.netFx?.draw(null,{veh:this.g.veh},{lines});
  }
  car(k) { return this.d.cars.find(c => c.k === k); }

  // ---------------------------------------------------------------- once a frame, paused or not
  tick(dt) {
    if (this.dead) return; this.t += dt; const net = this.net, d = this.d, H = d.heat;
    if (!this.told) { this.told = true; this.rec(HI, 1); if (!net.local) net.canPit().then(ok => { this.checked = true; this.old = !ok; }); else this.checked = true; }
    if (this.phase === "wait") {
      if (this.auto && !this.old && this.boss === this.you && this.here.size && (!this.missing.length || this.t > GATHER)) this.start();
    } else if (this.phase === "set" && this.built && this.leads) {
      if (this.S.men.every(n => n === no(this.you) || this.ready.has(n) || !this.ids.some(i => no(i) === n)) || this.t - this.setAt > READY_BY) { this.rec(GO); this.go(); }
    } else if (this.phase === "run") {
      if (this.leads) {
        if (H.done && !this.overTold) { this.overTold = true; this.rec(OVER, Math.round(H.t * 10), ...H.places.map(c => c.k)); }
        if (!net.local) for (const c of d.cars) if (c.far && !c.dmg.dead && c.r.quiet > QUIET) { this.rec(KILL, c.k); this.end(c, AWAY); }
      } else if (!net.local && !H.done) { const c = d.cars.find(q => q.id === this.lead); if (c && c.r.quiet > QUIET && this.next(this.lead) === this.you) { this.rec(LEAD); this.adopt(); } }
      if (this.leads && H.rules && !H.done) { const s = H.rules.state(), k = s.join(); if ((this.gameT = (this.gameT || 0) - dt) <= 0 && k !== this.gameK || this.t - (this.gameAt || 0) > 1.5) { this.gameT = 0.12; this.gameAt = this.t; this.gameK = k; this.rec(GAME, ...s); } }
      if (this.leads && (this.whereAt -= dt) <= 0) { this.whereAt = net.local ? 0 : 1 / WHERE_HZ; this.where(); }
    }
    this.flush();
  }
  // Everything waiting to be said, a few messages at a time.
  flush() {
    if (!this.net.local && this.t - this.sentAt < GAP) return;
    for (const s of this.hits.values()) this.rec(STRIKE, s.by, s.c, s.kind, i2(s.power), ...s.at.map(i2), ...s.dir.map(i2)); this.hits.clear();
    if (!this.out.length) return; this.sentAt = this.t;
    for (let n = 0; n < 3 && this.out.length; n++) { const a = [this.leg]; while (this.out.length && a.length + this.out[0].length <= MOST) a.push(...this.out.shift()); if (a.length === 1) { this.out.shift(); continue; } this.net.pit(a); }
  }
  take(from, a) {
    if (this.dead || a[0] !== this.leg) return;
    for (let i = 1; i + 1 < a.length;) { const what = a[i], n = a[i + 1], r = a.slice(i + 2, i + 2 + n); i += 2 + n;
      if (this.S && !this.built && (what >= LOG && what <= SHELL || what === BIKE || what >= GAME && what <= FELL)) { this.early.push([from, what, r]); continue; }      // (the rigs are still being taken apart: kept until they are there)
      this.read(from, what, r); }
  }
  read(from, what, r) {
    const d = this.d, H = d.heat, c = what >= LOG && what <= SHELL ? this.car(r[0]) : null;
    switch (what) {
      case SNARE: case WEB_KICK: this.webEvent(from,what,r);break;
      case HI: {
        const known = this.here.has(from); this.here.add(from); if (r[0]) this.rec(HI, 0); this.sidesTold = "";
        if (r[0] && this.phase !== "wait") { if (known) this.left(from); this.here.add(from); if (this.leads) this.setup(); if (this.built) for (const q of d.cars) if (!q.far) { if (q.pod) this.pod(q); this.status(q); } }      // somebody new, in the middle of it: they watch
        break;
      }
      case START: if (this.boss === this.you && this.phase === "wait") this.start(); break;
      case RIVAL: { const cut = r.indexOf(0, 1); this.rivals[r[0]] = { rig: words(r.slice(1, cut)), gear: words(r.slice(cut + 1)).split(",").filter(Boolean) }; break; }
      case SETUP: if (this.S) break; { const [seed, level, weapons, t, men, ...ids] = r; this.lead = from; this.field({ seed, level: Object.keys(DERBY_LEVELS)[level] || "medium", weapons: !!weapons, t: t < 0 ? -1 : t / 10, men: ids.slice(0, men), rivals: this.rivals.slice(0, ids[men]), teams: Array.from({ length: men + ids[men] }, (_, k) => ids[men + 1 + k] || 0), arena: (ARENAS[ids[men + 1 + men + ids[men]]] || ARENAS[0]).id, game: (GAMES[ids[men + 2 + men + ids[men]]] || GAMES[0]).id }); } break;
      case SIDES_ARE: if (from === this.boss) { this.sides = new Map(); for (let i = 1; i + 1 < r.length; i += 2) this.sides.set(r[i], r[i + 1]); this.bots = r[0]; } break;
      case READY: this.ready.add(no(from)); break;
      case GO: if (this.built) this.go(); else this.goes = this.t; break;
      case LOG: if (c && c.far) this.logged(c, r); break;
      case STATUS: if (c && c.far) this.stated(c, r); break;
      case RAM: { const by = this.car(r[1]); if (!c || c.far || !by || H.done) break; const hit = { vn: r[2] / 100, into: r[3] / 100, at: r.slice(4, 7).map(x => x / 100), dir: r.slice(7, 10).map(x => x / 100), wide: (r[10] || 100) / 100 }, got = rammed(d.cars, c, by, hit, H.t); c.idle = by.idle = 0; if (c.drv) c.drv.bumped(hit.vn); if (got) { const q = c.veh.toWorld(...hit.at, [0, 0, 0]), h = { a: c, b: by, vn: hit.vn, da: got, db: 0, x: q[0], y: q[1], z: q[2], pals: mates(c, by) }; d._told("hit", h); H.hooks.met(h); } break; }
      case HOOK: { const a = this.car(r[0]), b = this.car(r[1]); if (this.built && a && b && !a.gone && !b.gone) H.hooks.hook(a, b, r.slice(2, 5).map(x => x / 100), r.slice(5, 8).map(x => x / 100), r[8] / 100, BUMPS[r[9]], BUMPS[r[10]]); break; }
      case FREE: { const a = this.car(r[0]), b = this.car(r[1]); if (this.built && a && b) H.hooks.freed(a, b, r[2]); break; }
      case STRIKE: { const v = this.car(r[1]); if (v && !v.far && c) d.strike({ kind: KINDS[r[2]], by: c.veh, veh: v.veh, power: r[3] / 100, at: r.slice(4, 7).map(x => x / 100), dir: r.slice(7, 10).map(x => x / 100), told: true }); else if (v && c && /^(web|burst)$/.test(KINDS[r[2]])) shown(v.veh, KINDS[r[2]] === "web" ? SNARED : BURST, r[3] / 100); break; }
      case ARM: if (c && c.far && c.arm) c.arm.use(ARMS[r[1]]); else if (c && c.far && c.rig.ranger) { if (!c.man) c.burst = 2; } else if (c && c.far && c.rig.tracks && c.rig.tracks.rotor) { if (ARMS[r[1]] === "hydra") c.ripple = 2.2; else c.burst = 3; } else if (c && c.far && c.rig.beams) { if (ARMS[r[1]] === "rocket") this.g.guns().lob(c.veh); else c.burst = 3; } break;
      case BOOM: if (c && c.far && c.arm) { let best = null, far = 1e9; for (const m of c.arm.mines) { const e = Math.hypot(m.m.position.x - r[1] / 100, m.m.position.z - r[2] / 100); if (e < far) { far = e; best = m; } } if (best) { best.boom = true; } } break;
      case SHELL: if (c && c.far) this.g.guns().theirs(c.veh, [r[1] / 100, r[2] / 100, r[3] / 100]); break;
      case OVER: if (this.built && !H.done && from === this.lead) { H.t = Math.max(H.t, r[0] / 10); const places = r.slice(1).map(k => this.car(k)).filter(Boolean); if (places.length) H.finish(places); } break;
      case WHERE: if (this.built && from === this.lead) this.placed(r); break;
      case KILL: { const q = this.car(r[0]); if (q) this.end(q, AWAY); break; }
      case BIKE: { const q = this.car(r[0]); if (q && q.far && !q.pod && q.r) q.r.become(true, true); break; }
      case GAME: if (this.built && from === this.lead && H.rules && !H.done) H.rules.take(r); break;
      case BACK: { const q = this.car(r[0]); if (q && q.far && !H.done) { if (H.rules) H.rules.returned(q); else H.release(q); } break; }
      case PATCH: { const q = this.car(r[0]); if (q && q.far) { for (let i = 0; i < 4; i++) q.veh.wheels[i].flat = q.veh.wheels[i].gone = false; q.dmg.wheels = q.dmg.wheels.map(w => Math.max(70, w)); d._told("patch", { a: q }); } break; }
      case FELL: if (this.built && d.yard) d.yard.topple(r[0], Math.cos(r[1] / 100), Math.sin(r[1] / 100), undefined, true); break;
      case LEAD: if (this.leads) this.lost(); else this.lead = from; break;
    }
  }

  // ---------------------------------------------------------------- getting a heat together
  // The host has pressed Start (either half of a pair may).
  press() { if (this.boss === this.you) this.start(); else { this.rec(START); this.flush(); } }
  start() {
    if (this.phase !== "wait") return; const men = [no(this.you), ...[...this.here].filter(id => this.ids.includes(id)).map(no)].sort((a, b) => a - b), S = this.g.app.main.derbySetup(men);
    this.lead = this.you; const all = { seed: S.seed, level: S.level, weapons: S.weapons, t: -1, men, rivals: S.cars.slice(0, SEATS - men.length), teams: S.teams, arena: S.arena, game: S.game }; this.say(all); this.field(all);
  }
  say(S) { S.rivals.forEach((c, k) => { const gear = [...(c.gear || [])].join(",").slice(0, 300); this.rec(RIVAL, k, ...codes(c.rig), 0, ...codes(gear)); }); this.rec(SETUP, S.seed, Math.max(0, Object.keys(DERBY_LEVELS).indexOf(S.level)), S.weapons ? 1 : 0, S.t < 0 ? -1 : Math.round(S.t * 10), S.men.length, ...S.men, S.rivals.length, ...Array.from({ length: S.men.length + S.rivals.length }, (_, k) => (S.teams || [])[k] || 0), ARENAS.indexOf(arenaOf(S)), GAMES.indexOf(gameOf(S))); }
  // Before the start: the sides as the host has them, for the others to see. who: the people's seats; teams: theirs, then the computers'.
  tell(who, teams) { const n = [teams.length - who.length, ...teams.flatMap((t, i) => [i < who.length ? who[i] : -1 - (i - who.length), t])], k = n.join(); if (k !== this.sidesTold) { this.sidesTold = k; this.rec(SIDES_ARE, ...n); } }
  setup() { const H = this.d.heat; this.say(Object.assign({}, this.S, { t: this.phase === "run" && this.d.state === "run" ? H.t : -1 })); if (this.phase === "run") this.rec(GO); if (this.d.yard) for (const s of this.d.yard.fallen) this.fell(s); }
  async field(S) {
    this.S = S; this.phase = "set"; this.setAt = this.t; this.g.app.derbyWait(null);
    await this.d.field(S, this); if (this.dead || this.g.gone) return; this.built = true; const H = this.d.heat; H.follows = !this.leads; H.ram = (a, b, h) => this.ram(a, b, h); H.hooks.tell = { hook: h => this.rec(HOOK, ...hooked(h, c => c.k)), free: (h, torn) => this.rec(FREE, h.a.k, h.b.k, torn) };
    for (const id of S.men) if (!this.ids.some(i => no(i) === id)) { const c = this.d.cars.find(q => q.no === id); if (c) this.end(c, LEFT); }      // (gone while the rigs were being built)
    this.rec(READY); const e = this.early; this.early = []; for (const x of e) this.read(...x); if (S.t >= 0) { this.phase = "run"; this.d.begin(S.t); } else if (this.goes != null) this.go(this.t - this.goes);
  }
  go(late = 0) { if (this.phase !== "set") return; this.phase = "run"; this.d.begin(null, late); }

  // ---------------------------------------------------------------- what our own rigs have been through
  log(c, e) {
    const by = e.by ? this.d.cars.find(q => q.dmg === e.by) : null, dir = e.dir ? e.dir.map(i2) : [0, 0, 0];
    if (e.t === "crush") {      // (a burst of gunfire is one line, not thirty)
      const kind = KINDS.indexOf(e.kind), side = SIDES.indexOf(e.side), b = by ? by.k : -1;
      if (kind > 1 && kind < 5) for (let i = this.out.length - 1; i >= 0 && i > this.out.length - 6; i--) { const r = this.out[i]; if (r[0] === LOG && r[2] === c.k && r[3] === CRUSH && r[11] === kind && r[12] === side && r[13] === b) { r[10] += Math.round(e.d * 10); return; } }
      this.rec(LOG, c.k, CRUSH, ...e.at.map(i2), ...dir, Math.round(e.d * 10), kind, side, b, i2(e.wide || 1));
    } else if (e.t === "part") this.rec(LOG, c.k, PART, PARTS.findIndex(p => p.id === e.id), e.s, ...dir, Math.round(e.hard * 10));
    else if (e.t === "tire") this.rec(LOG, c.k, TIRE, e.i); else if (e.t === "wheel") this.rec(LOG, c.k, WHEEL, e.i, ...dir); else if (e.t === "track") this.rec(LOG, c.k, TRACK, e.side); else if (e.t === "fail") this.rec(LOG, c.k, FAIL, FAILS.indexOf(e.what)); else if (e.t === "dead") this.rec(LOG, c.k, DEAD, Math.max(0, ENDS.indexOf(e.why)));
    c.news = true;
  }
  status(c) { const D = c.dmg; this.rec(STATUS, c.k, ...SIDES.map(s => Math.round(D.side[s])), Math.round(D.engine), Math.round(D.gearbox), Math.round(D.rad), Math.round(D.arms), i2(D.heat), i2(D.bias), ...D.wheels.map(Math.round), D.dead ? ENDS.indexOf(D.dead) + 1 : 0, D.armsOut ? 1 : 0); }
  // Once a frame, after the logs: a rig that is worse than it last said, and one that only cooks or bleeds, about once a second.
  report(dt) { for (const c of this.d.cars) if (!c.far && (c.news || (c.stT = (c.stT || 0) + dt) > 1)) { const D = c.dmg, sum = D.engine + D.gearbox + D.heat * 50 + (c.news ? 1e6 * this.t : 0); c.news = false; c.stT = 0; if (sum !== c.stS) { c.stS = sum; this.status(c); } } }
  ram(a, b, h) { this.rec(RAM, b.k, a.k, i2(h.vn), i2(h.into), ...h.at.map(i2), ...h.dir.map(i2), i2(h.wide || 1)); }
  strike(by, c, s) { const kind = KINDS.indexOf(s.kind), key = by.k + "|" + c.k + "|" + kind, h = this.hits.get(key) || { by: by.k, c: c.k, kind, power: 0 }; h.power += s.power == null ? 1 : s.power; h.at = s.at; h.dir = s.dir || [0, 0, 0]; this.hits.set(key, h); }
  arm(c, id) { this.rec(ARM, c.k, ARMS.indexOf(id)); }
  pod(c) { this.rec(BIKE, c.k); }
  back(c) { this.rec(BACK, c.k); this.status(c); }
  patch(c) { this.rec(PATCH, c.k); this.status(c); }
  fell(s) { this.rec(FELL, s.n, i2(s.down.a)); }
  boom(c, x, z) { this.rec(BOOM, c.k, i2(x), i2(z)); }
  shell(c, hit) { this.rec(SHELL, c.k, ...hit.map(i2)); }
  // Where the computer's rigs are.
  where() {
    const n = [Math.round(performance.now())]; for (const c of this.d.cars) if (!c.far && !c.you && !c.gone) { const v = c.veh, G = v.gun; const K = v.tool && v.tool.tell(); n.push(c.k + 1e5 * (v.form ? v.form.to + (v.rig.bot ? 2 : 0) : 0), ...v.p.map(x => Math.round(x * 1000)), ...v.q.map(x => Math.round(x * 1e4)), ...v.v.map(i2), i2(v.steer), G ? Math.round(G.yaw * 1000) : K ? Math.round(K[0] * 1000) : 0, G ? v.rig.bot ? Math.round((G.el + 2) * 1000) + 4096 * K[1] : Math.round(G.el * 1000) : K ? v.rig.arm ? K[1] : Math.round(K[1] * 1000) : 0); }
    if (n.length > 1) this.net.pit([this.leg, WHERE, n.length, ...n], true);
  }

  // ---------------------------------------------------------------- what the others' have
  logged(c, r) {
    const D = c.dmg, dir = a => a.map(x => x / 100); let e = null;
    switch (r[1]) {
      case CRUSH: {
        const by = r[11] >= 0 ? this.car(r[11]) : null, d = r[8] / 10; e = { t: "crush", at: dir(r.slice(2, 5)), dir: dir(r.slice(5, 8)), d, kind: KINDS[r[9]], side: SIDES[r[10]], by: by ? by.dmg : null, wide: r[12] ? r[12] / 100 : 1 }; D.taken += d; D.fold(e);
        if (by) { D.last = by.dmg; by.dmg.given += d; by.dmg.best = Math.max(by.dmg.best, d); }
        if (r[9] < 2 && !(by && !by.far)) { const v = c.veh, p = v.toWorld(...e.at, [0, 0, 0]); this.d._told(r[9] ? "wall" : "hit", { a: c, b: by, vn: Math.min(16, 2 + Math.pow(d, 0.65)), da: d, db: 0, x: p[0], z: p[2] }); } break;
      }
      case PART: e = { t: "part", id: PARTS[r[2]].id, s: r[3], dir: dir(r.slice(4, 7)), hard: r[7] / 10 }; D.parts[e.id] = e.s === 2 ? 0 : 40; break;
      case TIRE: e = { t: "tire", i: r[2] }; c.veh.wheels[r[2]].flat = true; D.wheels[r[2]] = Math.min(50, D.wheels[r[2]]); break;
      case WHEEL: e = { t: "wheel", i: r[2], dir: dir(r.slice(3, 6)) }; c.veh.wheels[r[2]].gone = true; D.wheels[r[2]] = 0; break;
      case TRACK: e = { t: "track", side: r[2] }; if (c.veh.tracks && c.veh.tracks.thrown) c.veh.tracks.thrown[r[2]] = true; D.wheels[r[2]] = 0; if (r[2] < 2 && !(c.veh.tracks && c.veh.tracks.feet && c.veh.tracks.feet.length > 2)) D.wheels[r[2] + 2] = 0; break;
      case FAIL: e = { t: "fail", what: FAILS[r[2]] }; break;
      case DEAD: this.end(c, ENDS[r[2]], credit(r[2])); return;
    }
    if (e) D.log.push(e);
  }
  stated(c, r) {
    const D = c.dmg; SIDES.forEach((s, i) => { D.side[s] = r[1 + i]; }); D.engine = r[6]; D.gearbox = r[7]; D.rad = r[8]; D.arms = r[9]; D.heat = r[10] / 100; D.bias = r[11] / 100; for (let i = 0; i < 4; i++) { D.wheels[i] = r[12 + i]; if (!D.tracks) { if (D.wheels[i] <= 50) c.veh.wheels[i].flat = true; if (D.wheels[i] <= 0 && !c.veh.wheels[i].gone) { c.veh.wheels[i].gone = true; D.log.push({ t: "wheel", i }); } } }
    if (c.rig.beast && c.veh.tracks) for (let i = 0; i < c.veh.tracks.thrown.length; i++) c.veh.tracks.thrown[i] = !!D.dead || D.wheels[i] <= 0;
    D.armsOut = !!r[17]; if (r[16] && !D.dead) this.end(c, ENDS[r[16] - 1], credit(r[16] - 1));
  }
  // One of them is out. credit: whoever hit it last wrecked it.
  end(c, why, credit = false) { const D = c.dmg; if (D.dead) return; if (!c.far) { D.kill(why, credit); return; } D.dead = why; D.engine = Math.min(0, D.engine); D.log.push({ t: "dead", why }); if (credit && D.last) D.last.wrecks++; }
  placed(r) {
    const now = performance.now() / 1000, t = r[0] / 1000;
    for (let i = 1; i + 14 <= r.length; i += 14) {
      const F = Math.floor(r[i] / 1e5), bot = F > 1, c = this.car(r[i] % 1e5); if (!c || !c.far || !c.r || c.man) continue; if (c.bench) { const H = this.d.heat; if (H.rules) H.rules.returned(c); else H.release(c); } const v = c.veh, w = c.rest || [0, 0, 0, 0], dt = Math.min(0.3, Math.max(0, t - (c.at || t))); c.at = t; const m = v.m, sp = -(r[i + 8] * m[6] + r[i + 9] * m[7] + r[i + 10] * m[8]) / 100; c.roll = ((c.roll || 0) + sp / v.r * dt) % 6283.185;
      c.r.take([t, r[i + 1] / 1000, r[i + 2] / 1000, r[i + 3] / 1000, r[i + 4] / 1e4, r[i + 5] / 1e4, r[i + 6] / 1e4, r[i + 7] / 1e4, r[i + 8] / 100, r[i + 9] / 100, r[i + 10] / 100, r[i + 11] / 100, ...w, c.roll, c.roll, c.roll, c.roll, (c.pod || F & 1 ? 129 : 1) + (bot ? 256 : 0), 0, 0, 0, 0, 0, 0, r[i + 12] / 1000, bot ? (r[i + 13] % 4096) / 1000 - 2 : r[i + 13] / 1000, 0, 0, 0, 0, ...(bot ? [0, 0, 0, 0, 0, 0, 0, 0, r[i + 12] / 1000, Math.floor(r[i + 13] / 4096), 0] : v.tool ? [0, 0, 0, 0, 0, 0, 0, 0, r[i + 12] / 1000, v.rig.arm ? r[i + 13] : r[i + 13] / 1000, 0] : [])], now);
    }
  }

  // ---------------------------------------------------------------- coming and going
  // Who takes over from a lead that has gone: whoever is left in the heat and has been here longest.
  next(gone) { const left = this.d.cars.filter(c => c.man && !c.gone && c.id !== gone && (!c.far || c.r.quiet < QUIET)).map(c => c.id).sort((a, b) => no(a) - no(b)); return left[0]; }
  left(id) {
    if (this.dead) return;
    this.here.delete(id); this.ready.add(no(id)); if (!this.built) { if (this.phase === "set" && id === this.lead) { this.S = null; this.phase = "wait"; this.lead = ""; } return; }
    const c = this.d.cars.find(q => q.id === id); if (c && !c.gone) { this.end(c, LEFT); this.d.remove(c); }
    if (id === this.lead) { const n = this.next(id); if (n === this.you) this.adopt(); else if (n) this.lead = n; }
  }
  // The computer's rigs are ours to drive from here on.
  adopt() {
    this.lead = this.you; const d = this.d; d.heat.follows = false; if (d.heat.rules && d.heat.rules._tune) setTimeout(() => !this.dead && d.heat.rules._tune());
    for (const c of d.cars) if (c.far && !c.man && (!c.gone || c.bench)) { c.far = false; c.drv = new DerbyDriver(c.wild ? WILD.level : d.setup.level, d.setup.seed + c.k * 13); const v = c.veh; if (c.wild && !c.bench && d.out(v.p[0], v.p[2]) > -v.L / 2) c.coming = true; v.w[0] = v.w[1] = v.w[2] = 0; c.r.tag.visible = false; if (d.setup.weapons && c.rig.cannon) d.aim(c); c.dmg._apply(); }
  }
  // Out of touch long enough that the others went on: this game watches from here on, and is in the next one.
  lost() { this.dead = true; this.g.hud.say("Your connection was away too long, and the derby went on without you. You are in the next one.", 8); this.d.lost(); }
  // Back in the room after a dropped connection, in a new seat: the same.
  reseated() { if (this.phase !== "wait") this.lost(); else { this.here.clear(); this.told = false; } }
  dispose() { this.dead = true; if (this.net.onPit === this._on) this.net.onPit = null; }
}
