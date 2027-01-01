// The two riders (the owner, 2027-01-01: "I want you to build to horseback riders. 1 a princess and 1 a cowboy."): a horse with somebody in the saddle.
// One skeleton for both, in the same terms as the other animals' (js/beast-data.js); the rider's own bones start with a small r, and js/rider-pose.js
// poses them. tools/rig-hero/beasts/horse.mjs and rider.mjs sculpt them. Both are our own: nobody out of a film or a storybook.
// The horse is 15.2 hands, 1.58 m at the withers, 2.5 m from nose to dock: a riding horse's proportions, nobody's in particular.
const mirror = q => { const o = { ...q }; for (const k in q) if (k.endsWith("R")) o[k.slice(0, -1) + "L"] = [-q[k][0], q[k][1], q[k][2]]; return o; };

const joints = mirror({
  pelvis: [0, 1.28, 0.5], spine1: [0, 1.28, 0.12], chest: [0, 1.25, -0.34], neck1: [0, 1.3, -0.68], neck2: [0, 1.5, -0.88], neck3: [0, 1.73, -1.05], head: [0, 1.89, -1.18], jaw: [0, 1.82, -1.27],
  tail1: [0, 1.41, 0.82], tail2: [0, 1.27, 0.915], tail3: [0, 1.04, 0.945], tail4: [0, 0.8, 0.95],
  mane1: [0.03, 1.72, -0.72], mane2: [0.03, 1.88, -0.88], mane3: [0.03, 2.0, -1.05], earR: [0.055, 2.0, -1.14],
  humR: [0.15, 1.16, -0.62], radR: [0.17, 0.9, -0.47], kneeR: [0.158, 0.52, -0.51], handR: [0.155, 0.19, -0.51],
  thighR: [0.15, 1.28, 0.5], shinR: [0.19, 0.98, 0.33], hockR: [0.15, 0.58, 0.64], footR: [0.15, 0.2, 0.58], lidR: [0.087, 1.769, -1.351],
  rHip: [0, 1.69, -0.06], rWaist: [0, 1.83, -0.055], rBust: [0, 1.99, -0.06], rHead: [0, 2.195, -0.055], rHair1: [0, 2.21, 0.04], rHair2: [0, 2.0, 0.09],
  rArmR: [0.17, 2.12, -0.05], rForeR: [0.235, 1.86, -0.03], rHandR: [0.1, 1.775, -0.245],
  rThighR: [0.1, 1.67, -0.1], rCalfR: [0.315, 1.43, -0.36], rFootR: [0.345, 1.03, -0.21], rFlapR: [0.3, 1.5, -0.06]
});

const horse = {
  joints, size: 0.75, tail: ["tail1", "tail2", "tail3", "tail4"], spine: ["spine1", "chest", "neck1", "neck2", "neck3", "head"], tip: [0, 0.5, 0.94], nose: [0, 1.42, -1.57], hangs: ["chest", "pelvis"], bends: [-1, 1],
  legs: [["humR", "radR", "kneeR", "handR"], ["thighR", "shinR", "hockR", "footR"]], ends: [[0.155, 0.03, -0.6], [0.15, 0.03, 0.49]], gape: 0, opens: 0.34, at: 0,
  lid: { up: [0.5, 0.85, 0.1], look: [0.92, 0.1, -0.35] }, rider: true,
  pose: { jaw: 0, stride: 1.3, wave: 10, sway: 0.02, breath: 0.018, lean: 0, hipYaw: 0.03, hipRoll: 0.03, into: 0.3, neck: 0.8, snout: 1.6, clear: 0.5, stretch: 0.3, share: [0.04, 0.1, 0.24, 0.24, 0.2, 0.18], nod: [0.02, 0.06, 0.34, 0.26, 0.18, 0.14], gaitNod: 0.3, steady: 0.3,
    droop: [0.05, 0.02, 0, 0], tail: 0.1, drag: 0.16, thick: 0.06, splay: 0.02, roll: [0.8, 0.55], fold: [1.55, 0.95], toes: [1.0, 0.8], glide: 0.15, swim: { f: 6, up: 0.25, back: 0.1, amp: 0.3, tail: 0.5 } },
  mouth: { neck: -1.15, out: 0.55, up: 1.7 }
};
const gallop = { id: "sprint", dull: true, quiet: true, name: "Gallop", code: "KeyG", title: "Flat out for a few seconds", T: 0.4, hit: [0.5, 0.5], wait: 9, lasts: 4.5, gain: 1.4 };
const jump = { id: "leap", dull: true, quiet: true, name: "Jump", code: "KeyB", title: "Jump whatever is ahead", T: 0.95, hit: [0.14, 0.14], wait: 1.2, try: 5, up: 5.6, on: 6 };
const kick = { id: "kick", name: "Kick", code: "KeyR", title: "Kick out behind with both hind feet", T: 0.95, hit: [0.4, 0.4], wait: 1.8, try: -2.9, near: 1.25, power: 1 };

export const RIDERS = {
  "cowboy": { ...horse, hide: { kind: "coat", size: 0.13, relief: 0.0002, shade: 0.05 },
    words: { engine: "One quarter horse, fed on oats", fit: "Nothing to bolt on: a good saddle, a good rope and a good horse.", tip: "Rope what is ahead, kick what is behind.", setup: "one horse and a rope", figs: [["Weight", "1,390 lb"], ["Horse", "15.2 hands"]],
      note: "A cowboy on a bay quarter horse, the quickest breed there is over a short distance: 50 mph when it gallops. He ropes a rig up to 40 feet ahead and the horse hauls it round. Kick out behind, or jump what is in the way.", kid: "Throw the rope" },
    moves: [{ id: "lasso", name: "Rope", code: "KeyF", title: "Rope whoever is ahead, and haul", T: 1.9, hit: [0.34, 0.92], wait: 3, reach: 12.5, try: 8, power: 1 }, kick, { ...jump }, { ...gallop, gain: 1.45 }] },
  "princess": { ...horse, hide: { kind: "coat", size: 0.13, relief: 0.0002, shade: 0.05 },
    words: { engine: "One grey mare, fed on apples", fit: "Nothing to bolt on: a crown, a sceptre and a very good mare.", tip: "Throw stars at what is ahead, kick what is behind.", setup: "one horse and a sceptre", figs: [["Weight", "1,280 lb"], ["Horse", "15.2 hands"]],
      note: "A princess on a dappled grey mare. Her sceptre throws a burst of stars that knocks a rig back from 50 feet off. The mare is light and nimble, jumps higher than the cowboy's horse, and leaves a trail of sparkles at a gallop.", kid: "Throw stars" },
    moves: [{ id: "star", name: "Stars", code: "KeyF", title: "Throw a burst of stars at whoever is ahead", T: 0.8, hit: [0.42, 0.95], wait: 1.7, reach: 15.5, try: 8, power: 1 }, { ...kick }, { ...jump, up: 6.5 }, { ...gallop }] }
};
