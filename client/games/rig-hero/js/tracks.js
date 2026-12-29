// A vehicle on tracks (the owner, 2026-12-28: "I'd like a tank. That'd be cool, like an American Army tank").
// A rig with `tracks` on its row (js/rigs.js) has no wheels to drive on: physics.js builds everything else about it as it
// does for any rig and hands each small step to this file (`Vehicle._sub`). No other rig comes through here.
//
// How it drives:
//  - Seven sprung rollers a side carry the hull, each finding the ground for itself, so the tracks lie down over a rock and
//    the hull rides level. In front and behind, the tracks rise to the idler and the sprocket: those meet a step or the far
//    lip of a ditch first, and the links there climb it.
//  - The links grip or slide. Each side's belt has a speed of its own; where a link moves over the ground it drags on it, along
//    and across, up to the grip there is. Nothing else moves the tank and nothing else turns it.
//  - The steering makes one belt run faster than the other. Standing still, one runs forward and the other back, and it turns
//    on the spot. The rollers' links scrape sideways as it turns, which is most of the work and tears up soft ground.
//  - 63 tonnes on that much track press on the ground less than a car's tyres do: it does not sink or bog easily.
// `veh.wheels` stays four entries long, one for each quarter of the rollers, because the dust, the marks, the sound, the coach
// and the gauges all read it. They are readings only: nothing here takes anything from them.
import { shareOf } from "./road.js";
import { SURFACES, DIRT, ROCK, SAND, MUD, SNOW, GRASS, GRAVEL, BED, ASPHALT, ICE, PACKED } from "./surfaces.js";

const G = 9.81, B = [0, 1, 0], one = x => x < 0 ? 0 : x > 1 ? 1 : x, lim = (x, a) => x < -a ? -a : x > a ? a : x;
// Grip of steel links with rubber pads, by ground. They bite into earth, sand and snow better than a tyre, and hold bare rock and road less well.
const GRIP = []; GRIP[DIRT] = 0.86; GRIP[ROCK] = 0.82; GRIP[SAND] = 0.68; GRIP[MUD] = 0.56; GRIP[SNOW] = 0.52; GRIP[GRASS] = 0.78; GRIP[GRAVEL] = 0.74; GRIP[BED] = 0.66; GRIP[ASPHALT] = 0.8; GRIP[ICE] = 0.3; GRIP[PACKED] = 0.54;
const DRAG = [0.032, 0.45];        // rolling resistance: the track's own, and the share of what the ground costs a tyre
const SHEAR = 0.03, WIND = 0.4;    // how far a link moves before its grip is all used (m), and how much track runs under a roller before a new link has it (m)
const SCUFF = 7;                   // how hard a link drags for each m/s it slides, times its load over g
const BELT = 3200;                 // what one belt, its rollers and its half of the drive weigh to spin up, kg
const PACE = 3;                    // the pedal's first touch: 7 mph
const STEER_F = 270e3, PIVOT = 0.8, PIVOT_OUT = 3.5, SIDE_G = 0.5, STEER_GAIN = 0.9;   // the most the steering drive can push one belt against the other (N each); turning on the spot, rad/s; the speed where that has faded out; the sideways pull a turn at speed may ask for (share of the grip)
const BRAKE_G = 0.75, DRAG_G = 0.14;    // the brakes and the engine's hold with the feet off, in g
const FORD = 1.22;                 // how deep it wades with no kit, m (48 in)
const RAMP_K = 170, DEEP = 0.035;  // the hull and the ends of the tracks against the ground: stiffness over mass; how deep its print is in the softest ground, m
const REACH = [-0.75, 0, 0.75];    // where round a roller the track is tried against the ground (rad)

export class Tracks {
  constructor(veh, rubbed) {
    this.veh = veh; this.rubbed = rubbed; const T = veh.rig.tracks, n = T.n;
    this.half = T.w / 2; this.B = veh.halfTrack * 2;
    this.vb = [0, 0]; this.run = [0, 0]; this.slide = [0, 0]; this.thrown = [false, false];      // each belt's speed (m/s) and how far it has run (m); how fast it is sliding over the ground; a track that has come off (the derby)
    this.steerK = 0; this.dir = 1; this.fd = 0; this.resp = 0; this.baseI = 0;
    // the rollers: `c` how far the spring is wound, as on a wheel
    this.st = [];
    const share = 1 / (2 * n), k = veh.mass * G * share / veh.cs, L = veh.a + veh.b;
    for (let s = 0; s < 2; s++) for (let i = 0; i < n; i++) {
      // the weight is not in the middle of the rollers: the ends are sprung to carry what they carry
      this.st.push({ s, i, x: s ? veh.halfTrack : -veh.halfTrack, z: -veh.a + L * i / (n - 1), k, damp: 2 * 0.42 * Math.sqrt(k * veh.mass * share), N0: veh.mass * G * share, c: veh.cs, on: false, N: 0, dl: 0, ds: 0, surf: 0, px: 0, py: 0, pz: 0, nx: 0, ny: 1, nz: 0, wx: 0, wy: 0, wz: 0, water: 0, slip: 0, mu: 0.7, vl: 0, vs: 0 });
    }
    // the ends: points on the outside of the track where it climbs to the idler and the sprocket. a: which way the links run there, from level (0) to straight up (90)
    this.ends = [];
    for (const [q, z0, dir] of [[T.front, -veh.a, -1], [T.rear, veh.b, 1]]) {
      const [dz, y, rr] = q, r = veh.r, al = Math.atan2(y - rr, dz), z1 = z0 + dir * dz;
      const pts = [[0.45, 0], [0.95, 0], [1, 0.45], [1, 0.95], [1, 1.5]];
      for (const [t, more] of pts) { const a = Math.min(Math.PI / 2, al + more), R = r + (rr - r) * t, cz = z0 + (z1 - z0) * t, cy = r + (y - r) * t;
        for (let s = 0; s < 2; s++) this.ends.push({ s, x: s ? veh.halfTrack : -veh.halfTrack, y: cy - R * Math.cos(a) - veh.cgH, z: cz + dir * R * Math.sin(a), up: Math.sin(a) * -dir, along: Math.cos(a), dl: 0, ds: 0, touching: false, kind: "track" }); }
    }
    // the hull where it can touch: the belly between the tracks, nose, tail, the sponsons over the tracks, and the turret
    const y = h => h - veh.cgH, F = -(veh.a + veh.rig.fo), Z = veh.b + veh.rig.ro, w = veh.rig.w / 2, in_ = veh.halfTrack - T.w / 2 - 0.12, P = [];
    const pt = (x, h, z, kind) => { if (x) P.push([-x, h, z, kind]); P.push([x, h, z, kind]); };
    for (const z of [-veh.a, -veh.a * 0.33, veh.b * 0.33, veh.b]) pt(in_, veh.clr, z, "belly");
    pt(0, veh.clr, F + 1.1, "belly"); pt(in_, veh.hApp, F + 0.45, "bumper"); pt(in_, veh.hApp + 0.35, F, "bumper"); pt(in_, veh.hDep, Z - 0.3, "bumper"); pt(in_, veh.hDep + 0.4, Z, "bumper");
    const [sill, rx, rf, rb] = T.hull || [1.32, 1.35, -1.3, 1.9];      // how high its sides are, and the corners of its roof: to the side, ahead, behind
    for (const z of [F + 0.5, (F + Z) / 2, Z - 0.1]) pt(w - 0.05, sill, z, "body");
    pt(rx, veh.rig.roof, rf, "roof"); pt(rx, veh.rig.roof, rb, "roof");
    veh.points = P.map(p => ({ x: p[0], y: y(p[1]), z: p[2], kind: p[3], touching: false }));
    veh.bumperY = y(0.95);
  }
  // Set down somewhere, or set down already rolling at sp m/s: nothing left of what came before.
  reset(sp = 0) { this.vb[0] = this.vb[1] = sp; this.steerK = 0; this.resp = 0; this.baseI = 0; this.fd = 0; for (const q of this.st) { q.c = this.veh.cs; q.dl = q.ds = 0; q.on = false; } for (const q of this.ends) { q.dl = q.ds = 0; q.touching = false; } }

  // Another driver's tank, which nothing here drives (js/remote.js): its rollers are put on the ground under it, and its tracks run as far as its driver says.
  follow(W) {
    const V = this.veh, m = V.m, p = V.p, r = V.r, y0 = r - V.cgH - V.cs, w = V.world; if (!w) return;
    for (const q of this.st) { const x = p[0] + m[0] * q.x + m[6] * q.z, z = p[2] + m[2] * q.x + m[8] * q.z, y = p[1] + m[1] * q.x + m[7] * q.z + m[4] * (y0 - r); q.c = Math.max(0, Math.min(V.travel, (w.height(x, z) - y) / Math.max(0.4, m[4]))); }
    this.run[0] = W[0].roll * r; this.run[1] = W[1].roll * r;
  }

  // One link's grip: `N` presses it on ground with grip `mu`; (sl, ss) is how fast it slides, along and across. Gives back
  // the push along and across in B[0], B[1]. It holds like a spring up to SHEAR and then drags; as the belt runs, new links take over.
  _grip(q, mu, N, sl, ss, run, h) {
    const max = mu * N, K = max / SHEAR, C = SCUFF * N / G, k = 1 / (1 + Math.abs(run) * h / WIND);
    q.dl = (q.dl + sl * h) * k; q.ds = (q.ds + ss * h) * k;
    let a = -(K * q.dl + C * sl), b = -(K * q.ds + C * ss); const f = Math.hypot(a, b);
    if (f > max) { const j = max / f; a *= j; b *= j; const d = Math.hypot(q.dl, q.ds); if (d > SHEAR) { q.dl *= SHEAR / d; q.ds *= SHEAR / d; } }
    B[0] = a; B[1] = b;
  }

  sub(h, input) {
    const V = this.veh, m = V.m, p = V.p, v = V.v, w = V.w, world = V.world, W = V.wheels, r = V.r, mass = V.mass, T = V.rig.tracks;
    const rx = m[0], ry = m[1], rz = m[2], ux = m[3], uy = m[4], uz = m[5], bx = m[6], by = m[7], bz = m[8], fx = -bx, fy = -by, fz = -bz, Nn = this._n || (this._n = [0, 1, 0]);
    let Fx = 0, Fy = -mass * G, Fz = 0, Tx = 0, Ty = 0, Tz = 0, wade = 0, spinMax = 0, down = 0;
    const R = [0, 0], load = [0, 0], wet = world.waters.length > 0 || world.sea != null, vb = this.vb, fwd = v[0] * fx + v[1] * fy + v[2] * fz, slide = [0, 0];
    const at = (ox, oy, oz, X, Y, Z) => { Fx += X; Fy += Y; Fz += Z; Tx += oy * Z - oz * Y; Ty += oz * X - ox * Z; Tz += ox * Y - oy * X; };
    // the links under load N at o (from the middle of the hull), on ground facing n; (up, along): which way the belt runs there
    const link = (q, ox, oy, oz, N, mu, sd, along, up) => {
      const nx = Nn[0], ny = Nn[1], nz = Nn[2], s = q.s; let tx = fx * along + ux * up, ty = fy * along + uy * up, tz = fz * along + uz * up;
      const d = tx * nx + ty * ny + tz * nz; tx -= nx * d; ty -= ny * d; tz -= nz * d; let l = Math.hypot(tx, ty, tz); if (l < 0.2) { tx = fx; ty = fy; tz = fz; l = 1; } tx /= l; ty /= l; tz /= l;
      const sx = ty * nz - tz * ny, sy = tz * nx - tx * nz, sz = tx * ny - ty * nx;      // across, to the right
      const vx = v[0] + w[1] * oz - w[2] * oy, vy = v[1] + w[2] * ox - w[0] * oz, vz = v[2] + w[0] * oy - w[1] * ox, vl = vx * tx + vy * ty + vz * tz, vs = vx * sx + vy * sy + vz * sz;
      const off = this.thrown[s]; this._grip(q, mu, N, off ? vl * 0.3 : vl - vb[s], vs, vb[s], h);      // (no track on that side: the rollers roll, and dig)
      const a = B[0], b = B[1], rr = N * (DRAG[0] + DRAG[1] * sd.rr) * Math.tanh(vl / 0.15);
      if (!off) R[s] += a; load[s] += N; q.vl = vl; q.vs = vs;
      const sl = Math.hypot(vl - vb[s], vs); if (sl > slide[s]) slide[s] = sl; if (Math.abs(vl - vb[s]) > spinMax) spinMax = Math.abs(vl - vb[s]);
      q.slip = Math.min(1, Math.hypot(a, b) / (mu * N + 1));
      at(ox, oy, oz, nx * N + tx * (a - rr) + sx * b, ny * N + ty * (a - rr) + sy * b, nz * N + tz * (a - rr) + sz * b);
      if (world.nLoose && q.surf === ROCK) world.shove(p[0] + ox, p[2] + oz, -tx * a, N, -tz * a, h, Math.abs(vb[s] - vl) + Math.abs(vl));
    };

    // ---- 1. the rollers
    const y0 = r - V.cgH - V.cs, rain = V.rain ? 0.88 : 1;
    for (const q of this.st) {
      const x0 = rx * q.x + bx * q.z, yb = ry * q.x + by * q.z, z0 = rz * q.x + bz * q.z, was = q.c, yh = y0 + was;
      let best = -9, bA = 0, bW = 0;
      for (let k = 0; k < 5; k++) {
        const a = k < 3 ? REACH[k] : 0, wd = k < 3 ? 0 : k === 3 ? -this.half * 0.8 : this.half * 0.8, sn = Math.sin(a) * r, y = yh - Math.cos(a) * r;
        const X = p[0] + x0 + fx * sn + ux * y + rx * wd, Y = p[1] + yb + fy * sn + uy * y + ry * wd, Z = p[2] + z0 + fz * sn + uz * y + rz * wd, up = world.height(X, Z) - Y;
        if (up > best) { best = up; bA = a; bW = wd; }
      }
      const sn = Math.sin(bA) * r, y = yh - Math.cos(bA) * r;
      let ox = x0 + fx * sn + ux * y + rx * bW, oy = yb + fy * sn + uy * y + ry * bW, oz = z0 + fz * sn + uz * y + rz * bW;
      world.normal(p[0] + ox, p[2] + oz, Nn, 0.35); const un = Math.max(0.3, ux * Nn[0] + uy * Nn[1] + uz * Nn[2]);
      const c = Math.max(0, Math.min(V.travel + 0.2, was + best * Nn[1] / un)), rate = lim((c - was) / h, 2.2); q.c = c;
      q.wx = p[0] + x0 + ux * (y0 + c); q.wy = p[1] + yb + uy * (y0 + c); q.wz = p[2] + z0 + uz * (y0 + c);
      let N = c > 0 && uy > -0.2 ? q.k * c + q.damp * rate + (c > V.travel ? q.k * 30 * (c - V.travel) : 0) : 0; N = Math.max(0, Math.min(N, q.N0 * 9));
      if (c > V.travel && was <= V.travel && rate > 1.2) V._hit((rate - 1.2) * 2, "landing");
      q.on = N > 0; q.N = N; q.water = 0;
      ox += ux * (c - was); oy += uy * (c - was); oz += uz * (c - was); q.px = p[0] + ox; q.py = p[1] + oy; q.pz = p[2] + oz; q.nx = Nn[0]; q.ny = Nn[1]; q.nz = Nn[2];
      if (wet) { const d = world.waterDepth(q.wx, q.wz, q.wy - r); q.water = Math.max(0, d); if (d > wade) wade = d; }
      if (!q.on) { q.dl *= 0.9; q.ds *= 0.9; q.vl = fwd; q.vs = 0; q.slip = 0; continue; }
      down++; q.surf = world.surface(q.px, q.pz); const sd = SURFACES[q.surf], mu = q.mu = GRIP[q.surf] * rain * (q.surf === ROCK ? V.rockMu : 1);
      link(q, ox, oy, oz, N, mu, sd, Math.cos(bA), Math.sin(bA));
      // its print: shallow and wide, and worn deeper where the links scrape round
      if (sd.soft > 0.4 && world.press && (q.i % 3) === 0) { const f = DEEP * sd.soft * Math.min(3, 1 + slide[q.s] * 0.7); for (const e of [-0.5, 0.5]) world.press(q.px + rx * this.half * e, q.pz + rz * this.half * e, f, this.half); }
    }

    // ---- 2. the ends of the tracks, then the hull
    const kc = mass * RAMP_K, cc = mass * 8.5; this.climbing = false;
    for (const set of [this.ends, V.points]) for (const q of set) {
      const ox = rx * q.x + ux * q.y + bx * q.z, oy = ry * q.x + uy * q.y + by * q.z, oz = rz * q.x + uz * q.y + bz * q.z, X = p[0] + ox, Z = p[2] + oz, pen = world.height(X, Z) - p[1] - oy;
      if (pen <= 0) { q.touching = false; continue; }
      world.normal(X, Z, Nn, 0.4); const track = set === this.ends;
      // the lip of a ditch or a step against the flat of the track: the links lie on it and it slides under them, it is not a wall
      if (track) { const lx = ux * q.along - fx * q.up, ly = uy * q.along - fy * q.up, lz = uz * q.along - fz * q.up, j = ly > Nn[1] ? one((0.45 - pen) / 0.2) : 0; if (j > 0) { const a = Nn[0] + (lx - Nn[0]) * j, b = Nn[1] + (ly - Nn[1]) * j, c = Nn[2] + (lz - Nn[2]) * j, l = Math.hypot(a, b, c) || 1; Nn[0] = a / l; Nn[1] = b / l; Nn[2] = c / l; } }
      const nx = Nn[0], ny = Nn[1], nz = Nn[2];
      const vx = v[0] + w[1] * oz - w[2] * oy, vy = v[1] + w[2] * ox - w[0] * oz, vz = v[2] + w[0] * oy - w[1] * ox, vn = vx * nx + vy * ny + vz * nz;
      if (!q.touching) { q.touching = true; if (-vn > (q.rubV || 0)) q.rubV = -vn; if (vn < -1.6) V._hit((-vn - 1.6) * (q.kind === "roof" ? 6 : 2), q.kind === "track" ? "landing" : q.kind); }
      const N = Math.max(0, Math.min(kc * Math.min(pen, 0.4) * ny - cc * vn, mass * G * 5)); if (!N) continue;
      if (track) { q.surf = world.surface(X, Z); this.climbing = true; link(q, ox, oy, oz, N, GRIP[q.surf] * rain, SURFACES[q.surf], q.along, q.up); continue; }
      V.bodyAt = V.time; const qx = vx - nx * vn, qy = vy - ny * vn, qz = vz - nz * vn, tv = Math.hypot(qx, qy, qz), f = tv > 1e-4 ? -Math.min((V.skid ? 0.3 : 0.5) * N, tv * mass * 10) / tv : 0;
      this.rubbed(q, N, tv, h, X, Z); at(ox, oy, oz, nx * N + qx * f, ny * N + qy * f, nz * N + qz * f);
      if (world.nLoose && q.kind !== "roof" && q.kind !== "body") world.shove(X, Z, tv > 0.05 ? qx / tv * N : -nx * N, N, tv > 0.05 ? qz / tv * N : -nz * N, h, tv);
    }

    // ---- 3. the drive: what the pedal asks of both belts, and what the steering asks of one against the other
    const drive = V.stalled > 0 ? 0 : input.drive, brake = Math.max(0, input.brake || 0), dAbs = Math.abs(drive), dir = drive < 0 ? -1 : 1, hand = !!input.handbrake;
    let u = (vb[0] + vb[1]) / 2, dl = vb[0] - vb[1];
    const top = V.rig.vmax * (dir < 0 ? 0.45 : 1), boxTop = V.rig.vmax * 1.05 / V.gearing, sp = Math.abs(u) + Math.abs(dl) * 0.4;
    V.box.rev = V.box.backing = !!input.reverse; V.box.lc = false; const pl = V.box.pull(V.curve, sp, boxTop, V._pull, false), Fraw = Math.min(V.tq / r * pl[0], V.power * 0.88 * pl[1] / Math.max(Math.abs(u), 0.8)) * shareOf(V.road, V.box.loose, sp, true);
    let Fmax = Fraw * pl[2] * V.altK * (V.nitro > 0 ? 1.5 : 1) * one((top - u * dir) / 0.6); V.jetOn = V.afterburner && drive > 0.96 && V.stalled <= 0; if (V.jetOn) Fmax *= 2;
    // on another rig's winch line with your feet off (js/tie.js): out of gear while the line pulls, as in physics.js
    const led = V.strap2 && V.strap2.max !== undefined && V.strap2.tension > 300 && dAbs < 0.02;
    let Fd = 0; const over = Math.max(0, (dAbs - 0.18) / 0.82);
    // (a turbine takes a moment to spin up)
    this.resp += (over - this.resp) * Math.min(1, h / (over > this.resp ? 0.9 : 0.25));
    if (dAbs > 0.02) {
      const err = PACE * Math.min(1, dAbs / 0.18) - u * dir, most = Math.min(Fmax, mass * G * 0.85), hold = 1 - Math.min(1, over * 4);
      this.baseI = over > 0 ? this.baseI * (1 - h) : Math.max(0, Math.min(most, this.baseI + err * mass * 2.5 * h));
      const slope = Math.max(0, -fy * dir), gov = Math.max(-mass * G * hold * (0.08 + slope), Math.min(most, err * mass * 4 + this.baseI));
      Fd = Math.min(Fmax, gov + Math.pow(Math.min(over, this.resp), 1.15) * Fmax) * dir;
    } else { this.baseI = 0; Fd = V.box.neutral || led ? 0 : lim(-u * mass * 2 + mass * G * fy * 0.6, mass * G * (DRAG_G + Math.abs(fy) * 0.6)); if (V.stalled > 0) Fd *= 0.5; }
    // The steering. Rolling, it is a turn of the circle a car with this wheel angle would drive, so the computer's drivers and a
    // thumb both find what they expect; standing, it is a turn on the spot. Going backwards the nose swings the other way, as in a car.
    const want = drive < -0.05 && u < 0.6 || u < -0.8 ? -1 : 1; this.dir += lim(want - this.dir, h * 5);
    const ask = lim(input.steer || 0, 1), S = Math.abs(ask) < 0.04 ? 0 : ask; this.steerK += lim(S - this.steerK, h * 5);
    const K = this.steerK, au = Math.abs(u), mu = this.muNow || 0.8, circle = Math.tan(K * V.rig.steer * Math.PI / 180 / (1 + au * 0.045)) / (V.a + V.b) * au, spot = K * PIVOT * Math.max(0, 1 - au / PIVOT_OUT) * (hand ? 0 : 1);
    let yaw = (Math.abs(circle) > Math.abs(spot) ? circle : spot) * this.dir; yaw = lim(yaw, SIDE_G * mu * G / Math.max(1, au)); if (V.stalled > 0 && au < 0.5) yaw = 0;
    const now = -(w[0] * ux + w[1] * uy + w[2] * uz), dWant = this.B * (yaw + (S || Math.abs(yaw) > 0.01 ? lim(yaw - now, 0.6) * STEER_GAIN : 0)), Fs = lim((dWant - dl) * BELT * 14 + (R[0] - R[1]) / 2, STEER_F * (hand ? 2 : 1));
    const f0 = (Fd - R[0] - R[1]) / 2 / BELT; u += f0 * h; dl += (2 * Fs - (R[0] - R[1])) / BELT * h;
    const bk = (hand ? 1 : Math.pow(brake, V.pedalP)) * BRAKE_G * mass * G / 2 / BELT * h;
    // (the brakes hold up to what they can: what the ground pushes the belts with has gone in above)
    if (bk > 0) { u = Math.abs(u) <= bk ? 0 : u - Math.sign(u) * bk; if (hand) dl = Math.abs(dl) <= bk ? 0 : dl - Math.sign(dl) * bk; }
    vb[0] = u + dl / 2; vb[1] = u - dl / 2;
    for (let s = 0; s < 2; s++) { if (this.thrown[s]) vb[s] = 0; this.run[s] += vb[s] * h; this.slide[s] = slide[s]; }
    V.drive = Fd; V.launch = 0; V.burn = false; V.crawling = false; V.pivoting = false; V.aid = 0; V.absOn = false;
    V.engF = dAbs > 0.02 ? Math.min(1, Math.max(Math.abs(Fd), this.resp * Fraw) / Math.max(1, Fraw)) : Math.min(0.6, Math.abs(Fs) / STEER_F * 0.6); V.engV = sp; V.engLow = 1;
    V.load = Math.max(dAbs > 0.02 ? Math.min(1, Math.abs(Fd) / Math.max(1, Fmax)) : 0, S ? 0.45 * Math.min(1, Math.abs(Fs) / STEER_F * 1.5) : 0);

    // ---- 4. air, water, lines
    const vv = Math.hypot(v[0], v[1], v[2]); { const k = 0.6125 * V.sigma * V.cda; Fx -= k * vv * v[0]; Fy -= k * vv * v[1]; Fz -= k * vv * v[2]; }
    V.wade = wade; V.current = 0; V.wetVol = 0;
    if (wade > 0) {      // the hull is a box 7.5 x 2.2 m that keeps most of the water out: a deep ford lightens it, it does not float
      const vol = V.wetVol = 7.5 * 2.2 * Math.max(0, Math.min(1.1, wade - V.clr)) * 0.8 + wade * 1.2; Fy += Math.min(0.6 * mass, 1000 * vol) * G; Fy -= 2600 * vol * v[1];
      const k = 2400 * Math.max(0, wade - 0.3); Fx -= k * v[0] * (1 + vv * 0.5); Fz -= k * v[2] * (1 + vv * 0.5);
      const fl = world.flowAt ? world.flowAt(p[0], p[2]) : null; if (fl) { const qx = fl[0] - v[0], qz = fl[1] - v[2], qs = Math.hypot(qx, qz), kw = 550 * Math.min(wade, 1.3) * 5 * qs; Fx += kw * qx; Fz += kw * qz; V.current = qs; }
    }
    V.afloat = V.wetVol * 1000 / mass; const F = [0, 0, 0];
    if (wade > (V.snorkel ? 2.2 : FORD) && V.stalled <= 0) { V.engineWater += h; if (V.engineWater > 1.6) { V.stalled = 6; V.engineWater = 0; V._hit(18, "water"); V.events.push({ type: "stall" }); } } else V.engineWater = Math.max(0, V.engineWater - h * 0.5);
    if (V.stalled > 0) V.stalled -= h; if (V.nitro > 0) V.nitro -= h;
    lines(V, F, at, h, dAbs); if (V.tool) V.tool.sub(at, input);

    // ---- 5. move
    F[0] += Fx; F[1] += Fy; F[2] += Fz; carry(V, F, [Tx, Ty, Tz], h);
    V.spinMax = spinMax; V.box.plain = false; V.box.road = sp; V.box.loose = V.wheels[0].surf !== ASPHALT; const thr = Math.max(this.resp, S && au < 2 ? 0.3 * Math.abs(S) : 0);
    V.rpm = V.box.step(sp, boxTop, thr, brake, 0, h, V.load, false); V.gearNo = V.box.g; V.shiftN = V.box.n; V.shiftDir = V.box.dir; V.boxKind = V.box.feel;

    // ---- 6. the four readings everything else looks at
    const n = T.n; let mm = 0, mn = 0;
    for (let i = 0; i < 4; i++) {
      const s = i & 1, back = i > 1, a = this.st[s * n + (back ? n - 1 : 0)], o = W[i]; let N = 0, on = false, N0 = 0, c = 0, k = 0, near = a;
      for (let j = back ? n >> 1 : 0; j < (back ? n : (n + 1) >> 1); j++) { const g = this.st[s * n + j]; N += g.N; N0 += g.N0; c += g.c; k++; if (g.on) { on = true; mm += g.mu; mn++; if (!near.on) near = g; } }
      const sl = Math.abs(vb[s] - near.vl); o.contact = on; o.N = o.Na = N; o.nStatic = N0; o.c = o.cf = o.ce = c / k; o.surf = near.surf; o.mu = o.muNow = near.mu; o.px = near.px; o.py = near.py; o.pz = near.pz; o.nx = near.nx; o.ny = near.ny; o.nz = near.nz;
      o.cx = a.wx; o.cy = a.wy; o.cz = a.wz; o.vl = near.vl; o.vs = near.vs; o.spin = sl > 0.35 ? sl : 0; o.spinDir = vb[s] < near.vl ? -1 : 1; o.slip = near.slip; o.roll = this.run[s] / r; o.w = vb[s] / r; o.steer = 0; o.water = near.water; o.sink = o.sinkG = 0; o.wl = near.water > 0 ? near.py + near.water : -1e9; o.subT = near.water; o.board = false;
    }
    if (mn) this.muNow = mm / mn; this.down = down;
  }
}

// What pulls on a rig without wheels, from outside: the winch, the tow straps, a push and a bog it is stuck in (js/legs.js uses it too).
// Fo: the force so far; at(ox, oy, oz, X, Y, Z): puts a force somewhere on the rig; dAbs: how far the pedal is down.
export function lines(V, Fo, at, h, dAbs) {
  const m = V.m, p = V.p, v = V.v, w = V.w, mass = V.mass, ux = m[3], uy = m[4], uz = m[5], bx = m[6], by = m[7], bz = m[8];
  // the winch and the tow straps, as in physics.js (a strap holds what a strap can: it is the other rig that comes)
  for (let k = 0; k < 3; k++) {
    const wn = k === 2 ? V.strap2 : k ? V.strap : V.winch; if (!wn) continue;
    const hz = V._hookZ(wn.end), ox = ux * V.bumperY + bx * hz, oy = uy * V.bumperY + by * hz, oz = uz * V.bumperY + bz * hz, dx = wn.ax - p[0] - ox, dy = wn.ay - p[1] - oy, dz = wn.az - p[2] - oz, dist = Math.hypot(dx, dy, dz);
    wn.hx = p[0] + ox; wn.hy = p[1] + oy; wn.hz = p[2] + oz; wn.dist = dist; const most = wn.max !== undefined ? wn.max : mass * G * (k ? 1.6 : wn.double ? 2.3 : 1.15); let F = 0;
    if (wn.give !== undefined) F = wn.give;
    else if (dist > wn.len) { const vx = v[0] + w[1] * oz - w[2] * oy, vy = v[1] + w[2] * ox - w[0] * oz, vz = v[2] + w[0] * oy - w[1] * ox, vr = -(vx * dx + vy * dy + vz * dz) / dist - (wn.vr || 0); F = Math.max(0, Math.min(most, wn.stiff ? (dist - wn.len) * wn.stiff + (vr + 2 * (wn.vr || 0)) * 9000 : (dist - wn.len) * (k ? 60000 : 900000) - vr * (k ? 9000 : 120000))); }
    wn.tension = F; wn.imp = (wn.imp || 0) + F * h;
    if (!k && wn.pull && F < most * 0.98 && (wn.auto || dAbs > 0.02)) wn.len = Math.max(1.5, wn.len - (wn.auto ? 0.75 : 0.55) * (wn.double ? 0.5 : 1) * (wn.fast || 1) * h);
    if (F > 0) at(ox, oy, oz, dx / dist * F, dy / dist * F, dz / dist * F);
  }
  if (V.push) { Fo[0] += V.push[0]; Fo[2] += V.push[1]; }
  if (V.mire) {      // a stuck tank to recover (js/recovery-jobs.js): held as any stuck rig is
    const M = V.mire, a = Math.hypot(p[0] - M.x, p[2] - M.z) / M.r, f = M.f = Math.max(0, 1 - a * a); if (M.hx === undefined) { M.hx = p[0]; M.hz = p[2]; }
    if (f > 0) { const max = M.k * f * mass * G, st = mass * 60, dx = p[0] - M.hx, dz = p[2] - M.hz, d = Math.hypot(dx, dz), far = max / st, F = Math.min(max, st * d) / (d || 1); Fo[0] -= dx * F + v[0] * mass * 4 * f; Fo[2] -= dz * F + v[2] * mass * 4 * f; if (d > far) { M.hx = p[0] - dx / d * far; M.hz = p[2] - dz / d * far; } }
  }
}
// Move a rig on by h seconds under a force F and a turning force T.
export function carry(V, F, T, h) {
  const m = V.m, p = V.p, v = V.v, w = V.w, rx = m[0], ry = m[1], rz = m[2], ux = m[3], uy = m[4], uz = m[5], bx = m[6], by = m[7], bz = m[8];
  v[0] += F[0] * V.inv * h; v[1] += F[1] * V.inv * h; v[2] += F[2] * V.inv * h;
  let wx = w[0] * rx + w[1] * ry + w[2] * rz, wy = w[0] * ux + w[1] * uy + w[2] * uz, wz = w[0] * bx + w[1] * by + w[2] * bz;
  wx += (T[0] * rx + T[1] * ry + T[2] * rz) / V.Ix * h; wy += (T[0] * ux + T[1] * uy + T[2] * uz) / V.Iy * h; wz += (T[0] * bx + T[1] * by + T[2] * bz) / V.Iz * h;
  const dA = 1 - 0.3 * h; wx *= dA; wy *= dA; wz *= dA;
  w[0] = rx * wx + ux * wy + bx * wz; w[1] = ry * wx + uy * wy + by * wz; w[2] = rz * wx + uz * wy + bz * wz;
  p[0] += v[0] * h; p[1] += v[1] * h; p[2] += v[2] * h;
  const q = V.q, hx = w[0] * h * 0.5, hy = w[1] * h * 0.5, hz = w[2] * h * 0.5, qx = q[0] + hx * q[3] + hy * q[2] - hz * q[1], qy = q[1] + hy * q[3] + hz * q[0] - hx * q[2], qz = q[2] + hz * q[3] + hx * q[1] - hy * q[0], qw = q[3] - hx * q[0] - hy * q[1] - hz * q[2], ql = 1 / Math.hypot(qx, qy, qz, qw);
  q[0] = qx * ql; q[1] = qy * ql; q[2] = qz * ql; q[3] = qw * ql; V._basis();
}
