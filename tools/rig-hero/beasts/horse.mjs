// A riding horse, tacked up, for the two riders: horse(id, style) gives cast() its skins and its small hard things. cowboy.mjs and princess.mjs say what colour
// it is and what it wears. Built from a horse's own anatomy: withers 1.58 m, the head 0.62 m long, two and a half heads from chest to quarters.
import { SphereGeometry } from "three";
import { BEASTS, sweep, ball, egg, limb, join, cut, noise, clouds, clamp, mix, step, hex, blend, horn, eye, lid, flip, follow, other, turned, weigher } from "./sculpt.mjs";
const { abs, sin, cos, max, min, hypot, PI, sqrt } = Math;
export const sym = p => [abs(p[0]), p[1], p[2]];
// The head's own axes: s from the poll down to the lips, u out through the forehead. It hangs 54 degrees from level, as a ridden horse carries it.
const O = [1.905, -1.215], SA = sin(0.942), CA = cos(0.942);
export const headS = p => { const y = p[1] - O[0], z = p[2] - O[1]; return [p[0], -y * SA - z * CA, y * CA - z * SA]; }, headP = (x, s, u) => [x, O[0] - s * SA + u * CA, O[1] - s * CA - u * SA];

export const trunk = sweep([[0, 1.2, 0.87, 0.05, 0.07, 0.1], [0, 1.23, 0.79, 0.165, 0.2, 0.2], [0, 1.245, 0.62, 0.262, 0.262, 0.26, 2.1], [0, 1.235, 0.4, 0.278, 0.288, 0.29, 2.1], [0, 1.19, 0.14, 0.282, 0.298, 0.325, 2.1], [0, 1.16, -0.12, 0.285, 0.295, 0.35, 2.1], [0, 1.16, -0.35, 0.25, 0.365, 0.36, 1.95], [0, 1.17, -0.55, 0.212, 0.34, 0.31, 1.9], [0, 1.15, -0.7, 0.18, 0.2, 0.215, 2.1], [0, 1.14, -0.785, 0.12, 0.13, 0.13]]);
export const neck = sweep([[0, 0.98, -0.2, 0.13, 0.2, 0.2, 1.9], [0, 1.1, -0.32, 0.165, 0.25, 0.3, 1.9], [0, 1.2, -0.44, 0.17, 0.27, 0.32, 1.9], [0, 1.3, -0.61, 0.158, 0.255, 0.305, 1.9], [0, 1.45, -0.78, 0.124, 0.225, 0.255, 1.9], [0, 1.6, -0.93, 0.1, 0.19, 0.195, 1.9], [0, 1.75, -1.045, 0.086, 0.155, 0.15, 2], [0, 1.88, -1.13, 0.078, 0.105, 0.115, 2]]);
// Deep through the jaw (0.27 m), half that at the muzzle, and never a tube: a horse's head is a wedge.
const H = (s, u) => headP(0, s, u), row = (s, u, ...r) => [...H(s, u), ...r], skull = sweep([row(-0.03, -0.005, 0.06, 0.05, 0.08), row(0.04, 0, 0.086, 0.075, 0.125), row(0.11, 0, 0.099, 0.092, 0.15, 2.2), row(0.18, 0, 0.101, 0.096, 0.158, 2.3), row(0.26, 0, 0.086, 0.086, 0.138, 2.3), row(0.35, 0, 0.067, 0.075, 0.112, 2.3), row(0.44, 0, 0.057, 0.066, 0.088, 2.3), row(0.51, 0, 0.057, 0.061, 0.08, 2.2), row(0.56, 0, 0.053, 0.052, 0.07, 2.2), row(0.6, -0.01, 0.036, 0.028, 0.042)]);
const inHead = f => p => f(headS(p)), LIPS = -0.046, nostril = h => egg([h[0], h[1] + (h[2] - 0.02) * 0.7, h[2]], [0.074, 0.532, 0.02], [0.022, 0.0125, 0.0195]);
const face = p => {      // (p has x >= 0)
  let d = skull(p); if (d > 0.3) return d; const h = headS(p); d += 0.013 * step(-0.035, -0.1, h[2]) * step(0.24, 0.34, h[1]);      // the lower jaw is the narrower one
  d = join(d, egg(h, [0.05, 0.135, -0.062], [0.05, 0.1, 0.098]), 0.025);      // the cheek, flat and round
  d = join(d, limb(h, [0.084, 0.24, 0.002], [0.06, 0.385, -0.008], 0.012, 0.006), 0.022);      // the bone under the eye
  d = cut(d, egg(h, [0.078, 0.43, 0.018], [0.014, 0.055, 0.012]), 0.025); d = cut(d, egg(h, [0.088, 0.32, -0.045], [0.016, 0.07, 0.018]), 0.03);      // the hollows before and under it
  d = join(d, egg(h, [0.082, 0.165, 0.052], [0.028, 0.042, 0.022]), 0.025); d = cut(d, egg(h, [0.092, 0.1, 0.045], [0.014, 0.03, 0.02]), 0.03);      // the brow, and the hollow over it
  d = join(d, egg(h, [0.088, 0.19, 0.029], [0.0285, 0.037, 0.029]), 0.014);      // the lids
  d = join(d, egg(h, [0.046, 0.53, 0.016], [0.0285, 0.042, 0.034]), 0.02); d = cut(d, nostril(h), 0.006);
  d = join(d, egg(h, [0, 0.57, -0.008], [0.046, 0.036, 0.036]), 0.02); d = join(d, egg(h, [0, 0.55, -0.064], [0.037, 0.042, 0.023]), 0.025);      // the upper lip, and the chin
  return max(d, -max(abs(h[2] - LIPS + 0.3 * max(0, h[1] - 0.55)) - 0.003, 0.475 - h[1], h[0] - 0.09));      // the mouth
};
const ear = p => { const a = [0.047, 1.945, -1.178], x = p[0] - a[0] - (p[1] - a[1]) * 0.08, y = (p[1] - a[1]) * 1.17, z = p[2] - a[2] + (p[1] - a[1]) * 0.2; if (y < -0.08 || y > 0.24) return hypot(x, max(-0.03 - y, y - 0.17, 0), z); const t = clamp(y / 0.165), r = 0.0285 * sqrt(max(0.02, 1 - t ** 2.2)) * (0.72 + 0.6 * t * (1 - t) * 2); return cut(max(hypot(x, z * 0.95) - r, y - 0.166), egg([x, y, z], [0.016, 0.075, -0.018], [0.014, 0.062, 0.016]), 0.006); };

const fore = p => {
  const far = hypot(p[0] - 0.15, max(0, p[1] - 1.1, 0), p[2] + 0.52); if (far > 0.5) return far - 0.25; let d = join(egg(p, [0.12, 1.14, -0.56], [0.1, 0.24, 0.165]), limb(p, [0.14, 1.06, -0.66], [0.158, 0.92, -0.49], 0.1, 0.095), 0.1);
  d = join(d, limb(p, [0.162, 0.92, -0.485], [0.158, 0.56, -0.512], 0.095, 0.044), 0.05); d = join(d, egg(p, [0.158, 0.515, -0.515], [0.044, 0.06, 0.047]), 0.03);
  d = join(d, limb(p, [0.157, 0.49, -0.515], [0.155, 0.22, -0.51], 0.03, 0.0265), 0.025); d = join(d, limb(p, [0.157, 0.47, -0.482], [0.155, 0.22, -0.483], 0.018, 0.0185), 0.012); return ankle(p, d, 0.155, -0.505);
};
// From the fetlock down, the same on all four
const ankle = (p, d, x, z) => { d = join(d, egg(p, [x, 0.195, z + 0.002], [0.038, 0.043, 0.046]), 0.02); d = join(d, limb(p, [x, 0.17, z - 0.01], [x, 0.095, z - 0.06], 0.031, 0.042), 0.02); const h = hoof(p, x, z); return min(join(d, h + 0.002, 0.012), h); };
const hoof = (p, x, z) => { const t = clamp(1 - p[1] / 0.085), c = z - 0.068 - 0.024 * t, r = 0.047 + 0.016 * t, back = p[2] > c ? 1.06 : 0.98; return max((hypot(p[0] - x, (p[2] - c) / back) - r) * 0.95, p[1] - 0.085 - (p[2] - c) * -0.25, 0.002 - p[1]); };
const hind = p => {
  const far = hypot(p[0] - 0.15, max(0, p[1] - 1.1), p[2] - 0.55); if (far > 0.55) return far - 0.3; let d = limb(p, [0.115, 1.28, 0.52], [0.165, 1.02, 0.36], 0.192, 0.13); d = join(d, limb(p, [0.115, 1.2, 0.69], [0.15, 0.86, 0.56], 0.135, 0.075), 0.1);
  d = join(d, limb(p, [0.175, 1.0, 0.37], [0.152, 0.66, 0.605], 0.122, 0.047), 0.08); d = join(d, limb(p, [0.15, 0.9, 0.63], [0.15, 0.645, 0.685], 0.034, 0.025), 0.04);      // (the tendon to the point of the hock)
  d = join(d, egg(p, [0.15, 0.59, 0.635], [0.039, 0.068, 0.053]), 0.025); d = join(d, limb(p, [0.15, 0.56, 0.63], [0.15, 0.22, 0.582], 0.033, 0.029), 0.025); d = join(d, limb(p, [0.15, 0.56, 0.665], [0.15, 0.22, 0.61], 0.019, 0.0185), 0.012); return ankle(p, d, 0.15, 0.585);
};
const dock = p => limb(p, [0, 1.42, 0.76], [0, 1.2, 0.93], 0.05, 0.022);
export const bare = q => {      // the horse with nothing on
  let d = join(trunk(q), neck(q), 0.14); d = join(d, min(fore(q), hind(q)), 0.07); d = join(d, dock(q), 0.05); if (q[2] < -0.95) { d = join(d, face(q), 0.055); d = join(d, ear(q), 0.014); } return d;
};
const whole = p => {
  const q = sym(p); let d = bare(q); if (abs(d) > 0.12) return d; const [x, y, z] = q; let r = 0.004 * clouds(p, 3, 2);
  r += 0.006 * step(0.06, 0, abs(z - 0.28 + (y - 1.15) * 0.5)) * step(0.95, 1.1, y) * step(1.4, 1.2, y); r -= 0.007 * step(0.03, 0, abs(z + 0.42 - (y - 1.1) * 0.25)) * step(0.9, 1.05, y) * step(1.5, 1.3, y);      // the flank, and the groove behind the shoulder
  for (let k = 0; k < 6; k++) r += 0.0016 * step(0.026, 0, abs(z - 0.13 + k * 0.075 - (1.2 - y) * 0.25)) * step(0.98, 1.08, y) * step(1.38, 1.25, y); r -= 0.004 * step(0.04, 0, abs((y - 1.3) * 0.62 - (-z - 0.68) * 0.78 + 0.125)) * step(-0.62, -0.75, z) * step(-1.15, -1.05, z);      // ribs; the groove of the neck
  const groove = (a, b, w) => step(w, 0, limb([0, y, z], [0, ...a], [0, ...b], 0)); if (y > 0.8) r += -0.009 * groove([1.44, -0.5], [1.12, -0.72], 0.035) - 0.008 * groove([1.2, -0.44], [1.02, -0.6], 0.03) + 0.006 * groove([1.42, -0.42], [1.16, -0.62], 0.05) - 0.005 * groove([1.3, 0.62], [0.95, 0.56], 0.035) + 0.007 * groove([1.38, 0.36], [1.34, 0.4], 0.055) - 0.006 * groove([1.3, 0.34], [1.05, 0.28], 0.04);      // the edge of the shoulder, the arm under it, the thigh and the point of the hip
  if (y > 0.25 && y < 1 && z > -0.62 && z < -0.4) r -= 0.003 * step(0.012, 0, abs(z + 0.487)) * step(0.56, 0.7, y); if (z < -1.1) r += 0.0022 * noise(x * 60, y * 22, z * 22) * step(0.1, 0.3, headS(q)[1]) * step(0.48, 0.38, headS(q)[1]);
  return d - r;
};

// ------------------------------------------------------------------------------------------------ what it is hung on
const body = q => min(join(trunk(q), neck(q), 0.1), dock(q) - 0.02, q[2] < -0.95 ? face(q) : 9);
const jaw = p => { const h = headS(p); return step(-0.24, -0.18, h[2]) * step(0.006, -0.006, h[2] - LIPS) * step(0.36, 0.5, h[1]); };
const core = id => { const J = BEASTS[id].joints; return weigher(id, { body, leg: (q, i) => (q[2] > 0) !== !!i ? 9 : i ? min(hind(q), limb(q, J.thighR, J.shinR, 0.18, 0.12)) + 0.34 * step(1.16, 1.44, q[1] + 0.35 * max(0, q[2] - 0.6)) + 0.2 * step(0.1, 0.0, q[0]) * step(0.85, 1.05, q[1]) : min(fore(q), limb(q, J.humR, J.radR, 0.12)) + 0.3 * step(0.84, 0.98, q[1]) * max(step(0.11, 0.04, q[0]), step(-0.47, -0.38, q[2])), soft: 0.13, jaw }); };
// Down the back and nowhere else: saddle, mane
export const spineOf = id => { const B = BEASTS[id], J = B.joints, names = ["pelvis", ...B.spine], pts = [[0, 1.28, 0.9], ...B.spine.map(n => J[n]), B.nose]; return p => follow([0, p[1], p[2]], pts, names); };

// ------------------------------------------------------------------------------------------------ hair
// One lock: a curved, flattened cone, shaded from root to tip and a little different from the next
let seed = 11; export const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
export function lock(a, d, b, len, r, { root, tip, flat = 0.45, n = 4, m = 7, rough = 0.5 }) {
  const M = horn(a, d, b, len, r, { n, m, flat, tip: 0.05 }), k = 0.82 + 0.36 * rnd(), C = []; for (let i = 0; i < M.P.length / 3; i++) { const u = min(1, Math.floor(i / n) / m), side = 0.9 + 0.2 * abs(((i % n) / n) * 2 - 1); C.push(...blend(root, tip, u).map(v => clamp(v * k * side)), rough); } return { ...M, C, root: a, len };
}
const part = (p, L) => clamp(hypot(p[0] - L.root[0], p[1] - L.root[1], p[2] - L.root[2]) / L.len);

// style: { coat(p, n, q): [r, g, b, rough], skinOf, mane: { root, tip, len, tail }, iris, tack: [{ f(q, p), col(p, q): [r, g, b, rough] }], tackBox }
export function horse(id, style) {
  const B = BEASTS[id], J = B.joints, weigh = core(id), back = spineOf(id), bits = [], Q = +process.env.Q || 1, M = style.mane;
  const paint = (p, n) => {
    const q = sym(p), [x, y, z] = q; let [r, g, b, rough] = style.coat(p, n, q), c = [r, g, b]; const h = headS(q);
    for (const [X, Z] of [[0.155, -0.505], [0.15, 0.585]]) if (y < 0.13 && abs(z - Z + 0.07) < 0.14) { const k = step(0.004, -0.001, y - 0.083 - (z - Z + 0.08) * -0.25); c = blend(c, blend(style.hoof, hex(0x1b1613), 0.35 * step(0.05, 0, y) + 0.25 * (0.5 + 0.5 * sin(y * 420))), k); rough = mix(rough, 0.44, k); }
    if (z < -1.05) {
      const socket=hypot((h[0]-.054)*1.2,h[1]-.199,h[2]-.077);
      c=blend(c,hex(0x301811),.65*step(.077,.042,socket));
      const in1 = step(0.004, -0.004, max(abs(h[2] - LIPS) - 0.006, 0.475 - h[1])), nos = step(0.004, -0.002, nostril(h)), soft = step(0.36, 0.46, h[1] + 0.02 * clouds(p, 9, 2)); c = blend(c, style.muzzle, 0.85 * soft); rough = mix(rough, 0.72, soft); c = blend(c, hex(0x1a0f0d), max(nos, in1 * 0.9));
      const inner = egg([q[0] - 0.047 - (y - 1.945) * 0.08, (y - 1.945) * 1.17, z + 1.178 + (y - 1.945) * 0.2], [0.016, 0.08, -0.018], [0.016, 0.066, 0.02]); c = blend(c, style.muzzle, 0.7 * step(0.003, -0.003, inner) * step(1.95, 1.98, y));
    } return [...c.map(v => clamp(v)), rough];
  };
  const put = (mesh, colour, bone, far) => bits.push({ mesh, colour, bone, far }), pair = (mesh, colour, bone, far) => { put(mesh, colour, bone, far); put(flip(mesh), colour, other(bone), far); };
  const toy=id==="cowboy", look = [.04,-.26,-.96], R = toy?.054:.046; pair(eye(headP(.054,.199,toy?.07:.078), look, R, { iris: style.iris, size: .463, white: 0xfff9ef, slit: 0 }), [0, 0, 0, 0], "head", true); pair(lid(headP(.054,.199,toy?.07:.078), R * 1.025, B.lid.up,{span:.63}), [...hex(toy?0xa25a31:0xc7bfb0), 0.6], "lidR");

  for(let i=0;i<7;i++){
    const t=i/7, brow=u=>headP(.019+.077*u,.131+.042*(1-u),.117-.049*u+.014*sin(PI*u));
    const a=brow(t),d=brow(t+1/7).map((v,j)=>v-a[j]),l=hypot(...d);
    pair(horn(a,d.map(v=>v/l),[0,.00001,.00001],l*1.18,.011,{n:6,m:2,tip:.85}),[...hex(id==="cowboy"?0x451811:0x9c7950),.6],"head");
  }
  // Rounded upper muzzle, lip, mouth and recessed nostril colours.
  function pad(x,s,u,w,h,d,color,both=false,far=true){
    const g=new SphereGeometry(1,both?10:18,both?6:10),p=g.attributes.position;
    for(let i=0;i<p.count;i++)p.setXYZ(i,...headP(x+w*p.getX(i),s+h*p.getY(i)-(both?0:.039*p.getX(i)**2),u+d*p.getZ(i)));
    g.computeVertexNormals();
    (both?pair:put)({P:[...p.array],N:[...g.attributes.normal.array],I:[...g.index.array]},[...hex(color),.58],"head",far);
  }
  pad(0,.502,.027,.087,.093,.081,toy?0xffb097:0x806465);
  pad(0,.532,-.068,.075,toy?.112:.087,.065,toy?0xe18a71:0x957778);
  pad(0,.545,-.021,.075,toy?.081:.054,.035,0x391c1b);
  if(toy)pad(0,.596,-.003,.058,.025,.021,0xffeac7);
  pad(.051,.484,.094,.016,.034,.01,toy?0xb96551:0x372328,true);
  pad(.046,.178,toy?.12:.117,.005,.007,.006,0xffffff,true,false);
  if(toy)for(let i=-1;i<=1;i++){
    put(horn(headP(.026*i,.029,.058),[.2*i,.79,-.45],[.18,.09,.33],.137-.028*abs(i),.029,{n:8,m:6,tip:.12}),[...hex(0x481510),.54],"head",true);
  }
  // The mane: a fall of hair down the right of the neck, sculpted in strands, with loose locks over it and along its edge. It swings on the mane bones.
  const top = z => { let a = 1.3, b = 2.2; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (join(trunk([0, m, z]), neck([0, m, z]), 0.14) > 0) b = m; else a = m; } return a; }, Z0 = -0.43, Z1 = -1.12, crestY = Array.from({ length: 41 }, (_, i) => top(mix(Z0, Z1, i / 40))), crest = t => { const k = clamp(t) * 40, i = min(39, Math.floor(k)); return [0, mix(crestY[i], crestY[i + 1], k - i), mix(Z0, Z1, clamp(t))]; };
  const LEN = M.len || 0.3, longAt = t => LEN * (0.45 + 0.75 * sin(PI * clamp(t * 0.86 + 0.1)));
  const hung = (a, t, u) => { const k = t * 3 - 0.5, i = clamp(Math.floor(k), 0, 1), f = clamp(k - i), o = back(a).map(([n, w]) => [n, w * (1 - u)]); o.push(["mane" + (i + 1), u * (1 - f)], ["mane" + (i + 2), u * f]); return o.filter(e => e[1] > 0.003); };
  const inMane = p => { const t0 = (p[2] - Z0) / (Z1 - Z0), y0 = crest(t0)[1] - p[1], t = clamp(t0 + 0.12 * y0 / (Z1 - Z0) * -1); return { t0, t, v: crest(t)[1] - p[1] }; }, ridge = (c, v, k) => 0.6 * noise(c * 62, v * 2.2, k) + 0.4 * noise(c * 150, v * 4, k + 7);
  const mane = p => { if (p[2] > Z0 + 0.1 || p[2] < Z1 - 0.08 || p[1] < 1.1) return 0.2; const { t0, t, v } = inMane(p), L = longAt(t) * (1 + 0.22 * noise(t * 34, 3, 1) + 0.12 * noise(t * 80, 5, 2)), g = max(-0.03 - v, (v - L) * 0.6, (abs(t0 - 0.5) - 0.5) * 0.69, v > 0.0 ? -p[0] - 0.012 : abs(p[0]) - 0.03); if (g > 0.06) return g; const q = sym(p), n = join(trunk(q), neck(q), 0.14), thick = 0.007 + 0.019 * sin(PI * clamp(0.16 + 0.8 * v / L)); return max(n - thick - 0.0065 * ridge(t * 0.69, v, 1), -n - 0.012, g); };
  const shade = (k, u) => [...blend(M.root, M.tip, clamp(u * 0.7 + 0.35 * k + 0.1)).map(c => clamp(c * (1 + 0.45 * k))), M.rough || 0.6];
  const manePaint = p => { const { t, v } = inMane(p); return shade(ridge(t * 0.69, v, 1), v / LEN); }, maneWeigh = p => { const { t, v } = inMane(p); return hung(crest(t), t, step(0.12, 0.8, v / longAt(t))); };
  const many = Math.round(M.locks || 30); for (let i = 0; i < many; i++) { const t = clamp((i + 0.5 + (rnd() - 0.5) * 0.8) / many, 0.03, 0.97), a = crest(t), len = longAt(t) * (0.9 + 0.35 * rnd()), L = lock([0.012, a[1] + 0.004, a[2]], [0.95, 0.25, 0.1 * (rnd() - 0.5)], [-0.25, -3.6, 0.35 + 0.5 * (rnd() - 0.5)], len, 0.019 + 0.008 * rnd(), { ...M, flat: 0.3, m: 8 }); bits.push({ mesh: L, weigh: p => hung(a, t, step(0.12, 0.75, part(p, L))), far: i % 3 === 0 }); }
  for (let i = 0; i < (toy?0:15); i++) { const k = (i - 7) / 7, a = headP(k * 0.026, -0.045 + 0.02 * rnd(), 0.062), L = lock(a, [k * 0.3, -SA + CA * 0.45, -CA - SA * 0.45], [k * 0.2 + 0.15 * (rnd() - 0.5), -SA * 2.4 - CA * 0.34, -CA * 2.4 + SA * 0.34], 0.23 + 0.07 * rnd() - 0.05 * abs(k), 0.0125, { ...M, flat: 0.4 }); bits.push({ mesh: L, bone: "head", far: i % 2 === 0 }); }
  // the tail: the same, all round the dock and down to the hocks
  const T = ["pelvis", ...B.tail], tp = [[0, 1.4, 0.7], ...B.tail.map(n => J[n]), B.tip], K = M.tail || 1, tailY = y => 1.4 - (1.4 - y) * K, tailF = sweep([[0, 1.425, 0.79, 0.034, 0.03, 0.03], [0, 1.37, 0.87, 0.042, 0.038, 0.04], [0, tailY(1.22), 0.925, 0.056, 0.045, 0.05], [0, tailY(1.0), 0.945, 0.073, 0.055, 0.058], [0, tailY(0.78), 0.95, 0.07, 0.052, 0.052], [0, tailY(0.6), 0.945, 0.042, 0.032, 0.032], [0, tailY(0.5), 0.94, 0.014, 0.012, 0.012]]), strandsOf = p => ridge(Math.atan2(p[0], p[2] - 0.93 + 0.4 * max(0, p[1] - 1.2)) * 0.11, (1.4 - p[1]), 5);
  const tailWeigh = p => follow([0, p[1], p[2]], tp, T); for (let i = 0; i < (M.tails || 26); i++) { const k = i / (M.tails || 26), a = i * 2.4, L = lock([cos(a) * 0.03, 1.41 - 0.12 * k, 0.83 + 0.07 * k + 0.02 * sin(a)], [cos(a) * 0.3, -0.75, 0.42], [cos(a) * 0.1, -3.4, -0.5 + 0.14 * sin(a)], (0.8 + 0.22 * rnd()) * K * (1 - 0.1 * k), 0.018 + 0.008 * rnd(), { ...M, m: 10, flat: 0.4 }); bits.push({ mesh: L, weigh: tailWeigh, far: i % 3 === 0 }); }

  // tack: every piece its own shape and colour, the nearest one painting the skin
  const tack = p => { const q = sym(p); let d = 9; for (const t of style.tack) d = min(d, t.f(q, p)); return d; }, tackPaint = (p, n) => { const q = sym(p); let d = 9, c = null; for (const t of style.tack) { const v = t.f(q, p); if (v < d) { d = v; c = t; } } return c.col(p, q, n); };
  const tackWeigh = p => { const q = sym(p); let d = 9, c = null; for (const t of style.tack) { const v = t.f(q, p); if (v < d) { d = v; c = t; } } if (c.weigh) return c.weigh(p, q); if (p[2] < -0.93 && p[1] > 1.33) return [["head", 1]]; const o = new Map(); for (const [W, k] of [[weigh([p[0], p[1], p[2]]), 0.3], [back(p), 0.7]]) for (const [n, w] of W) o.set(n, (o.get(n) || 0) + w * k); return [...o]; };      // (leather and cloth follow the back, and a leg under them only a little)
  const off = p => p[2] + 0.955 + 0.35 * (1.75 - p[1]);      // where the head's skin takes over from the body's: a slant across the neck
  const skins = [
    { name: "body", f: p => max(whole(p), -off(p) - 0.012), lo: [-0.4, 0.772, -1.13], hi: [0.4, 2.02, 1.04], near: [0.0125 * Q, 0.001, 6500], far: [0.03, 0.008, 2200], paint, weigh, tint: 0.004 },
    { name: "legs", f: p => max(whole(p), p[1] - 0.803), lo: [-0.29, -0.015, -0.72], hi: [0.29, 0.815, 0.8], near: [0.0088 * Q, 0.0008, 5150], far: [0.02, 0.005, 1700], paint, weigh, slack: 3 },
    { name: "head", f: p => max(whole(p), off(p), headS(p)[1]-.516), lo: [-0.2, 1.3, -1.7], hi: [0.2, 2.15, -0.8], near: [0.0062 * Q, 0.0005, 5900], far: [0.018, 0.004, 1500], paint, weigh, slack: 3, tint: 0.003 },
    { name: "mane", f: mane, lo: [-0.06, 1.1, -1.2], hi: [0.26, 2.08, -0.34], near: [0.0062 * Q, 0.0007, 2750], far: [0.016, 0.004, 900], paint: manePaint, weigh: maneWeigh, slack: 3, tint: 0.006 },
    { name: "tail", f: p => tailF(p) - 0.007 * strandsOf(p), lo: [-0.13, 0.3, 0.72], hi: [0.13, 1.5, 1.06], near: [0.0075 * Q, 0.0009, 1500], far: [0.02, 0.005, 500], paint: p => shade(strandsOf(p), (1.4 - p[1]) / 0.9), weigh: tailWeigh, slack: 3, tint: 0.006 },
    { name: "saddle", f: p => max(tack(p), -0.93 - p[2] - 9 * step(1.35, 1.3, p[1])), lo: [-0.45, 0.76, -1.04], hi: [0.45, 1.85, 0.6], near: [0.0088 * Q, 0.0009, 4050], far: [0.022, 0.005, 1300], paint: tackPaint, weigh: tackWeigh, slack: 3, tint: 0.006 },
    { name: "bridle", f: p => max(tack(p), p[2] + 0.94, 1.33 - p[1]), lo: [-0.15, 1.34, -1.68], hi: [0.15, 2.08, -0.94], near: [0.0047 * Q, 0.0005, 2800], far: [0.014, 0.003, 700], paint: tackPaint, weigh: tackWeigh, slack: 3 }
  ];
  return { skins: toy ? skins.filter(part=>part.name!=="bridle") : skins, bits };
}
// ------------------------------------------------------------------------------------------------ tack that both wear
const line = (q, a, b, w) => { const y = b[0] - a[0], z = b[1] - a[1], l = hypot(y, z), u = (q[1] - a[0]) * y / l + (q[2] - a[1]) * z / l, v = abs((q[1] - a[0]) * z / l - (q[2] - a[1]) * y / l); return max(v - w, -u, u - l); };
export const strap = (a, b, w, t = 0.007, of = bare) => q => { const g = line(q, a, b, w); return g > 0.08 ? g : max(of(q) - t, -t - of(q) - 0.012, g); };      // a band over the coat, between two points seen from the side
export const bridle = col => {
  const f = q => { if (q[2] > -0.9) return 9; const h = headS(q); if (h[1] < -0.3 || h[1] > 0.75) return 0.2; const s = face(q), seg = (a, b, w) => { const x = b[0] - a[0], y = b[1] - a[1], l = hypot(x, y), u = ((h[1] - a[0]) * x + (h[2] - a[1]) * y) / l, v = abs((h[1] - a[0]) * y - (h[2] - a[1]) * x) / l; return max(v - w, -u, u - l); };
    const nose = abs(h[1] - 0.345 + h[2] * 0.12) - 0.0115, brow = seg([0.02, -0.055], [0.085, 0.13], 0.01), cheek = min(seg([-0.115, -0.05], [0.03, -0.055], 0.0095), seg([0.03, -0.055], [0.478, -0.045], 0.0085)), crown = seg([-0.115, -0.05], [-0.13, 0.12], 0.012), throat = seg([-0.03, -0.055], [0.05, -0.26], 0.007), on = join(s, neck(q), 0.055); return max(on - 0.0085, -on - 0.02, min(nose, brow, max(cheek, 0.03 - h[0]), crown, throat)); };
  return { f, col, weigh: () => [["head", 1]] };
};
// The ring at each end of the bit, standing out from the corner of the mouth
export const ring = (c, r, t, n = 14, m = 6) => { const P = [], N = [], I = []; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i / n * 2 * PI, b = j / m * 2 * PI, y = cos(a), z = sin(a); P.push(c[0] + sin(b) * t, c[1] + y * (r + cos(b) * t), c[2] + z * (r + cos(b) * t)); N.push(sin(b), y * cos(b), z * cos(b)); } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = (i + 1) % n * m + j, c2 = i * m + (j + 1) % m, d = (i + 1) % n * m + (j + 1) % m; I.push(a, b, d, a, d, c2); } return { P, N, I }; };
export const BIT = headP(0.066, 0.478, -0.045);
