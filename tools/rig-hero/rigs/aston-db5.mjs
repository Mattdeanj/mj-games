// node tools/rig-hero/rigs/aston-db5.mjs : builds client/games/rig-hero/models/aston-db5.glb.
// Aston Martin DB5 in Silver Birch: the low oval grille, lamps under glass cowls at the ends of the wings, the vent
// with its bright strake behind the front wheel, a fastback roof, chrome bumpers with over-riders, wire wheels with
// knock-off spinners and three round lamps a side at the tail. It carries Q Branch's fittings as nodes of their own
// (Shield, Rams, Guns, Minis, Hatch, Passenger, PlateF, PlateR, and a Slasher in each wheel) that js/gadgets.js
// hides, moves and fires. Built on the body kit; the lines are an estimate from photographs.
import { truck, curve, line, mix, seq, rect, fillet, circle, T, PI } from "../truck.mjs";
const L = 4.57,
  a0 = 1.74,
  a1 = 2.26,
  b0 = 2.92,
  b1 = 3.86;
await truck("aston-db5", {
  mats: (mat) => ({ paint: mat("Paint", 0xb9bdc0, 0.75, 0.3, { clearcoat: 1, clearcoatRoughness: 0.06 }), rim: mat("Rim", 0xcfd3d6, 1, 0.18), suit: mat("Suit", 0x15161a, 0.1, 0.6), skin: mat("Skin", 0x9a7a62, 0, 0.8), leather: mat("Leather", 0x3a1d14, 0, 0.6) }),
  body: {
    s0: 0.1,
    s1: 4.5,
    plan: curve([[0.1, 0.6], [0.3, 0.76], [0.9, 0.825], [1.7, 0.84], [2.6, 0.84], [3.4, 0.83], [4.2, 0.74], [4.5, 0.62]]),
    shoulder: curve([[0.1, 0.64], [0.3, 0.74], [0.9, 0.83], [a0, 0.875], [2.6, 0.88], [3.4, 0.88], [4.0, 0.85], [4.4, 0.79], [4.5, 0.75]]),
    top: curve([[0.1, 0.66], [0.3, 0.77], [0.9, 0.87], [a0, 0.93], [2.6, 0.9], [b1 - 0.1, 0.92], [b1 + 0.2, 0.9], [4.4, 0.82], [4.5, 0.78]]),
    rocker: 0.24,
    waist: 0.55,
    tuck: 0.08,
    tumble: 0.05,
    rs: 0.1,
    crownP: 2.2,
  },
  arch: { W: 0.39, H: 0.4, n: 2.2 },
  cab: (M) => ({ a0, a1, b0, b1, rail: curve([[a1, 1.255], [2.55, 1.275], [b0, 1.22]]), crown: 0.03, roofR: 0.05, tumble: 0.15, inset: 0.01, bow: 0.1, backBow: 0.05, frame: M.chrome, post: M.chrome, roofMat: M.paint, backFrame: M.paint, pillars: [[2.7, 0.06, 0.04, M.chrome]], pillarW: 0.05, backW: 0.2, privacy: 9, sideGlass: [[M.glass, a0, 3.22]] }),
  wheels: (M) => ({ tw: 0.175, rimR: 0.62, tread: "road", face: "mesh", n: 24, dish: 0.3, lugs: 0, cap: M.chrome, capR: 0.16 }),
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, bumper, handles, patch, topAt, side, sideTop, belt, part, F } = c;
    S.sheet(M.paint, seq(13, (i) => { const s = mix(3.18, b1 - 0.01, i / 12); return seq(4, (k) => side(s, mix(belt(s) - 0.005, sideTop(s) + 0.012, k / 3), 0.006)); }), { two: true });
    patch(M.chrome, 1.36, 3.25, 0.24, 0.27, { off: 0.008, ny: 1 });
    seam([[1.62, 0.27], [1.62, 0.86]]);
    seam([[2.7, 0.27], [2.7, 0.87]]);
    handles([[2.56, 0.78]], { m: M.chrome, w: 0.11, h: 0.022 });
    seamTop([[0.3, 0.52], [1.7, 0.6]], 0.007);
    // the wing vent with its strake, mirrors, wipers, the bonnet scoop
    for (const sx of [-1, 1]) {
      S.box(M.black, sx * (flankX(1.46, 0.62) + 0.003), 0.62, zs(1.46), 0.008, 0.16, 0.2, { b: 0.004 });
      S.box(M.chrome, sx * (flankX(1.46, 0.62) + 0.01), 0.62, zs(1.46), 0.008, 0.02, 0.24, { b: 0.003 });
    }
    S.mirror([flankX(1.2, 0.86) - 0.06, 0.93, zs(1.2)], { w: 0.1, h: 0.07, arm: 0.05, m: M.chrome, round: true });
    S.wiper([-0.15, 0.94, zs(a0 - 0.01)], [-0.45, 1.05, zs(a0 + 0.2)]);
    S.wiper([0.4, 0.94, zs(a0 - 0.01)], [0.1, 1.05, zs(a0 + 0.2)]);
    S.box(M.paint, 0, topAt(1.0, 0)[1] + 0.012, zs(1.0), 0.3, 0.03, 0.7, { b: 0.014, seg: 3 });
    S.box(M.black, 0, topAt(0.66, 0)[1] + 0.014, zs(0.655), 0.24, 0.016, 0.01);
    // the face: the oval grille with its upright bars, cowled lamps, indicators, the split bumper
    const zf = zs(0.1);
    S.extrude(M.black, fillet([[-0.3, 0.42], [0.3, 0.42], [0.36, 0.52], [0.1, 0.58], [0, 0.6], [-0.1, 0.58], [-0.36, 0.52]], 0.04, 4), 0.04, { at: zf - 0.03, bevel: 0.006 });
    for (let i = -6; i <= 6; i++) S.box(M.chrome, i * 0.048, 0.5, zf - 0.034, 0.008, 0.15 - Math.abs(i) * 0.008, 0.012);
    S.box(M.chrome, 0, 0.5, zf - 0.036, 0.66, 0.01, 0.012);
    for (const sx of [-1, 1]) {
      const p = topAt(0.42, 0.56);
      S.lampRound(sx * 0.56, p[1] - 0.08, zs(0.3), 0.08, { two: false, bezel: M.chrome, bw: 0.01, depth: 0.06 });
      S.ball(M.lens, sx * 0.56, p[1] - 0.07, zs(0.36), 0.095, { sy: 0.9, sz: 1.6 });
      S.lampRound(sx * 0.5, 0.455, zf - 0.02, 0.03, { two: false, bezel: M.chrome, bw: 0.006, glow: M.amber, lens: false, depth: 0.02 });
    }
    bumper(M.chrome, "front", { yb: v.hApp, h: 0.08, depth: 0.1, hw: 0.74, sweep: 0.12, bevel: 0.03 });
    // the tail: three lamps a side, boot lid line, bumper, twin pipes
    const zr = zs(4.5);
    S.box(M.paint, 0, 0.56, zr - 0.014, 1.22, 0.42, 0.02);
    for (const sx of [-1, 1]) {
      S.box(M.chrome, sx * 0.5, 0.62, zr - 0.02, 0.1, 0.26, 0.06, { b: 0.02, ry: sx * 0.35 });
      for (const [k, m] of [[0, M.amber], [1, M.tail], [2, M.ruby]]) S.lampRound(sx * 0.49, 0.7 - k * 0.075, zr + 0.01, 0.03, { two: false, dir: 1, bezel: M.chrome, bw: 0.005, glow: m, lens: false, depth: 0.02, ry: 0 });
    }
    seamTop([[4.02, 0.5], [4.44, 0.42]], 0.007);
    bumper(M.chrome, "rear", { yb: v.hDep, h: 0.08, depth: 0.1, hw: 0.7, sweep: 0.1, bevel: 0.03 });
    for (const sx of [-1, 1]) {
      S.box(M.chrome, sx * 0.3, v.hDep + 0.09, zs(L) - 0.0, 0.05, 0.14, 0.06, { b: 0.015 });
      S.disc(M.chrome, sx * 0.24, v.hDep - 0.0 + 0.03, zs(L) - 0.1, 0.028, 0.14, { n: 12 });
    }
    c.drawCabin({ rows: [[2.36, "pair", { back: 0.5 }]], m: M.leather });
    c.drawUnder({ exhaust: false, tank: false, rails: false });
    // --- Q Branch (js/gadgets.js moves these). Positions are the ones the game's effects expect.
    part("Shield", () => {
      S.box(M.steel, 0, 0.6, F + 3.98, 0.94, 0.46, 0.02);
      for (const sx of [-1, 1]) S.box(M.trim, sx * 0.44, 0.6, F + 3.995, 0.03, 0.46, 0.012);
    });
    part("Rams", () => {
      for (const sx of [-1, 1]) {
        S.box(M.chrome, sx * 0.3, 0.38, F - 0.09, 0.055, 0.15, 0.07, { b: 0.015 });
        S.rod(M.steel, [sx * 0.3, 0.38, F - 0.06], [sx * 0.3, 0.38, F + 0.36], 0.02);
      }
    });
    part("Guns", () => {
      for (const sx of [-1, 1]) {
        S.rod(M.steel, [sx * 0.5, 0.455, F + 0.05], [sx * 0.5, 0.455, F - 0.24], 0.013);
        S.rod(M.trim, [sx * 0.5, 0.455, F - 0.2], [sx * 0.5, 0.455, F - 0.25], 0.017);
      }
    });
    part("Minis", () => {
      for (const sx of [-1, 1]) {
        for (let j = 0; j < 6; j++) {
          const a = (j * PI) / 3;
          S.rod(M.steel, [sx * 0.49 + 0.034 * Math.cos(a), 0.6 + 0.034 * Math.sin(a), F + 0.04], [sx * 0.49 + 0.034 * Math.cos(a), 0.6 + 0.034 * Math.sin(a), F - 0.26], 0.009, { n: 6 });
        }
        for (const z of [-0.12, -0.24]) S.disc(M.trim, sx * 0.49, 0.6, F + z, 0.05, 0.03, { n: 12 });
      }
    });
    const PX = -0.34,
      PZ = 2.62;
    part("Hatch", () => S.box(M.paint, PX, 1.352, F + 2.6, 0.5, 0.012, 0.5, { b: 0.004 }));
    part("Passenger", () => {
      S.box(M.leather, PX, 0.78, F + PZ + 0.2, 0.4, 0.62, 0.09);
      S.box(M.leather, PX, 0.5, F + PZ, 0.4, 0.08, 0.42);
      S.rod(M.suit, [PX, 0.56, F + PZ + 0.1], [PX, 0.98, F + PZ + 0.12], 0.14, { n: 10 });
      S.ball(M.skin, PX, 1.14, F + PZ + 0.1, 0.1);
      for (const sx of [-1, 1]) {
        S.rod(M.suit, [PX + sx * 0.17, 0.92, F + PZ + 0.1], [PX + sx * 0.26, 1.3, F + PZ + 0.02], 0.045);
        S.rod(M.suit, [PX + sx * 0.09, 0.56, F + PZ + 0.05], [PX + sx * 0.1, 0.54, F + PZ - 0.34], 0.06);
      }
    });
  },
  after(root, { S, M, v, F, L, r }) {
    const body = root.getObjectByName("Body");
    // Number plates: each on its own node and material so the game can turn it and change what it says.
    for (const [name, z, ry] of [["PlateF", F - 0.1, PI], ["PlateR", F + L + 0.012, 0]]) {
      const m = new T.Mesh(new T.PlaneGeometry(0.46, 0.11), new T.MeshStandardMaterial({ name: "Plate", color: 0x111111, roughness: 0.5, side: T.DoubleSide }));
      m.name = name;
      m.position.set(0, name === "PlateF" ? 0.3 : 0.52, z);
      m.rotation.y = ry;
      body.add(m);
    }
    // The tyre slasher: a three-bladed cutter that winds out of each hub.
    const h = 0.175 / 2,
      geos = [new T.CylinderGeometry(0.012, 0.012, 0.3, 8).rotateZ(PI / 2).translate(h + 0.15, 0, 0), new T.ConeGeometry(0.02, 0.06, 8).rotateZ(-PI / 2).translate(h + 0.33, 0, 0)];
    for (let j = 0; j < 3; j++) geos.push(new T.BoxGeometry(0.22, 0.004, 0.05).translate(h + 0.17, 0.027, 0).rotateX((j * 2 * PI) / 3));
    for (const n of ["FL", "FR", "RL", "RR"]) {
      const sl = Object.assign(new T.Group(), { name: "Slasher" });
      for (const g of geos) sl.add(new T.Mesh(g, M.chrome));
      root.getObjectByName(n).add(sl);
    }
  },
});
