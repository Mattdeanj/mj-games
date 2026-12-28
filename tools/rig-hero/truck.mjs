// The body builder for the detailed 4x4s (tools/rig-hero/rigs/*.mjs), on the kit in detail.mjs.
// s is metres back from the nose (z = F + s). A rig file gives the lines of its body as functions of s and draws its
// own face, tail and fittings; this file turns the lines into the pressed body with its wheel arches, the greenhouse
// with glass you can see through, the cabin, the underside the driving model expects, and the checks.
//
//   body: { s0, s1: where the sheet metal starts and ends · plan(s): half width at the waist · shoulder(s): height of
//           the body's upper edge (bonnet edge, window sill, bed rail) · top(s): height on the centre line ·
//           rocker(s): the bottom edge · waist: where the widest point sits between rocker and shoulder (0..1) ·
//           tuck, tumble: how far the side draws in below and above the waist · rs: shoulder radius ·
//           crease: [{ y(s), d, w }] pressed lines along the side · open: [[s0, s1]] where the top is open (bed, tub) }
//   arch: { W, H, n, dz } half width, height above the axle and squareness (2 round .. 5 square); front/rear override
//   cab:  { a0, a1: foot and top of the windscreen · b0, b1: top and foot of the back of the roof · rail: height of
//           the roof edge · crown · roofR · tumble · bow · pillars: [[s, lean, width]] · privacy: s from which the glass is dark }
import * as T from "three";
import { studio, mix, clamp, smooth, seq, line, curve, fillet, rect, circle, PI } from "./detail.mjs";
export { mix, clamp, smooth, seq, line, curve, fillet, rect, circle, PI, T };
const { sin, cos, min, max, abs, pow, sqrt, hypot, ceil, sign } = Math;
const sq = (x) => x * x;

export async function truck(id, spec) {
  const S = studio(id, { mats: spec.mats, prepareGLB: spec.prepareGLB });
  const { rig, v, F, Z, L, A, D, r, M } = S;
  const aF = A - F,
    aR = D - F,
    zs = (s) => F + s;
  const B = { waist: 0.55, tuck: 0.03, tumble: 0.02, rs: 0.03, crease: [], open: [], lip: 0.07, crownP: 2.4, ...spec.body };
  const cabSpec = typeof spec.cab === "function" ? spec.cab(M) : spec.cab;
  const cab = cabSpec ? { tumble: 0.1, roofR: 0.05, crown: 0.03, bow: 0.04, pillars: [], pillarW: 0.07, glassIn: 0.014, frame: M.paint, post: M.black, ...cabSpec } : null;
  const rocker = typeof B.rocker === "function" ? B.rocker : () => B.rocker;
  const isOpen = (s) => (cab && s > cab.a0 && s < cab.b1) || B.open.some(([a, b]) => s > a && s < b);

  // --- wheel arches ---------------------------------------------------------------------------------------------
  const arches = [aF, aR].map((c, i) => ({ W: r + 0.09, H: r + 0.1, n: 2.4, dz: 0, lift: 0, ...spec.arch, ...(i ? spec.arch?.rear : spec.arch?.front), c: c + ((i ? spec.arch?.rear?.dz : spec.arch?.front?.dz) ?? spec.arch?.dz ?? 0) }));
  const archPt = (a, phi) => [a.c - a.W * sign(cos(phi)) * pow(abs(cos(phi)), 2 / a.n), r + a.lift + (a.H - a.lift) * pow(abs(sin(phi)), 2 / a.n)];
  function archY(s) {
    for (const a of arches) {
      if (a.off) continue;
      const d = abs(s - a.c) / a.W;
      if (d < 1) return r + a.lift + (a.H - a.lift) * pow(1 - pow(d, a.n), 1 / a.n);
    }
    return 0;
  }
  const bottom = (s) => max(rocker(s), archY(s));

  // --- the lower body ---------------------------------------------------------------------------------------------
  function flankX(s, y) {
    const hw = B.plan(s),
      ysh = B.shoulder(s),
      yr = rocker(s),
      yw = mix(yr, ysh, B.waist);
    let x = hw - (y < yw ? B.tuck * sq((yw - y) / (yw - yr)) : B.tumble * sq((y - yw) / max(0.05, ysh - yw)));
    for (const c of B.crease) {
      const t = (y - c.y(s)) / (c.w || 0.03);
      if (abs(t) < 1) x += c.d * (c.step ? smooth(-1, 1, -t) : sq(1 - t * t)) * (c.fade ? c.fade(s) : 1);
      else if (c.step && t < 0) x += c.d * (c.fade ? c.fade(s) : 1);
    }
    return x;
  }
  const NF = B.flankSteps ?? 12,
    NC = B.cornerSteps ?? 5,
    NT = B.crownSteps ?? 9;
  // The sheet and anything printed on it must sample the same cross-section.
  const crown = B.crown || (u => 1 - pow(u, B.crownP));
  function section(s) {
    const ysh = B.shoulder(s),
      yb = min(bottom(s), ysh - B.rs - 0.02),
      rs = B.rs,
      pts = [];
    const xb = flankX(s, yb);
    pts.push([xb - 0.05, yb - 0.003], [xb - 0.012, yb - 0.003]);
    for (let k = 0; k < NF; k++) {
      const y = mix(yb, ysh - rs, k / (NF - 1));
      pts.push([flankX(s, y), y]);
    }
    const cx = flankX(s, ysh - rs) - rs,
      cy = ysh - rs;
    for (let k = 1; k <= NC; k++) pts.push([cx + rs * cos((k / NC) * (PI / 2)), cy + rs * sin((k / NC) * (PI / 2))]);
    const xin = isOpen(s) ? max(0, cx - B.lip) : 0,
      ytc = isOpen(s) ? ysh : B.top(s);
    for (let k = 1; k <= NT; k++) {
      const x = mix(cx, xin, k / NT);
      pts.push([x, ysh + (ytc - ysh) * crown(clamp(x / max(cx, 0.01)))]);
    }
    return pts;
  }
  // A point on the bonnet or deck: x across at station s.
  function topAt(s, x, off = 0) {
    const ysh = B.shoulder(s),
      cx = flankX(s, ysh - B.rs) - B.rs;
    return [x, ysh + (B.top(s) - ysh) * crown(clamp(abs(x) / max(cx, 0.01))) + off, zs(s)];
  }
  const edgeX = (s) => flankX(s, B.shoulder(s) - B.rs) - B.rs; // where the top surface begins
  // A point on the body side at height y, stood `off` metres proud of it.
  const onFlank = (s, y, off = 0) => [flankX(s, y) + off, y, zs(s)];
  function stations(s0, s1, step = 0.04) {
    const set = new Set([s0, s1]);
    for (let s = s0; s < s1; s += step) set.add(+s.toFixed(4));
    for (const a of arches) for (let k = 0; k <= 40; k++) set.add(+archPt(a, (k / 40) * PI)[0].toFixed(4)), set.add(+(a.c - a.W - 0.003).toFixed(4)), set.add(+(a.c + a.W + 0.003).toFixed(4));
    for (const k of [...(spec.kinks || []), ...(cab ? [cab.a0, cab.b1] : []), ...B.open.flat()]) set.add(+(k - 0.0015).toFixed(4)), set.add(+(k + 0.0015).toFixed(4));
    return [...set].filter((s) => s >= s0 - 1e-6 && s <= s1 + 1e-6).sort((a, b) => a - b);
  }
  function drawBody() {
    const st = stations(B.s0, B.s1, B.step);
    const rows = st.map((s) => section(s).map(([x, y]) => [x, y, zs(s)]));
    S.sheet(M[spec.panelMat] || B.mat || M.paint, rows, { two: true });
    // close the ends
    for (const [s, dir] of [[B.s0, -1], [B.s1, 1]]) {
      if (dir < 0 && spec.openNose) continue;
      const pts = section(s),
        c = [0, (pts[0][1] + pts[pts.length - 1][1]) / 2];
      const tri = [];
      for (let i = 0; i < pts.length - 1; i++) tri.push(c[0], c[1], zs(s), pts[i][0], pts[i][1], zs(s), pts[i + 1][0], pts[i + 1][1], zs(s));
      tri.push(c[0], c[1], zs(s), 0, pts[0][1], zs(s), pts[0][0], pts[0][1], zs(s));
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(tri, 3));
      if (dir > 0) {
        const p = g.attributes.position.array;
        for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) [p[i + 3 + k], p[i + 6 + k]] = [p[i + 6 + k], p[i + 3 + k]];
      }
      g.computeVertexNormals();
      S.both(spec.capMat || M.paint, g);
    }
  }
  // A patch of the body side between two stations and two heights (functions of s or numbers), `off` proud.
  function patch(m, s0, s1, y0, y1, { off = 0.004, ny = 10, step = 0.04, two = true } = {}) {
    const f = (y) => (typeof y === "function" ? y : () => y),
      a = f(y0),
      b = f(y1);
    const st = stations(s0, s1, step).filter((s) => s >= s0 && s <= s1);
    S.sheet(m, st.map((s) => seq(ny + 1, (k) => onFlank(s, mix(a(s), b(s), k / ny), off))), { two, from: [0, 0.8, (F + Z) / 2] });
  }
  // A dark shut line along a path of [s, y] on the body side.
  function seam(path, w = 0.008, m = M.black, off = 0.002) {
    for (let i = 0; i < path.length - 1; i++) {
      const [s0, y0] = path[i],
        [s1, y1] = path[i + 1],
        len = hypot(s1 - s0, y1 - y0),
        n = max(1, ceil(len / 0.06)),
        nx = (-(y1 - y0) / len) * (w / 2),
        ny = ((s1 - s0) / len) * (w / 2);
      const rows = seq(n + 1, (k) => {
        const s = mix(s0, s1, k / n),
          y = mix(y0, y1, k / n);
        return [onFlank(s + nx, y + ny, off), onFlank(s - nx, y - ny, off)];
      });
      S.sheet(m, rows, { two: true, from: [0, 0.8, (F + Z) / 2] });
    }
  }
  // A dark shut line on the bonnet or deck along a path of [s, x].
  function seamTop(path, w = 0.007, m = M.black, two = true) {
    for (let i = 0; i < path.length - 1; i++) {
      const [s0, x0] = path[i],
        [s1, x1] = path[i + 1],
        len = hypot(s1 - s0, x1 - x0),
        n = max(1, ceil(len / 0.06)),
        ns = (-(x1 - x0) / len) * (w / 2),
        nx = ((s1 - s0) / len) * (w / 2);
      const rows = seq(n + 1, (k) => {
        const s = mix(s0, s1, k / n),
          x = mix(x0, x1, k / n);
        return [topAt(s + ns, x + nx, 0.002), topAt(s - ns, x - nx, 0.002)];
      });
      S.sheet(m, rows, { two, from: [0, -5, 0] });
    }
  }
  // A raised or sunk panel on the bonnet: a sheet over [s0, s1] x [-hw(s), hw(s)], lifted by h(s, x).
  function topPatch(m, s0, s1, hw, h, { n = 16, nx = 10, x0 = null } = {}) {
    const f = typeof hw === "function" ? hw : () => hw;
    const rows = seq(n + 1, (i) => {
      const s = mix(s0, s1, i / n);
      return seq(nx + 1, (j) => {
        const x = mix(x0 === null ? -f(s) : x0, f(s), j / nx);
        return topAt(s, x, typeof h === "function" ? h(s, x) : h);
      });
    });
    S.sheet(m, rows, { from: [0, -5, 0] });
  }

  // Trim swept round a wheel arch: profile is [[radial distance from the arch edge, how far proud], ...].
  function archTrim(m, profile, { which = [0, 1], from = 0.02, to = 0.98, n = 36 } = {}) {
    for (const i of which) {
      const a = arches[i],
        rows = [];
      for (let k = 0; k <= n; k++) {
        const phi = mix(from, to, k / n) * PI,
          [s, y] = archPt(a, phi);
        if (y < rocker(s) - 0.04) continue;
        const e = 1e-3,
          p0 = archPt(a, phi - e),
          p1 = archPt(a, phi + e);
        let ns = -(p1[1] - p0[1]),
          ny = p1[0] - p0[0];
        const ln = hypot(ns, ny);
        ns /= ln;
        ny /= ln;
        if (ns * (s - a.c) + ny * (y - r) < 0) (ns = -ns), (ny = -ny);
        rows.push(profile.map(([u, w]) => [flankX(s + ns * max(u, 0), max(y, rocker(s)) + ny * max(u, 0)) + w, y + ny * u, zs(s + ns * u)]));
      }
      S.sheet(m, rows, { two: true, from: [0, r, zs(a.c)] });
    }
  }
  // The dark tub over each wheel.
  function wells() {
    const low = spec.wellLow || ((s) => rocker(s) - 0.06); // how far down the tub hangs
    for (const [i, a] of arches.entries()) {
      if (a.off) continue;
      const xin = abs(v.wheels[i * 2].lx) - 0.2,
        rows = [];
      for (let k = 0; k <= 28; k++) {
        const [sa, y] = archPt(a, (k / 28) * PI),
          s = max(sa, B.s0 + 0.05), // an arch can start ahead of the body
          yy = max(y, low(s));
        rows.push([[flankX(s, max(yy, rocker(s))) - 0.014, yy, zs(s)], [xin, yy + 0.01, zs(s)], [xin, low(s), zs(mix(s, a.c, 0.25))]]);
      }
      S.sheet(M.black, rows, { two: true, inside: true, from: [0.7, r, zs(a.c)] });
    }
  }

  // --- the greenhouse ---------------------------------------------------------------------------------------------
  const belt = (s) => B.shoulder(s);
  const rail = cab ? (typeof cab.rail === "function" ? cab.rail : () => cab.rail) : null;
  // The side of the greenhouse at station s and height y.
  function side(s, y, off = 0) {
    const yb = belt(s),
      yr = rail(clamp(s, cab.a1, cab.b0)),
      t = (y - yb) / (yr - yb);
    return [edgeX(s) - 0.004 - (cab.inset || 0) - cab.tumble * t + off, y, zs(s)];
  }
  // The top edge of the side glass at s: the screen pillar, the roof rail, then the back pillar.
  function sideTop(s) {
    if (s < cab.a1) return mix(belt(cab.a0), rail(cab.a1), clamp((s - cab.a0) / max(1e-3, cab.a1 - cab.a0)));
    if (s > cab.b0) return mix(rail(cab.b0), belt(cab.b1), clamp((s - cab.b0) / max(1e-3, cab.b1 - cab.b0)));
    return rail(s);
  }
  function drawCab() {
    const { a0, a1, b0, b1 } = cab,
      pw = cab.pillarW,
      fm = cab.frame,
      roofM = cab.roofMat || M.roof;
    // roof: rounded edge down to the rail, crowned across
    const st = seq(ceil((b0 - a1) / 0.06) + 1, (i) => mix(a1, b0, i / ceil((b0 - a1) / 0.06)));
    const roofRow = (s, drop = 0, inset = 0) => {
      const yr = rail(s),
        xr = side(s, yr)[0] - inset,
        R = cab.roofR,
        e = smooth(a1, a1 + 0.12, s) * smooth(b0, b0 - 0.1, s), // the roof eases down at its front and back edges
        pts = [[xr + 0.004, yr - 0.03 - drop], [xr + 0.004, yr - drop]];
      for (let k = 1; k <= 5; k++) pts.push([xr - R + R * cos((k / 5) * (PI / 2)), yr + R * sin((k / 5) * (PI / 2)) - drop - (1 - e) * R * 0.5]);
      for (let k = 1; k <= 7; k++) {
        const x = (xr - R) * (1 - k / 7);
        pts.push([x, yr + R + cab.crown * (1 - sq(x / (xr - R))) * (0.4 + 0.6 * e) - drop - (1 - e) * R * 0.5]);
      }
      return pts.map(([x, y]) => [x, y, zs(s)]);
    };
    S.sheet(roofM, st.map((s) => roofRow(s)), { two: true });
    S.sheet(M.cabin, st.map((s) => roofRow(s, 0.03, 0.02).slice(1)), { two: true, inside: true });
    for (const s of [a1, b0]) {
      // close the roof's front and back edges
      const rowA = roofRow(s),
        rowB = roofRow(s, 0.03, 0.02);
      S.sheet(roofM, [rowA.slice(1), rowB.slice(1)], { two: true, from: [0, rail(s), zs((a1 + b0) / 2)] });
    }
    // pillars: bars whose outer faces lie on the side surface
    const post = (m, sA, yA, sB, yB, w, d = 0.05) => {
      const p = side(sA, yA, -d / 2),
        q = side(sB, yB, -d / 2);
      S.bar(m, p, q, d, w, { two: true, bev: 0.008 });
    };
    post(fm, a0 + pw * 0.4, belt(a0) - 0.02, a1 + pw * 0.4, rail(a1), pw);
    if (b1 - b0 > 0.01 || cab.back !== false) post(cab.backFrame || fm, b0 - pw * 0.4, rail(b0), b1 - pw * 0.4, belt(b1) - 0.02, cab.backW || pw);
    for (const [sp, lean = 0, w = 0.06, m = cab.post] of cab.pillars) post(m, sp, belt(sp) - 0.01, sp + lean, rail(sp + lean) - 0.005, w, 0.04);
    // header and sill of the screen, and of the back window
    const across = (m, s, y, w, d, drop = 0) => {
      const x = side(s, y)[0];
      S.box(m, 0, y + drop, zs(s), 2 * x, d, w, { b: 0.01 });
    };
    across(roofM === M.roof && rig.top ? roofM : fm, a1 + 0.02, rail(a1) + 0.005, pw * 0.9, 0.05);
    across(roofM === M.roof && rig.top ? roofM : cab.backFrame || fm, b0 - 0.02, rail(b0) + 0.005, pw * 0.9, 0.05);
    // glass: the screen (bowed), the sides, the back
    const gi = cab.glassIn;
    const pane = (m, sA, yA, sB, yB, bow, n = 8) => {
      const rows = seq(7, (i) => {
        const t = i / 6,
          s = mix(sA, sB, t),
          y = mix(yA, yB, t),
          xs = side(s, y)[0] - 0.02;
        return seq(n + 1, (j) => {
          const x = mix(-xs, xs, j / n);
          return [x, y, zs(s) - bow * (1 - sq(x / xs)) * (0.4 + 0.6 * (1 - t))];
        });
      });
      S.sheet(m, rows, { from: [0, belt(a0), zs((a0 + b1) / 2)] });
    };
    if (cab.screen !== false) pane(M.glass, a0 + gi * 2, belt(a0) - 0.01, a1 + gi * 2, rail(a1) + 0.01, cab.bow);      // screen: false: the rig file draws its own (a living truck's eyes)
    if (cab.back !== false) pane(cab.backGlass || M.privacy, b1 - gi * 2, belt(b1) - 0.01, b0 - gi * 2, rail(b0) + 0.01, -(cab.backBow ?? 0.02));
    const pv = cab.privacy ?? 1e9;
    for (const [m, sA, sB] of cab.sideGlass || [[M.glass, a0, min(pv, b1)], [M.privacy, pv, b1]]) {
      if (sB - sA < 0.05) continue;
      const n = ceil((sB - sA) / 0.08);
      S.sheet(m, seq(n + 1, (i) => {
        const s = mix(sA, sB, i / n),
          yt = sideTop(s);
        return seq(4, (k) => side(s, mix(belt(s) - 0.012, max(belt(s), yt), k / 3), -gi));
      }), { two: true });
    }
    // rubber round the glass at the sill
    const nb = ceil((b1 - a0) / 0.1);
    S.sheet(cab.sill || M.black, seq(nb + 1, (i) => {
      const s = mix(a0 + 0.02, b1 - 0.02, i / nb);
      return [side(s, belt(s) - 0.004, 0.003), side(s, belt(s) + 0.016, 0.004), side(s, belt(s) + 0.018, -gi)];
    }), { two: true });
  }

  // --- the cabin ---------------------------------------------------------------------------------------------------
  // floor, door cards, dash, wheel and seats. rows: [[s of the cushion's front edge, "pair" | "bench"], ...]
  function drawCabin({ s0 = cab?.a0, s1 = cab?.b1, rows = [], dash = true, lhd = true, m = M.leather, wheelY = 0, cargo = null } = {}) {
    const yf = rocker((s0 + s1) / 2) + 0.07;
    const n = ceil((s1 - s0) / 0.1);
    // door cards and the floor
    S.sheet(M.cabin, seq(n + 1, (i) => {
      const s = mix(s0, s1, i / n);
      return seq(5, (k) => {
        const y = mix(yf, belt(s) - 0.004, k / 4);
        return [min(flankX(s, max(y, rocker(s))) - 0.06, edgeX(s) - B.lip + 0.012), y, zs(s)];
      });
    }), { two: true, inside: true, from: [0, 1, zs((s0 + s1) / 2)] });
    S.box(M.cabin, 0, yf - 0.02, zs((s0 + s1) / 2), 2 * (B.plan((s0 + s1) / 2) - 0.06), 0.04, s1 - s0);
    const hw = edgeX(s0 + 0.2) - B.lip;
    if (dash) {
      const yd = belt(s0) - 0.03;
      S.box(M.cabin, 0, mix(yf, yd, 0.5), zs(s0 + 0.02), 2 * hw, yd - yf, 0.06);
      S.box(M.trim, 0, yd - 0.09, zs(s0 + 0.2), 2 * hw, 0.2, 0.36, { b: 0.06, seg: 3 });
      S.box(M.cabin, 0, yd - 0.3, zs(s0 + 0.3), 0.3, 0.36, 0.3, { b: 0.03 });
      const dx = (lhd ? -1 : 1) * hw * 0.5;
      S.box(M.black, dx, yd + 0.02, zs(s0 + 0.26), 0.34, 0.1, 0.16, { b: 0.04, seg: 3 });
      S.steering([dx, yd - 0.02 + wheelY, zs(s0 + 0.5)]);
      S.box(M.black, 0, yd - 0.1, zs(s0 + 0.385), 0.26, 0.15, 0.01, { rx: -0.25 });
    }
    for (const [s, kind, opt = {}] of rows) {
      const w2 = edgeX(s) - B.lip - 0.03;
      if (kind === "bench") S.seat(0, yf, zs(s), { w: 2 * w2 - 0.04, bench: true, m, ...opt });
      else {
        for (const sx of [-1, 1]) S.seat(sx * w2 * 0.54, yf, zs(s), { w: min(0.52, w2 * 0.84), m, ...opt });
        S.box(M.cabin, 0, yf + 0.16, zs(s + 0.1), w2 * 0.24, 0.3, 0.7, { b: 0.03 }); // tunnel and console
        S.rod(M.black, [0, yf + 0.3, zs(s - 0.12)], [0, yf + 0.5, zs(s - 0.16)], 0.012);
        S.ball(M.black, 0, yf + 0.5, zs(s - 0.16), 0.028);
      }
    }
    if (cargo) S.box(M.cabin, 0, yf + cargo[2] / 2, zs((cargo[0] + cargo[1]) / 2), 2 * hw, cargo[2], cargo[1] - cargo[0]);
  }

  // --- underneath --------------------------------------------------------------------------------------------------
  function drawUnder({ rails = true, exhaust = "right", tank = true, skid = M.steel, pipe = M.steel } = {}) {
    const yr = rocker((aF + aR) / 2),
      mid = (aF + aR) / 2;
    // the floor, narrower over the axles
    const fx = (s) => (arches.some((a) => abs(s - a.c) < a.W + 0.02) ? abs(v.wheels[0].lx) - 0.2 : B.plan(s) - 0.05);
    const cuts = [B.s0 + 0.02, ...arches.flatMap((a) => [a.c - a.W - 0.02, a.c + a.W + 0.02]), B.s1 - 0.02].map((s) => max(s, B.s0 + 0.02)); // an arch can start ahead of the body
    for (let i = 0; i < cuts.length - 1; i++) {
      const m = (cuts[i] + cuts[i + 1]) / 2;
      const lift = i === 0 ? v.hApp + 0.03 : i === cuts.length - 2 ? v.hDep + 0.03 : 0;
      if (cuts[i + 1] - cuts[i] > 0.02) S.box(M.black, 0, max(yr, v.hBelly + 0.07, lift) + 0.03, zs(m), 2 * fx(m), 0.03, cuts[i + 1] - cuts[i]);
    }
    if (rails) {
      const x = abs(v.wheels[0].lx) - 0.34;
      const yr2 = max(v.hBelly + 0.1, min(v.hApp, v.hDep) - 0.02);
      for (const sx of [-1, 1]) S.box(M.black, sx * x, yr2, zs(mix(B.s0, B.s1, 0.5)), 0.07, 0.11, B.s1 - B.s0 - 0.16, { b: 0.01 });
      for (const [s, y] of [[B.s0 + 0.12, max(yr2, v.hApp + 0.06)], [aF + 0.42, yr2], [mid + 0.3, yr2], [aR - 0.45, yr2], [B.s1 - 0.12, max(yr2, v.hDep + 0.06)]]) S.box(M.black, 0, y, zs(s), 2 * x, 0.07, 0.07, { b: 0.01 });
    }
    // the belly: gearbox, transfer case and its skid plate, whose underside is the breakover height
    S.box(skid, 0, v.hBelly + 0.008, zs(mid), 0.56, 0.016, 0.62);
    S.box(M.steel, 0, v.hBelly + 0.1, zs(mid - 0.05), 0.3, 0.17, 0.5, { b: 0.05, seg: 3 });
    if (!rig.ev) {
      S.box(M.steel, 0, v.hBelly + 0.14, zs(mid - 0.55), 0.26, 0.22, 0.6, { b: 0.07, seg: 3 });
      // propshafts toward each axle
      S.rod(M.steel, [0.06, v.hBelly + 0.1, zs(mid + 0.2)], [0.03, r + 0.02, zs(aR - 0.16)], 0.032, { n: 10 });
      S.rod(M.steel, [0.14, v.hBelly + 0.1, zs(mid - 0.3)], [0.1, r + 0.02, zs(aF + 0.2)], 0.026, { n: 10 });
    }
    if (tank && !rig.ev) S.box(M.black, -0.32, v.hBelly + 0.16, zs(aR - 0.75), 0.4, 0.2, 0.7, { b: 0.04 });
    if (rig.ev) S.box(M.black, 0, v.hBelly + 0.06, zs(mid), 2 * (B.plan(mid) - 0.16), 0.1, aR - aF - 2 * arches[0].W - 0.1, { b: 0.02 });
    if (exhaust && !rig.ev) {
      const sx = exhaust === "left" ? -1 : 1,
        x = sx * 0.42,
        y = v.hBelly + 0.13;
      S.tube(pipe, [[sx * 0.2, y, zs(aF + 0.5)], [x, y, zs(mid - 0.2)], [x, y, zs(aR - 0.5)], [x + sx * 0.02, r + 0.26, zs(aR)], [x + sx * 0.06, max(v.hDep + 0.1, r + 0.08), zs(aR + 0.45)], [x + sx * 0.1, v.hDep + 0.09, zs(B.s1 - 0.02)]], 0.028, { n: 10, seg: 40 });
      S.box(pipe, x, y, zs(mid + 0.15), 0.2, 0.13, 0.5, { b: 0.05, seg: 3 });
      S.disc(M.chrome, x + sx * 0.1, v.hDep + 0.09, zs(B.s1 + 0.01), 0.034, 0.08, { n: 14 });
    }
  }
  // A bumper: a plan-view bar across the rig. yb is its underside. face is its outer s; depth how far it comes back.
  function bumper(m, end, { yb, h = 0.16, depth = 0.14, hw = B.plan(end === "front" ? B.s0 : B.s1) + 0.02, sweep = 0.06, rad = 0.04, bevel = 0.012, face = null, taper = 0 } = {}) {
    const s = face ?? (end === "front" ? 0 : L),
      dir = end === "front" ? 1 : -1,
      z0 = zs(s);
    const o = [];
    const n = 10;
    for (let i = 0; i <= n; i++) {
      const x = mix(-hw, hw, i / n);
      o.push([x, z0 + dir * sweep * pow(abs(x) / hw, 2.6)]);
    }
    for (let i = n; i >= 0; i--) {
      const x = mix(-hw, hw, i / n) * (1 - taper);
      o.push([x, z0 + dir * (depth + sweep * pow(abs(x) / hw, 2.6) * 0.6)]);
    }
    S.extrude(m, o, h, { plane: "xz", at: yb, bevel });
  }
  // Flat mud flap behind a wheel.
  function flap(i, { w = 0.26, h = 0.3, m = M.black } = {}) {
    const a = arches[i],
      s = a.c + a.W * 0.86;
    S.box(m, abs(v.wheels[i * 2].lx), rocker(s) - h / 2 + 0.04, zs(s), w, h, 0.012, { two: true });
  }

  // A separate front wing (Willys, FJ40): a pressed panel from xin out to xout whose top follows top(s), with a rolled
  // outer edge and a skirt; dark underneath.
  function wing(m, { s0, s1, xin, xout, top, R = 0.04, skirt = 0.06, n = 30, under = M.black } = {}) {
    const row = (s, d = 0) => {
      const y = top(s) - d,
        pts = [[xin, y], [mix(xin, xout - R, 0.5), y + (d ? 0 : 0.004)]];
      for (let k = 0; k <= 4; k++) pts.push([xout - R - d + (R) * sin((k / 4) * (PI / 2)), y - R + R * cos((k / 4) * (PI / 2))]);
      pts.push([xout - d, y - R - skirt]);
      return pts.map(([x, yy]) => [x, yy, zs(s)]);
    };
    const st = seq(n + 1, (i) => mix(s0, s1, i / n));
    S.sheet(m, st.map((s) => row(s)), { two: true, from: [0, 0.3, zs((s0 + s1) / 2)] });
    S.sheet(under, st.map((s) => row(s, 0.012)), { two: true, inside: true, from: [0, 0.3, zs((s0 + s1) / 2)] });
  }
  // Door handles on the body side: [[s, y], ...].
  function handles(list, { m = M.chrome, w = 0.15, h = 0.03 } = {}) {
    for (const [s, y] of list) S.box(m, flankX(s, y) + 0.012, y, zs(s), 0.022, h, w, { b: 0.008, two: true });
  }
  // A roof rack: side rails on feet, cross bars and a mesh floor.
  function rack(s0, s1, { y = null, hw = null, m = M.black, bars = 6, h = 0.09 } = {}) {
    const yy = y ?? rail((s0 + s1) / 2) + cab.roofR + cab.crown + 0.05,
      x = hw ?? side((s0 + s1) / 2, rail((s0 + s1) / 2))[0] - 0.06;
    for (const sx of [-1, 1]) {
      S.box(m, sx * x, yy + h, zs((s0 + s1) / 2), 0.03, 0.03, s1 - s0, { b: 0.01 });
      S.box(m, sx * x, yy, zs((s0 + s1) / 2), 0.025, 0.025, s1 - s0, { b: 0.008 });
      for (let i = 0; i < 4; i++) S.box(m, sx * x, yy - 0.03 + h / 2, zs(mix(s0 + 0.1, s1 - 0.1, i / 3)), 0.03, h + 0.07, 0.045, { b: 0.008 });
    }
    for (const s of [s0, s1]) S.box(m, 0, yy + h, zs(s), 2 * x, 0.03, 0.03, { b: 0.01 });
    for (let i = 0; i < bars; i++) S.box(m, 0, yy, zs(mix(s0, s1, (i + 0.5) / bars)), 2 * x, 0.022, 0.05, { b: 0.006 });
    for (const fx of [-0.5, 0, 0.5]) S.box(m, fx * x, yy + 0.004, zs((s0 + s1) / 2), 0.02, 0.012, s1 - s0, {});
  }

  const ctx = { wing, handles, rack, S, M, rig, v, F, Z, L, r, aF, aR, zs, B, cab, arches, archPt, archY, rocker, bottom, flankX, onFlank, topAt, edgeX, section, stations, patch, seam, seamTop, topPatch, archTrim, wells, side, sideTop, belt, rail, drawCabin, drawUnder, bumper, flap };
  // ctx.part(name, draw): what draw() draws becomes a node of its own inside Body, for the parts the game moves
  // (js/gadgets.js). Call it after everything that belongs to the body itself.
  let bodyNode = null;
  const partNodes = [];
  ctx.part = (name, fn, at = null) => {
    if (!bodyNode) bodyNode = S.flush(S.node("Body"));
    fn();
    const n = S.flush(S.node(name));
    if (at) {
      // the node sits at its pivot, with its solids drawn around it
      n.position.set(...at);
      for (const m of n.children) m.geometry.translate(-at[0], -at[1], -at[2]);
    }
    partNodes.push(n); // joined to Body after the shading is baked, so a part that hides inside the body is not baked dark
    return n;
  };
  if (spec.skin !== false) drawBody();      // skin: false: the rig file draws its own panels and glass (panels.mjs)
  wells();
  if (cab && spec.skin !== false) drawCab();
  spec.draw(ctx);
  const body = S.flush(bodyNode || S.node("Body"));
  // the checks the game's own test makes, said here so a rig file is fixed before the file is written
  body.updateMatrixWorld(true);
  for (const [name, z, y] of [["nose", v.noseZ + 0.05, v.hApp], ["tail", v.tailZ - 0.05, v.hDep], ["belly", (v.b - v.a) / 2, v.hBelly]]) {
    const [hit] = new T.Raycaster(new T.Vector3(0.15, 0, z), new T.Vector3(0, 1, 0)).intersectObject(body);
    if (!hit || abs(hit.point.y - y) > 0.002) console.warn("  !! " + id + " underside at the " + name + ": " + (hit ? hit.point.y.toFixed(3) : "nothing") + " but the driving model has " + y.toFixed(3));
  }
  const bb = new T.Box3().setFromObject(body);
  if (abs(bb.min.z - F) > 0.06 || abs(bb.max.z - Z) > (spec.spareOut || 0.03)) console.warn("  !! " + id + " length: body " + bb.min.z.toFixed(2) + ".." + bb.max.z.toFixed(2) + " but nose and tail are " + F.toFixed(2) + ".." + Z.toFixed(2));
  const wf = spec.wheel || spec.wheels(M);
  await S.save(body, { front: wf, rear: spec.rearWheel || wf, after: (root) => { if (partNodes.length) body.add(...partNodes); if (spec.after) spec.after(root, ctx); } }); // after(root, ctx): last touches to the finished tree
  return ctx;
}
