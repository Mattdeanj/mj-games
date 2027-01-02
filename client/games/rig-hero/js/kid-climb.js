// The giant ape's Climb button under Kid controls (the owner, 2027-01-01: "if something has cool capabilities ... it should be buttons for those"). One tap and it
// walks to the nearest building it can get at, goes up it and stands on the roof; another tap, Go, or a while with nobody asking anything, and it comes down where it
// went up, walks back to the road and KidHelp has it again. The sides turn it on the roof and move it along a wall. js/facade.js does the climbing, by its own rules.
const { hypot, sin, cos, atan2, min, max, abs, PI } = Math, wrap = a => atan2(sin(a), cos(a));
const SEES = 75, LOW = 8, HIGH = 75;         // how far off it looks for a building, and how low and how high one may be, m
const WISH = 12, STAY = 15;                  // with no building at hand, how long it goes on looking; how long it stands on a roof by itself, s
const WALK = { to: 20, back: 20 }, STILL = 4, LONG = 75;      // the longest it walks there and back; getting nowhere for so long is giving up; the longest on the way up or down, s

export class KidClimb {
  constructor(kid) { this.k = kid; this.g = kid.g; this.state = null; this.wish = 0; this.t = 0; this.bad = new Set(); }
  static can(g) { return !!(g.city && g.city.grid && g.city.data && g.veh.tracks && g.veh.tracks.climbs); }
  get up() { return this.state === "up" || this.state === "roof"; }
  get free() { const g = this.g; return !(g.race && g.race.on) && !g.heist && !g.hunted && !g.jobs; }      // (not with somewhere to be)
  press() { if (this.up) this._go("down"); else if (!this.state && this.free) { this.wish = WISH; this.seek = 0; } }
  _go(s) { this.state = s; this.t = this.still = 0; const p = this.g.veh.p; this.at = [p[0], p[1], p[2]]; }
  // The wall to go up: near, neither a hut nor a tower, with nothing between
  _find() {
    const g = this.g, v = g.veh, C = v.tracks.climb, c = g.city, [X, , Z] = v.p; if (!C) return null; let best = null, top = 1e9; const seen = new Set(), list = [];
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (const b of C.sites.local([X + i * 26, 0, Z + j * 26])) { if (seen.has(b) || !b.b || !b.edges) continue; seen.add(b);
      for (const e of b.edges) { if (e.L < 7 || this.bad.has(e)) continue; const k = max(3.5 / e.L, min(1 - 3.5 / e.L, ((X - e.x) * e.dx + (Z - e.z) * e.dz) / (e.L * e.L))), x = e.x + e.dx * k, z = e.z + e.dz * k, d = hypot(X - x, Z - z); if (d > SEES || (X - x) * e.nx + (Z - z) * e.nz < 0.45 * d) continue; list.push([d + (abs(wrap(atan2(x - X, Z - z) - v.heading())) > 1.9 ? 25 : 0), e, k, x, z, b]); } }
    list.sort((a, b) => a[0] - b[0]);
    for (const [s, e, k, x, z, b] of list.slice(0, 40)) {
      if (s > top) break; const y = g.world.height(x + e.nx * 5, z + e.nz * 5), h = C.sites.rim(e, k) - y; if (h < LOW || h > HIGH || b.bottom > y + 1 || abs(y - v.p[1] + v.cgH) > 6) continue;
      if (c.sight(X, Z, x + e.nx * 3.5, z + e.nz * 3.5, v.p[1]) < 1) continue; best = { e, x, z, n: [e.nx, e.nz] }; top = s;
    }
    return best;
  }
  // What the rig is given while this has it, or null: it is KidHelp's. `inp`: the child's own controls.
  step(dt, inp) {
    const g = this.g, v = g.veh, F = v.tracks, p = v.p; if (!this.state) {
      if (this.wish > 0) { this.wish -= dt; if ((this.seek -= dt) <= 0 && this.free) { this.seek = 0.5; const W = v.upY > 0.7 && !(v.stalled > 0) && this._find(); if (W) { this.W = W; this.wish = 0; this.from = [p[0], p[2]]; this._go("to"); } } } if (!this.state) return null;
    }
    this.t += dt; const C = F.climb, on = F.on, high = on || C.high, W = this.W, grown = inp.brake > 0.1;
    if (hypot(p[0] - this.at[0], p[1] - this.at[1], p[2] - this.at[2]) > 1.2) { this.at = [p[0], p[1], p[2]]; this.still = 0; } else this.still += dt;
    if (v.upY < 0.35 && !on && this.still > 1.4) return this._end("over"); if (v.stalled > 0) { this.still = 0; return stand(inp); } if (grown) { this.still = 0; if (!on) return stand(inp); }
    if (this.state === "to") {
      if (on) this._go("up"); else if (this.t > WALK.to || this.still > STILL) { this.bad.add(W.e); this._go("back"); this.wish = WISH; }
      else return this._walk(W.x - p[0], W.z - p[2], 1);
    }
    if (this.state === "up") {
      if (on) { if (this.still > 6 || this.t > LONG) this._go("down"); else { this.n = [C.n[0], C.n[1]]; return wall(grown ? 0 : 1, inp.steer); } }
      else if (high && F.up.length) { if (this.t > 1) this._go("roof"); }      // (there)
      else if (this.t > 1 && F.up.length) this._go("back");                    // (it let go, or was knocked off)
      if (this.state === "up") return stand(inp);
    }
    if (this.state === "roof") {
      if (!high) this._go("back"); else if (this.t > STAY || this.t > 1.5 && inp.drive > 0.5) this._go("down"); else return Object.assign(stand(inp), { steer: abs(inp.steer) > 0.1 ? inp.steer : 0 }, abs(inp.steer) > 0.1 ? this._turn(inp.steer) : null);
    }
    if (this.state === "down") {
      if (on) { if (this.still > 8 || this.t > LONG) return this._end("stuck"); return wall(grown ? 0 : -1, inp.steer); }
      if (high) { if (this.still > 8 || this.t > LONG) return this._end("stuck"); const n = this.n || W.n; return this._walk(n[0], n[1], 0.5); }
      if (!F.up.length && this.t < LONG) return stand(inp); this._go("back");
    }
    const x = this.from[0] - p[0], z = this.from[1] - p[2]; if (hypot(x, z) < 4 || this.t > WALK.back || this.still > STILL || this.t > 1 && abs(inp.steer) + inp.drive > 0.5 && hypot(x, z) < 12) return this._end("");
    return this._walk(x, z, 1);
  }
  // Done: where it is now is where KidHelp starts again. why: it has to be set down on the road first.
  _end(why) { this.state = null; this.W = this.n = null; const k = this.k, g = this.g, v = g.veh; if (why) { if (v.tracks.on) v.tracks.climb.fall(); k._lift(why); } else { g.world.stayOnPath(v.p[0], v.p[2], k.help.drv ? k.help.drv.i : 0, 60); k.help.moved(g.world.ns); } return stand({}); }
  _walk(x, z, m) { const v = this.g.veh, to = atan2(x, -z), hd = v.heading(), off = wrap(to - hd), k = m * max(0.14, cos(off / 2) ** 3); return { drive: k, brake: 0, steer: 0, reverse: false, handbrake: false, climb: 0, go: { x: sin(hd) * k, z: -cos(hd) * k, face: to, nose: true }, stick: { m, to, rel: 0 } }; }
  _turn(s) { const hd = this.g.veh.heading() + s * 0.8; return { go: { x: 0, z: 0, face: hd, nose: true } }; }
}
const stand = inp => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: false, climb: 0 }), wall = (u, s) => ({ drive: max(0, u), brake: u < 0 ? 1 : 0, steer: (s || 0) * 0.7, reverse: false, handbrake: false, climb: 0 });
