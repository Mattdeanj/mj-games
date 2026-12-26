// Run node tools/rig-hero/rigs/cherry-bomb.mjs. Keep the saved rig key and stock contact geometry.
// Cherry Bomb, No. 7: this game's own living race car. The paint, number, name, emblem and stickers (stock-art.svg)
// are this game's designs and must stay so: no film car's name, number, bolt or sponsors.
import { truck, mix, seq, T, PI } from "../truck.mjs";
import { noseZ, screenDepth, screenSlope } from "../../../client/games/rig-hero/js/stock-face.js";
import { vinyl, prepareGLB } from "./stock-art.mjs";
const art = vinyl(),
  number = [735, 0, 426, 318],
  badge = [1210, 0, 690, 460];
const grid = (n, m, f) => seq(n + 1, (i) => seq(m + 1, (j) => f(i / n, j / m)));
const face = {};
const bell = (s, center, width) => Math.exp(-(((s - center) / width) ** 2));
const bezier = (a, b, c, d, t) => a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3;
await truck("cherry-bomb", {
  prepareGLB,
  mats: (mat) => ({
    paint: mat("Paint", 0xe3191b, 0.15, 0.31, { clearcoat: 0.77, clearcoatRoughness: 0.14 }),
    rim: mat("Rim", 0xe8b21a, 0.7, 0.3),
    gold: mat("Gold", 0xffb42a, 0.4, 0.3),
    window: mat("Glass", 0x24334b, 0.44, 0.18, { clearcoat: 0.7 }),
    eye: mat("Eye", 0xf5f8ff, 0, 0.38),
    iris: mat("Iris", 0x3f8f3a, 0.1, 0.34),
    outer: mat("IrisRing", 0x1f5a24, 0.05, 0.4),
    pupil: mat("Pupil", 0x03060a, 0, 0.54),
    teeth: mat("Teeth", 0xeaf0ff, 0, 0.4),
    mouth: mat("MouthIn", 0x30040b, 0, 0.7),
    marker: mat("Marker", 0xff9d26, 0.28, 0.32),
  }),
  body: {
    s0: 0.49,
    s1: 4.48,
    plan: (s) => 0.917 + 0.116 * bell(s, 0.96, 0.62) + 0.134 * bell(s, 3.78, 0.76),
    shoulder: (s) => 0.859 + 0.065 * bell(s, 0.98, 0.53) - 0.117 * bell(s, 0.32, 0.364) + 0.21 * bell(s, 3.97, 0.79),
    top: (s) => 0.845 - 0.15 * bell(s, 0.26, 0.56) + 0.144 * bell(s, 4.02, 0.82),
    rocker: (s) => 0.145 + 0.059 * bell(s, 0.38, 0.36) + 0.135 * bell(s, 4.72, 0.57),
    waist: 0.52,
    tuck: 0.129,
    tumble: 0.082,
    rs: 0.154,
    // Ease the recessed bonnet into the fender with zero slope at the
    // crest. Keep the middle broad enough for the hood roundel.
    crown: u => 1 - u ** 3 * (4 - 3 * u),
    cornerSteps: 6,
    crownSteps: 12,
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
    const nose = (x, y, d = 0) => [x, y, noseZ(F, x, y) - d];
    const tail = (x, y, d = 0) => [
      x,
      y,
      zs(
        4.886 -
          0.123 * (x / 0.8) ** 2 -
          0.057 * (x / 0.8) ** 4 -
          (y < 0.606 ? 0.018 : 0.054) * ((y - 0.606) / 0.32) ** 2 -
          0.018 * bell(y, 0.619, 0.041) +
          d,
      ),
    ];
    // A single curved return wraps each end panel onto the exact perimeter
    // of the body loft. Match the local tangents at both seams.
    const rearSections = [];
    function cap(at, dir, point, base, top, width) {
      const height = top - base;
      const edge = (x, y) => point(x * (width - 0.106 * (1 - y) ** 6), y * height + base + 0.04 * x ** 4 * (1 - y) ** 4);
      sheet(M.paint, 22, 48, (t, u) => edge(2 * u - 1, t), [0, 0.54, zs(at)]);
      const rim = c.section(at).slice(2),
        inner = c.section(at - dir * 0.012).slice(2);
      // Quarter-round the end panel where the shoulder turns onto the hood.
      for (const sx of [-1, 1]) {
        const rows = seq(13, (k) =>
          rim.map(([x, y], i) => {
            const t = k / 12,
              u = Math.min(1, i / 11),
              v = Math.max(0, (i - 11) / (rim.length - 12));
            const a = edge(sx * (1 - v), u),
              b = [sx * x, y, zs(at)];
            const phi = (Math.min(1, Math.max(0, (i - 9) / 6)) * PI) / 2;
            const dx = sx * 0.109 * Math.cos(phi),
              dy = 0.112 * Math.sin(phi) + 0.047 * (1 - u) ** 5;
            const dz = (point(a[0] + dx * 0.005, a[1] + dy * 0.005)[2] - a[2]) / 0.005;
            const first = [a[0] + dx, a[1] + dy, a[2] + dz];
            const reach = Math.min(0.132, Math.abs(a[2] - b[2]) * 0.4);
            const last = [sx * (x + ((x - inner[i][0]) * reach) / 0.012), y + ((y - inner[i][1]) * reach) / 0.012, b[2] + dir * reach];
            return a.map((q, j) => bezier(q, first[j], last[j], b[j], t));
          }),
        );
        S.sheet(M.paint, rows, { from: [0, 0.52, zs(at)] });
        if (dir === 1 && sx === 1) rearSections.push(...rows);
        // Close the chin with a curved return to the vehicle contact plane.
        const clearance = dir < 0 ? v.hApp : v.hDep;
        const lower = rows
          .map((r) => r[0])
          .reverse()
          .concat(seq(24, (j) => edge(sx * (1 - (j + 1) / 24), 0)));
        S.sheet(
          M.paint,
          seq(8, (k) =>
            lower.map(([x, y, z]) => {
              const t = k / 7;
              // The painted return itself reaches the contact plane. Roll
              // the outer corners up so the tyre is visible below them.
              const rise = 0.061 * Math.max(0, (Math.abs(x) - 0.28) / 0.65) ** 2;
              const ease = Math.sin((Math.min(1, t * 3.5) * PI) / 2);
              return [x * (1 - 0.125 * t * t), mix(y, clearance + rise, ease), mix(z, zs(at), t ** 3)];
            }),
          ),
          { from: [0, 0.48, zs(at)] },
        );
      }
    }
    cap(B.s0, -1, nose, 0.199, 0.63, 0.784);
    face.mouth = { y: 0.402, nose: { z: +F.toFixed(5) } };
    // Swept lamp graphics with amber corners, reflector flutes and miniature race numbers.
    for (const sx of [-1, 1]) {
      const lens = (u, t, d) => {
        const x = 0.503 + 0.264 * u - 0.023 * t,
          y = 0.569 + 0.045 * u - 0.068 * t - 0.028 * t * u;
        return nose(sx * x, y, d);
      };
      sheet(M.black, 6, 16, (t, u) => lens(u, t, 0.003));
      sheet(M.alloy, 5, 18, (t, u) => lens(0.02 + 0.96 * u, 0.06 + 0.88 * t, 0.005));
      for (let i = 0; i < 14; i++)
        sheet(i < 10 ? (i % 3 ? M.alloy : M.day) : M.marker, 2, 2, (t, u) => lens(0.025 + (i + u * 0.86) * 0.068, 0.1 + 0.8 * t, 0.007));
      art.add(number, 10, 4, (u, t) => lens(0.22 + 0.42 * (sx < 0 ? u : 1 - u), 0.04 + 0.9 * t, 0.011));
    }
    // A bowed windshield blends into a domed roof. Control points share
    // the screen tangent at the header and flatten into the rear deck.
    const start = 1.42,
      crest = 1.986,
      end = 3.06,
      foot = 4.06;
    const dy = 0.496,
      dz = crest - start,
      len = Math.hypot(dy, dz);
    const front = (t, x, d = 0) => {
      const depth = screenDepth(x) - d;
      return [x, 0.814 + dy * t - (depth * dz) / len, zs(start + dz * t) + (depth * dy) / len];
    };
    const hw = (t) => 0.823 - 0.201 * t + 0.03 * Math.sin(PI * t);
    const half = (t) => 0.766 - 0.194 * t;
    const glass = (t, x) => front(0.099 + 0.89 * t, x, 0.009);
    sheet(M.paint, 8, 32, (t, u) => front(t, (2 * u - 1) * hw(t)));
    sheet(M.black, 6, 32, (t, u) => glass(t, (2 * u - 1) * (half(t) + 0.014)).map((q, i) => (i === 2 ? q + 0.004 : q)));
    sheet(M.eye, 8, 40, (t, u) => glass(t, (2 * u - 1) * half(t)));
    face.p0 = glass(0, 0).slice(1);
    face.p1 = glass(1, 0).slice(1);
    face.xb = half(0);
    face.xt = half(1);
    const roof = (u, t, d = 0) => {
      const a = front(1, u * hw(1));
      return [
        u * (0.622 + 0.052 * Math.sin(t * PI)),
        bezier(a[1], a[1] + 0.22, 1.535 - 0.118 * u * u, 1.37 - 0.097 * u * u, t) + d,
        bezier(a[2], a[2] + 0.25, zs(2.735), zs(end - 0.072 * u * u), t),
      ];
    };
    sheet(M.paint, 18, 32, (t, u) => roof(2 * u - 1, t));
    art.add(number, 18, 16, (u, t) => roof((t - 0.5) * 1.19, 0.88 - 0.74 * u, 0.007));
    const rear = (t, u, d = 0) => {
      const a = roof(u, 1);
      return [
        u * (0.622 + 0.197 * t + 0.018 * Math.sin(PI * t)),
        bezier(a[1], a[1] - 0.133, 0.977, 0.951, t) + d,
        mix(a[2], zs(foot - 0.107 * u * u), t),
      ];
    };
    sheet(M.paint, 14, 26, (t, u) => rear(t, 2 * u - 1));
    sheet(M.window, 12, 20, (t, u) => rear(0.045 + 0.841 * t, 1.76 * u - 0.88, 0.007));
    for (const sx of [-1, 1]) {
      // Interpolate the side between the four curved edges, then bulge
      // the middle to soften the transition into the roof.
      const side = (u, t, d = 0) => {
        const a = front(t, sx * hw(t)),
          b = rear(1 - t, sx),
          r = roof(sx, u);
        return a.map(
          (q, i) =>
            mix(q, b[i], u) +
            t * (r[i] - mix(roof(sx, 0)[i], roof(sx, 1)[i], u)) +
            (i === 0 ? sx * (0.065 * Math.sin(PI * t) * Math.sin(PI * u) + d) : 0),
        );
      };
      sheet(M.paint, 16, 24, (t, u) => side(u, t));
      for (const [a, b] of [
        [0.061, 0.556],
        [0.622, 0.929],
      ]) {
        sheet(M.window, 16, 20, (t, u) => {
          const inset = 0.042 * Math.abs(t * 2 - 1) ** 8;
          return side(mix(a + inset, b - inset, u), 0.153 + 0.733 * t, 0.009);
        });
      }
      strip(M.paint, (t) => front(t, sx * hw(t)), 0.026);
      strip(M.paint, (t) => roof(sx, t), 0.023);
      strip(M.paint, (t) => rear(t, sx), 0.021);
      // Each side reads left to right. The sweep always rises to the tail.
      const flank = (s, y, d) => [sx * (flankX(s, y) + d), y, zs(s)];
      const read = (u) => (sx < 0 ? u : 1 - u);
      art.add([0, 0, 724, 365], 32, 16, (u, t) => flank(1.41 + 1.88 * u, 0.825 - 0.576 * t, 0.005));
      art.add(number, 24, 20, (u, t) => flank(1.98 + 0.98 * read(u), 0.807 - 0.601 * t, 0.012));
      art.add([760, 360, 239, 245], 10, 12, (u, t) => flank(1.411 + 0.38 * read(u), 0.775 - 0.277 * t, 0.01));
      art.add([1150, 477, 825, 250], 36, 8, (u, t) => {
        const s = 2.65 + 1.59 * u;
        return flank(s, 0.811 + 0.167 * u - 0.185 * t + 0.068 * Math.sin(PI * u), 0.006);
      });

      for (const s of [2.94, 3.12]) {
        S.rod(M.chrome, [sx * 0.76, 0.172, zs(s)], [sx * 0.959, 0.172, zs(s)], 0.068, { n: 24 });
        S.disc(M.black, sx * 0.96, 0.172, zs(s), 0.055, 0.004, { axis: "x", n: 24 });
      }
      for (const s of [0.55, 1.34]) S.disc(M.alloy, sx * 0.543, topAt(s, 0.543)[1] + 0.004, zs(s), 0.021, 0.01, { axis: "y" });
    }
    art.add(badge, 28, 20, (u, t) => topAt(1.382 - 0.88 * t, (0.5 - u) * 1.17, 0.007));
    c.seamTop(
      [
        [0.5, 0.36],
        [0.606, 0.602],
        [1.42, 0.639],
      ],
      0.006,
    );
    cap(B.s1, 1, tail, 0.309, 0.921, 0.799);
    // Wrap the rear sponsor across the seam. Intersect each return
    // section at the print height, then interpolate along the quarter.
    const rearX = (s, y) => {
      if (s <= B.s1) return flankX(s, y);
      let last;
      for (let k = rearSections.length - 1; k >= 0; k--) {
        const section = rearSections[k],
          i = section.findIndex((p) => p[1] >= y);
        if (i <= 0) continue;
        const a = section[i - 1],
          b = section[i],
          t = (y - a[1]) / (b[1] - a[1]);
        const x = mix(a[0], b[0], t),
          z = mix(a[2], b[2], t);
        if (last && z >= zs(s)) return mix(last.x, x, (zs(s) - last.z) / (z - last.z));
        last = { x, z };
      }
      throw new Error("Rear print outside quarter panel");
    };
    for (const sx of [-1, 1])
      art.add(badge, 24, 16, (u, t) => {
        const s = 4.152 + 0.499 * (sx < 0 ? u : 1 - u),
          y = 0.825 - 0.361 * t;
        return [sx * (rearX(s, y) + 0.008), y, zs(s)];
      });
    strip(M.ruby, (u) => tail((2 * u - 1) * 0.787, 0.618, 0.006), 0.006);
    const blade = (x, t) => [x, 0.908 + 0.374 * t + 0.081 * t * (x / 0.88) ** 4, zs(4.528 + 0.244 * t - 0.119 * x * x)];
    sheet(M.paint, 8, 32, (t, u) => blade((1.75 * u - 0.875) * (1 - 0.042 * t ** 9), t));
    strip(M.paint, (u) => blade((1.75 * u - 0.875) * 0.958, 1), 0.017);
    for (const x of [-0.7, -0.39, 0, 0.39, 0.7]) {
      S.rod(M.steel, [x, 0.918, tail(x, 0.918)[2]], blade(x, 0.79), 0.009);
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
    // Tuck the flat undertray inside the rising rear valance.
    const floor = body.children.find((m) => m.material.name === "Shadow").geometry.attributes.position;
    for (let i = 0; i < floor.count; i++) {
      if (floor.getZ(i) > 2.1 && floor.getY(i) < 0.39) floor.setX(i, floor.getX(i) * 0.81);
    }
    M.paint.side = T.DoubleSide;
    body.add(art.mesh());
    const tyre = vinyl();
    for (const a of [0, PI])
      tyre.add([0, 390, 616, 106], 36, 3, (u, t) => {
        const ang = a + (u - 0.5) * 1.69,
          r = 0.318 - 0.057 * t;
        return [0.176, r * Math.cos(ang), -r * Math.sin(ang)];
      });
    const label = tyre.mesh();
    for (const name of ["FL", "FR", "RL", "RR"]) {
      const w = root.getObjectByName(name);
      w.add(label.clone(), new T.Mesh(new T.TorusGeometry(0.211, 0.003, 4, 48).rotateY(PI / 2).translate(0.138, 0, 0), M.gold));
    }
    const [y, z] = face.p0,
      [y1, z1] = face.p1;
    for (const sx of [-1, 1]) {
      const eye = new T.Group();
      eye.name = sx < 0 ? "EyeL" : "EyeR";
      eye.position.set(0.221 * sx, mix(y, y1, 0.318), mix(z, z1, 0.318));
      eye.rotation.x = Math.atan2(z1 - z, y1 - y);
      eye.translateZ(screenDepth(eye.position.x));
      eye.rotateY(-Math.atan(screenSlope(eye.position.x)));
      const disc = (m, r, d, x = 0, h = 0) => {
        m.side = T.DoubleSide;
        const o = new T.Mesh(new T.CircleGeometry(r, 48), m);
        o.position.set(x, h, -d);
        o.scale.y = 1.23;
        eye.add(o);
      };
      disc(M.outer, 0.126, 0.005);
      disc(M.iris, 0.116, 0.007);
      disc(M.pupil, 0.091, 0.009);
      // Dark limbal ring, shaded upper iris and a brighter lower arc.
      const iris = eye.children[1],
        colors = [];
      const position = iris.geometry.attributes.position;
      for (let i = 0; i < position.count; i++) {
        const a = Math.atan2(position.getY(i), position.getX(i));
        const k = 0.53 - 0.48 * Math.sin(a) + 0.1 * Math.sin(19 * a);
        colors.push(k, k, k);
      }
      iris.geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      iris.material.vertexColors = true;
      disc(M.eye, 0.015, 0.011, 0.042, 0.062);
      disc(M.eye, 0.006, 0.011, 0.063, 0.039);
      body.add(eye);
    }
    console.log(JSON.stringify(face));
  },
});
