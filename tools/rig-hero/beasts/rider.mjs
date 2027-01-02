// Whoever is in the saddle: what the princess and the cowboy share. A figure in the horse's own space (js/rider-data.js), sitting with both hands on the reins;
// js/rider-pose.js moves it from there. Parts are [{ f: distance, col: colour, w: weights }]; the nearest one paints and weighs the skin.
import { BEASTS, ball, egg, limb, join, cut, noise, clouds, clamp, mix, step, hex, blend, horn, eye, flip, follow, other, turned } from "./sculpt.mjs";
const { abs, sin, cos, max, min, hypot, PI, sqrt, exp, atan2 } = Math;
export const J = BEASTS.cowboy.joints, sym = p => [abs(p[0]), p[1], p[2]], HEAD = [0, 2.298, -0.072], inHead = p => [p[0], p[1] - HEAD[1], p[2] - HEAD[2]];

// F: { w, jaw, chin, brow, nose, eye, lips, smile }: how this face differs from the plain one
export function face(F) {
  const E = [0.0305, 0.003, -0.067], eyeR = 0.0135 * F.eye;
  const f = h => {
    const q = [abs(h[0]), h[1], h[2]], [x, y, z] = q; let d = egg(q, [0, 0.03, 0.014], [0.076 * F.w, 0.092, 0.097]); if (d > 0.1) return d;
    d = join(d, egg(q, [0, -0.02, -0.024], [0.066 * F.w, 0.082, 0.063]), 0.03); d = join(d, limb(q, [0.049 * F.jaw, -0.055, -0.002], [0.016 * F.jaw, -0.1, -0.056], 0.026, 0.022), 0.04); d = join(d, ball(q, [0, -0.104 * F.chin, -0.066], 0.019), 0.024);
    d = join(d, ball(q, [0.041, -0.026, -0.048], 0.032), 0.033); d = join(d, limb(q, [0.01, 0.025, -0.077], [0.043, 0.026, -0.058], 0.012 * F.brow, 0.01 * F.brow), 0.018); d = cut(d, ball(q, [0.0305, 0.003, -0.1], 0.0175), 0.014);
    d = join(d, limb(q, [0, 0.014, -0.08], [0, -0.022, -0.094 - 0.005 * F.nose], 0.0072 * F.nose, 0.0088 * F.nose), 0.013); d = join(d, ball(q, [0, -0.027, -0.0965 - 0.004 * F.nose], 0.0092 * F.nose), 0.008); d = join(d, ball(q, [0.0095 * F.nose, -0.031, -0.0885], 0.0068 * F.nose), 0.006); d = cut(d, ball(q, [0.0052, -0.0375, -0.0935], 0.0028), 0.003);
    d = join(d, ball(q, E, eyeR + 0.002), 0.018); const u = (x - E[0]) / (0.0128 * F.eye), v = (y - E[1] - 0.0012 * u - 0.0006) / (0.009 * F.eye * (1 - 0.3 * u * u)); d = max(d, -max((hypot(u, v) - 1) * 0.005, z + 0.0745, -(z + 0.1)));      // lids, with a slot for the eye
    const my = -0.064 + F.smile * x * x, lu = (hypot((y - my - 0.0032 + x * 0.04) / 0.0044, (z + 0.085 - 10 * x * x) / 0.0085) - 1) * 0.0045, lo = (hypot((y - my + 0.0036 - x * 0.06) / 0.0058, (z + 0.084 - 10 * x * x) / 0.0085) - 1) * 0.0055; d = join(d, max(min(lu, lo), (x - 0.0275) * 0.7), 0.007);
    const e = cut(egg([x, y + 0.006, z - 0.012 - y * 0.25], [0.077 * F.w, 0, 0], [0.0085, 0.029, 0.017]), egg([x, y + 0.002, z - 0.008], [0.087 * F.w, 0, 0], [0.006, 0.018, 0.01]), 0.005); return join(d, e, 0.007);
  };
  const neck = p => limb(p, [0, 2.1, -0.035], [0, 2.26, -0.045], 0.058 * F.w * F.jaw, 0.052 * F.w * F.jaw);
  // what colour the skin is, and what is drawn on it
  const paint = (h, n) => { const x = abs(h[0]), [, y, z] = h, my = -0.064 + F.smile * x * x; let c = F.skin, r = 0.56; c = blend(c, F.blush, 0.4 * step(0.03, 0.008, hypot(x - 0.042, y + 0.024)) * step(-0.02, -0.05, z)); c = blend(c, F.blush, 0.3 * step(0.014, 0.004, hypot(x, y + 0.027)) * step(-0.085, -0.095, z));
    const lip = max(abs(y - my + 0.0008) - 0.0045 * sqrt(max(0, 1 - (x / 0.029) ** 2)), x - 0.029); c = blend(c, F.lip, step(0.0012, -0.0012, lip) * step(-0.05, -0.065, z)); if (lip < 0) r = 0.42;
    const u = (x - E[0]) / (0.0128 * F.eye), v = (y - E[1] - 0.0012 * u) / (0.009 * F.eye), rim = hypot(u, v / max(0.3, 1 - 0.3 * u * u)); if (z < -0.045) { c = blend(c, F.lash, step(1.42, 1.1, rim) * (v > 0 ? 0.95 : 0.35)); if (F.shade) c = blend(c, F.shade, 0.5 * step(2.6, 1.3, rim) * step(0, 0.4, v)); }
    const by = F.brows.y + 0.0032 * step(0.01, 0.034, x) - 0.0062 * step(0.036, 0.053, x), bh = F.brows.h * mix(1, 0.5, step(0.03, 0.052, x)); c = blend(c, F.browColor || F.hair, step(0.0022, -0.001, max(abs(y - by) - bh, 0.0125 - x, x - 0.052)) * step(-0.02, -0.04, z) * 0.9); if (F.stubble) c = blend(c, F.stubble, 0.34 * step(-0.03, -0.06, y + 0.25 * max(0, x - 0.02)) * step(0.03, -0.01, z) * (lip > 0.001 ? 1 : 0)); return [...c, r]; };
  const eyes = bits => { const e = eye([E[0], E[1] + HEAD[1], E[2] + HEAD[2]], [0.06, 0, -1], eyeR, { iris: F.iris, white: 0xfffaf4, pupil: 0x070505, size: 0.66, n: 16 }); bits.push({ mesh: e, colour: [0, 0, 0, 0], bone: "rHead", far: true }, { mesh: flip(e), colour: [0, 0, 0, 0], bone: "rHead", far: true }); };
  // Follow the forehead instead of floating a straight brow in front of it.
  const details=bits=>{
    eyes(bits);
    // A continuous smile over the lips, with tapered corners.
    const smile=t=>{
      const x=.029*t,y=-.064+F.smile*x*x;
      let z=-.122;while(z<-.03 && f([x,y,z])>0)z+=.00025;
      return [x,HEAD[1]+y,HEAD[2]+z-.00065];
    };
    for(let i=0;i<10;i++){
      const a=smile(i/10),d=smile((i+1)/10).map((v,k)=>v-a[k]);
      const mesh=horn(a,d,[0,.00001,0],hypot(...d)*1.08,.00155-.00008*i,{n:5,m:1,tip:.95});
      for(const m of [mesh,flip(mesh)])bits.push({mesh:m,colour:[...hex(0x692d26),.6],bone:"rHead"});
    }
    for(let i=0;i<8;i++){
      const pt=t=>{
        const x=.012+.042*t,y=F.brows.y+.005*sin(PI*t)-.004*t;
        let z=-.13;while(z<-.01 && f([x,y,z])>0)z+=.0005;
        return [x,HEAD[1]+y,HEAD[2]+z-.001];
      };
      const a=pt(i/8),d=pt((i+1)/8).map((v,k)=>v-a[k]);
      const mesh=horn(a,d,[0,.00001,0],hypot(...d)*1.1,F.brows.h*(1.1-.53*i/8),{n:5,m:1,tip:.95});
      for(const m of [mesh,flip(mesh)])bits.push({mesh:m,colour:[...(F.browColor||F.hair),.62],bone:"rHead"});
    }
  };
  return { f, neck, paint, eyes:details };
}

// A closed hand on the end of a forearm (the right one): a = wrist, d = the way the forearm goes. Something held in it runs along `up`.
const nrm = v => { const l = hypot(...v); return v.map(x => x / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((x, i) => x - b[i]), crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const FWD = nrm(sub(J.rHandR, J.rForeR)), UP = nrm(sub([0, 1, 0], FWD.map(x => x * FWD[1]))), OUT = crs(FWD, UP);      // OUT: to the back of the right hand
export const HAND = { at: J.rHandR, F: FWD, U: UP, O: OUT, grip: J.rHandR.map((v, i) => v + FWD[i] * 0.07) };
const outSign = dot(OUT, [1, 0, 0]) < 0 ? -1 : 1;
export const fist = (k = 1) => q => { const r = sub(q, J.rHandR), p = [dot(r, FWD) / k, dot(r, UP) / k, dot(r, OUT) * outSign / k]; if (hypot(...p) > 0.25) return (hypot(...p) - 0.11) * k; let d = egg(p, [0.042, 0, 0.011], [0.046, 0.037, 0.019]); d = join(d, limb(p, [-0.03, 0, 0], [0.012, 0, 0.003], 0.027, 0.023), 0.02);
  for (let i = 0; i < 4; i++) { const t = 0.029 - 0.0195 * i, s = [0.97, 1.04, 1, 0.9][i]; let g = min(limb(p, [0.07, t, 0.02], [0.098 * s, t, 0.004], 0.0108, 0.0102), limb(p, [0.098 * s, t, 0.004], [0.084 * s, t, -0.021], 0.0102, 0.0094), limb(p, [0.084 * s, t, -0.021], [0.06, t, -0.018], 0.0094, 0.0085)); d = join(d, g, 0.005); }
  return join(d, min(limb(p, [0.03, 0.026, -0.002], [0.064, 0.043, -0.012], 0.0135, 0.0112), limb(p, [0.064, 0.043, -0.012], [0.09, 0.034, -0.019], 0.0112, 0.0095)), 0.008) * k; };

// ------------------------------------------------------------------------------------------------ weights
const ARM = ["rArm", "rFore", "rHand"], LEG = ["rThigh", "rCalf", "rFoot"], side = (n, p) => n + (p[0] >= 0 ? "R" : "L"), R = n => J[n + "R"];
const armPts = [...ARM.map(R), HAND.grip], legPts = [...LEG.map(R), [0.36, 0.98, -0.42]], trunkN = ["rHip", "rWaist", "rBust", "rHead"], trunkP = [[0, 1.55, -0.06], J.rWaist, J.rBust, J.rHead, [0, 2.5, -0.06]];
const near = (q, P, r) => { let d = 9; for (let i = 0; i < P.length - 1; i++) d = min(d, limb(q, P[i], P[i + 1], r, r)); return d; };
export const weighTorso = p => follow([0, p[1], -0.06], trunkP, trunkN);
export const weighArm = p => { const q = sym(p), t = weighTorso(p), w = step(-0.03, 0.035, egg(q, [0, 1.85, -0.055], [0.14, 0.33, 0.105]) - near(q, armPts, 0.05)), o = []; if (w < 1) for (const [n, k] of t) o.push([n, k * (1 - w)]); if (w > 0) for (const [n, k] of follow(q, armPts, ARM)) o.push([side(n, p), k * w]); return o; };
export const weighLeg = p => { const q = sym(p), w = step(0.03, 0.14, q[0]), o = []; if (w < 1) o.push(["rHip", 1 - w]); if (w > 0) for (const [n, k] of follow(q, legPts, LEG)) o.push([side(n, p), k * w]); return o; };
export const on = n => () => [[n, 1]], sided = n => p => [[side(n, p), 1]];
export { near, nrm, dot, sub };

// Parts to a skin
export const skinOf = (name, parts, lo, hi, nearLod, farLod, slack = 2.6, tint = 0.006) => { const pick = p => { const q = sym(p); let d = 9, c = parts[0]; for (const t of parts) { const v = t.f(q, p); if (v < d) { d = v; c = t; } } return [c, q]; }; return { name, lo, hi, near: nearLod, far: farLod, slack, tint, f: p => { const q = sym(p); let d = 9; for (const t of parts) { const v = t.f(q, p); if (v < d) d = v; } return d; }, paint: (p, n) => { const [c, q] = pick(p); return c.col(p, n, q); }, weigh: p => { const [c, q] = pick(p); return c.w(p, q); } }; };
