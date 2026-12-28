// Fittings shared by the rigs drawn from panels (panels.mjs): lamps with a bowl behind the glass, window units, flares
// round a wheel arch, hinges, wipers that lie on the glass, number plates. parts(c) takes the context truck.mjs gives a
// rig file. Used by the Grenadier, the Unimog, the dune buggy and the DB5.
import { T, PI, mix, clamp, seq } from "./detail.mjs";
import { panels, thrifty, grow } from "./panels.mjs";
const { sin, cos, abs, sqrt, min, max, hypot } = Math;
export const AX = [1, 0, 0], UP = [0, 1, 0], FW = [0, 0, -1], BK = [0, 0, 1];

// A lathe about Z whose faces look toward `to` ("front" is -z, "back" +z, "out", "in").
function spun(pts, n, to) {
  const g = new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(a, b)), n).rotateX(PI / 2), p = g.attributes.position, N = g.attributes.normal; let d = 0;
  for (let i = 0; i < p.count; i++) { const l = hypot(p.getX(i), p.getY(i)) || 1e-9, out = (N.getX(i) * p.getX(i) + N.getY(i) * p.getY(i)) / l; d += to === "front" ? -N.getZ(i) : to === "back" ? N.getZ(i) : to === "out" ? out : -out; }
  if (d < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); }
  return g;
}

export function parts(c) {
  const { S, M, v, zs, archPt, arches } = c, K = panels(S); thrifty(S);
  // Solids drawn round the origin facing forward (-z), set down at x, y, z. dir 1 turns them to face back.
  const place = ({ x = 0, y = 0, z = 0, dir = -1, two = true, rx = 0, ry = 0 }) => { const m = new T.Matrix4().makeTranslation(x, y, z).multiply(new T.Matrix4().makeRotationY(ry + (dir > 0 ? PI : 0))).multiply(new T.Matrix4().makeRotationX(rx)); return (mat, g) => (two ? S.both : S.put)(mat, g.applyMatrix4(m)); };

  // A round lamp of radius q: rim, bowl, bulb behind a domed glass. led: a lit ring round the edge. ribs: a fluted glass.
  function lamp(x, y, z, q, { dir = -1, two = true, rim = M.chrome, rimW = 0.0055, glow = M.day, bowl = M.bowl, lens = M.lens, dome = 0.24, ribs = 0, led = null, deep = 0.05, rx = 0, ry = 0, n = 32, shield = true } = {}) {
    const add = place({ x, y, z, dir, two, rx, ry });
    add(rim, new T.TorusGeometry(q + rimW * 0.7, rimW, 6, n).translate(0, 0, 0.002));
    add(bowl, spun(seq(7, (i) => { const t = i / 6; return [q * (0.1 + 0.9 * t), deep * (1 - t * t)]; }), n, "front"));
    add(glow, new T.SphereGeometry(q * 0.22, 12, 9).translate(0, 0, deep * 0.5)); if (shield) add(M.steel, new T.CylinderGeometry(q * 0.2, q * 0.2, 0.004, 16).rotateX(PI / 2).translate(0, 0, deep * 0.14));
    if (led) add(led, new T.TorusGeometry(q * 0.86, q * 0.075, 5, n).translate(0, 0, 0.004));
    const cap = seq(6, (i) => { const a = (i / 5) * (PI / 2); return [q * sin(a), -q * dome * cos(a) + 0.002]; }); cap[0][0] = 1e-4; add(lens, spun(cap, n, "front"));
    for (let i = 0; i < ribs; i++) { const xx = mix(-0.8, 0.8, i / max(1, ribs - 1)) * q; add(bowl, new T.BoxGeometry(0.0012, sqrt(q * q - xx * xx) * 1.6, 0.0014).translate(xx, 0, -q * dome * 0.86 * sqrt(max(0, 1 - (xx / q) ** 2)))); }
  }
  // A small round signal or tail lamp: a black or bright seat, the coloured dome, rings pressed in it.
  function signal(m, x, y, z, q, { dir = 1, two = true, seat = M.trim, dome = 0.4, rx = 0, ry = 0 } = {}) {
    const add = place({ x, y, z, dir, two, rx, ry });
    add(seat, new T.CylinderGeometry(q * 1.18, q * 1.24, 0.014, 26).rotateX(-PI / 2).translate(0, 0, -0.006));
    const cap = seq(7, (i) => { const a = (i / 6) * (PI / 2); return [max(1e-4, q * sin(a)), -0.012 - q * dome * cos(a)]; }); add(m, spun(cap, 24, "front"));
    add(seat, new T.TorusGeometry(q * 1.02, q * 0.09, 5, 24).translate(0, 0, -0.013));
  }
  // A window: its rubber, the pane set back in it, and the dark inner frame.
  function pane(outline, surf, { glass = M.glass, two = true, out = AX, seal = M.seal || M.black, w = 0.014, o = 0.005, lift = 0.003, sink = 0.01, inner = true, gu = 9, gv = 9, sg = null } = {}) {
    K.band(seal, outline, surf, w, o, { two, out, lift, gu: sg ?? gu, gv: sg ?? gv }); K.panel(glass, outline, surf, { two, out, th: 0, r: 0, lift: -sink, gu, gv });
    if (inner) K.band(M.trim, grow(outline, -0.003), surf, 0.012, 0, { two, out, lift: -sink - 0.006, gu: sg ?? gu, gv: sg ?? gv });
  }
  // The edge of wheel arch i, from a to b (0..1 of the way over), moved out by d.
  const archLine = (i, a = 0, b = 1, d = 0, n = 26) => seq(n + 1, (k) => archPt(arches[i], mix(a, b, k / n) * PI)).map(([s, y]) => { if (!d) return [s, y]; const u = [s - arches[i].c, y - v.r], l = hypot(...u); return [s + (u[0] / l) * d, y + (u[1] / l) * d]; });
  // A flare swept round arch i. prof: [[how far out from the arch edge, how far proud of the side], ...]. X(s, y): the side's x.
  function flare(m, i, prof, X, { ymin = [0, 0], from = 0.03, to = 0.97, n = 44, bolts = 0, boltAt = 5 } = {}) {
    const a = arches[i], rows = [];
    for (let k = 0; k <= n; k++) {
      const phi = mix(from, to, k / n) * PI, [s, y] = archPt(a, phi), p0 = archPt(a, phi - 1e-3), p1 = archPt(a, phi + 1e-3); let ns = -(p1[1] - p0[1]), ny = p1[0] - p0[0]; const l = hypot(ns, ny); ns /= l; ny /= l; if (ns * (s - a.c) + ny * (y - v.r) < 0) (ns = -ns), (ny = -ny);
      if (y < ymin[s < a.c ? 0 : 1]) continue; rows.push(prof.map(([u, w]) => [X(s + ns * u, y + ny * u) + w, y + ny * u, zs(s + ns * u)]));
    }
    S.sheet(m, rows, { two: true, from: [0.3, v.r, zs(a.c)] });
    for (const e of [rows[0], rows.at(-1)]) { const g = [], q = e.reduce((t, p) => t.map((x, k) => x + p[k] / e.length), [0, 0, 0]); for (let k = 0; k < e.length - 1; k++) g.push(...q, ...e[k], ...e[k + 1], ...q, ...e[k + 1], ...e[k]); const G = new T.BufferGeometry(); G.setAttribute("position", new T.Float32BufferAttribute(g, 3)); G.computeVertexNormals(); S.both(m, G); }
    for (let k = 0; k < bolts; k++) { const p = rows[Math.round(mix(2, rows.length - 3, k / (bolts - 1)))][boltAt]; S.ball(M.black, p[0], p[1], p[2], 0.007, { two: true, n: 6 }); }
    return rows;
  }
  // An outside hinge on the body side: strap and leaf with the knuckle between them.
  function hinge(m, x, y, s, { h = 0.05, a = 0.08, b = 0.05, bolt = M.steel } = {}) {
    S.box(m, x + 0.005, y, zs(s + a / 2 + 0.006), 0.011, h, a, { b: 0.004, two: true }); S.box(m, x + 0.005, y, zs(s - b / 2 - 0.006), 0.011, h, b, { b: 0.004, two: true }); S.rod(m, [x + 0.012, y - h * 0.62, zs(s)], [x + 0.012, y + h * 0.62, zs(s)], 0.01, { n: 10, two: true });
    for (const d of [a * 0.35, a * 0.85, -b * 0.7]) S.disc(bolt, x + 0.0125, y, zs(s + d), 0.006, 0.004, { axis: "x", n: 8, two: true });
  }
  // A wiper on a screen given as scr(x, y) -> point: spindle, arm, spring cover and blade, all just off the glass.
  function wiper(scr, [x0, y0], [x1, y1], { len = 0.42, lean = 0.12, m = M.black, off = 0.012 } = {}) {
    const q = (x, y, o) => { const p = scr(x, y); return [p[0], p[1] + o * 0.35, p[2] - o]; };
    S.disc(m, ...q(x0, y0, off * 0.6), 0.014, 0.03, { n: 12 }); S.rod(m, q(x0, y0, off + 0.012), q(x1, y1, off + 0.01), 0.0052, { n: 6 }); S.bar(m, q(x0, y0, off + 0.012), q(mix(x0, x1, 0.32), mix(y0, y1, 0.32), off + 0.012), 0.016, 0.012, { bev: 0.003 });
    const h = len / 2, a = q(x1 - lean * h, y1 - h, off), b = q(x1 + lean * h, y1 + h, off), k = seq(5, (i) => q(mix(x1 - lean * h, x1 + lean * h, i / 4), mix(y1 - h, y1 + h, i / 4), off)); for (let i = 0; i < 4; i++) S.bar(m, k[i], k[i + 1], 0.008, 0.014, { bev: 0 }); S.bar(m, q(x1 - lean * h * 0.5, y1 - h * 0.5, off + 0.008), q(x1 + lean * h * 0.5, y1 + h * 0.5, off + 0.008), 0.01, 0.006, { bev: 0 });
  }
  // A number plate with raised characters.
  function plate(m, text, x, y, z, { dir = -1, w = 0.42, h = 0.092, size = 0.06, ink = M.black, gapX = 0.006, frame = null } = {}) { if (frame) S.box(frame, x, y, z - dir * 0.004, w + 0.022, h + 0.022, 0.008, { b: 0.003 }); S.box(m, x, y, z, w, h, 0.006, { b: 0.0025 }); K.letters(ink, text, [x, y, z + dir * 0.003], { size, depth: 0.0015, gapX, right: [dir, 0, 0] }); }
  // Bow shackle or lashing ring hanging from a lug.
  function shackle(m, x, y, z, { q = 0.03, t = 0.0085, lug = M.black, dir = -1 } = {}) { S.box(lug, x, y + 0.01, z - dir * 0.02, 0.022, 0.06, 0.06, { b: 0.005, two: true }); S.ring(m, x, y - q * 0.75, z + dir * 0.006, q, t, { axis: "x", n: 20, two: true }); S.rod(m, [x - 0.024, y + 0.006, z + dir * 0.004], [x + 0.024, y + 0.006, z + dir * 0.004], t * 0.95, { n: 8, two: true }); }
  return { ...K, lamp, signal, pane, archLine, flare, hinge, wiper, plate, shackle, place, spun };
}
export { grow };
