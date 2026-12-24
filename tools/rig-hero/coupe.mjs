// Shared by the closed cars built on loft.mjs (quattro.mjs, deltas4.mjs, gt3rs.mjs, zr1x.mjs): the parts every one of
// them has (painted shell with an optional livery, sills, glass with its surrounds, door shut lines, wheel wells and
// a spoked wheel), so each car's own file holds only its lines and what makes it that car.
import { T, PI, car, mat, tyre } from "./loft.mjs";
const { sin, cos, min, max, abs } = Math;
export { T, PI, mat };

// spec: { mats, lines: { yTop, yDeck, xDeck, plan }, COWL, PEAK, BACK, DECK, shell: {...}, livery(s, y, side) or null,
//   door: [s0, s1] or null, quarter: s (where the door glass ends) or null, rearGlass: true,
//   wheel: { spokes, rimR, rim: material key, widths, tyre: {...}, caliper: material key, deep }, build(ctx) }
export async function coupe(id, spec) {
  const C = car(id, spec.mats || {});
  const { v, F, L, aF, aR, r, M, solid, box, rod, shell, finish } = C;
  const { COWL, PEAK, BACK, DECK } = spec;
  const yBot = (s) => (s < 0.3 ? v.hApp : s < aF + 0.45 ? v.hApp + ((v.hBelly - v.hApp) * (s - 0.3)) / (aF + 0.15) : s < aR - 0.3 ? v.hBelly : s < L - 0.25 ? v.hBelly + ((v.hDep - v.hBelly) * (s - aR + 0.3)) / (L - 0.25 - aR + 0.3) : v.hDep);
  const RA = r + (spec.archGap ?? 0.05);
  const S = shell({ ...spec.lines, yBot, RA, ...(spec.shell || {}) });
  const { surf, normal, patch } = S;
  // A point on the flank at a given height, and a bead run level along the body.
  const atY = (s, y) => { let a = 2, b = 5.2; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (surf(s, m)[1] < y) a = m; else b = m; } return surf(s, (a + b) / 2); };
  const level = (m, y, s0, s1, rad, out = 0.004, skip = null) => { for (const sx of [1, -1]) { let last = null; for (let i = 0; i <= 80; i++) { const s = s0 + ((s1 - s0) * i) / 80; if (skip && skip(s)) { last = null; continue; } const q = atY(s, y), p = [sx * (q[0] + out), q[1], q[2]]; if (last) rod(m, last, p, rad, 6); last = p; } } };
  // A painted band on the flank between two heights (numbers or functions of s), lying just proud of the body.
  const band = (m, y0, y1, s0, s1, skip = null, out = 0.003) => { const f0 = typeof y0 === "function" ? y0 : () => y0, f1 = typeof y1 === "function" ? y1 : () => y1, n = 90;
    for (const sx of [1, -1]) for (let i = 0; i < n; i++) { const a = s0 + ((s1 - s0) * i) / n, b = s0 + ((s1 - s0) * (i + 1)) / n; if (skip && (skip(a) || skip(b))) continue;
      const P = (s, y) => { const q = atY(s, y); return [sx * (q[0] + out), q[1], q[2]]; }, quad = [P(a, f0(a)), P(b, f0(b)), P(b, f1(b)), P(a, f1(a))];
      C.K.flat(m, quad); C.K.flat(m, quad.slice().reverse()); } };
  const inArch = (s) => abs(s - aF) < RA + 0.04 || abs(s - aR) < RA + 0.04;

  if (spec.livery) { M.livery = mat("Paint", 0xffffff, 0.3, 0.36, { clearcoat: 0.8, clearcoatRoughness: 0.2 }); patch(M.livery, 0, L, 2, 8, 0, [1, -1], 170, 30, spec.livery); }
  else patch(M.paint, 0, L, 2, 8, 0, [1, -1], 170, 30);
  patch(M.trim, 0, L, 0, 2, 0, [1, -1], 120, 4);
  S.caps(spec.livery ? M.paint : M.paint, spec.livery ? M.paint : M.paint);
  // glass
  patch(M.trim, COWL + 0.02, PEAK + 0.02, 6.0, 8, 0.003, [1, -1], 14, 10);
  patch(M.glass, COWL + 0.06, PEAK - 0.02, 6.1, 8, 0.007, [1, -1], 14, 10);
  const q = spec.quarter;
  patch(M.trim, COWL + 0.2, BACK - 0.02, 5.08, 6.0, 0.003, [1, -1], 20, 6);
  if (q) { patch(M.glass, COWL + 0.26, q - 0.03, 5.18, 5.92, 0.007, [1, -1], 16, 6); patch(M.glass, q + 0.03, BACK - 0.08, 5.18, 5.92, 0.007, [1, -1], 8, 6); }
  else patch(M.glass, COWL + 0.26, BACK - 0.08, 5.18, 5.92, 0.007, [1, -1], 20, 6);
  if (spec.rearGlass !== false) { patch(M.trim, BACK + 0.02, DECK - 0.02, 6.0, 8, 0.003, [1, -1], 14, 10); patch(M.glass, BACK + 0.06, DECK - 0.06, 6.1, 8, 0.007, [1, -1], 14, 10); }
  if (spec.door) { const [d0, d1] = spec.door; for (const s of [d0, d1]) patch(M.cabin, s, s + 0.008, 2.3, 5.05, 0.002, [1, -1], 1, 16); patch(M.cabin, d0, d1, 2.3, 2.32, 0.002, [1, -1], 20, 1); }
  // dark wells behind the wheels
  box(M.cabin, 0, r + 0.02, F + aF, 2 * (v.wheels[1].lx - 0.14), r * 1.2, 2 * RA - 0.04);
  box(M.cabin, 0, r + 0.02, F + aR, 2 * (v.wheels[3].lx - 0.16), r * 1.2, 2 * RA - 0.04);
  const ctx = { ...C, S, surf, normal, patch, atY, level, band, inArch, RA, yBot, spec };
  if (spec.build) spec.build(ctx);
  const W = spec.wheel || {};
  function wheel(tw) {
    const rr = W.rimR || 0.66, { h } = tyre(C.K, M, r, tw, { blocks: 60, lug: 0, rimR: rr, ...(W.tyre || {}) });
    const la = (m, pts, n = 48) => solid(m, new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(r * a, h * b)), n).rotateZ(-PI / 2));
    const rim = M[W.rim || "rim"], face = W.deep ? 0.35 : 0.7;
    la(rim, [[rr, 0.98], [rr + 0.03, 1.0], [rr + 0.035, 0.9], [rr - 0.01, 0.84], [rr - 0.01, -0.95], [rr + 0.03, -1.0], [rr, -0.98], [rr - 0.04, -0.9], [rr - 0.04, face], [rr, 0.98]]);
    const n = W.spokes || 5, sw = W.spokeW || 0.09;
    for (let i = 0; i < n; i++) { const a = (i * 2 * PI) / n; solid(rim, new T.BoxGeometry(0.02, r * (rr - 0.14), r * sw).translate(h * (face - 0.02), r * (0.14 + (rr - 0.14) / 2), 0).rotateX(a)); }
    if (W.dish) la(rim, [[rr - 0.04, face], [0.2, face - 0.05], [0, face - 0.05]], 32); // a solid dished face behind the spokes
    la(rim, [[0.17, face - 0.04], [0.15, face + 0.04], [0, face + 0.04]], 20);
    for (let i = 0; i < 5; i++) { const a = (i * 2 * PI) / 5; solid(M.chrome, new T.CylinderGeometry(0.01, 0.01, 0.02, 6).rotateZ(PI / 2), h * (face + 0.05), r * 0.1 * cos(a), r * 0.1 * sin(a)); }
    la(M.disc, [[rr - 0.08, 0.2], [rr - 0.08, 0.08], [0.2, 0.08], [0.2, 0.2], [rr - 0.08, 0.2]], 32);
    if (W.caliper) solid(M[W.caliper], new T.BoxGeometry(tw * 0.22, r * 0.3, r * 0.14).translate(h * 0.3, r * (rr - 0.2), 0).rotateX(0.5));
  }
  await finish(wheel, { widths: W.widths || [0.24, 0.24] });
}
