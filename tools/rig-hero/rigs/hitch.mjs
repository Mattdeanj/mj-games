// node tools/rig-hero/rigs/hitch.mjs : builds client/games/rig-hero/models/hitch.glb.
// Tow Mater. Preserve the original rig key and working attachment points.
// Run hitch-art.mjs first when changing the paint or signage.
// Prints the face anchors for FACE_HITCH in js/rigs.js; the screen and nose surfaces are js/wrecker-face.js.
import { truck, curve, line, mix, seq, T, PI } from "../truck.mjs";
import { chinY, incisors, lipY, noseZ, screenDepth, screenSlope } from "../../../client/games/rig-hero/js/wrecker-face.js";
import { vinyl, embedArt } from "./stock-art.mjs";
const art = vinyl({ roughness: 0.86 });
const SIGN = [0, 640, 748, 340],
  PLATE = [754, 656, 276, 150],
  BOARD = [1044, 644, 1000, 376];
const grid = (n, m, f) => seq(n + 1, (i) => seq(m + 1, (j) => f(i / n, j / m)));
const bez = (a, b, c, t) => a * (1 - t) * (1 - t) + 2 * b * t * (1 - t) + c * t * t;
const face = { shape: "wrecker" };
const a0 = 1.78,
  a1 = 1.94,
  b0 = 3.0,
  b1 = 3.1,
  RAIL = 2.09,
  deckA = 3.2,
  deckB = 5.2,
  DECK = 1.16, // the wrecker body behind the cab, and the height of its deck
  TIP = [0, 2.35, 5.5],
  CABLE = 0.86; // the boom's tip (x, y, s) and how much line hangs from it at rest
const edge = [
  [3.173, 1.32],
  [3.225, 1.479],
  [3.376, 1.498],
  [3.59, 1.467],
  [3.72, 1.359],
  [4.886, 1.35],
  [5.04, 1.324],
  [5.16, 1.265],
  [5.2, 1.146],
];
await truck("hitch", {
  prepareGLB: (glb) => embedArt(glb, new URL("hitch-art.png", import.meta.url)),
  spareOut: 0.05,
  mats: (mat, led) => ({
    paint: mat("Paint", 0xb06b4b, 0.16, 0.76, { clearcoat: 0.55, clearcoatRoughness: 0.72 }),
    oxide: mat("Oxide", 0xffffff, 0.22, 0.76),
    patina: mat("Patina", 0xffffff, 0.14, 0.8),
    roof: mat("Roof", 0x743f30, 0.19, 0.7),
    rim: mat("Rim", 0x533a33, 0.45, 0.66),
    eye: mat("Eye", 0xf7f5ee, 0, 0.4, { emissive: 0x565343, emissiveIntensity: 0.9 }), // a little light of their own, and no baked shade from the visor
    day: led("Daylight", 0xffdfa1, 0.54),
    iris: mat("Iris", 0xa5b950, 0.1, 0.36),
    outer: mat("IrisRing", 0x34341d, 0.05, 0.4),
    pupil: mat("Pupil", 0x050403, 0, 0.5),
    teeth: mat("Teeth", 0xffedbd, 0, 0.42, { emissive: 0x302311, emissiveIntensity: 0.66 }),
    mouth: mat("MouthIn", 0x2b0d0a, 0, 0.7),
    boom: mat("Boom", 0x653c2e, 0.5, 0.5),
    deck: mat("Deck", 0x5d6065, 0.65, 0.5),
    cable: mat("Cable", 0x8c8f93, 0.8, 0.4),
    hook: mat("Hook", 0x725044, 0.4, 0.45),
    beacon: led("Beacon", 0xff8a10, 1.3),
  }),
  panelMat: "patina",
  openNose: true,
  body: {
    open: [
      [0.145, 1.73],
      [3.173, 5.199],
    ],
    lip: 0.245,
    s0: 0.214,
    s1: deckB,
    plan: curve([
      [0.12, 0.93],
      [0.5, 0.985],
      [1.0, 1.0],
      [b1, 1.0],
      [deckA, 1.0],
      [deckB, 0.99],
    ]),
    shoulder: curve([[0.12, 1.285], [0.7, 1.3], [a0 - 0.1, 1.28], [a0, 1.3], [b1, 1.3], ...edge]),
    top: curve([
      [0.12, 1.29],
      [0.7, 1.31],
      [a0 - 0.1, 1.31],
      [a0, 1.3],
      [b1, 1.3],
      [b1 + 0.1, DECK],
      [deckB, DECK],
    ]),
    rocker: line([
      [0.12, 0.48],
      [1.5, 0.5],
      [b1, 0.5],
      [b1 + 0.06, 0.62],
      [deckB, 0.62],
    ]),
    waist: 0.6,
    tuck: 0.05,
    tumble: 0.025,
    rs: 0.115,
    crownP: 2.6,
    flankSteps: 8, crownSteps: 3, cornerSteps: 4, step: 0.054,
    crease: [{ y: () => 0.97, d: 0.012, w: 0.035 }],
  },
  kinks: [b1 + 0.05],
  arch: { W: 0.57, H: 0.53, n: 2.18 },
  cab: (M) => ({
    a0,
    a1,
    b0,
    b1,
    rail: RAIL,
    crown: 0.055,
    roofR: 0.09,
    tumble: 0.09,
    pillars: [],
    pillarW: 0.085,
    privacy: 9,
    screen: false,
    backBow: 0,
  }),
  wheel: { tw: 0.242, rimR: 0.57, tread: "road", face: "steel", n: 6, dish: 0.5, lugs: 8, capR: 0.13 },
  draw(c) {
    const { S, M, v, F, zs, flankX, topAt, bottom, seam, seamTop, archTrim, bumper, handles, patch, part, r, aR } = c;
    const sheet = (m, n, k, f, from) => S.sheet(m, grid(n, k, f), from ? { from } : {});
    const flank = (sx, s, y, d = 0.005) => [sx * (flankX(s, y) + d), y, zs(s)];
    // ---- his nose: a smooth panel where a grille would be (the mouth is drawn on it), rolled back to the bonnet ----
    const NZ = zs(0.02),
      nose = (x, y, d = 0) => [x, y, noseZ(NZ, x, y) - d];
    const NW = 0.895,
      NY0 = 0.463,
      NY1 = 1.015;
    sheet(M.oxide, 14, 30, (t, u) => nose((2 * u - 1) * NW, mix(NY0, NY1, t)), [0, 0.9, zs(1)]);
    sheet(
      M.oxide,
      6,
      30,
      (t, u) => {
        const x = (2 * u - 1) * NW,
          p = nose(x, NY1);
        return [x, NY1 + 0.03 * Math.sin(t * PI), mix(p[2], zs(0.21), t)];
      },
      [0, 0.9, zs(1)],
    );
    for (const sx of [-1, 1]) {
      // and round each side onto the wings
      sheet(
        M.oxide,
        5,
        14,
        (t, u) => {
          const y = mix(NY0, NY1 + 0.03, u),
            p = nose(sx * NW, Math.min(y, NY1)),
            s = 0.214,
            q = [sx * flankX(s, Math.min(y, 1.05)), y, zs(s)];
          return [bez(p[0], q[0], q[0], t), y, bez(p[2], p[2], q[2], t)];
        },
        [0, 0.9, zs(1)],
      );
    }
    face.mouth = { y: 0.777, nose: { z: +NZ.toFixed(5) } };
    // Recessed radiator and the open engine bay.
    S.box(M.cabin, 0, 1.108, zs(0.205), 1.34, 0.156, 0.083, { b: 0.032 });
    for (let j = 0; j < 3; j++) S.box(M.boom, 0, 1.049 + j * 0.044, zs(0.155), 1.252, 0.015, 0.023, { b: 0.006 });
    S.box(M.black, 0, 1.021, zs(0.11), 1.28, 0.035, 0.095, { b: 0.012 });
    S.box(M.boom, 0, 1.08, zs(0.94), 1.36, 0.135, 1.55, { b: 0.05 });
    S.box(M.black, 0, 1.19, zs(0.9), 0.77, 0.14, 0.98, { b: 0.05 });
    S.box(M.oxide, 0, 1.35, zs(1.708), 1.71, 0.182, 0.237, { b: 0.08 });
    for (const sx of [-1, 1]) {
      S.box(M.boom, sx * 0.635, 1.18, zs(0.92), 0.075, 0.22, 1.56, { b: 0.022 });
      S.box(M.deck, sx * 0.39, 1.205, zs(0.91), 0.19, 0.145, 0.85, { b: 0.043 });
      for (let j = 0; j < 4; j++) {
        const z = zs(0.62 + j * 0.18);
        S.tube(
          M.black,
          [
            [sx * 0.2, 1.275, z],
            [sx * 0.46, 1.305, z + 0.04],
            [sx * 0.543, 1.16, z],
          ],
          0.018,
          { seg: 8, n: 6 },
        );
        S.disc(M.alloy, sx * 0.395, 1.29, z, 0.02, 0.018, { axis: "y", n: 6 });
      }
      const x = sx * 0.785,
        y = 1.135,
        z = zs(0.08);
      // Taper the headlight buckets into the fenders.
      sheet(
        M.oxide,
        10,
        32,
        (t, u) => {
          const r = 0.173 - 0.023 * t * t;
          return [x + r * Math.cos(2 * PI * u), y + r * Math.sin(2 * PI * u) + 0.012 * t, z - 0.051 + 0.305 * t];
        },
        [x, y, z + 0.12],
      );
      S.ring(M.paint, x, y, z - 0.049, 0.153, 0.027);
      S.disc(M.cabin, x, y, z - 0.053, 0.131, 0.018, { n: 32 });
      S.ring(M.boom, x, y, z - 0.064, 0.116, 0.009);
      if (sx > 0) {
        S.disc(M.day, x, y, z - 0.069, 0.108, 0.012, { n: 32 });
        S.ring(M.deck, x, y, z - 0.074, 0.108, 0.009);
        for (let j = -4; j <= 4; j++) S.box(M.alloy, x + j * 0.019, y, z - 0.077, 0.002, 2 * Math.sqrt(0.0104 - (j * 0.019) ** 2), 0.003);
      } else {
        S.ring(M.boom, x, y, z - 0.065, 0.073, 0.008);
        S.ball(M.deck, x, y, z - 0.063, 0.023, { n: 10 });
      }
    }
    S.box(M.deck, 0, 1.042, zs(0.091), 1.227, 0.026, 0.095, { b: 0.012 });
    for (const x of [-0.528, -0.377, 0.377, 0.528]) S.disc(M.boom, x, 1.06, zs(0.083), 0.017, 0.017, { axis: "y", n: 6 });
    // Oil bath air cleaner, rolled edges, fastening nut and breather.
    for (const [m, y, r, h] of [
      [M.boom, 1.292, 0.365, 0.095],
      [M.black, 1.351, 0.348, 0.068],
      [M.oxide, 1.406, 0.408, 0.062],
      [M.deck, 1.44, 0.332, 0.018],
      [M.boom, 1.466, 0.037, 0.038],
    ])
      S.disc(m, 0, y, zs(0.924), r, h, { axis: "y", n: 48 });
    S.ring(M.boom, 0, 1.434, zs(0.924), 0.383, 0.014, { axis: "y", n: 44 });
    S.tube(
      M.black,
      [
        [0.29, 1.34, zs(0.96)],
        [0.5, 1.35, zs(1.18)],
        [0.49, 1.22, zs(1.39)],
      ],
      0.048,
    );
    // The forged bumper rolls back around the front corners.
    const rail = (u, h, d) => [1.004 * Math.sin(u * 1.54), v.hApp + h + 0.018 * u * u, zs(0.025 + 0.084 * u * u + 0.193 * u ** 6 + d)];
    sheet(M.oxide, 44, 8, (t, f) => rail(2 * t - 1, 0.136 * f, -0.014 * Math.sin(f * PI)), [0, 0.49, zs(0.51)]);
    for (const h of [0, 0.136]) {
      sheet(M.boom, 44, 1, (t, f) => rail(2 * t - 1, h, f * 0.137), [0, 0.505, zs(0.15)]);
      S.tube(
        M.paint,
        seq(35, (i) => rail(i / 17 - 1, h, 0)),
        0.009,
        { n: 6, seg: 32 },
      );
    }
    for (const u of [-0.78, -0.61, 0.61, 0.78]) S.disc(M.boom, ...rail(u, 0.067, -0.019), 0.019, 0.016, { n: 6 });

    archTrim(
      M.paint,
      [
        [-0.016, -0.004],
        [0, 0.018],
        [0.028, 0.021],
        [0.046, 0],
      ],
      { n: 40 },
    );
    for (const sx of [-1, 1]) {
      S.box(M.boom, sx * 0.955, 0.509, zs(2.4), 0.15, 0.067, 1.37, { b: 0.025 });
      // Tall wing mirrors in a bent steel cradle.
      const xm = sx * 1.16,
        zm = zs(1.86);
      S.box(M.oxide, xm, 1.78, zm, 0.232, 0.55, 0.07, { b: 0.034, ry: sx * 0.15 });
      S.box(M.glass, xm, 1.78, zm + 0.037, 0.196, 0.495, 0.017, { b: 0.008, ry: sx * 0.15 });
      for (const y of [1.46, 2.083]) {
        S.rod(M.boom, [sx * 0.87, y, zs(2.01)], [xm, y, zm], 0.019);
        S.rod(M.deck, [xm, y, zm], [xm, y < 1.6 ? 1.53 : 2.04, zm], 0.013);
      }
      art.add(SIGN, 20, 9, (u, t) => flank(sx, mix(1.885, 2.996, sx > 0 ? 1 - u : u), mix(1.174, 0.677, t), 0.009));
    }
    seam(
      [
        [1.805, 1.31],
        [1.805, 0.626],
        [1.872, 0.552],
        [2.925, 0.552],
        [3.002, 0.63],
        [3.002, 1.31],
      ],
      0.009,
    );
    handles([[2.832, 1.211]], { m: M.boom, w: 0.15, h: 0.036 });
    // ---- the windscreen: his eyes. A bowed sheet of white inside a rubber surround; the kit draws no glass here ----
    const dy = RAIL - 1.3,
      dz = a1 - a0,
      len = Math.hypot(dy, dz),
      S0 = a0 - 0.035;
    const front = (t, x, d = 0) => {
      const depth = screenDepth(x) - d;
      return [x, 1.3 + dy * t - (depth * dz) / len, zs(S0 + dz * t) + (depth * dy) / len];
    };
    const half = (t) => 0.845 - 0.082 * t;
    const glass = (t, x) => front(0.05 + 0.92 * t, x);
    sheet(M.black, 6, 28, (t, u) => front(mix(-0.01, 1.02, t), (2 * u - 1) * (half(t) + 0.03), -0.006), [0, 1.5, zs(3)]);
    sheet(M.eye, 8, 36, (t, u) => glass(t, (2 * u - 1) * half(t)), [0, 1.5, zs(3)]);
    face.p0 = glass(0, 0)
      .slice(1)
      .map((q) => +q.toFixed(5));
    face.p1 = glass(1, 0)
      .slice(1)
      .map((q) => +q.toFixed(5));
    face.xb = +half(0).toFixed(4);
    face.xt = +half(1).toFixed(4);
    face.eyeY = +((face.p0[0] + face.p1[0]) / 2).toFixed(3);
    S.box(M.oxide, 0, RAIL + 0.047, zs(a1 + 0.09), 1.702, 0.135, 0.38, { b: 0.063 });
    S.tube(
      M.boom,
      seq(21, (i) => front(0.994, (i - 10) * 0.079, 0.022)),
      0.024,
      { n: 8 },
    );
    for (const sx of [-1, 1])
      S.tube(
        M.paint,
        seq(15, (i) => front(i / 14, sx * (half(i / 14) + 0.036), 0.013)),
        0.039,
        { n: 8 },
      );
    for (const x of [-0.355, -0.18, 0, 0.18, 0.355]) {
      S.box(M.boom, x, RAIL + 0.136, zs(a1 + 0.22), 0.09, 0.057, 0.17, { b: 0.027 });
      S.ball(M.amber, x, RAIL + 0.147, zs(a1 + 0.154), 0.036, { n: 10 });
    }
    const roofY = RAIL + 0.141;
    S.disc(M.deck, 0, roofY, zs(2.855), 0.116, 0.05, { axis: "y" });
    S.disc(M.beacon, 0, roofY + 0.107, zs(2.855), 0.092, 0.159, { axis: "y", r2: 0.072 });
    S.ball(M.beacon, 0, roofY + 0.185, zs(2.855), 0.072, { sy: 0.32, n: 16 });
    // ---- Wrecker bed and headboard ---------------------------------
    const mid = (deckA + deckB) / 2;
    S.box(M.deck, 0, DECK + 0.008, zs(mid), 1.78, 0.02, deckB - deckA - 0.04, { b: 0.004 });
    for (let i = 0; i < 9; i++) S.box(M.deck, 0, DECK + 0.02, zs(mix(deckA + 0.12, deckB - 0.12, i / 8)), 1.6, 0.008, 0.03);
    for (const sx of [-1, 1]) {
      // Rolled bedside, curved back corner and raised shoulders behind the cab.
      const railHeight = line(edge);
      sheet(
        M.boom,
        62,
        1,
        (t, u) => {
          const s = mix(3.173, 5.2, t);
          return [sx * 0.644, mix(1.13, railHeight(s), u), zs(s)];
        },
        [0, 1, zs(4)],
      );
      S.tube(
        M.oxide,
        edge.map(([s, y]) => [sx * 0.929, y - 0.017, zs(s)]),
        0.035,
        { n: 7, seg: 32 },
      );
      const x = sx * 0.775;
      S.bar(M.boom, [x, DECK, zs(3.23)], [x, 2.119, zs(3.23)], 0.099, 0.105);
      S.bar(M.boom, [x, DECK, zs(4.16)], [x, 2.104, zs(3.23)], 0.074, 0.093);
      S.disc(M.deck, x, 2.095, zs(3.23), 0.094, 0.127, { axis: "x" });
      S.rod(M.boom, [sx * 0.49, 2.1, zs(3.23)], [sx * 0.49, 2.216, zs(3.23)], 0.017);
      S.disc(M.boom, sx * 0.49, 2.247, zs(3.23), 0.087, 0.074);
      S.disc(M.lens, sx * 0.49, 2.247, zs(3.27), 0.074, 0.014);
      S.box(M.black, sx * 0.818, 0.507, zs(aR + 0.605), 0.38, 0.412, 0.019);
      S.tube(
        M.cable,
        [
          [x, 1.19, zs(3.32)],
          [x, 2.13, zs(3.27)],
          [x * 0.8, 2.055, zs(3.98)],
          [x * 0.38, 2.055, zs(4.85)],
          [sx * 0.08, 2.32, zs(5.5)],
        ],
        0.018,
        { n: 8, seg: 32 },
      );
    }
    for (let j = 0; j < 2; j++)
      S.tube(
        M.cable,
        [
          [0.18 + j * 0.033, 1.405, zs(3.56)],
          [0.18 + j * 0.033, 2.135, zs(3.3)],
          [0.18 + j * 0.033, 2.157, zs(3.2)],
        ],
        0.013,
        { n: 7, seg: 12 },
      );
    S.rod(M.boom, [-0.86, 2.106, zs(3.23)], [0.86, 2.106, zs(3.23)], 0.057);
    // ---- the boom: two rails from the winch to a sheave at the tip, held up by a pair of legs ------------------------
    const tip = [TIP[0], TIP[1], zs(TIP[2])],
      foot = [0, DECK + 0.16, zs(3.92)];
    const along = (t, x = 0, up = 0) => [x, mix(foot[1], tip[1], t) + up, mix(foot[2], tip[2], t)];
    for (const sx of [-1, 1]) {
      S.bar(M.boom, along(0, sx * 0.17), along(0.985, sx * 0.07), 0.05, 0.085, { bev: 0.01 });
      S.bar(M.boom, along(0, sx * 0.21, -0.075), along(0.98, sx * 0.113, -0.073), 0.038, 0.154);
      S.rod(M.cable, [sx * 0.27, 2.17, zs(3.23)], along(1, sx * 0.055, 0.046), 0.019);
      S.box(M.boom, sx * 0.19, DECK + 0.1, zs(3.92), 0.05, 0.2, 0.2, { b: 0.012 });
      S.disc(M.boom, sx * 0.085, tip[1], tip[2], 0.085, 0.014, { axis: "x", n: 20 });
    }
    for (let i = 1; i < 7; i++) {
      const t = i / 7;
      S.rod(M.boom, along(t, -mix(0.17, 0.07, t)), along(t, mix(0.17, 0.07, t)), 0.014);
    }
    S.disc(M.cable, 0, tip[1], tip[2], 0.07, 0.05, { axis: "x", n: 20 });
    // the winch on the deck, its line up the boom, and yellow chevrons on the tail board
    const drum = [0, DECK + 0.21, zs(3.58)];
    for (const sx of [-1, 1]) S.box(M.boom, sx * 0.3, DECK + 0.17, drum[2], 0.035, 0.34, 0.34, { b: 0.012 });
    S.box(M.boom, 0.43, DECK + 0.15, drum[2], 0.22, 0.26, 0.26, { b: 0.03 }); // its motor
    S.rod(M.cable, [0, drum[1] + 0.11, drum[2] + 0.03], [0, tip[1] + 0.068, tip[2] - 0.02], 0.009, { n: 6 });
    // ---- the tail: lamps, the sign board, the step bumper with its recovery eye --------------------------------------
    const zr = zs(deckB);
    S.box(M.boom, 0, 0.876, zr + 0.048, 1.985, 0.557, 0.105, { b: 0.034 });
    art.add(BOARD, 2, 2, (u, t) => [-0.971 + 1.942 * u, 1.136 - 0.515 * t, zr + 0.104]);
    for (const sx of [-1, 1]) {
      const x = sx * 0.77;
      S.rod(M.deck, [x, 1.15, zr], [x, 1.245, zr], 0.023);
      S.disc(M.chrome, x, 1.256, zr, 0.091, 0.076);
      S.disc(M.tail, x, 1.256, zr + 0.046, 0.066, 0.028);
      S.box(M.boom, sx * 0.575, 1.055, zr + 0.128, 0.176, 0.071, 0.084, { b: 0.017 });
      S.ring(M.deck, sx * 0.575, 0.993, zr + 0.177, 0.06, 0.016, { n: 16 });
      S.disc(M.chrome, sx * 0.984, 0.765, zs(5.055), 0.073, 0.055, { axis: "x" });
      S.disc(M.tail, sx * 1.017, 0.765, zs(5.055), 0.056, 0.024, { axis: "x" });
    }
    bumper(M.boom, "rear", { yb: v.hDep, h: 0.105, depth: 0.277, hw: 1.012, sweep: 0.02, bevel: 0.027 });
    for (const x of [-0.43, 0.43]) S.box(M.boom, x, 0.606, zr + 0.077, 0.098, 0.12, 0.212, { b: 0.015 });
    S.box(M.boom, 0, 0.732, zr + 0.114, 0.605, 0.216, 0.065, { b: 0.028 });
    art.add(BOARD, 2, 2, (u, t) => [-0.29 + 0.58 * u, 0.83 - 0.192 * t, zr + 0.15]);
    art.add(PLATE, 1, 1, (u, t) => [0.557 + 0.372 * u, 0.88 - 0.203 * t, zr + 0.122]);
    c.drawCabin({ rows: [[2.42, "bench"]], m: M.leather });
    c.drawUnder({ exhaust: "right" });
    // ---- the parts the game moves (js/wrecker.js) --------------------------------------------------------------------
    part(
      "Drum",
      () => {
        S.disc(M.cable, drum[0], drum[1], drum[2], 0.105, 0.5, { axis: "x", n: 20 });
        for (let i = -10; i <= 10; i++) S.ring(M.deck, i * 0.023, drum[1], drum[2], 0.111, 0.012, { axis: "x", n: 14, k: 4 });
        for (const sx of [-1, 1]) S.disc(M.boom, sx * 0.26, drum[1], drum[2], 0.15, 0.02, { axis: "x", n: 20 });
        for (let i = 0; i < 4; i++)
          S.box(M.boom, 0.275, drum[1] + 0.1 * Math.cos((i * PI) / 2), drum[2] + 0.1 * Math.sin((i * PI) / 2), 0.012, 0.035, 0.035); // bolts, so it can be seen turning
      },
      drum,
    );
    const end = [tip[0], tip[1] - 0.07 - CABLE, tip[2] + 0.07];
    part("Cable", () => S.rod(M.cable, [tip[0], tip[1] - 0.07, tip[2] + 0.07], end, 0.019, { n: 8 }), [tip[0], tip[1] - 0.07, tip[2] + 0.07]);
    part(
      "Hook",
      () => {
        const [x, y, z] = end;
        S.ball(M.boom, x, y - 0.05, z, 0.062, { sy: 1.25, n: 12 }); // the weight above the hook
        S.rod(M.boom, [x, y, z], [x, y - 0.12, z], 0.016);
        S.tube(
          M.hook,
          [
            [x, y - 0.11, z],
            [x, y - 0.2, z + 0.012],
            [x, y - 0.275, z + 0.06],
            [x, y - 0.32, z + 0.005],
            [x, y - 0.29, z - 0.06],
            [x, y - 0.235, z - 0.075],
          ],
          0.03,
          { n: 10, seg: 28 },
        );
      },
      end,
    );
    // the face at rest, for where nothing moves it (a friend's copy of him, the convoy)
    part("Lids", () =>
      sheet(
        M.oxide,
        3,
        28,
        (t, u) => {
          const h = 1 - t * (0.51 + 0.30 * (u - 0.5) - 0.045 * Math.sin(PI * u * 2) ** 2),
            p = glass(h, (2 * u - 1) * half(h));
          p[2] -= 0.024;
          return p;
        },
        [0, 1.5, zs(3)],
      ),
    );
    part("Mouth", () =>
      sheet(
        M.mouth,
        6,
        36,
        (t, u) => {
          const a = u * 2 - 1;
          const top = lipY(face.mouth.y, a, 0.095, 0.85, 0.012);
          return nose(a * 0.584, mix(top, chinY(top, a, 0.85), t), 0.009);
        },
        [0, 0.8, zs(1)],
      ),
    );
    // Sweep rounded rectangular sections from the narrow neck to the incisal edge.
    // The front face bows out, then rolls under into a slightly uneven biting edge.
    const rings = [
      [-0.055, 0.56, 0.27], [0, 0.89, 0.62], [0.12, 0.985, 0.92],
      [0.37, 1, 1], [0.72, 0.954, 0.96], [0.89, 0.913, 0.84],
      [0.966, 0.839, 0.62], [1, 0.72, 0.33], [1.006, 0.51, 0.025],
    ];
    const rounded = (v) => Math.sign(v) * Math.abs(v) ** 0.49;
    for (const [i, { x, width, height, lean }] of incisors.entries()) {
      const y = lipY(face.mouth.y, x / 0.584, 0.095, 0.85, 0.012);
      const p = nose(x, y, 0.035);
      part(i ? "BuckR" : "BuckL", () => {
        const rows = rings.map(([t, w, d]) => seq(33, j => {
          const theta = PI * j / 16, u = rounded(Math.cos(theta));
          return [
            x + 0.5 * width * w * u + lean * t,
            y - height * t + (i ? 0.021 : -0.008) * u * t + 0.007 * u ** 4 * t,
            p[2] + 0.037 * d * rounded(Math.sin(theta)) - 0.031 * t + 0.011 * u * u,
          ];
        }));
        S.sheet(M.teeth, rows, { from: [x, y - height * 0.5, p[2] - 0.015] });
      }, p);
    }
    face.tip = [tip[0], +(tip[1] - 0.07).toFixed(4), +(tip[2] + 0.07).toFixed(4)];
    face.cable = CABLE;
  },
  after(root, { M, F }) {
    const body = root.getObjectByName("Body");
    // Contact shadow at the gum and a softer ivory edge where the enamel thins.
    for (const [i, name] of ["BuckL", "BuckR"].entries()) {
      body.getObjectByName(name).traverse(o => {
        if (!o.isMesh) return;
        const pos = o.geometry.attributes.position, shades = [];
        for (let j = 0; j < pos.count; j++) {
          const h = Math.max(0, -pos.getY(j) / incisors[i].height);
          const k = 1 - 0.73 * Math.exp(-8 * h) - 0.09 * h ** 7;
          shades.push(k, k * (0.925 + 0.075 * h), k * (0.8 + 0.2 * h));
        }
        o.geometry.setAttribute("color", new T.Float32BufferAttribute(shades, 3));
        o.material.vertexColors = true;
      });
    }
    // Unwrap the stamped sides in station coordinates, the rusted fittings in a separate swatch.
    body.traverse((o) => {
      if (!o.isMesh) return;
      const patina = o.material === M.patina;
      if (!patina && o.material !== M.oxide) return;
      const p = o.geometry.attributes.position,
        uv = [];
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          s = p.getZ(i) - F;
        if (patina)
          uv.push(
            (1 + 1021 * Math.min(1, Math.max(0, (s - 0.12) / 5.08))) / 1024,
            (3 + 302 * Math.min(1, Math.max(0, ((s > 3.16 ? 1.39 : 1.32) - y) / 0.823))) / 512,
          );
        else uv.push((448 + 60 * Math.sin(3.4 * x + 2 * s)) / 1024, (459 + 44 * Math.sin(4 * y + s)) / 512);
      }
      o.geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    });
    // Inner rear tyres turn on the same hubs, with a narrow air gap between the casings.
    for (const key of ["FL", "FR", "RL", "RR"])
      for (const m of root.getObjectByName(key).children) if (m.material === M.chrome) m.material = M.boom;
    for (const key of ["RL", "RR"]) {
      const wheel = root.getObjectByName(key);
      const profile = [
        [0.201, -0.091],
        [0.283, -0.112],
        [0.359, -0.111],
        [0.407, -0.084],
        [0.418, -0.053],
        [0.418, 0.053],
        [0.407, 0.084],
        [0.359, 0.111],
        [0.283, 0.112],
        [0.201, 0.091],
        [0.201, -0.091],
      ];
      const tyre = new T.LatheGeometry(
        profile.map(([x, y]) => new T.Vector2(x, y)),
        40,
      )
        .rotateZ(-PI / 2)
        .translate(-0.249, 0, 0);
      const inner = new T.Mesh(tyre, M.rubber.clone());
      inner.material.vertexColors = false;
      wheel.add(inner);
    }
    body.add(art.mesh());
    const [y, z] = face.p0,
      [y1, z1] = face.p1;
    for (const sx of [-1, 1]) {
      const eye = new T.Group();
      eye.name = sx < 0 ? "EyeL" : "EyeR";
      eye.position.set(0.206 * sx, mix(y, y1, 0.30), mix(z, z1, 0.30));
      eye.rotation.x = Math.atan2(z1 - z, y1 - y);
      eye.translateZ(screenDepth(eye.position.x));
      eye.rotateY(-Math.atan(screenSlope(eye.position.x)));
      const disc = (m, rad, d, x = 0, h = 0) => {
        m.side = T.DoubleSide;
        const o = new T.Mesh(new T.CircleGeometry(rad, 44), m);
        o.position.set(x, h, -d);
        o.scale.y = 1.075;
        eye.add(o);
        return o;
      };
      disc(M.outer, 0.149, 0.005);
      const iris = disc(M.iris, 0.137, 0.007),
        colors = [],
        position = iris.geometry.attributes.position;
      disc(M.pupil, 0.098, 0.009); // (alive.js takes the third disc for the pupil and the fourth for the glint)
      // a darker upper half and a warm fleck round the bottom of each iris
      for (let i = 0; i < position.count; i++) {
        const a = Math.atan2(position.getY(i), position.getX(i)),
          k = 0.62 - 0.36 * Math.sin(a) + 0.08 * Math.sin(17 * a);
        colors.push(k, k, k);
      }
      iris.geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      iris.material.vertexColors = true;
      disc(M.eye, 0.019, 0.011, 0.04, 0.06);
      disc(M.eye, 0.006, 0.011, 0.062, 0.036);
      body.add(eye);
    }
    console.log("FACE_HITCH = " + JSON.stringify(face));
  },
});
