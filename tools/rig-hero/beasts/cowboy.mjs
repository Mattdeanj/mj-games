import { proportions, seam } from "./story.mjs";
// Woody and Bullseye. node tools/rig-hero/beasts/cowboy.mjs
import { cast, clouds, noise, clamp, mix, step, hex, blend, ball, egg, limb, join, cut, horn, flip, other } from "./sculpt.mjs";
import { horse, bridle, strap, trunk, bare, ring, BIT, spineOf } from "./horse.mjs";
import { J, face, fist, inHead, HEAD, sym, weighTorso, weighArm, weighLeg, on, sided, skinOf } from "./rider.mjs";
const { abs, sin, cos, max, min, hypot, PI, atan2 } = Math, ID = "cowboy";
const C = { black: hex(0x15100d), white: hex(0xe9e1d2), strap: hex(0x5a2f17), saddle: hex(0x7a451f), pale: hex(0xa8743c), wool: hex(0xc9b48a), red: hex(0x8f2f1f), navy: hex(0x2b3550), shirt: hex(0xffbd14), cotton: hex(0x3363a2), boot: hex(0x874323), felt: hex(0x8e3920), band: hex(0x3c2416), scarf: hex(0xd7241f), skin: hex(0xffbb89), hair: hex(0x3a2415), steel: hex(0xb9b6ae) };
const grain = (c, p, f = 14, k = 0.14, r = 0.72) => [...c.map(v => clamp(v * (1 + k * clouds(p, f, 2)))), r];

// Bullseye's warm woven coat
const coat = (p,n,q) => [...blend(hex(0x884425),hex(0xd39152),.56+.19*n[1]+.13*clouds(p,6)),.49];
const strapCol = p => grain(C.strap, p, 20, 0.15, 0.66), hide = p => grain(C.saddle, p, 16, 0.18, 0.66), shell = (q, t) => { const b = bare(q); return max(b - t, -b - 0.014); }, box = (v, a, b) => max(a - v, v - b);
const tack = [
  bridle(strapCol),
  { f: q => { const g = max(box(q[2], -0.53, 0.3), 1.07 - q[1]); return g > 0.1 ? g : max(shell(q, 0.018), g); }, col: p => { const b = (1.5 - p[1]) * 34, s = ((b % 7) + 7) % 7, e = min(p[2] + 0.53, 0.3 - p[2], p[1] - 1.07); return grain(e < 0.022 ? C.red : s < 1 ? C.red : s < 1.6 ? C.navy : s > 4 && s < 4.6 ? C.navy : C.wool, p, 60, 0.2, 0.9); } },
  { f: q => { const g = max(box(q[2], -0.46, 0.23), 1.26 + 0.1 * abs(q[2] + 0.1) - q[1]); return g > 0.1 ? g : max(shell(q, 0.034), g); }, col: p => grain(C.saddle, p, 16, 0.18, 0.66) },
  { f: q => { let d = egg(q, [0, 1.585, -0.375], [0.125, 0.105, 0.055]); d = join(d, limb(q, [0, 1.64, -0.385], [0, 1.75, -0.425], 0.026, 0.019), 0.03); d = min(d, egg(q, [0, 1.762, -0.43], [0.036, 0.012, 0.036])); d = join(d, max(egg(q, [0, 1.5, -0.13], [0.16, 0.105, 0.27]), 0), 0.04); return join(d, max(egg([q[0], q[1], q[2] - (q[1] - 1.6) * 0.35], [0, 1.57, 0.13], [0.165, 0.125, 0.03]), 1.5 - q[1]), 0.03); }, col: p => p[1] > 1.735 && p[2] < -0.3 ? grain(C.wool, p, 30, 0.1, 0.7) : hide(p), weigh: () => [["spine1", 1]] },
  { f: q => { const t = clamp((1.46 - q[1]) / 0.34); return max(abs(q[0] - mix(0.262, 0.318, t)) - 0.007, abs(q[2] + 0.2) - mix(0.055, 0.085, sin(PI * min(1, t * 1.1))), q[1] - 1.46, 1.1 - q[1]) ; }, col: hide, weigh: p => { const u = step(1.44, 1.2, p[1]); return [["spine1", 1 - u], ["rCalf" + (p[0] > 0 ? "R" : "L"), u]].filter(e => e[1] > 0); } },
  { f: q => max(abs(hypot(q[0] - 0.352, (q[1] - 1.022) * 0.92) - 0.07) - 0.008, abs(q[2] + 0.325) - 0.026), col: p => grain(C.pale, p, 20, 0.15, 0.6), weigh: sided("rFoot") },
  { f: q => q[1] > 1.3 ? q[1] - 1.28 : max(trunk(q) - 0.014, -trunk(q) - 0.014, abs(q[2] + 0.3) - 0.036), col: p => grain(C.wool, p, 40, 0.2, 0.85), weigh: spineOf(ID) },
  { f: q => q[2] > -0.38 ? q[2] + 0.4 : max(shell(q, 0.011), min(max(abs((q[1] - 1.38) * 0.87 + (q[2] + 0.42) * -0.5 + 0.0) - 0.014, -0.8 - q[2]), max(abs(q[1] - 1.17) - 0.014, q[2] + 0.72))), col: strapCol }
];
const H = horse(ID, { coat, hoof: hex(0x591e18), muzzle: hex(0xffb096), rim: hex(0x1c110c), iris: 0x3a1c0c, mane: { root: hex(0x38120f), tip: hex(0x67221c), len: 0.18, tail: 0.46, locks: 14, rough: 0.42 }, tack }), bits = H.bits;
const pair = (mesh, colour, bone, far) => { bits.push({ mesh, colour, bone, far }); bits.push({ mesh: flip(mesh), colour, bone: other(bone), far }); };
pair(ring(BIT, 0.03, 0.0042), [...C.steel, 0.16], "head"); for (let i = 0; i < 5; i++) bits.push({ mesh: ring([0.185 + 0.012 * i, 1.5 - 0.006 * i, -0.4 + 0.01 * (i % 2)], 0.115 + 0.006 * (i % 3), 0.0062, 22, 5), colour: [...hex(i % 2 ? 0xc7a468 : 0xb8935a), 0.8], bone: "spine1", far: i === 2 });      // his spare rope, coiled on the saddle

// ---- the man
const F = { w: 1, jaw: 1.06, chin: 1.02, brow: 1.05, nose: 1.08, eye: 1.43, smile: 12.5, skin: C.skin, blush: hex(0xa8583e), lip: hex(0xb86149), lash: hex(0x24160e), hair: C.hair, iris: 0x713712, brows: { y: 0.031, h: 0.0042 } }, me = face(F);
const torso = q => { let d = join(egg(q, [0, 1.81, -0.055], [0.145, 0.14, 0.107]), egg(q, [0, 1.995, -0.058], [0.172, 0.158, 0.118]), 0.08); d = join(d, limb(q, [0, 2.1, -0.05], [0.14, 2.078, -0.05], 0.06, 0.056), 0.06); return join(d, limb(q, [0.02, 2.17, -0.02], [0.13, 2.1, -0.045], 0.032, 0.03), 0.05); };
const arms = q => join(limb(q, J.rArmR, J.rForeR, 0.06, 0.046), limb(q, J.rForeR, J.rHandR, 0.046, 0.033), 0.02) + 0.0035 * sin(q[1] * 95 + q[0] * 60) * step(0.14, 0.02, hypot(q[0] - 0.235, q[1] - 1.86, q[2] + 0.03));
const shirt = q => torso(q) + 0.0025 * sin(q[1] * 52 + q[0] * 22 + q[2] * 30) * step(1.98, 1.85, q[1]);
const legs = q => { let d = egg(q, [0, 1.69, -0.05], [0.168, 0.105, 0.128]); d = join(d, limb(q, [0.095, 1.675, -0.085], [0.305, 1.438, -0.345], 0.09, 0.066), 0.06); return join(d, limb(q, J.rCalfR, [0.343, 1.07, -0.222], 0.066, 0.052), 0.03); };
const boots = q => { let d = limb(q, [0.332, 1.2, -0.265], [0.345, 1.06, -0.21], 0.056, 0.046); d = join(d, limb(q, [0.346, 1.035, -0.215], [0.354, 1.012, -0.345], 0.041, 0.035), 0.03); d = join(d, limb(q, [0.354, 1.012, -0.345], [0.358, 1.008, -0.43], 0.034, 0.016), 0.02); d = max(d, 0.982 - q[1]); return min(d, max(limb(q, [0.345, 1.0, -0.19], [0.345, 0.965, -0.195], 0.03, 0.024), 0.95 - q[1])); };
const vest = q => { const d = torso(q) - 0.013, open = 0.03 + 0.16 * max(0, 1.98 - q[1]) + 0.35 * max(0, q[1] - 2.0); return max(d, -torso(q) - 0.02, 1.765 + (q[2] < 0 ? 0.0 : -0.01) - q[1], q[1] - 2.13, q[2] < -0.05 ? open - q[0] : -1, -(hypot(q[0] - 0.2, (q[1] - 2.06) * 0.8) - 0.075)); };
const scarf = q => { const y = q[1] - 2.14 + 0.25 * (q[2] + 0.05); return join(hypot(hypot(q[0], q[2] + 0.045) - 0.062, y) - 0.021 + 0.004 * sin(Math.atan2(q[0], q[2]) * 9), egg([q[0], q[1], q[2] - (q[1] - 2.1) * -0.35], [0, 2.1, -0.165], [0.052 * clamp((q[1] - 2.02) / 0.1, 0.1, 1) + 0.004, 0.075, 0.012]), 0.02); };
const brimY = h => 0.079 + 2.1 * max(0, abs(h[0]) - 0.055) ** 2 - 0.21 * h[2] * h[2] * (h[2] < 0 ? 1.1 : 0.7), hatP = p => { const h = inHead(p), a = 0.05; return [h[0], h[1] * cos(a) - h[2] * sin(a), h[2] * cos(a) + h[1] * sin(a)]; };
const hat = q => { const h = hatP(q), [x, y, z] = h; const e = hypot(x / 0.172, (z - 0.004) / 0.212); let b = hypot(max(0, abs(y - brimY(h)) * 0.9 - 0.001), max(0, (e - 0.97) * 0.17)) - 0.0052; const t = clamp((y - 0.05) / 0.14), k = hypot(x / mix(0.083, 0.064, t), (z - 0.008) / mix(0.1, 0.088, t)); let c = max((k - 1) * 0.075, y - 0.16 + 0.3 * x * x, 0.05 - y); c = cut(c, limb(h, [0, 0.212, -0.09], [0, 0.205, 0.07], 0.034, 0.03), 0.03); c = cut(c, ball(h, [0.083, 0.165, -0.07], 0.034), 0.03); return join(b, c - 0.002, 0.012); };
const headf = q => me.f(inHead(q)), hairf = q => { const h = inHead(q), [x, y, z] = h, line = 0.05 - step(-0.045, -0.02, z) * 0.06 - step(0.02, 0.05, z) * 0.055 - step(0.05, 0.085, z) * 0.02; return max(headf(q) - 0.007, line - y); };
const skins = [
  skinOf("man", [
    { f: shirt, col: (p, n, q) => grain(C.shirt,p,50,.09,.94), w: weighTorso }, { f: vest, col: p => grain(noise(p[0]*17,p[1]*15,p[2]*17)+.28*noise(p[0]*43,p[1]*37,p[2]*43)>.07 ? C.black : hex(0xfffafa),p,45,.12,.81), w: weighTorso }, { f: scarf, col: p => { const s = sin(p[0] * 260) * sin(p[1] * 260); return grain(s > 0.72 ? C.white : C.scarf, p, 30, 0.1, 0.84); }, w: on("rBust") },
    { f: q => max(abs(legs(q)) - 0.014, torso(q) - 0.018, abs(q[1] - 1.757) - 0.016), col: p => grain(C.band, p, 20, 0.15, 0.6), w: on("rHip") }, { f: q => egg(q, [0, 1.757, -0.178], [0.054, 0.037, 0.015]), col: () => [...hex(0xd0a84a), 0.16], w: on("rHip") }, { f: q => max(me.neck(q) + 0.004, q[1] - 2.19), col: (p) => [...C.skin, 0.6], w: weighTorso }
  ], [-0.33, 1.7, -0.3], [0.33, 2.24, 0.12], [0.0062, 0.0004, 7600], [0.019, 0.004, 900], 2.6, 0.022),
  skinOf("arms", [{ f: q => min(arms(q), limb(q, [0.12, 2.1, -0.05], J.rArmR, 0.056, 0.06)), col: p => grain(C.shirt,p,50,.09,.94), w: weighArm }], [-0.34, 1.7, -0.3], [0.34, 2.24, 0.1], [0.0066, 0.0005, 3600], [0.02, 0.004, 400], 2.6),
  skinOf("legs", [{ f: legs, col: p => grain(C.cotton, p, 50, 0.16, 0.86), w: weighLeg }, { f: boots, col: p => p[1] < 0.99 ? [...hex(0x1a100b), 0.7] : grain(C.boot, p, 18, 0.2, 0.63), w: weighLeg }], [-0.44, 0.93, -0.47], [0.44, 1.82, 0.12], [0.0076, 0.0008, 4200], [0.02, 0.004, 900], 2.6, 0.014),
  skinOf("hands", [{ f: fist(1.06), col: p => grain(C.skin,p,30,.06,.56), w: sided("rHand") }], [-0.16, 1.66, -0.4], [0.16, 1.84, -0.18], [0.0056, 0.0006, 2000], [0.016, 0.003, 260]),
  skinOf("face", [{ f: headf, col: (p, n) => me.paint(inHead(p), n), w: on("rHead") }, { f: q => max(me.neck(q), 2.16 - q[1]), col: () => [...C.skin, 0.6], w: on("rHead") }, { f: hairf, col: p => grain(C.hair, p, 60, 0.35, 0.6), w: on("rHead") }], [-0.1, 2.14, -0.2], [0.1, 2.43, 0.06], [0.0036, 0.0003, 5600], [0.012, 0.002, 700]),
  skinOf("hat", [{ f: hat, col: p => { const y = hatP(p)[1], k = hypot(hatP(p)[0], hatP(p)[2]); return y > brimY(hatP(p)) + 0.004 && y < 0.098 && k < 0.115 ? grain(C.band, p, 20, 0.15, 0.6) : grain(C.felt, p, 12, 0.12, 0.9); }, w: on("rHead") }], [-0.2, 2.29, -0.33], [0.2, 2.53, 0.17], [0.0052, 0.0005, 2400], [0.016, 0.003, 500], 3.4, 0.012)
];
me.eyes(bits);
// Waxed thread wrapped over the turned-up brim
for(let i=0;i<58;i++){
  const edge=(t,k)=>{const a=2*PI*t/58,x=.171*sin(a)*k,z=.004+.21*cos(a)*k,y=brimY([x,0,z]);
    return [x,HEAD[1]+y*cos(.05)+z*sin(.05),HEAD[2]+z*cos(.05)-y*sin(.05)];};
  const a=edge(i,.943),b=edge(i+.36,1.01);a[1]+=.006;b[1]-=.004;
  seam(bits,"rHead",a,b,.0026,0xe08b52);
}
// Badge, pearl snaps, back seam and hip holster
const badge=i=>{const a=PI*i/5,r=i%2?.019:.044;return [-.087+r*sin(a),2.023+r*cos(a),-.184-r*sin(a)*.42];};
for(let i=0;i<10;i++){
  seam(bits,"rBust",badge(i),badge(i+1),.004,0xf5b142);
  seam(bits,"rBust",badge(i),badge(i+5),.007,0xffca54);
}
for(let i=0;i<4;i++){
  const y=1.824+i*.063;let z=-.24;while(z<-.06&&shirt([0,y,z])>0)z+=.001;
  seam(bits,i<2?"rWaist":"rBust",[0,y,z],[0,y,z-.01],.011,0xffebb4);
}
for(let i=0;i<22;i++){
  const y=1.775+i*.015;let z=.116;while(z>0&&vest([0,y,z])>0)z-=.001;
  seam(bits,i<10?"rWaist":"rBust",[-.005,y,z+.002],[.005,y+.008,z+.002],.0018,0x996b4b);
}
bits.push({mesh:horn([.187,1.76,-.036],[.43,-1,.04],[.08,0,.1],.214,.062,{flat:.53,tip:.62,n:12}),colour:[...C.boot,.56],bone:"rHip",far:true});
pair(ring([0.346, 1.025, -0.12], 0.02, 0.004, 8, 4), [...C.steel, 0.16], "rFootR"); pair(horn([0.346, 1.025, -0.165], [0, 0, 1], [0, .00001, 0], 0.03, 0.007, { n: 5, m: 1, tip: 0.6 }), [...C.steel, 0.16], "rFootR");
await cast(ID, [...H.skins, ...skins], bits,proportions(true));
