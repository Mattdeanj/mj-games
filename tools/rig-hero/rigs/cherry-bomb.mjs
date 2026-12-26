// Run node tools/rig-hero/rigs/cherry-bomb.mjs. Keep the saved rig key and stock contact geometry.
import { truck, mix, seq, T, PI } from "../truck.mjs";
import { noseZ } from "../../../client/games/rig-hero/js/stock-face.js";
import { vinyl, prepareGLB } from "./stock-art.mjs";
const art = vinyl(),
  number = [735, 0, 426, 318],
  badge = [1210, 0, 690, 460];
const grid = (n, m, f) => seq(n + 1, (i) => seq(m + 1, (j) => f(i / n, j / m)));
const face = {};
await truck("cherry-bomb", {
  prepareGLB,
  mats: (mat) => ({
    paint: mat("Paint", 0xe3191b, 0.15, 0.31, { clearcoat: 0.77, clearcoatRoughness: 0.14 }),
    rim: mat("Rim", 0xc5141a, 0.43, 0.3),
    gold: mat("Gold", 0xffb42a, 0.4, 0.3),
    window: mat("Glass", 0x24334b, 0.44, 0.18, { clearcoat: 0.7 }),
    eye: mat("Eye", 0xf5f8ff, 0, 0.38),
    iris: mat("Iris", 0x239fd0, 0.1, 0.34),
    outer: mat("IrisRing", 0x092239, 0.05, 0.4),
    pupil: mat("Pupil", 0x04060b, 0, 0.4),
    teeth: mat("Teeth", 0xeaf0ff, 0, 0.4),
    mouth: mat("MouthIn", 0x30040b, 0, 0.7),
    marker: mat("Marker", 0xff9d26, 0.28, 0.32),
  }),
  body: {
    s0: 0.26,
    s1: 4.77,
    plan: (s) =>
      0.938 +
      0.049 * Math.exp(-((s - 0.97) ** 2) / 0.31) +
      0.06 * Math.exp(-((s - 3.75) ** 2) / 0.5) -
      0.09 * Math.exp(-((s - 4.9) ** 2) / 0.095) -
      0.051 * Math.exp(-((s - 0.22) ** 2) / 0.055),
    shoulder: (s) => 0.89 - 0.198 * Math.exp(-((s - 0.22) ** 2) / 0.144) + 0.124 * Math.exp(-((s - 3.89) ** 2) / 0.89),
    top: (s) => 0.866 - 0.181 * Math.exp(-((s - 0.2) ** 2) / 0.25) + 0.103 * Math.exp(-((s - 4) ** 2) / 0.86),
    rocker: 0.17,
    waist: 0.54,
    tuck: 0.094,
    tumble: 0.043,
    rs: 0.106,
    crownP: 3,
  },
  arch: { W: 0.405, H: 0.418, n: 2.06 },
  wheels: (M) => ({ tw: 0.32, rimR: 0.598, tread: "slick", face: "steel", n: 8, dish: 0.41, lugs: 5, cap: M.black, capR: 0.11 }),
  draw(c) {
    const { S, M, B, zs, F, v, topAt, flankX, part } = c;
    const sheet = (m, n, k, f, from = [0, 0.58, 0]) => S.sheet(m, grid(n, k, f), { from });
    const strip = (m, fn, r) =>
      S.tube(
        m,
        seq(25, (i) => fn(i / 24)),
        r,
      );
    c.drawUnder({ exhaust: false, tank: false, rails: false });
    // Roll the edge of the nose into the shoulders, including the chin return.
    const z = (x, y) => noseZ(F, x, y);
    const nose = (x, y, d = 0) => [x, y, z(x, y) - d];
    const join = (a, b, t) => a.map((q, i) => mix(q, b[i], t));
    // Narrow the corners at the chin and brow. The cap runs to the actual
    // cross-section of the hood, with a separate outward normal on each side.
    const width = (y) => 0.831 - 0.119 * ((y - 0.425) / 0.248) ** 4;
    sheet(M.paint, 30, 60, (t, u) => {
      const y = mix(0.177, 0.673, t);
      return nose((2 * u - 1) * width(y), y);
    });
    for (const sx of [-1, 1]) {
      const sec = c.section(B.s0).slice(2);
      const border = sec.map(([x, y]) => [sx * x, y, zs(B.s0)]);
      const front = sec.map((_, i) => {
        if (i >= 16) return nose(sx * width(0.673) * (1 - (i - 16) / (sec.length - 17)), 0.673);
        const y = mix(0.177, 0.673, i / 16);
        return nose(sx * width(y), y);
      });
      const rolled = (p, i, t) => {
        const q = join(front[i], p, t),
          bow = Math.sin(PI * t);
        q[0] += sx * 0.027 * bow * Math.min(1, Math.max(0, (16 - i) / 4));
        q[1] += 0.018 * bow * Math.min(1, Math.max(0, (i - 10) / 6));
        return q;
      };
      S.sheet(
        M.paint,
        seq(9, (k) => border.map((p, i) => rolled(p, i, k / 8))),
        { from: [0, 0.39, zs(0.32)] },
      );
    }
    sheet(M.paint, 8, 44, (t, u) => {
      const x = (2 * u - 1) * width(0.177);
      return [x * (1 + 0.075 * t), mix(0.177, v.hApp, Math.sin((t * PI) / 2)), mix(z(x, 0.177), zs(0.27), t * t)];
    });
    S.box(M.black, 0, v.hApp + 0.011, zs(0.19), 0.48, 0.022, 0.286);
    face.mouth = { y: 0.402, nose: { z: +F.toFixed(5) } };
    // Swept lamp graphics with amber corners, reflector flutes and miniature race numbers.
    for (const sx of [-1, 1]) {
      const lens = (u, t, d) => {
        const x = 0.503 + 0.264 * u - 0.023 * t,
          y = 0.583 + 0.047 * u - 0.068 * t - 0.028 * t * u;
        return nose(sx * x, y, d);
      };
      sheet(M.black, 6, 16, (t, u) => lens(u, t, 0.003));
      sheet(M.alloy, 5, 18, (t, u) => lens(0.02 + 0.96 * u, 0.06 + 0.88 * t, 0.005));
      for (let i = 0; i < 14; i++)
        sheet(i < 10 ? (i % 3 ? M.alloy : M.day) : M.marker, 2, 2, (t, u) => lens(0.025 + (i + u * 0.86) * 0.068, 0.1 + 0.8 * t, 0.007));
      art.add(number, 10, 4, (u, t) => lens(0.22 + 0.42 * (sx < 0 ? u : 1 - u), 0.04 + 0.9 * t, 0.011));
    }
    // Fastback shell, rounded roof and inset dark glazing.
    const start = 1.48,
      crest = 2.12,
      end = 2.94,
      foot = 3.94;
    const rail = (t) => 1.336 + 0.041 * Math.sin(PI * t) - 0.013 * t;
    const front = (t, x) => [x, 0.839 + 0.497 * t, zs(mix(start, crest, t))];
    const hw = (t) => 0.816 - 0.157 * t;
    const glass = (t, x) => [x, 0.861 + 0.462 * t, zs(mix(start, crest, (0.022 + 0.462 * t) / 0.497)) - 0.008];
    const half = (t) => 0.774 - 0.15 * t;
    sheet(M.paint, 14, 30, (t, u) => front(t, (2 * u - 1) * hw(t)));
    sheet(M.black, 12, 32, (t, u) => {
      const p = glass(t, (2 * u - 1) * (half(t) + 0.012));
      p[2] += 0.003;
      return p;
    });
    sheet(M.eye, 12, 32, (t, u) => glass(t, (2 * u - 1) * half(t)));
    face.p0 = glass(0, 0).slice(1);
    face.p1 = glass(1, 0).slice(1);
    face.xb = half(0);
    face.xt = half(1);
    const roof = (u, t, d = 0) => [0.659 * u, rail(t) + 0.058 * (1 - u * u) + d, zs(mix(crest, end, t))];
    sheet(M.paint, 20, 32, (t, u) => roof(u * 2 - 1, t));
    sheet(M.paint, 6, 32, (t, u) => join(front(1, (2 * u - 1) * hw(1)), roof(u * 2 - 1, 0), t));
    art.add(number, 22, 20, (u, t) => roof((t - 0.5) * 1.19, 0.94 - 0.88 * u, 0.005));
    const rear = (t, u, d = 0) => [u * mix(0.659, 0.829, t), mix(rail(1) + 0.058 * (1 - u * u), 0.956, t) + d, zs(mix(end, foot, t))];
    sheet(M.paint, 20, 32, (t, u) => rear(t, 2 * u - 1));
    sheet(M.window, 16, 22, (t, u) => rear(0.05 + 0.86 * t, 1.73 * u - 0.865, 0.006));
    for (const sx of [-1, 1]) {
      const side = (u, t, d = 0) => {
        const s = mix(mix(start, crest, t), mix(foot, end, t), u);
        return [sx * (mix(mix(0.816, 0.829, u), 0.659, t) + 0.027 * Math.sin(PI * t) + d), mix(mix(0.839, 0.956, u), rail(u), t), zs(s)];
      };
      sheet(M.paint, 18, 32, (t, u) => side(u, t));
      for (const [a, b] of [
        [0.058, 0.564],
        [0.625, 0.927],
      ]) {
        sheet(M.window, 12, 20, (t, u) => side(mix(a, b, u), 0.112 + 0.791 * t, 0.006));
      }
      strip(M.paint, (t) => front(t, sx * hw(t)), 0.03);
      strip(M.paint, (t) => roof(sx, t), 0.033);
      strip(M.paint, (t) => rear(t, sx), 0.027);
      // Each side reads left to right. The bolt always points forward.
      const flank = (s, y, d) => [sx * (flankX(s, y) + d), y, zs(s)];
      const read = (u) => (sx < 0 ? u : 1 - u);
      art.add([0, 0, 724, 365], 40, 16, (u, t) => flank(1.41 + 1.88 * u, 0.825 - 0.576 * t, 0.005));
      art.add(number, 24, 20, (u, t) => flank(1.98 + 0.98 * read(u), 0.807 - 0.601 * t, 0.012));
      art.add([760, 360, 239, 245], 10, 12, (u, t) => flank(1.411 + 0.38 * read(u), 0.775 - 0.277 * t, 0.01));
      art.add([1150, 477, 825, 250], 48, 10, (u, t) => {
        const s = 2.65 + 1.59 * u;
        return flank(s, 0.844 + 0.116 * u - 0.185 * t + 0.068 * Math.sin(PI * u), 0.006);
      });
      art.add(badge, 18, 14, (u, t) => flank(4.17 + 0.57 * read(u), 0.818 - 0.392 * t, 0.008));
      for (const s of [2.94, 3.12]) {
        S.rod(M.chrome, [sx * 0.76, 0.172, zs(s)], [sx * 0.959, 0.172, zs(s)], 0.068, { n: 24 });
        S.disc(M.black, sx * 0.96, 0.172, zs(s), 0.055, 0.004, { axis: "x", n: 24 });
      }
      for (const s of [0.44, 1.34]) S.disc(M.alloy, sx * 0.543, topAt(s, 0.543)[1] + 0.004, zs(s), 0.021, 0.01, { axis: "y" });
    }
    art.add(badge, 28, 20, (u, t) => topAt(1.35 - 0.99 * t, (0.5 - u) * 1.28, 0.006));
    c.seamTop(
      [
        [0.349, 0.36],
        [0.43, 0.622],
        [1.42, 0.693],
      ],
      0.006,
    );
    // Tail face bows out below a swept blade. Stays attach at the deck, not the glass.
    const tail = (x, y, d = 0) => [
      x,
      y,
      zs(4.884 - 0.099 * (x / 0.87) ** 4 - 0.029 * ((y - 0.61) / 0.37) ** 2 - 0.021 * Math.exp(-(((y - 0.619) / 0.032) ** 2)) + d),
    ];
    sheet(M.paint, 14, 36, (t, u) => tail((2 * u - 1) * 0.863, mix(v.hDep, 0.94, t)));
    for (const y of [0.94, v.hDep])
      sheet(M.paint, 5, 36, (t, u) => join(tail(0.863 * (2 * u - 1), y), [0.849 * (2 * u - 1), y, zs(4.746)], t));
    for (const sx of [-1, 1]) {
      const sec = c.section(B.s1).slice(2, 19);
      S.sheet(
        M.paint,
        seq(6, (k) =>
          sec.map(([x, y], i) => {
            const t = k / 5;
            const p = join([sx * x, y, zs(4.77)], tail(sx * 0.863, mix(v.hDep, 0.94, i / (sec.length - 1))), t);
            p[0] += sx * 0.012 * Math.sin(t * PI);
            return p;
          }),
        ),
        { from: [0, 0.62, zs(4.59)] },
      );
    }
    S.box(M.black, 0, v.hDep + 0.01, zs(4.79), 0.49, 0.02, 0.108);
    strip(M.ruby, (u) => tail((2 * u - 1) * 0.84, 0.618, 0.006), 0.007);
    const blade = (x, t) => [x, 0.925 + 0.348 * t + 0.046 * t * (x / 0.88) ** 4, zs(4.673 + 0.169 * t - 0.053 * x * x)];
    sheet(M.paint, 8, 36, (t, u) => blade(1.768 * u - 0.884, t));
    strip(M.paint, (u) => blade(1.768 * u - 0.884, 1), 0.017);
    for (const x of [-0.7, -0.39, 0, 0.39, 0.7]) {
      S.rod(M.steel, [x, 0.941, zs(4.824)], blade(x, 0.79), 0.009);
      S.ball(M.alloy, ...blade(x, 0.79), 0.018, { n: 8 });
    }
    for (const sx of [-1, 1]) {
      const light = (t, u, d) =>
        tail(sx * (0.42 + 0.366 * u - 0.026 * t - 0.043 * (2 * t - 1) ** 2 * u ** 3), 0.865 - 0.177 * t - 0.024 * u, d);
      sheet(M.ruby, 5, 14, (t, u) => light(t, u, 0.004));
      for (let i = 0; i < 13; i++)
        sheet(i < 2 ? M.alloy : i < 10 ? (i === 5 || i === 6 ? M.tail : M.ruby) : M.marker, 3, 3, (t, u) =>
          light(0.08 + 0.84 * t, 0.03 + 0.072 * (i + 0.9 * u), 0.008),
        );
    }
    art.add([0, 510, 707, 200], 24, 8, (u, t) => tail(0.788 * (u - 0.5), 0.87 - 0.204 * t, 0.008));
    art.add([0, 714, 1080, 119], 36, 6, (u, t) => tail(1.23 * u - 0.692, 0.521 - 0.124 * t, 0.006));
    art.add(number, 10, 6, (u, t) => tail(0.54 + 0.162 * u, 0.533 - 0.147 * t, 0.008));
    // Fallback expression for static model viewers.
    part("Lids", () =>
      sheet(M.paint, 3, 28, (t, u) => {
        const h = 1 - t * (0.18 - 0.083 * Math.sin(PI * u * 2) ** 2),
          p = glass(h, (2 * u - 1) * half(h));
        p[2] -= 0.024;
        return p;
      }),
    );
    part("Mouth", () => {
      for (const [m, k, d] of [
        [M.mouth, 1, 0.006],
        [M.teeth, 0.86, 0.012],
      ])
        sheet(m, 6, 32, (t, u) => {
          const a = u * 2 - 1;
          return nose(a * 0.48 * k, 0.38 + 0.092 * a * a + (0.5 - t) * 0.146 * (1 - a * a) * k, d);
        });
    });
  },
  after(root, { M }) {
    const body = root.getObjectByName("Body");
    M.paint.side = T.DoubleSide;
    body.add(art.mesh());
    const tyre = vinyl();
    for (const a of [0, PI])
      tyre.add([0, 390, 616, 106], 44, 4, (u, t) => {
        const ang = a + (u - 0.5) * 1.69,
          r = 0.318 - 0.057 * t;
        return [0.176, r * Math.cos(ang), -r * Math.sin(ang)];
      });
    const label = tyre.mesh();
    for (const name of ["FL", "FR", "RL", "RR"]) {
      const w = root.getObjectByName(name);
      w.add(label.clone(), new T.Mesh(new T.TorusGeometry(0.211, 0.003, 5, 64).rotateY(PI / 2).translate(0.138, 0, 0), M.gold));
    }
    const [y, z] = face.p0,
      [y1, z1] = face.p1;
    for (const sx of [-1, 1]) {
      const eye = new T.Group();
      eye.name = sx < 0 ? "EyeL" : "EyeR";
      eye.position.set(0.237 * sx, mix(y, y1, 0.338), mix(z, z1, 0.338));
      eye.rotation.x = Math.atan2(z1 - z, y1 - y);
      const disc = (m, r, d, x = 0, h = 0) => {
        m.side = T.DoubleSide;
        const o = new T.Mesh(new T.CircleGeometry(r, 48), m);
        o.position.set(x, h, -d);
        o.scale.y = 1.35;
        eye.add(o);
      };
      disc(M.outer, 0.137, 0.003);
      disc(M.iris, 0.124, 0.005);
      disc(M.pupil, 0.096, 0.007);
      // Dark limbal ring, shaded upper iris and a cyan lower arc.
      const iris = eye.children[1],
        colors = [];
      const position = iris.geometry.attributes.position;
      for (let i = 0; i < position.count; i++) {
        const a = Math.atan2(position.getY(i), position.getX(i));
        const k = 0.64 - 0.44 * Math.sin(a) + 0.1 * Math.sin(19 * a);
        colors.push(k, k, k);
      }
      iris.geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      iris.material.vertexColors = true;
      disc(M.eye, 0.022, 0.009, 0.045, 0.077);
      disc(M.eye, 0.009, 0.009, 0.074, 0.046);
      body.add(eye);
    }
    console.log(JSON.stringify(face));
  },
});
