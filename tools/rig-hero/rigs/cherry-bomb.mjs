// node tools/rig-hero/rigs/cherry-bomb.mjs : builds client/games/rig-hero/models/cherry-bomb.glb.
// Cherry Bomb, No. 7: this game's own living race car. A red stock car (long bonnet, low roof, short deck with a blade
// spoiler) whose windscreen is its eyes and whose front valance is its mouth. The body, the white and gold sweep,
// the number, the name and the makers' stickers are all this game's own designs.
// In the file: the whites of the eyes are part of the body (material Eye); EyeL and EyeR (iris, pupil and glint) are
// nodes js/alive.js slides about the screen; Lids and Mouth are the face at rest, which js/alive.js replaces with a
// face that moves. The numbers alive.js needs are printed at the end: paste them into `face` in js/rigs.js.
import { truck, curve, line, mix, seq, rect, fillet, circle, T, PI } from "../truck.mjs";
import { letters } from "./ford-bits.mjs";
const L = 4.89,
  a0 = 1.72,
  a1 = 2.5,
  b0 = 3.08,
  b1 = 4.1;
const face = {};
await truck("cherry-bomb", {
  mats: (mat, led) => ({
    paint: mat("Paint", 0xd3121a, 0.3, 0.28, { clearcoat: 1, clearcoatRoughness: 0.05 }),
    rim: mat("Rim", 0xe8b21a, 0.7, 0.3),
    white: mat("White", 0xf4f2ea, 0.2, 0.35, { clearcoat: 0.8 }),
    gold: mat("Gold", 0xe8b21a, 0.6, 0.3, { clearcoat: 0.6 }),
    eye: mat("Eye", 0xfbfbf7, 0, 0.18, { clearcoat: 1, clearcoatRoughness: 0.04 }),
    iris: mat("Iris", 0x3f8f3a, 0.1, 0.25, { clearcoat: 1 }),
    iris2: mat("IrisRing", 0x1f5a24, 0.1, 0.3, { clearcoat: 1 }),
    pupil: mat("Pupil", 0x070707, 0, 0.2, { clearcoat: 1 }),
    mouth: mat("MouthIn", 0x2a0508, 0, 0.7),
    teeth: mat("Teeth", 0xf6f4ee, 0, 0.3, { clearcoat: 0.6 }),
    cage: mat("Cage", 0x9a9da1, 0.7, 0.4),
    caliper: mat("Caliper", 0xe8b21a, 0.3, 0.4),
    dk1: mat("StickerBlue", 0x1c4fb8, 0.1, 0.4),
    dk2: mat("StickerGreen", 0x1f8a46, 0.1, 0.4),
    dk3: mat("StickerOrange", 0xf07a12, 0.1, 0.4),
  }),
  body: {
    s0: 0.14,
    s1: 4.82,
    plan: curve([[0.14, 0.86], [0.4, 0.94], [0.95, 0.975], [1.8, 0.965], [2.8, 0.965], [3.74, 0.975], [4.5, 0.95], [4.82, 0.9]]),
    shoulder: curve([[0.14, 0.66], [0.5, 0.74], [0.95, 0.8], [a0, 0.86], [2.6, 0.895], [3.4, 0.915], [b1, 0.93], [4.82, 0.93]]),
    top: curve([[0.14, 0.68], [0.5, 0.775], [0.95, 0.835], [a0, 0.885], [2.6, 0.9], [b1 - 0.1, 0.95], [b1 + 0.1, 0.955], [4.82, 0.945]]),
    rocker: 0.17,
    waist: 0.62,
    tuck: 0.09,
    tumble: 0.035,
    rs: 0.085,
    crownP: 2.6,
  },
  arch: { W: 0.41, H: 0.4, n: 2.2 },
  cab: (M) => ({ a0, a1, b0, b1, rail: curve([[a1, 1.215], [2.8, 1.225], [b0, 1.2]]), crown: 0.03, roofR: 0.055, tumble: 0.19, inset: 0.03, bow: 0, backBow: 0.04, frame: M.black, roofMat: M.paint, backFrame: M.paint, pillars: [[3.0, 0.1, 0.06, M.black]], pillarW: 0.06, backW: 0.16, privacy: 9, sideGlass: [[M.glass, a0, 3.34]] }),
  wheels: (M) => ({ tw: 0.3, rimR: 0.56, tread: "slick", face: "steel", n: 5, dish: 0.5, lugs: 5, cap: M.rim, capR: 0.2 }),
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, bumper, patch, topAt, side, sideTop, belt, rail, part, F, B, cab } = c;
    S.sheet(M.paint, seq(13, (i) => { const s = mix(3.3, b1 - 0.01, i / 12); return seq(4, (k) => side(s, mix(belt(s) - 0.005, sideTop(s) + 0.012, k / 3), 0.006)); }), { two: true });
    // --- the livery: a white sweep edged in gold that rises to the tail, the number, the name, the stickers
    const roofY = (s, x) => rail(s) + 0.055 + 0.03 * (1 - (x / 0.6) ** 2) * 0.8;
    const lo = (s) => 0.2 + 0.0 * s,
      hi = (s) => 0.3 + 0.14 * Math.pow(Math.max(0, (s - 0.9) / 3.9), 1.6);
    for (const [u0, u1] of [[1.42, 3.26], [4.24, 4.8]]) {
      patch(M.white, u0, u1, lo, hi, { off: 0.004, ny: 3 });
      patch(M.gold, u0, u1, hi, (s) => hi(s) + 0.028, { off: 0.005, ny: 1 });
    }
    patch(M.white, 0.16, 0.52, lo, hi, { off: 0.004, ny: 3 });
    patch(M.gold, 0.16, 0.52, hi, (s) => hi(s) + 0.028, { off: 0.005, ny: 1 });
    for (const sx of [-1, 1]) {
      // number roundel on the door, name over the rear wheel, a column of makers' stickers behind the front wheel
      S.disc(M.white, sx * (flankX(2.72, 0.66) + 0.004), 0.66, zs(2.72), 0.21, 0.006, { axis: "x", n: 36 });
      S.ring(M.gold, sx * (flankX(2.72, 0.66) + 0.007), 0.66, zs(2.72), 0.21, 0.008, { axis: "x", n: 36 });
      letters(S, M.pupil, "7", sx * (flankX(2.72, 0.66) + 0.008), 0.54, zs(2.72), 0.24, { side: sx, depth: 0.004 });
      letters(S, M.white, "CHERRY", sx * (flankX(3.9, 0.8) + 0.004), 0.795, zs(3.92), 0.055, { side: sx, gap: 0.4, depth: 0.004 });
      letters(S, M.gold, "BOMB", sx * (flankX(3.9, 0.72) + 0.004), 0.715, zs(3.92), 0.055, { side: sx, gap: 0.4, depth: 0.004 });
      [M.dk1, M.white, M.dk3, M.dk2, M.gold, M.dk1].forEach((m, i) => S.box(m, sx * (flankX(1.56, 0.74 - i * 0.055) + 0.004), 0.74 - i * 0.055, zs(1.56 + (i % 2) * 0.02), 0.004, 0.04, 0.13 + (i % 3) * 0.02));
      // the door is welded shut on a stock car: a shut line all the same, the fuel filler, the side pipes, jack posts
      if (sx < 0) S.disc(M.cage, -(flankX(3.74, 0.8) + 0.004), 0.8, zs(3.6), 0.045, 0.008, { axis: "x", n: 16 });
      for (const k of [0, 1]) S.rod(M.chrome, [sx * 0.9, 0.2, zs(2.5 + k * 0.12)], [sx * 1.0, 0.2, zs(2.56 + k * 0.12)], 0.032, { n: 12 });
      S.box(M.black, sx * 0.975, 0.185, zs(2.3), 0.05, 0.035, 1.5, { b: 0.01 });
      for (const s of [1.7, 3.05]) S.rod(M.cage, [sx * 0.97, 0.2, zs(s)], [sx * 0.99, 0.2, zs(s)], 0.02);
      // roof flaps, the gutter strips
      S.box(M.black, sx * 0.3, roofY(3.0, 0.3), zs(3.0), 0.3, 0.004, 0.16);
      S.box(M.paint, sx * 0.3, roofY(3.0, 0.3) + 0.003, zs(3.0), 0.28, 0.004, 0.14);
      S.box(M.black, sx * 0.55, roofY(2.8, 0.55) + 0.004, zs(2.8), 0.012, 0.012, 0.5);
    }
    seam([[1.5, 0.2], [1.5, 0.85]], 0.006);
    seam([[3.34, 0.22], [3.34, 0.9]], 0.006);
    seamTop([[0.2, 0.74], [1.68, 0.8]], 0.007);
    // bonnet: pins, a low bulge, the cowl intake at the foot of the eyes
    const hw = (s) => mix(0.3, 0.42, (s - 0.4) / 1.2);
    c.topPatch(M.paint, 0.4, 1.66, hw, (s, x) => 0.03 * (1 - Math.pow(Math.abs(x) / hw(s), 4)) * Math.min(1, (s - 0.4) / 0.4) * Math.min(1, (1.66 - s) / 0.1), { n: 16, nx: 12 });
    const lift = (s, x) => 0.03 * (1 - Math.pow(Math.abs(x) / hw(s), 4)) * Math.min(1, (s - 0.4) / 0.4) * Math.min(1, (1.66 - s) / 0.1);
    for (const [m, w, o] of [[M.gold, 0.15, 0.003], [M.white, 0.12, 0.005]]) c.topPatch(m, 0.46, 1.6, () => w, (s, x) => lift(s, x) + o, { n: 16, nx: 4 });
    for (const sx of [-1, 1]) for (const s of [0.36, 1.5]) { S.disc(M.cage, sx * 0.6, topAt(s, 0.6)[1] + 0.006, zs(s), 0.022, 0.008, { axis: "y", n: 12 }); S.rod(M.cage, [sx * 0.6, topAt(s, 0.6)[1], zs(s)], [sx * 0.6, topAt(s, 0.6)[1] + 0.03, zs(s)], 0.005); }
    S.box(M.black, 0, 0.872, zs(a0 - 0.05), 1.4, 0.012, 0.07, { b: 0.004 });
    // --- the eyes: the whole screen is the white, standing just proud of the glass
    const sA = a0 + 0.028, yA = belt(a0) - 0.01, sB = a1 + 0.028, yB = rail(a1) + 0.01,
      len = Math.hypot(yB - yA, sB - sA), ty = (yB - yA) / len, tz = (sB - sA) / len, // along the screen, bottom to top
      out = 0.007; // proud of the glass, along the screen's outward normal (up and forward)
    const onScreen = (t, x) => [x, mix(yA, yB, t) + out * tz, zs(mix(sA, sB, t)) - out * ty];
    const half = (t) => side(mix(sA, sB, t), mix(yA, yB, t))[0] - 0.024;
    S.sheet(M.eye, seq(9, (i) => seq(13, (j) => onScreen(i / 8, mix(-half(i / 8), half(i / 8), j / 12)))), { from: [0, 0.6, zs(3)] });
    S.sheet(M.black, seq(2, (i) => seq(2, (j) => onScreen(i, mix(-0.012, 0.012, j)).map((q, k) => (k === 1 ? q + 0.002 * tz : k === 2 ? q - 0.002 * ty : q)))), {}); // the centre post
    Object.assign(face, { p0: [+(yA + out * tz).toFixed(4), +(zs(sA) - out * ty).toFixed(4)], p1: [+(yB + out * tz).toFixed(4), +(zs(sB) - out * ty).toFixed(4)], xb: +half(0).toFixed(3), xt: +half(1).toFixed(3) });
    // --- the face of the car: a deep valance (the mouth lives in it), brake ducts at its corners, the splitter
    // One lofted panel from the splitter to the bonnet's lip: swept back at the corners, leaning back at the top.
    const nose = { yb: v.hApp, h: +(B.top(B.s0) - v.hApp - 0.004).toFixed(4), z: +zs(0).toFixed(4), hw: 0.875, sweep: 0.17, lean: 0.14 };
    const nz = (x, y) => { const u = Math.pow(Math.min(1, Math.abs(x) / nose.hw), 2.6), t = (y - nose.yb) / nose.h; return nose.z + nose.sweep * u + nose.lean * t * t * (1 - u); };
    S.sheet(M.paint, seq(13, (i) => seq(33, (j) => { const x = mix(-nose.hw, nose.hw, j / 32), y = nose.yb + nose.h * (i / 12); return [x, y, nz(x, y)]; })), { from: [0, 0.4, 0] });
    S.box(M.black, 0, v.hApp + 0.01, zs(0.12), 1.86, 0.02, 0.4, { b: 0.006 });
    const slope = (x) => Math.atan((nz(x + 0.01, 0.3) - nz(x - 0.01, 0.3)) / 0.02);
    for (const sx of [-1, 1]) {
      // brake ducts low at the corners, lamp stickers above them (a stock car's lamps are stickers), splitter stays
      const xd = sx * 0.66, yd = v.hApp + 0.1, yl = v.hApp + 0.36;
      S.box(M.black, xd, yd, nz(xd, yd) - 0.002, 0.2, 0.07, 0.016, { b: 0.006, ry: -slope(xd) });
      S.mesh(M.cage, xd, yd, nz(xd, yd) - 0.011, 0.18, 0.05, 6, 3, { t: 0.004, d: 0.004, back: null });
      S.box(M.black, sx * 0.64, yl, nz(sx * 0.64, yl) - 0.001, 0.3, 0.1, 0.012, { b: 0.005, ry: -slope(sx * 0.64), rx: 0.12 });
      S.box(M.day, sx * 0.64, yl, nz(sx * 0.64, yl) - 0.007, 0.26, 0.068, 0.008, { b: 0.003, ry: -slope(sx * 0.64), rx: 0.12 });
      S.rod(M.cage, [sx * 0.5, v.hApp + 0.02, zs(-0.06)], [sx * 0.5, v.hApp + 0.12, nz(sx * 0.5, v.hApp + 0.12)], 0.006);
      S.ring(M.cage, sx * 0.24, v.hApp + 0.045, zs(0) - 0.012, 0.022, 0.007, { axis: "x", n: 12 });
    }
    face.mouth = { y: +(v.hApp + 0.2).toFixed(3), w: 0.4, nose };
    // --- the tail: deck, blade spoiler on its stays, lamp stickers, the name, the tow loop
    const zr = zs(4.82);
    S.box(M.paint, 0, 0.6, zr - 0.012, 1.8, 0.62, 0.02);
    S.box(M.black, 0, 1.03, zs(4.76), 1.7, 0.17, 0.012, { rx: -0.45 });
    for (const x of [-0.6, -0.2, 0.2, 0.6]) S.box(M.cage, x, 0.99, zs(4.7), 0.012, 0.1, 0.1, { rx: -0.45 });
    for (const sx of [-1, 1]) {
      S.box(M.black, sx * 0.66, 0.8, zr + 0.002, 0.4, 0.1, 0.01, { b: 0.004 });
      S.box(M.tail, sx * 0.66, 0.8, zr + 0.009, 0.36, 0.07, 0.006);
    }
    letters(S, M.white, "CHERRY", -0.0, 0.62, zr + 0.004, 0.07, { dir: 1, gap: 0.45, depth: 0.004 });
    letters(S, M.gold, "BOMB", 0, 0.5, zr + 0.004, 0.07, { dir: 1, gap: 0.45, depth: 0.004 });
    bumper(M.paint, "rear", { yb: v.hDep, h: 0.22, depth: 0.14, hw: 0.9, sweep: 0.06, bevel: 0.03 });
    S.ring(M.cage, 0.3, v.hDep + 0.05, zs(L) - 0.02, 0.026, 0.009, { axis: "x", n: 12 });
    // --- inside: one seat, the cage, the window net, the dash
    c.drawCabin({ rows: [], m: M.black });
    S.seat(-0.36, 0.22, zs(2.66), { w: 0.5, m: M.black, back: 0.5 });
    for (const sx of [-1, 1]) {
      S.tube(M.cage, [[sx * 0.74, 0.26, zs(3.36)], [sx * 0.66, 1.16, zs(3.3)], [sx * 0.56, 1.2, zs(2.56)], [sx * 0.72, 0.8, zs(1.86)], [sx * 0.76, 0.26, zs(1.8)]], 0.022, { n: 8 });
      S.rod(M.cage, [sx * 0.76, 0.5, zs(1.84)], [sx * 0.76, 0.5, zs(3.34)], 0.02);
      S.rod(M.cage, [sx * 0.78, 0.72, zs(1.86)], [sx * 0.76, 0.6, zs(3.34)], 0.02);
      S.rod(M.cage, [sx * 0.66, 1.16, zs(3.3)], [sx * 0.5, 0.4, zs(4.0)], 0.02);
    }
    S.rod(M.cage, [-0.66, 1.16, zs(3.3)], [0.66, 1.16, zs(3.3)], 0.022);
    S.rod(M.cage, [-0.56, 1.2, zs(2.56)], [0.56, 1.2, zs(2.56)], 0.022);
    S.rod(M.cage, [-0.66, 1.16, zs(3.3)], [0.74, 0.26, zs(3.36)], 0.02);
    for (let i = 0; i < 5; i++) S.rod(M.dk3, [-0.74 + i * 0.012, 0.92 + i * 0.07, zs(2.2)], [-0.74 + i * 0.012, 0.92 + i * 0.07, zs(3.0)], 0.006, { n: 5 });
    for (let i = 0; i < 6; i++) S.rod(M.dk3, [-0.74, 0.9, zs(2.2 + i * 0.16)], [-0.7, 1.2, zs(2.26 + i * 0.13)], 0.006, { n: 5 });
    c.drawUnder({ exhaust: false, tank: false, rails: false });
    // --- the face at rest (js/alive.js hides these two and draws a face that moves)
    part("Lids", () => {
      for (const sx of [-1, 1]) S.sheet(M.paint, seq(2, (i) => seq(2, (j) => { const t = 1 - i * 0.2, x = sx * mix(0.014, half(t), j); return onScreen(t, x).map((q, k) => (k === 1 ? q + 0.004 * tz : k === 2 ? q - 0.004 * ty : q)); })), { flat: true });
    });
    part("Mouth", () => {
      const m = face.mouth, n = 20;
      const row = (k, dz) => seq(n + 1, (i) => { const u = (i / n) * 2 - 1, x = u * m.w, yc = m.y + 0.07 * u * u - 0.03, hh = 0.012 + 0.02 * Math.sqrt(1 - u * u * 0.96); return [x, yc + k * hh, nz(x, yc + k * hh) - 0.004 + dz]; });
      S.sheet(M.mouth, [row(-1, 0), row(1, 0)], { flat: true });
    });
  },
  after(root, { M }) {
    // The eyes: each a node at its place on the screen, turned to lie in it. Local x is across the car, local y up
    // the screen; js/alive.js slides the node in those two directions.
    const body = root.getObjectByName("Body"),
      [y0, z0] = face.p0, [y1, z1] = face.p1,
      th = Math.atan2(z1 - z0, y1 - y0);
    for (const [name, sx] of [["EyeL", -1], ["EyeR", 1]]) {
      const g = Object.assign(new T.Group(), { name });
      const disc = (m, rad, z, x = 0, y = 0) => { const d = new T.Mesh(new T.CircleGeometry(rad, 40), m); d.position.set(x, y, z); d.scale.y = 1.35; g.add(d); };
      for (const m of [M.iris2, M.iris, M.pupil, M.eye]) m.side = T.DoubleSide;
      disc(M.iris2, 0.15, -0.002);
      disc(M.iris, 0.128, -0.003);
      disc(M.pupil, 0.066, -0.004);
      disc(M.eye, 0.026, -0.005, 0.05, 0.075);
      g.position.set(sx * face.xb * 0.47, mix(y0, y1, 0.46), mix(z0, z1, 0.46));
      g.rotation.x = th;
      body.add(g);
    }
    face.eyeX = +(face.xb * 0.47).toFixed(3);
    console.log("face: " + JSON.stringify(face));
  },
});
