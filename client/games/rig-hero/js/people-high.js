// Local +Z is forward. Each row describes one cross section of a garment
// or limb. All poses have the same topology so the joints stay connected.
import * as T from "../vendor/three.module.min.js";

const coats = [0x403e3e, 0x7e3630, 0x293d55, 0x627064, 0xb59668, 0x375451, 0xc3bcb1, 0x485672, 0x975540, 0x282e32];
// in the stands: the bright shirts of a show crowd
const shirts = [0xe67a2e, 0xd94a3a, 0x3b6fd1, 0x2e9a57, 0xf2d43a, 0x49b3c4, 0xf0f0f0, 0x7d4bb0, 0xe0a33a, 0xe8e2d2];
const skin = [0xba7850, 0xe2ad81, 0x81492c, 0xd59164, 0x673f30, 0xebbd93];
const hair = [0x251c19, 0x422d21, 0x181516, 0x9d7451, 0x3b2822, 0x736258];
function person(id, sit = 0, clap = 0, stride = 0, part = "all", wear = coats) {
  const spot = part !== "all",
    arm = part === "arm",
    P = [],
    C = [],
    I = [];
  function form(color, rows, n = 5) {
    const base = P.length / 3,
      c = new T.Color(color);
    for (const [x, y, z, w, d] of rows)
      for (let i = 0; i < n; i++) {
        const a = (i * 2 * Math.PI) / n;
        P.push(x + w * Math.sin(a), y, z + d * Math.cos(a));
        C.push(c.r, c.g, c.b);
      }
    for (let k = 0; k < rows.length - 1; k++)
      for (let i = 0; i < n; i++) {
        const a = base + k * n + i,
          b = base + k * n + ((i + 1) % n);
        I.push(a, b, a + n, b, b + n, a + n);
      }
    const top = base + (rows.length - 1) * n;
    for (let i = 1; i < n - 1; i++) I.push(base, base + i + 1, base + i, top, top + i, top + i + 1);
  }
  const flesh = skin[id % 6],
    cloth = spot ? 0xe8782a : wear[id],
    pants = [0x28313f, 0x383733, 0x384c60, 0x5d5142][id % 4];
  const y = -0.45 * sit,
    w = 0.21 + 0.012 * (id % 4),
    boot = id % 3 ? 0x27262a : 0xc8c5b9;
  if (!arm) {
    form(
      cloth,
      [
        [0, 0.82 + y, 0, w + 0.028, 0.163],
        [0, 1.07 + y, 0, w * 0.88, 0.135],
        [0, 1.39 + y, 0.012, w + 0.035, 0.15],
        [0, 1.47 + y, 0, 0.11, 0.096]
      ],
      8
    );
    form(
      flesh,
      [
        [0, 1.44 + y, 0, 0.076, 0.07],
        [0, 1.55 + y, 0.02, 0.077, 0.08]
      ],
      5
    );
    form(
      flesh,
      [
        [0, 1.5 + y, 0.064, 0.066, 0.073],
        [0, 1.59 + y, 0.026, 0.102, 0.112],
        [0, 1.69 + y, 0.02, 0.103, 0.105],
        [0, 1.735 + y, 0.012, 0.078, 0.083]
      ],
      7
    );
    form(
      spot ? 0x614933 : hair[id % 6],
      [
        [0, 1.645 + y, -0.005, 0.112, 0.115],
        [0, 1.723 + y, 0.01, 0.111, 0.117],
        [0, 1.765 + y, 0.008, 0.068, 0.074]
      ],
      7
    );
    if (id % 3 === 0 && !spot)
      form(hair[id % 6], [
        [0, 1.39 + y, -0.08, 0.111, 0.074],
        [0, 1.68 + y, -0.04, 0.114, 0.094]
      ]);
    if (id % 3 === 1 || spot)
      form(
        spot ? 0x70533a : pants,
        [
          [0, 1.675 + y, 0.09, 0.122, 0.135],
          [0, 1.7 + y, 0.09, 0.123, 0.135]
        ],
        7
      );
    if (!spot) {
      // Small inset eyes, nose bridge and a shadow below the lower lip.
      const mark = (color, points) => {
        const c = new T.Color(color),
          a = P.length / 3;
        for (const [x, h, z] of points) {
          P.push(x, h + y, z);
          C.push(c.r, c.g, c.b);
        }
        I.push(a, a + 1, a + 2);
      };
      for (const d of [-1, 1]) {
        mark(0x392524, [
          [0.019 * d, 1.612, 0.136],
          [0.065 * d, 1.617, 0.111],
          [0.041 * d, 1.597, 0.129]
        ]);
        mark(d === 1 ? flesh : 0x985d45, [
          [0, 1.618, 0.14],
          [0.019 * d, 1.567, 0.14],
          [0, 1.573, 0.163]
        ]);
      }
      mark(0x6f3d30, [
        [-0.033, 1.543, 0.139],
        [0.033, 1.543, 0.139],
        [0, 1.532, 0.146]
      ]);
    }
    if (spot) {
      form(
        0xffefc6,
        [
          [0, 1.16, 0, 0.22, 0.15],
          [0, 1.23, 0, 0.23, 0.16]
        ],
        10
      );
      form(
        0x6b5037,
        [
          [0, 1.71, 0, 0.205, 0.205],
          [0, 1.734, 0, 0.204, 0.205]
        ],
        14
      );
      form(
        0x614933,
        [
          [0, 1.73, 0, 0.13, 0.135],
          [0, 1.82, 0, 0.096, 0.102]
        ],
        12
      );
      form(0xbd784e, [
        [0, 1.565, 0.138, 0.024, 0.029],
        [0, 1.632, 0.127, 0.016, 0.012]
      ]);
      for (const side of [-1, 1]) {
        form(0x262228, [
          [side * 0.047, 1.597, 0.13, 0.043, 0.017],
          [side * 0.047, 1.638, 0.125, 0.048, 0.021]
        ]);
        form(0xffedb1, [
          [side * 0.105, 1.225, 0.128, 0.036, 0.014],
          [side * 0.128, 1.4, 0.135, 0.035, 0.018],
          [side * 0.117, 1.455, 0.088, 0.03, 0.025]
        ]);
      }
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 0.111,
      step = side * stride,
      foot = 0.4 * sit + 0.31 * step,
      lift = Math.max(0, -step) * 0.085;
    if (!arm) {
      form(
        pants,
        [
          [x, 0.095 + lift, foot, 0.078, 0.08],
          [x, 0.46, 0.42 * sit + 0.18 * step, 0.087, 0.094],
          [x, 0.815 + y + 0.12 * sit, 0, 0.104, 0.119],
          [x, 0.88 + y, 0, 0.099, 0.108]
        ],
        6
      );
      form(
        boot,
        [
          [x, 0.004 + lift, foot + 0.055, 0.09, 0.165],
          [x, 0.084 + lift, foot + 0.055, 0.093, 0.16],
          [x, 0.137 + lift, foot, 0.073, 0.09]
        ],
        5
      );
    }
    if (spot && !arm) continue;
    const elbow = side * (0.26 + 0.04 * clap),
      hand = side * (0.253 - 0.211 * clap - 0.087 * sit);
    const ey = 1.1 + y + 0.086 * clap,
      ez = 0.06 + 0.14 * sit + 0.14 * clap - step * 0.11;
    const hy = 0.84 + y + 0.23 * sit + 0.69 * clap,
      hz = 0.12 + 0.32 * sit + 0.31 * clap - step * 0.27;
    form(spot ? 0x3c4852 : cloth, [
      [elbow, ey, ez, 0.066, 0.075],
      [side * 0.255, 1.345 + y, 0, 0.083, 0.091],
      [side * 0.216, 1.43 + y, 0, 0.063, 0.073]
    ]);
    form(id % 2 || spot ? flesh : cloth, [
      [hand, hy, hz, 0.045, 0.049],
      [elbow, ey, ez, 0.066, 0.075]
    ]);
    form(flesh, [
      [hand, hy - 0.092, hz + 0.027, 0.041, 0.045],
      [hand, hy + 0.022, hz, 0.052, 0.061]
    ]);
    if (arm) break;
  }
  return { P, C, I };
}

function geometry({ P, C, I }) {
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(P, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
export function marshal(group) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: T.DoubleSide });
  const add = (parent, geo) => {
    const mesh = new T.Mesh(geo, mat);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  add(group, geometry(person(1, 0, 0, 0, "body")));
  return [-1, 1].map((side) => {
    const pivot = new T.Group();
    group.add(pivot);
    pivot.position.set(side * 0.25, 1.42, 0);
    const geo = geometry(person(1, 0, 0, 0, "arm")).translate(0.25, -1.42, 0);
    if (side > 0) geo.scale(-1, 1, 1);
    add(pivot, geo);
    return pivot;
  });
}

// Project the same coloured triangles into a small atlas, back to front.
// The two rows show seated and cheering poses, with transparent aisles.
function pictures() {
  const c = document.createElement("canvas");
  c.width = 960;
  c.height = 384;
  const ctx = c.getContext("2d"),
    color = new T.Color();
  for (let id = 0; id < 10; id++)
    for (let up = 0; up < 2; up++) {
      const { P, C, I } = person(id, 1 - up, up, 0, "all", shirts),
        faces = [];
      for (let k = 0; k < I.length; k += 3) {
        const a = 3 * I[k],
          b = 3 * I[k + 1],
          d = 3 * I[k + 2];
        faces.push({ a, b, d, z: P[a + 2] + P[b + 2] + P[d + 2] });
      }
      for (const { a, b, d } of faces.sort((u, v) => u.z - v.z)) {
        ctx.fillStyle = ctx.strokeStyle = color.fromArray(C, a).getStyle();
        ctx.beginPath();
        for (const i of [a, b, d]) ctx.lineTo(id * 96 + 48 + P[i] * 96, 190 + up * 192 - P[i + 1] * 96);
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
      }
    }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

// The stadium lights hang above the stands: a face turned to the floor still catches them, as the plain crowd's do.
function lift(g) {
  const n = g.attributes.normal,
    v = new T.Vector3();
  for (let i = 0; i < n.count; i++) {
    v.fromBufferAttribute(n, i).multiplyScalar(0.5);
    v.y += 0.89;
    v.normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
}

function batch(group, mat, id, capacity, crowd, stands) {
  const base = person(id, 0, 0, 0, "all", stands ? shirts : coats),
    g = geometry(base),
    m = new T.InstancedMesh(g, mat, capacity);
  if (stands) lift(g);
  m.frustumCulled = false;
  m.count = 0;
  group.add(m);
  const A = person(id, crowd ? 1 : 0, 0, crowd ? 0 : -1).P,
    B = person(id, 0, crowd ? 1 : 0, crowd ? 0 : 1).P;
  const p = g.attributes.position;
  m.pose = (a, b, sway = 0) => {
    for (let i = 0; i < p.array.length; i++) p.array[i] = base.P[i] * (1 - a - b) + a * A[i] + b * B[i];
    if (sway) for (let i = 0; i < p.array.length; i += 3) p.array[i] += sway * Math.max(0, p.array[i + 1] - 0.65);
    p.needsUpdate = true;
  };
  return m;
}

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
// Everyday clothes, not sweets: the strongest colours are washed out a little, as cloth is under open sky
function calmed(sh) {
  sh.fragmentShader = sh.fragmentShader.replace(
    "#include <alphatest_fragment>",
    "{ float g = dot(diffuseColor.rgb, vec3(.3, .59, .11)), hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), lo = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(g), .5 * smoothstep(.25, .9, (hi - lo) / max(hi, .01))); }\n#include <alphatest_fragment>"
  );
}

export class Fans {
  constructor(arena, rows, ring, R) {
    const seats = (arena.seats = []),
      all = (this.all = []),
      g = arena.group;
    for (const row of rows) {
      // Sit against the riser behind the feet.
      const seat = row.d + 0.39;
      let carry = R() * 0.61;
      for (let i = 1; i < ring.length; i++) {
        const a = ring[i - 1],
          b = ring[i],
          x = a.x + a.nx * seat,
          z = a.z + a.nz * seat;
        const dx = b.x + b.nx * seat - x,
          dz = b.z + b.nz * seat - z,
          len = Math.hypot(dx, dz);
        if (len < 0.001) continue;
        for (; carry < len; carry += 0.61) {
          const t = carry / len;
          if ((a.s + (b.s - a.s) * t) % 22 < 1.3 || R() < 0.11) continue;
          const X = x + dx * t,
            Z = z + dz * t,
            Y = arena.y0 + row.h;
          all.push({ x: X, y: Y, z: Z, yaw: Math.atan2(-a.nx, -a.nz), id: Math.floor(R() * 10), size: 0.88 + 0.117 * R() });
          if (R() < 0.05) seats.push(X, Y + 1.15, Z);
        }
        carry -= len;
      }
    }
    arena.people = all.length;
    const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    const map = pictures(),
      flat = new T.MeshLambertMaterial({ map, alphaTest: 0.38, side: T.DoubleSide });
    // a shade under full brightness, so the stands stay behind the show
    for (const m of [mat, flat]) m.color.setScalar(0.66);
    arena.texs.push(map);
    arena.mats.push(mat, flat);
    this.close = Array.from({ length: 10 }, (_, i) => batch(g, mat, i, 140, true, true));
    const plane = new T.PlaneGeometry(1, 2).translate(0, 1, 0);
    this.types = new T.InstancedBufferAttribute(new Float32Array(all.length), 1);
    lift(plane);
    plane.setAttribute("fanType", this.types);
    this.far = new T.InstancedMesh(plane, flat, all.length);
    g.add(this.far);
    this.far.frustumCulled = false;
    this.P = { value: new T.Vector2() };
    this.time = 0;
    this.energy = 0;
    this.calm = reduced();
    // no two shirts quite alike: each person a little lighter, darker or more washed out than the next, and some in the shade
    for (const q of all) { const v = 0.55 + 0.5 * R(), w = 0.12 * (R() - 0.5); q.tint = [v * (1 + w), v, v * (1 - w)]; }
    for (const m of [...this.close, this.far]) m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3).fill(1), 3);
    mat.onBeforeCompile = calmed;
    flat.onBeforeCompile = (sh) => {
      sh.uniforms.pulse = this.P;
      sh.vertexShader =
        "attribute float fanType; uniform vec2 pulse;\n" +
        sh.vertexShader.replace(
          "#include <begin_vertex>",
          `
        #include <begin_vertex>
        float phase=instanceMatrix[3].x*.73+instanceMatrix[3].z;
        float up=max(step(8.5,fanType),step(.34+.23*sin(phase),pulse.y));
        vMapUv=(vec2(fanType,1.-up)+uv)*vec2(.1,.5);
        transformed.x+=position.y*.016*sin(pulse.x*2.+phase);
      `
        );
      calmed(sh);
    };
    this.update(0, arena.g.veh?.p || [0, 0, 0]);
  }
  cheer(n) {
    if (!this.calm) this.energy = Math.max(this.energy, Math.min(1, n + 0.53));
  }
  update(dt, p) {
    if (!this.calm) {
      this.time += dt;
      this.energy = Math.max(0, this.energy - dt * 0.53);
    }
    this.P.value.set(this.time, this.energy);
    for (let i = 0; i < 10; i++) {
      const up = i === 9 ? 1 : T.MathUtils.smoothstep(this.energy, 0.14 + i * 0.025, 0.42 + i * 0.026);
      this.close[i].pose(1 - up, up * (0.82 + 0.18 * Math.sin(this.time * 15 + i)), 0.036 * Math.sin(this.time * 2 + i));
    }
    if (Math.hypot(p[0] - this.x, p[2] - this.z) < 4) return;
    this.x = p[0];
    this.z = p[2];
    const obj = new T.Object3D(),
      far = this.far;
    for (const m of [...this.close, far]) m.count = 0;
    for (const q of this.all) {
      const m = this.close[q.id],
        near = (q.x - this.x) ** 2 + (q.z - this.z) ** 2 < 32 ** 2 && m.count < 140;
      obj.position.set(q.x, q.y, q.z);
      obj.rotation.y = q.yaw;
      obj.scale.setScalar(q.size);
      obj.updateMatrix();
      if (near) {
        m.instanceColor.setXYZ(m.count, ...q.tint);
        m.setMatrixAt(m.count++, obj.matrix);
      }
      else {
        this.types.array[far.count] = q.id;
        far.instanceColor.setXYZ(far.count, ...q.tint);
        far.setMatrixAt(far.count++, obj.matrix);
      }
    }
    for (const m of [...this.close, far]) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
    this.types.needsUpdate = true;
  }
  dispose() {
    for (const m of [...this.close, this.far]) m.dispose();
  }
}

export class Pedestrians {
  constructor(city) {
    this.city = city;
    this.calm = reduced();
    this.t = 0;
    const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    city.mats.push(mat);
    this.meshes = Array.from({ length: 20 }, (_, i) => batch(city.group, mat, i % 10, 64, i >= 10));
    for (const m of this.meshes) m.castShadow = m.receiveShadow = true;
    this.obj = new T.Object3D();
  }
  update(dt, p) {
    const C = this.city;
    if (!this.calm) this.t += dt;
    if (Math.hypot(p[0] - this.x, p[2] - this.z) >= 6 || !this.near) {
      this.x = p[0];
      this.z = p[2];
      this.near = C.detail.spots.filter((q) => (q.x - this.x) ** 2 + (q.z - this.z) ** 2 < 104 ** 2);
    }
    const a = this.obj;
    for (const [i, m] of this.meshes.entries()) {
      m.count = 0;
      const phase = this.calm ? 0 : Math.sin(this.t * 5.5 + i) * 0.77;
      if (i >= 10) m.pose(1, 0);
      else if (i < 6) m.pose(0.5 - 0.5 * phase, 0.5 + 0.5 * phase);
    }
    for (const { x, y, z, nx, nz, bench, walk, k } of this.near) {
      const id = bench ? 10 + (k % 10) : walk ? k % 6 : 6 + (k % 4),
        m = this.meshes[id];
      if (m.count >= 64) continue;
      const t = (this.t * 0.94 + k * 1.37) % 12;
      const s = walk ? 3 - Math.abs(t - 6) : 0;
      const X = x + nz * s,
        Z = z - nx * s;
      if ((X - p[0]) ** 2 + (Z - p[2]) ** 2 < 3.6 ** 2) continue;
      const h = walk ? C.walkY(X, Z) : y;
      if (!Number.isFinite(h)) continue;
      a.position.set(X, h, Z);
      const turn = T.MathUtils.smoothstep(Math.abs(t - 3), 2.78, 3.22);
      a.rotation.y = Math.atan2(nx, nz) + (walk ? Math.PI * (0.5 - turn) : bench ? 0 : 0.51);
      a.scale.setScalar(bench ? 1 : 0.91 + (k % 7) * 0.018);
      a.updateMatrix();
      m.setMatrixAt(m.count++, a.matrix);
    }
    for (const m of this.meshes) {
      m.visible = m.count > 0;
      if (m.visible) {
        m.instanceMatrix.needsUpdate = true;
        m.computeBoundingSphere();
      }
    }
  }
  dispose() {
    for (const m of this.meshes) m.dispose();
  }
}
