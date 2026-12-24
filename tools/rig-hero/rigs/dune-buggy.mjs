// node tools/rig-hero/rigs/dune-buggy.mjs : builds client/games/rig-hero/models/dune-buggy.glb.
// A Manx-style dune buggy on a shortened Beetle floorpan with a V8 hung out the back: the one-piece fibreglass tub in
// metalflake orange with its swept front wings, bug-eye lamps on the nose, a flat screen, two bucket seats and a roll
// hoop, the engine in the open with eight pipes, skinny ribbed tyres in front and wide paddle tyres behind.
// Built on the body kit; the lines are an estimate.
import { truck, curve, line, mix, seq, rect, fillet, circle, T, PI } from "../truck.mjs";
const END = 2.76;
await truck("dune-buggy", {
  mats: (mat) => ({ paint: mat("Paint", 0xf07c12, 0.55, 0.3, { clearcoat: 1, clearcoatRoughness: 0.08 }), rim: mat("Rim", 0xd9dadc, 0.95, 0.18), seat: mat("Seat", 0x1a1a1c, 0, 0.7), block: mat("Block", 0xd25a12, 0.4, 0.5), white: mat("White", 0xe9e9e4, 0.1, 0.4) }),
  body: {
    s0: 0.05,
    s1: END,
    plan: curve([[0.05, 0.4], [0.2, 0.62], [0.62, 0.86], [1.05, 0.74], [1.6, 0.74], [2.2, 0.9], [END, 0.9]]),
    shoulder: curve([[0.05, 0.8], [0.2, 0.85], [0.62, 0.9], [1.1, 0.88], [1.5, 0.83], [2.0, 0.86], [2.4, 0.95], [END, 0.92]]),
    top: curve([[0.05, 0.83], [0.2, 0.9], [0.62, 0.97], [1.1, 0.97], [1.5, 0.85], [2.0, 0.88], [2.4, 0.99], [END, 0.94]]),
    rocker: line([[0.05, 0.735], [0.3, 0.6], [0.9, 0.38], [2.3, 0.38], [END, 0.5]]),
    waist: 0.5,
    tuck: 0.1,
    tumble: 0.05,
    rs: 0.08,
    crownP: 2.2,
    open: [[1.16, 2.12]],
    lip: 0.06,
  },
  arch: { W: 0.44, H: 0.42, n: 2.2, rear: { W: 0.46, H: 0.47 } },
  wheels: (M) => ({ tw: 0.2, rimR: 0.55, tread: "road", face: "steel", n: 8, dish: 0.5, lugs: 5, cap: M.chrome, capR: 0.3 }),
  rearWheel: { tw: 0.38, rimR: 0.5, tread: "paddle", face: "steel", n: 8, dish: 0.75, lugs: 5, capR: 0.26 },
  draw(c) {
    const { S, M, v, zs, flankX, seamTop, topAt, L, r } = c;
    // bug-eye lamps, the flat screen in its bright frame, mirrors
    for (const sx of [-1, 1]) {
      S.ball(M.chrome, sx * 0.4, 0.99, zs(0.42), 0.085, { sz: 1.2 });
      S.lampRound(sx * 0.4, 0.99, zs(0.35), 0.075, { two: false, bezel: M.chrome, bw: 0.01, depth: 0.03 });
      S.rod(M.chrome, [sx * 0.4, 0.9, zs(0.44)], [sx * 0.4, 0.96, zs(0.44)], 0.02);
      S.box(M.amber, sx * 0.62, 0.9, zs(0.3), 0.06, 0.03, 0.04, { b: 0.01 });
      S.rod(M.chrome, [sx * 0.62, 0.97, zs(1.14)], [sx * 0.6, 1.36, zs(1.22)], 0.014);
      S.mirror([sx > 0 ? 0.66 : 0.66, 1.2, zs(1.2)], { w: 0.12, h: 0.08, arm: 0.06, m: M.chrome, round: true, two: sx > 0 });
    }
    S.bar(M.chrome, [-0.61, 1.36, zs(1.22)], [0.61, 1.36, zs(1.22)], 0.028, 0.028);
    S.bar(M.chrome, [-0.62, 0.975, zs(1.14)], [0.62, 0.975, zs(1.14)], 0.028, 0.028);
    S.sheet(M.glass, [[[-0.6, 0.98, zs(1.142)], [0.6, 0.98, zs(1.142)]], [[-0.59, 1.35, zs(1.218)], [0.59, 1.35, zs(1.218)]]], { flat: true });
    seamTop([[0.1, 0.02], [1.1, 0.02]], 0.006, M.white);
    // the nose: number plate, tow loop, nerf bar
    S.tube(M.chrome, [[-0.36, 0.76, zs(0.08)], [-0.3, 0.76, zs(0.01)], [0.3, 0.76, zs(0.01)], [0.36, 0.76, zs(0.08)]], 0.02, { n: 8 });
    for (const sx of [-1, 1]) S.rod(M.chrome, [sx * 0.22, 0.76, zs(0.01)], [sx * 0.22, 0.78, zs(0.14)], 0.014);
    S.box(M.black, 0, v.hApp + 0.008, zs(0.07), 0.5, 0.016, 0.12);
    // the cockpit: seats, wheel, the hoop with its stays
    c.drawCabin({ s0: 1.16, s1: 2.12, rows: [], dash: true, m: M.seat });
    for (const sx of [-1, 1]) S.seat(sx * 0.34, 0.45, zs(1.5), { w: 0.44, m: M.seat, back: 0.56 });
    S.tube(M.chrome, [[-0.72, 0.84, zs(2.14)], [-0.66, 1.4, zs(2.16)], [0.66, 1.4, zs(2.16)], [0.72, 0.84, zs(2.14)]], 0.028, { n: 10 });
    for (const sx of [-1, 1]) S.rod(M.chrome, [sx * 0.62, 1.36, zs(2.17)], [sx * 0.66, 0.94, zs(2.68)], 0.02);
    // the V8 in the open: block, heads, air cleaner, eight pipes into two collectors, the cradle
    const ze = zs(3.02);
    S.box(M.block, 0, 0.66, ze, 0.42, 0.3, 0.52, { b: 0.04, seg: 3 });
    S.box(M.steel, 0, 0.6, zs(2.7), 0.36, 0.3, 0.2, { b: 0.04 });
    for (const sx of [-1, 1]) {
      S.box(M.block, sx * 0.24, 0.8, ze, 0.2, 0.2, 0.5, { b: 0.03, rz: -sx * 0.7 });
      S.box(M.chrome, sx * 0.3, 0.9, ze, 0.16, 0.05, 0.48, { b: 0.02, rz: -sx * 0.7 });
      for (let i = 0; i < 4; i++) {
        const z = ze - 0.18 + i * 0.12;
        S.tube(M.chrome, [[sx * 0.34, 0.76, z], [sx * 0.5, 0.74, z + 0.02], [sx * 0.56, 0.84, z + 0.1], [sx * 0.56, 0.98, ze + 0.3]], 0.02, { n: 8 });
      }
      S.rod(M.chrome, [sx * 0.56, 0.98, ze + 0.28], [sx * 0.56, 1.04, ze + 0.34], 0.04, { r2: 0.05 });
      S.rod(M.steel, [sx * 0.3, 0.5, zs(2.7)], [sx * 0.24, 0.5, zs(L) - 0.06], 0.02);
    }
    S.disc(M.chrome, 0, 1.0, ze, 0.17, 0.07, { axis: "y", n: 20 });
    S.disc(M.block, 0, 0.94, ze, 0.06, 0.1, { axis: "y", n: 12 });
    S.disc(M.steel, 0, 0.66, ze + 0.28, 0.12, 0.04, { n: 16 });
    S.box(M.steel, 0, v.hDep + 0.03, zs(L) - 0.06, 0.56, 0.06, 0.12, { b: 0.01 });
    for (const sx of [-1, 1]) S.box(M.tail, sx * 0.78, 0.8, zs(END) + 0.006, 0.1, 0.06, 0.012, { b: 0.004 });
    S.box(M.black, 0, 0.7, zs(END) - 0.005, 1.7, 0.42, 0.01);
    c.drawUnder({ exhaust: false, tank: false, rails: false });
  },
});
