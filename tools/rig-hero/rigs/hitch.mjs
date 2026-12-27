// node tools/rig-hero/rigs/hitch.mjs : builds client/games/rig-hero/models/hitch.glb.
// Hitch, the living tow truck: this game's own character and Cherry Bomb's buddy. An old one-ton wrecker in faded
// yellow with a cream roof: rust along his sills and wheel openings, a sign painter's lettering on his doors, a sun
// visor for a brow, a chrome moustache where the grille trim was, both headlamps, a beacon, a headboard with work
// lamps, a winch and a boom with a hook that swings (js/wrecker.js moves the Drum, Cable and Hook nodes).
// He is not any real truck and not any film's truck: keep his name, face, paint and details his own.
// The sheet of rust and lettering is hitch-art.svg (node tools/rig-hero/rigs/hitch-art.mjs draws the PNG).
// Prints the face anchors for FACE_HITCH in js/rigs.js; the screen and nose surfaces are js/wrecker-face.js.
import { truck, curve, line, mix, seq, rect, T, PI } from "../truck.mjs";
import { noseZ, screenDepth, screenSlope } from "../../../client/games/rig-hero/js/wrecker-face.js";
import { vinyl, embedArt } from "./stock-art.mjs";
const art = vinyl({ roughness: 0.86 });
const RUST_A = [0, 0, 1024, 256], RUST_B = [0, 256, 1024, 256], PATCH_A = [1024, 0, 512, 512], PATCH_B = [1536, 0, 512, 512],
  SIGN = [0, 512, 1024, 512], PLATE = [1024, 512, 512, 256], SCRATCH = [1536, 512, 512, 256], BOARD = [1024, 768, 1024, 256];
const grid = (n, m, f) => seq(n + 1, (i) => seq(m + 1, (j) => f(i / n, j / m)));
const bez = (a, b, c, t) => a * (1 - t) * (1 - t) + 2 * b * t * (1 - t) + c * t * t;
const face = { shape: "wrecker" };
const a0 = 1.78, a1 = 2.06, b0 = 3.0, b1 = 3.1, RAIL = 1.93,
  deckA = 3.2, deckB = 5.2, DECK = 1.16,      // the wrecker body behind the cab, and the height of its deck
  TIP = [0, 2.08, 5.5], CABLE = 1.02;         // the boom's tip (x, y, s) and how much line hangs from it at rest
await truck("hitch", {
  prepareGLB: (glb) => embedArt(glb, new URL("hitch-art.png", import.meta.url)),
  spareOut: 0.05,
  mats: (mat, led) => ({
    paint: mat("Paint", 0xd9a514, 0.12, 0.5, { clearcoat: 0.55, clearcoatRoughness: 0.55 }),      // old paint: little shine left
    roof: mat("Roof", 0xece6d2, 0.05, 0.55, { clearcoat: 0.25, clearcoatRoughness: 0.5 }),
    rim: mat("Rim", 0xe6dfc8, 0.2, 0.5),
    eye: mat("Eye", 0xf7f5ee, 0, 0.4, { emissive: 0x33312b, emissiveIntensity: 0.9 }),      // a little light of their own, and no baked shade from the visor
    iris: mat("Iris", 0x8a5a24, 0.1, 0.36),
    outer: mat("IrisRing", 0x2c1a0c, 0.05, 0.4),
    pupil: mat("Pupil", 0x050403, 0, 0.5),
    teeth: mat("Teeth", 0xefe9da, 0, 0.45),
    mouth: mat("MouthIn", 0x2b0d0a, 0, 0.7),
    boom: mat("Boom", 0x1b1c1e, 0.5, 0.5),
    deck: mat("Deck", 0x5d6065, 0.65, 0.5),
    cable: mat("Cable", 0x8c8f93, 0.8, 0.4),
    hook: mat("Hook", 0xb3261c, 0.4, 0.45),
    beacon: led("Beacon", 0xff8a10, 1.3),
  }),
  body: {
    s0: 0.12,
    s1: deckB,
    plan: curve([[0.12, 0.93], [0.5, 0.985], [1.0, 1.0], [b1, 1.0], [deckA, 1.0], [deckB, 0.99]]),
    shoulder: curve([[0.12, 1.13], [0.7, 1.19], [a0 - 0.1, 1.28], [a0, 1.3], [b1, 1.3], [b1 + 0.1, DECK], [deckB, DECK]]),
    top: curve([[0.12, 1.17], [0.7, 1.25], [a0 - 0.1, 1.31], [a0, 1.3], [b1, 1.3], [b1 + 0.1, DECK], [deckB, DECK]]),
    rocker: line([[0.12, 0.6], [1.5, 0.56], [b1, 0.56], [b1 + 0.06, 0.62], [deckB, 0.62]]),
    waist: 0.6,
    tuck: 0.05,
    tumble: 0.025,
    rs: 0.075,
    crownP: 2.6,
    crease: [{ y: () => 0.97, d: 0.012, w: 0.035 }],
  },
  kinks: [b1 + 0.05],
  arch: { W: 0.57, H: 0.53, n: 2.7 },
  cab: (M) => ({ a0, a1, b0, b1, rail: RAIL, crown: 0.055, roofR: 0.09, tumble: 0.09, pillars: [], pillarW: 0.085, privacy: 9, screen: false, backBow: 0 }),
  wheel: { tw: 0.27, rimR: 0.47, tread: "at", face: "steel", n: 6, dish: 0.5, lugs: 8, capR: 0.17 },
  draw(c) {
    const { S, M, v, F, zs, flankX, topAt, bottom, seam, seamTop, archTrim, bumper, handles, patch, part, r, aR } = c;
    const sheet = (m, n, k, f, from) => S.sheet(m, grid(n, k, f), from ? { from } : {});
    const flank = (sx, s, y, d = 0.005) => [sx * (flankX(s, y) + d), y, zs(s)];
    // ---- his nose: a smooth panel where a grille would be (the mouth is drawn on it), rolled back to the bonnet ----
    const NZ = zs(0.02), nose = (x, y, d = 0) => [x, y, noseZ(NZ, x, y) - d];
    const NW = 0.925, NY0 = 0.62, NY1 = 1.11;
    sheet(M.paint, 14, 30, (t, u) => nose((2 * u - 1) * NW, mix(NY0, NY1, t)), [0, 0.9, zs(1)]);
    sheet(M.paint, 6, 30, (t, u) => {      // the brow of the nose, up and back onto the bonnet
      const x = (2 * u - 1) * NW, p = nose(x, NY1), q = topAt(0.16, x * 0.97);
      return [mix(p[0], q[0], t), bez(p[1], q[1] + 0.012, q[1], t), bez(p[2], p[2] + 0.004, q[2], t)];
    }, [0, 0.9, zs(1)]);
    for (const sx of [-1, 1]) {      // and round each side onto the wings
      sheet(M.paint, 5, 14, (t, u) => {
        const y = mix(NY0, NY1 + 0.03, u), p = nose(sx * NW, Math.min(y, NY1)), s = 0.2, q = [sx * flankX(s, Math.min(y, 1.05)), y, zs(s)];
        return [bez(p[0], q[0], q[0], t), y, bez(p[2], p[2], q[2], t)];
      }, [0, 0.9, zs(1)]);
    }
    face.mouth = { y: 0.82, nose: { z: +NZ.toFixed(5) } };
    // both headlamps, in bright rings, and an amber lamp under each
    for (const sx of [-1, 1]) {
      S.lampRound(sx * 0.715, 0.975, nose(0.715, 0.975)[2] - 0.004, 0.105, { two: false, bw: 0.016, depth: 0.04 });
      S.box(M.amber, sx * 0.74, 0.79, nose(0.74, 0.79)[2] - 0.004, 0.13, 0.06, 0.02, { b: 0.008 });
    }
    // the old grille trim, kept as a moustache: a bright bar that droops at its ends
    S.tube(M.chrome, seq(11, (i) => { const u = i / 10 * 2 - 1, x = u * 0.5, y = 1.035 - 0.05 * u * u - 0.03 * u ** 6; return nose(x, y, 0.016); }), 0.021, { n: 8, seg: 40 });
    for (const sx of [-1, 1]) S.ball(M.chrome, ...nose(sx * 0.5, 0.955, 0.016), 0.027, { n: 10 });
    S.box(M.chrome, 0, topAt(0.3, 0)[1] + 0.02, zs(0.3), 0.035, 0.045, 0.22, { b: 0.012 });      // bonnet ornament
    // a heavy bumper with two rubber push blocks, tow hooks and his plate
    bumper(M.alloy, "front", { yb: v.hApp, h: 0.17, depth: 0.15, hw: 1.03, sweep: 0.09, rad: 0.05, bevel: 0.03 });
    for (const sx of [-1, 1]) {
      S.box(M.black, sx * 0.4, v.hApp + 0.1, zs(0) - 0.012, 0.09, 0.26, 0.05, { b: 0.018 });
      S.ring(M.hook, sx * 0.62, v.hApp - 0.005, zs(0.05), 0.04, 0.013, { axis: "x", n: 12 });
    }
    art.add(PLATE, 2, 2, (u, t) => [0.17 - 0.34 * u, v.hApp + 0.165 - 0.15 * t, zs(0) - 0.004]);
    // ---- the wings and doors ------------------------------------------------------------------------------------
    archTrim(M.paint, [[-0.016, -0.004], [0, 0.012], [0.03, 0.012], [0.04, 0]], { n: 40 });
    seam([[1.86, 0.58], [1.86, 1.24], [1.94, 1.29]]);
    seam([[2.94, 0.58], [2.94, 1.29]]);
    seamTop([[0.2, 0.83], [1.72, 0.9]], 0.008);
    seamTop([[1.72, -0.9], [1.72, 0.9]], 0.01, M.black, false);
    handles([[2.8, 1.12]], { m: M.chrome, w: 0.14, h: 0.035 });
    patch(M.black, 1.9, 2.9, () => 0.545, () => 0.575, { off: 0.03, ny: 1 });      // running boards
    for (const sx of [-1, 1]) for (const s of [2.0, 2.8]) S.rod(M.black, [sx * 0.9, 0.56, zs(s)], [sx * 1.02, 0.56, zs(s)], 0.014);
    S.mirror([flankX(a0 + 0.12, 1.3) - 0.03, 1.42, zs(a0 + 0.14)], { w: 0.15, h: 0.3, arm: 0.2, m: M.black, back: M.black });
    // ---- the windscreen: his eyes. A bowed sheet of white inside a rubber surround; the kit draws no glass here ----
    const dy = RAIL - 1.3, dz = a1 - a0, len = Math.hypot(dy, dz), S0 = a0 - 0.035;
    const front = (t, x, d = 0) => {
      const depth = screenDepth(x) - d;
      return [x, 1.3 + dy * t - (depth * dz) / len, zs(S0 + dz * t) + (depth * dy) / len];
    };
    const half = (t) => 0.845 - 0.082 * t;
    const glass = (t, x) => front(0.05 + 0.92 * t, x);
    sheet(M.black, 6, 28, (t, u) => front(mix(-0.01, 1.02, t), (2 * u - 1) * (half(t) + 0.03), -0.006), [0, 1.5, zs(3)]);
    sheet(M.eye, 8, 36, (t, u) => glass(t, (2 * u - 1) * half(t)), [0, 1.5, zs(3)]);
    face.p0 = glass(0, 0).slice(1).map((q) => +q.toFixed(5));
    face.p1 = glass(1, 0).slice(1).map((q) => +q.toFixed(5));
    face.xb = +half(0).toFixed(4);
    face.xt = +half(1).toFixed(4);
    face.eyeY = +((face.p0[0] + face.p1[0]) / 2).toFixed(3);
    // the sun visor over the screen: his brow
    sheet(M.paint, 6, 20, (t, u) => {
      const x = (2 * u - 1) * (0.9 - 0.03 * t);
      return [x, RAIL + 0.075 - 0.1 * t - 0.03 * t * t - 0.025 * (x / 0.9) ** 2, zs(a1 + 0.06 - 0.34 * t)];
    }, [0, 1.5, zs(a1 - 0.1)]);
    sheet(M.cabin, 6, 20, (t, u) => {
      const x = (2 * u - 1) * (0.89 - 0.03 * t);
      return [x, RAIL + 0.063 - 0.1 * t - 0.03 * t * t - 0.025 * (x / 0.9) ** 2, zs(a1 + 0.06 - 0.335 * t)];
    }, [0, 3, zs(a1 - 0.1)]);
    for (const sx of [-1, 1]) S.rod(M.chrome, [sx * 0.86, RAIL - 0.05, zs(a1 - 0.26)], [sx * 0.9, RAIL - 0.1, zs(a1 - 0.02)], 0.008);
    // ---- the roof: an amber beacon on a bar, and the marker lamps an old truck wears ---------------------------------
    const roofY = RAIL + 0.09 + 0.05;
    S.box(M.black, 0, roofY + 0.02, zs(2.5), 1.1, 0.04, 0.16, { b: 0.012 });
    for (const x of [-0.36, 0.36]) {
      S.disc(M.chrome, x, roofY + 0.05, zs(2.5), 0.085, 0.03, { axis: "y", n: 20 });
      S.disc(M.beacon, x, roofY + 0.13, zs(2.5), 0.07, 0.13, { axis: "y", n: 20, r2: 0.058 });
      S.ball(M.beacon, x, roofY + 0.195, zs(2.5), 0.058, { n: 14, sy: 0.6 });
    }
    for (const x of [-0.5, -0.25, 0, 0.25, 0.5]) S.box(M.amber, x, roofY - 0.02 - 0.03 * (x / 0.5) ** 2, zs(a1 + 0.14), 0.075, 0.035, 0.05, { b: 0.012 });
    S.rod(M.chrome, [0.84, 1.3, zs(a0 - 0.04)], [0.86, 2.35, zs(a0 + 0.1)], 0.004, { n: 5 });      // whip aerial
    // ---- the wrecker body: deck plate, lockers, the headboard with its work lamps ---------------------------------
    const mid = (deckA + deckB) / 2;
    S.box(M.deck, 0, DECK + 0.008, zs(mid), 1.78, 0.02, deckB - deckA - 0.04, { b: 0.004 });
    for (let i = 0; i < 9; i++) S.box(M.deck, 0, DECK + 0.02, zs(mix(deckA + 0.12, deckB - 0.12, i / 8)), 1.6, 0.008, 0.03);
    seam([[deckA + 0.06, 0.66], [deckA + 0.06, 1.1], [3.66, 1.1], [3.66, 0.66]], 0.007);
    seam([[4.95, 0.66], [4.95, 1.1], [deckB - 0.05, 1.1]], 0.007);
    handles([[3.42, 0.98], [5.07, 0.98]], { m: M.chrome, w: 0.09, h: 0.03 });
    for (const sx of [-1, 1]) {
      S.rod(M.boom, [sx * 0.86, DECK, zs(deckA + 0.05)], [sx * 0.86, 2.02, zs(deckA + 0.05)], 0.028);
      S.lampRound(sx * 0.6, 2.1, zs(deckA + 0.02), 0.075, { two: false, bezel: M.boom, bw: 0.012, depth: 0.06 });
      S.rod(M.boom, [sx * 0.6, 2.02, zs(deckA + 0.05)], [sx * 0.6, 2.06, zs(deckA + 0.05)], 0.014);
      // marker lamps on the deck's rear corners and mud flaps behind the rear wheels
      S.box(M.tail, sx * 0.93, DECK + 0.045, zs(deckB - 0.06), 0.05, 0.05, 0.08, { b: 0.012 });
      S.box(M.black, sx * 0.87, 0.5, zs(aR + 0.66), 0.3, 0.42, 0.014);
    }
    S.rod(M.boom, [-0.86, 2.02, zs(deckA + 0.05)], [0.86, 2.02, zs(deckA + 0.05)], 0.028);
    S.rod(M.boom, [-0.86, 1.6, zs(deckA + 0.05)], [0.86, 1.6, zs(deckA + 0.05)], 0.02);
    S.mesh(M.boom, 0, 1.6, zs(deckA + 0.05), 1.68, 0.8, 12, 6, { t: 0.008, d: 0.008, back: null });
    // ---- the boom: two rails from the winch to a sheave at the tip, held up by a pair of legs ------------------------
    const tip = [TIP[0], TIP[1], zs(TIP[2])], foot = [0, DECK + 0.16, zs(3.92)];
    const along = (t, x = 0, up = 0) => [x, mix(foot[1], tip[1], t) + up, mix(foot[2], tip[2], t)];
    for (const sx of [-1, 1]) {
      S.bar(M.boom, along(0, sx * 0.17), along(0.985, sx * 0.07), 0.05, 0.085, { bev: 0.01 });
      S.rod(M.boom, [sx * 0.7, DECK, zs(deckB - 0.16)], along(0.74, sx * 0.1), 0.032);
      S.box(M.boom, sx * 0.7, DECK + 0.03, zs(deckB - 0.16), 0.14, 0.05, 0.14, { b: 0.01 });
      S.box(M.boom, sx * 0.19, DECK + 0.1, zs(3.92), 0.05, 0.2, 0.2, { b: 0.012 });
      S.disc(M.boom, sx * 0.085, tip[1], tip[2], 0.085, 0.014, { axis: "x", n: 20 });
    }
    for (let i = 1; i < 7; i++) { const t = i / 7; S.rod(M.boom, along(t, -mix(0.17, 0.07, t)), along(t, mix(0.17, 0.07, t)), 0.014); }
    S.disc(M.cable, 0, tip[1], tip[2], 0.07, 0.05, { axis: "x", n: 20 });
    // the winch on the deck, its line up the boom, and yellow chevrons on the tail board
    const drum = [0, DECK + 0.21, zs(3.58)];
    for (const sx of [-1, 1]) S.box(M.boom, sx * 0.3, DECK + 0.17, drum[2], 0.035, 0.34, 0.34, { b: 0.012 });
    S.box(M.boom, 0.43, DECK + 0.15, drum[2], 0.22, 0.26, 0.26, { b: 0.03 });      // its motor
    S.rod(M.cable, [0, drum[1] + 0.11, drum[2] + 0.03], [0, tip[1] + 0.068, tip[2] - 0.02], 0.009, { n: 6 });
    // ---- the tail: lamps, the sign board, the step bumper with its recovery eye --------------------------------------
    const zr = zs(deckB);
    S.box(M.paint, 0, 0.9, zr + 0.006, 1.9, 0.5, 0.014, { b: 0.006 });
    for (const y of [0.665, 1.135]) S.box(M.boom, 0, y, zr + 0.008, 1.92, 0.03, 0.02, { b: 0.006 });
    art.add(BOARD, 2, 2, (u, t) => [-0.56 + 1.12 * u, 1.07 - 0.28 * t, zr + 0.016]);
    for (const sx of [-1, 1]) {
      S.box(M.tail, sx * 0.8, 0.98, zr + 0.018, 0.16, 0.11, 0.014, { b: 0.005 });
      S.box(M.amber, sx * 0.8, 0.85, zr + 0.018, 0.16, 0.07, 0.014, { b: 0.005 });
      S.box(M.lens, sx * 0.8, 0.76, zr + 0.018, 0.16, 0.05, 0.014, { b: 0.005 });
      S.box(M.boom, sx * 0.42, v.hDep + 0.1, zs((deckB + c.L) / 2) - 0.05, 0.09, 0.12, c.L - deckB, { b: 0.01 });      // the frame runs on to the bumper
    }
    bumper(M.boom, "rear", { yb: v.hDep, h: 0.16, depth: 0.16, hw: 0.98, sweep: 0.02, bevel: 0.02 });
    S.box(M.deck, 0, v.hDep + 0.165, zs(c.L) - 0.08, 1.9, 0.012, 0.15);
    S.ring(M.hook, 0, v.hDep + 0.08, zs(c.L) - 0.035, 0.045, 0.014, { axis: "y", n: 12 });
    // ---- rust, lettering and scrapes from the sheet ------------------------------------------------------------------
    for (const sx of [-1, 1]) {
      const read = (u) => (sx > 0 ? 1 - u : u);
      // along the sills and round the wheel openings, where the paint went first
      const low = (reg, s0, s1, h, flip) => art.add(reg, 40, 5, (u, t) => { const s = mix(s0, s1, flip ? 1 - u : u), yb = bottom(s) + 0.004; return flank(sx, s, mix(yb + h, yb, t)); });
      low(RUST_A, 0.16, 1.72, 0.27, sx > 0);
      low(RUST_B, 1.74, 3.08, 0.2, sx < 0);
      low(RUST_A, deckA + 0.02, deckB - 0.02, 0.3, sx < 0);
      // the sign on each door
      art.add(SIGN, 16, 8, (u, t) => flank(sx, mix(1.98, 2.86, read(u)), mix(1.22, 0.78, t), 0.006));
      art.add(SCRATCH, 8, 4, (u, t) => flank(sx, mix(0.5, 1.2, read(u)), mix(1.02, 0.84, t), 0.006));
    }
    // patches that are his alone: one on the bonnet, one on a rear locker, one creeping up from the roof's gutter
    art.add(PATCH_A, 10, 10, (u, t) => topAt(mix(0.42, 1.12, t), mix(0.2, 0.84, u), 0.005));
    art.add(PATCH_B, 8, 8, (u, t) => flank(1, mix(4.98, deckB - 0.04, 1 - u), mix(1.12, 0.74, t)));
    art.add(PATCH_B, 8, 8, (u, t) => flank(-1, mix(deckA + 0.06, 3.6, u), mix(1.1, 0.8, t)));
    art.add(PATCH_A, 8, 8, (u, t) => flank(-1, mix(0.3, 0.86, u), mix(1.12, 0.92, t)));
    c.drawCabin({ rows: [[2.42, "bench"]], m: M.leather });
    c.drawUnder({ exhaust: "right" });
    // ---- the parts the game moves (js/wrecker.js) --------------------------------------------------------------------
    part("Drum", () => {
      S.disc(M.cable, drum[0], drum[1], drum[2], 0.105, 0.5, { axis: "x", n: 20 });
      for (const sx of [-1, 1]) S.disc(M.boom, sx * 0.26, drum[1], drum[2], 0.15, 0.02, { axis: "x", n: 20 });
      for (let i = 0; i < 4; i++) S.box(M.boom, 0.275, drum[1] + 0.1 * Math.cos((i * PI) / 2), drum[2] + 0.1 * Math.sin((i * PI) / 2), 0.012, 0.035, 0.035);      // bolts, so it can be seen turning
    }, drum);
    const end = [tip[0], tip[1] - 0.07 - CABLE, tip[2] + 0.07];
    part("Cable", () => S.rod(M.cable, [tip[0], tip[1] - 0.07, tip[2] + 0.07], end, 0.009, { n: 6 }), [tip[0], tip[1] - 0.07, tip[2] + 0.07]);
    part("Hook", () => {
      const [x, y, z] = end;
      S.ball(M.boom, x, y - 0.05, z, 0.062, { sy: 1.25, n: 12 });      // the weight above the hook
      S.rod(M.boom, [x, y, z], [x, y - 0.12, z], 0.016);
      S.tube(M.hook, [[x, y - 0.11, z], [x, y - 0.2, z + 0.012], [x, y - 0.275, z + 0.06], [x, y - 0.32, z + 0.005], [x, y - 0.29, z - 0.06], [x, y - 0.235, z - 0.075]], 0.019, { n: 8, seg: 28 });
    }, end);
    // the face at rest, for where nothing moves it (a friend's copy of him, the convoy)
    part("Lids", () =>
      sheet(M.paint, 3, 28, (t, u) => {
        const h = 1 - t * (0.2 - 0.07 * Math.sin(PI * u * 2) ** 2), p = glass(h, (2 * u - 1) * half(h));
        p[2] -= 0.024;
        return p;
      }, [0, 1.5, zs(3)]),
    );
    part("Mouth", () => {
      for (const [m, k, d] of [[M.mouth, 1, 0.006], [M.teeth, 0.8, 0.012]])
        sheet(m, 6, 32, (t, u) => {
          const a = u * 2 - 1;
          return nose(a * 0.44 * k, face.mouth.y - 0.035 + 0.085 * a * a + (0.5 - t) * 0.11 * (1 - a * a) * k, d);
        }, [0, 0.9, zs(1)]);
    });
    face.tip = [tip[0], +(tip[1] - 0.07).toFixed(4), +(tip[2] + 0.07).toFixed(4)];
    face.cable = CABLE;
  },
  after(root, { M }) {
    const body = root.getObjectByName("Body");
    body.add(art.mesh());
    const [y, z] = face.p0, [y1, z1] = face.p1;
    for (const sx of [-1, 1]) {
      const eye = new T.Group();
      eye.name = sx < 0 ? "EyeL" : "EyeR";
      eye.position.set(0.25 * sx, mix(y, y1, 0.4), mix(z, z1, 0.4));
      eye.rotation.x = Math.atan2(z1 - z, y1 - y);
      eye.translateZ(screenDepth(eye.position.x));
      eye.rotateY(-Math.atan(screenSlope(eye.position.x)));
      const disc = (m, rad, d, x = 0, h = 0) => {
        m.side = T.DoubleSide;
        const o = new T.Mesh(new T.CircleGeometry(rad, 44), m);
        o.position.set(x, h, -d);
        o.scale.y = 1.23;
        eye.add(o);
        return o;
      };
      disc(M.outer, 0.128, 0.005);
      const iris = disc(M.iris, 0.117, 0.007), colors = [], position = iris.geometry.attributes.position;
      disc(M.pupil, 0.088, 0.009);      // (alive.js takes the third disc for the pupil and the fourth for the glint)
      // a darker upper half and a warm fleck round the bottom of each iris
      for (let i = 0; i < position.count; i++) {
        const a = Math.atan2(position.getY(i), position.getX(i)), k = 0.62 - 0.36 * Math.sin(a) + 0.08 * Math.sin(17 * a);
        colors.push(k, k, k);
      }
      iris.geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      iris.material.vertexColors = true;
      disc(M.eye, 0.016, 0.011, 0.04, 0.06);
      disc(M.eye, 0.006, 0.011, 0.062, 0.036);
      body.add(eye);
    }
    console.log("FACE_HITCH = " + JSON.stringify(face));
  },
});
