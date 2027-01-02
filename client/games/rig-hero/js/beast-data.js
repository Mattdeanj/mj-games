// The animals' skeletons, and how each one walks, fights and holds itself. tools/rig-hero/beasts/*.mjs sculpts and weights the skin on these joints,
// js/beast-model.js bends it, js/beasts.js has the moves. Metres in the animal's own space: x right, y up from the ground, z back, hips near z = 0.
//
// `joints`: where each bone turns, as sculpted. Every bone hangs straight from the root with no turn of its own, so that each is posed outright.
// `tail`, `spine`: the bones of the back from the hips out; each one carries the skin from its own joint to the next. `tip`, `nose`: where the two ends are.
// `legs`, `arms`: the right one, hip to toe; the left is its mirror image (x turned round, L for R).
// `gape`: how far open the jaw is sculpted, rad. `at`: where the middle of the mass is, ahead of the hips (the physics' own z = 0).
import { RIDERS } from "./rider-data.js";

const mirror = q => { const o = { ...q }; for (const k in q) if (k.endsWith("R")) o[k.slice(0, -1) + "L"] = [-q[k][0], q[k][1], q[k][2]]; return o; };

// The giants are sculpted at the size of an ordinary animal and grown `k` times: every joint and every length of the pose with them. `sketch` is the small one
// (tools/rig-hero/beasts/ works in it), `grow` is k. What is in `real` is in metres of the grown animal already.
const grown = (B, k) => { const up = a => a.map(v => v * k), P = { ...B.pose }; for (const n of ["stride", "sway", "clear", "snout", "thick"]) P[n] *= k; if (P.swim) P.swim = { ...P.swim, up: P.swim.up * k, back: P.swim.back * k, amp: P.swim.amp * k }; if (P.up) P.up = { ...P.up, y: P.up.y * k, z: P.up.z * k, hang: up(P.up.hang), swing: P.up.swing * k, shift: P.up.shift * k };
  return { ...B, ...B.real, pose: P, sketch: B, grow: k, size: B.size, joints: Object.fromEntries(Object.entries(B.joints).map(([n, a]) => [n, up(a)])), tip: up(B.tip), nose: up(B.nose), ends: B.ends.map(up), at: B.at * k, hide: { ...B.hide, size: B.hide.size * k * 0.6, relief: B.hide.relief * k * 0.6 } }; };

export const BEASTS = {
  // Tyrannosaurus rex: 11.5 m, 3 m at the hips, 8.8 t. Proportions after FMNH PR 2081 (thigh, shin and long foot of a runner's build, forearms a
  // man's size, a skull 1.4 m long and wide behind the eyes), with lips, as recent work has it.
  "t-rex": {
    joints: mirror({
      pelvis: [0, 3.05, 0], spine1: [0, 3.02, -0.75], chest: [0, 2.95, -1.5], neck1: [0, 3.1, -2.2], neck2: [0, 3.46, -2.66], neck3: [0, 3.82, -3.0], head: [0, 4.0, -3.36], jaw: [0, 3.83, -3.5],
      tail1: [0, 3.05, 0.8], tail2: [0, 3.0, 1.7], tail3: [0, 2.95, 2.7], tail4: [0, 2.92, 3.7], tail5: [0, 2.92, 4.7], tail6: [0, 2.95, 5.6],
      thighR: [0.42, 2.9, 0], shinR: [0.57, 1.95, -0.86], metaR: [0.52, 0.94, -0.12], toesR: [0.52, 0.17, -0.42], armR: [0.5, 2.5, -1.95], foreR: [0.62, 2.16, -1.82], handR: [0.55, 2.02, -2.1], lidR: [0.298, 4.15, -3.85]
    }),
    size: 1, tail: ["tail1", "tail2", "tail3", "tail4", "tail5", "tail6"], spine: ["spine1", "chest", "neck1", "neck2", "neck3", "head"], tip: [0, 3.0, 6.65], nose: [0, 3.85, -4.85],
    legs: [["thighR", "shinR", "metaR", "toesR"]], ends: [[0.52, 0.08, -1.1]], arms: ["armR", "foreR", "handR"], armEnd: [0.5, 1.93, -2.32], gape: 0.5, at: 0.42,
    lid: { up: [0.45, 0.85, 0.35], look: [0.8, 0.02, -0.6] }, hide: { kind: "scales", size: 0.5, relief: 0.006, shade: 0.16 },
    words: { engine: "Muscle and a very large appetite", fit: "Nothing to bolt on and nothing to swap: it is all T-Rex.", tip: "Bite what is in front, swing the tail at what is behind.", setup: "nine tons of T-Rex", figs: [["Weight", "9.7 tons"], ["Length", "38 ft"]],
      note: "Nine tons on two legs. It steps over ledges up to its knees and is hard to knock down, but it turns slowly, so face what you want to bite. Bite, swing the tail, stomp, or roar: after a roar its bite is stronger for a few seconds, and computer drivers flinch." },
    // How it holds itself. share, nod: how a look to the side, and a nod, are spread over `spine` · steady: how much the head keeps still · stretch: how far the neck comes down at a run ·
    // wave: how fast a movement runs down the tail · drag: how far the tail is left behind in a turn · roll, fold, toes: how the foot rolls off, folds up and curls as it swings
    pose: { jaw: 0.07, stride: 2.6, wave: 11, sway: 0.09, breath: 0.03, lean: -0.05, hipYaw: 0.09, hipRoll: 0.05, into: 0.35, neck: 1.0, snout: 1.5, clear: 0.5, stretch: 0.26, share: [0.05, 0.1, 0.22, 0.24, 0.22, 0.17], nod: [0.04, 0.08, 0.3, 0.26, 0.2, 0.12], gaitNod: 0.1, steady: 0.82,
      droop: [0.02, 0.01, 0.0, -0.01, -0.02, -0.02], tail: 0.07, drag: 0.11, thick: 0.35, armIn: -0.25, splay: 0.1, roll: 0.75, fold: 0.85, toes: 0.9, swim: { f: 4.2, up: 0.5, back: 0.35, amp: 0.6, tail: 0.8 } },
    // What it can do. T: how long it takes, s · hit: when in that time it lands · wait: until it can again · the rest: see js/beasts.js
    mouth: { neck: -1.7, out: 2.7, up: 1.6 }, tailAt: { z: 0.9, r: 6.2 },
    moves: [
      { id: "bite", name: "Bite", code: "KeyF", title: "Bite whoever is in front", T: 0.95, hit: [0.36, 0.36], wait: 1.15, near: 1.35, lunge: 4.2 },
      { id: "tail", name: "Tail", code: "KeyR", title: "Swing the tail at whoever is behind or beside you", T: 1.0, hit: [0.36, 0.68], wait: 2.4 },
      { id: "stomp", name: "Stomp", code: "KeyB", title: "Stamp a foot: everybody close by feels it", T: 1.15, hit: [0.4, 0.95], wait: 5.5, r: 6.5 },
      { id: "roar", dull: true, name: "Roar", code: "KeyG", title: "Roar: the computer's drivers flinch, and for a while your bite is stronger", T: 2.6, hit: [0.3, 0.3], wait: 13, r: 26 }
    ]
  },
  // Utahraptor: the big one, 5.9 m and half a ton, and the nearest there ever was to the ones in films. Feathered, as its kin were found to be: wings too
  // small to fly with, a tail stiff as a pole, and on each foot one claw held up off the ground that was 20 cm long.
  "utahraptor": {
    size: 0.5,
    joints: mirror({
      pelvis: [0, 1.53, 0], spine1: [0, 1.53, -0.35], chest: [0, 1.54, -0.7], neck1: [0, 1.64, -1.0], neck2: [0, 1.82, -1.18], neck3: [0, 2.02, -1.31], head: [0, 2.19, -1.48], jaw: [0, 2.11, -1.6],
      tail1: [0, 1.53, 0.4], tail2: [0, 1.52, 0.85], tail3: [0, 1.52, 1.35], tail4: [0, 1.52, 1.85], tail5: [0, 1.53, 2.35], tail6: [0, 1.54, 2.8],
      thighR: [0.16, 1.46, 0], shinR: [0.24, 1.03, -0.37], metaR: [0.22, 0.52, 0.03], toesR: [0.22, 0.09, -0.13], armR: [0.19, 1.42, -0.92], foreR: [0.27, 1.17, -0.74], handR: [0.265, 1.2, -1.08], lidR: [0.092, 2.235, -1.745]
    }),
    tail: ["tail1", "tail2", "tail3", "tail4", "tail5", "tail6"], spine: ["spine1", "chest", "neck1", "neck2", "neck3", "head"], tip: [0, 1.55, 3.3], nose: [0, 2.14, -2.22],
    legs: [["thighR", "shinR", "metaR", "toesR"]], ends: [[0.22, 0.04, -0.42]], arms: ["armR", "foreR", "handR"], armEnd: [0.24, 1.14, -1.34], gape: 0.5, at: 0.22,
    lid: { up: [0.45, 0.85, 0.3], look: [0.86, 0.04, -0.5] }, hide: { kind: "feathers", size: 0.34, relief: 0.004, shade: 0.34 },
    words: { engine: "Muscle and bad intentions", fit: "Nothing to bolt on and nothing to swap: it is all raptor.", tip: "Pounce on what is ahead, and do not stand still.", setup: "half a ton of raptor", figs: [["Weight", "1,060 lb"], ["Length", "19 ft"]],
      note: "Quick and light: it turns on the spot, runs up rock that stops everything on wheels, leaps over a car, and pounces claws first. It cannot take much, so hit and get out. Bite, pounce, leap, and sprint for a few seconds." },
    pose: { jaw: 0.06, stride: 1.9, wave: 16, sway: 0.035, breath: 0.03, lean: -0.1, hipYaw: 0.07, hipRoll: 0.05, into: 0.3, neck: 1.25, snout: 0.75, clear: 0.24, stretch: 0.55, share: [0.04, 0.08, 0.2, 0.22, 0.24, 0.22], nod: [0.04, 0.08, 0.28, 0.25, 0.2, 0.15], gaitNod: 0.14, steady: 0.9,
      droop: [0.03, 0.01, 0, -0.005, -0.01, -0.01], tail: 0.05, drag: 0.1, thick: 0.08, armIn: -0.35, splay: 0.06, roll: 0.75, fold: 1.0, toes: 1.0, swim: { f: 7, up: 0.3, back: 0.15, amp: 0.3, tail: 0.8 } },
    mouth: { neck: -0.8, out: 1.25, up: 1.0 },
    moves: [
      { id: "bite", name: "Bite", code: "KeyF", title: "Bite whoever is in front", T: 0.55, hit: [0.36, 0.36], wait: 0.55, near: 1.1, lunge: 5, power: 0.45 },
      { id: "pounce", name: "Pounce", code: "KeyR", title: "Leap onto whoever is ahead, claws first", T: 1.05, hit: [0.14, 0.82], wait: 2.6, reach: 11, near: 0.95, try: 7 },
      { id: "leap", dull: true, quiet: true, name: "Leap", code: "KeyB", title: "Leap ahead, over whatever is there", T: 1.05, hit: [0.13, 0.13], wait: 1.3, try: 5, up: 7.6, on: 6.5 },
      { id: "sprint", dull: true, quiet: true, name: "Sprint", code: "KeyG", title: "Run flat out for a few seconds", T: 0.4, hit: [0.5, 0.5], wait: 8, lasts: 3.6, gain: 1.42 }
    ]
  },
  // Hippopotamus: a big bull, 3.5 m and 2.6 t. It cannot float: in deep water it runs along the bottom, as the real ones do.
  "hippo": {
    size: 0.8,
    joints: mirror({
      pelvis: [0, 1.0, 0.85], spine1: [0, 1.02, 0.3], chest: [0, 1.0, -0.45], neck1: [0, 1.02, -0.95], head: [0, 1.03, -1.22], jaw: [0, 0.9, -1.33], tail1: [0, 1.12, 1.38], tail2: [0, 0.9, 1.47],
      humR: [0.38, 0.86, -0.72], radR: [0.43, 0.48, -0.55], handR: [0.42, 0.11, -0.66], thighR: [0.36, 0.92, 0.74], shinR: [0.43, 0.5, 0.55], footR: [0.42, 0.11, 0.74], lidR: [0.195, 1.285, -1.5]
    }),
    tail: ["tail1", "tail2"], spine: ["spine1", "chest", "neck1", "head"], tip: [0, 0.66, 1.5], nose: [0, 0.9, -2.14], hangs: ["chest", "pelvis"], bends: [-1, 1],
    legs: [["humR", "radR", "handR"], ["thighR", "shinR", "footR"]], ends: [[0.42, 0.03, -0.86], [0.42, 0.03, 0.54]], gape: 0.6, shut: 0.13, at: 0,
    lid: { up: [0.4, 0.9, 0.1], look: [0.85, 0.15, -0.5] }, hide: { kind: "scales", size: 0.3, relief: 0.0014, shade: 0.05 },
    words: { engine: "Muscle, grass and a bad temper", fit: "Nothing to bolt on and nothing to swap: it is all hippo.", tip: "Charge, then bite. Water does not stop it: it runs along the bottom.", setup: "three tons of hippo", figs: [["Weight", "2.9 tons"], ["Length", "11.5 ft"]],
      note: "A low, heavy bruiser that is hard to shove. Its bite is the strongest here after the T-Rex's. Charge at 20 mph, toss a rig with the head, or show those tusks. It cannot float, so in deep water it runs along the bottom." },
    pose: { jaw: 0.03, stride: 0.95, wave: 12, sway: 0.035, breath: 0.025, lean: -0.02, hipYaw: 0.035, hipRoll: 0.035, into: 0.3, neck: 0.75, snout: 0.75, clear: 0.16, stretch: 0.06, share: [0.08, 0.16, 0.36, 0.4], nod: [0.03, 0.1, 0.42, 0.45], gaitNod: 0.12, steady: 0.45,
      droop: [0, 0], tail: 0.25, drag: 0.1, thick: 0.05, splay: 0.04, roll: 0, fold: 0, toes: 0.9 },
    mouth: { neck: -0.95, out: 1.05, up: 0.9 },
    moves: [
      { id: "bite", name: "Bite", code: "KeyF", title: "Bite whoever is in front", T: 1.1, hit: [0.42, 0.42], wait: 1.3, near: 1.0, lunge: 4, power: 1.05 },
      { id: "charge", name: "Charge", code: "KeyR", title: "Charge: run at 20 mph into whoever is there", T: 2.8, hit: [0.03, 0.99], wait: 6, lasts: 2.8, gain: 1.42, near: 0.55, try: 7 },
      { id: "toss", name: "Toss", code: "KeyB", title: "Get the head under somebody and throw them", T: 0.95, hit: [0.45, 0.45], wait: 3.6, near: 0.95, lunge: 3 },
      { id: "roar", dull: true, name: "Tusks", code: "KeyG", title: "Show the tusks: the computer's drivers flinch, and for a while your bite is stronger", T: 2.4, hit: [0.3, 0.3], wait: 13, r: 22 }
    ]
  },
  // A Nile crocodile of the largest size: 5.3 m and 720 kg, most of it tail.
  "crocodile": {
    size: 0.6,
    joints: mirror({
      pelvis: [0, 0.43, 0.62], spine1: [0, 0.44, 0.2], chest: [0, 0.44, -0.35], neck1: [0, 0.44, -0.75], head: [0, 0.46, -1.0], jaw: [0, 0.405, -1.07],
      tail1: [0, 0.43, 1.0], tail2: [0, 0.42, 1.4], tail3: [0, 0.42, 1.8], tail4: [0, 0.41, 2.2], tail5: [0, 0.4, 2.6], tail6: [0, 0.39, 3.0],
      humR: [0.2, 0.42, -0.42], radR: [0.35, 0.26, -0.33], handR: [0.35, 0.055, -0.44], thighR: [0.18, 0.43, 0.62], shinR: [0.36, 0.3, 0.47], footR: [0.35, 0.055, 0.66], lidR: [0.082, 0.56, -1.17]
    }),
    tail: ["tail1", "tail2", "tail3", "tail4", "tail5", "tail6"], spine: ["spine1", "chest", "neck1", "head"], tip: [0, 0.385, 3.4], nose: [0, 0.42, -1.95], hangs: ["chest", "pelvis"], bends: [-1, 1],
    legs: [["humR", "radR", "handR"], ["thighR", "shinR", "footR"]], ends: [[0.37, 0.02, -0.57], [0.38, 0.02, 0.44]], gape: 0.55, shut: 0.03, at: 0,
    lid: { up: [0.3, 0.95, 0], look: [0.85, 0.35, -0.4] }, hide: { kind: "scales", size: 0.42, relief: 0.005, shade: 0.2 },
    words: { engine: "Muscle, and patience", fit: "Nothing to bolt on and nothing to swap: it is all crocodile.", tip: "Get close, clamp on, and roll. It is far quicker in water.", setup: "seventeen feet of crocodile", figs: [["Weight", "1,590 lb"], ["Length", "17 ft"]],
      note: "Low and slow on land, with one quick lunge in it, and the fastest thing here in water. Lunge and snap, slap with the tail, or clamp on and roll: the roll tears wheels off. Bellow to make computer drivers flinch." },
    pose: { jaw: 0.02, stride: 0.8, wave: 9, sway: 0.03, breath: 0.012, lean: 0, hipYaw: 0.14, hipRoll: 0.03, into: 0.35, neck: 0.55, snout: 0.9, clear: 0.1, stretch: 0, share: [0.18, 0.22, 0.32, 0.28], nod: [0.03, 0.1, 0.4, 0.47], gaitNod: 0.02, steady: 0.35,
      droop: [0.04, 0.03, 0.01, -0.01, -0.02, -0.03], tail: 0.17, drag: 0.16, thick: 0.1, splay: 0.3, roll: 0, fold: 0, toes: 0.5, swim: { f: 5.2, up: 0.2, back: 0.3, amp: 0.05, tail: 2.6 } },
    mouth: { neck: -0.75, out: 1.05, up: 0.5 }, tailAt: { z: 1.0, r: 2.9 },
    moves: [
      { id: "lunge", name: "Lunge", code: "KeyF", title: "Burst at whoever is ahead, jaws first", T: 0.85, hit: [0.12, 0.62], wait: 1.9, reach: 7, near: 0.75, try: 4.6, power: 0.85, speed: 9 },
      { id: "roll", name: "Death roll", code: "KeyR", title: "Clamp on and roll: it tears parts off", T: 2.5, hit: [0.14, 0.94], wait: 7, near: 1.05, lunge: 4, turns: 3, try: 3 },
      { id: "tail", name: "Tail", code: "KeyB", title: "Slap whoever is behind or beside you with the tail", T: 0.85, hit: [0.3, 0.64], wait: 2.2, power: 0.75 },
      { id: "roar", dull: true, name: "Bellow", code: "KeyG", title: "Bellow: the computer's drivers flinch, and for a while your bite is stronger", T: 2.2, hit: [0.3, 0.3], wait: 13, r: 20 }
    ]
  },
  // ---- The giants (the owner, 2027-01-01, asked for a giant ape and a giant sea monster). Both are this game's own animals, with their own names, shapes, colours and voices, and are to
  // stay so: nothing of any film's monsters goes into them.
  // Tamarack: a mountain ape as tall as a three-storey house, in a coat the gold of a larch in autumn, slate skinned, with broad cheek pads and slabs of its own mountain grown into its back.
  // It stands and walks on two feet and runs on all fours (js/ape.js), and climbs buildings (js/facade.js).
  "tamarack": grown({
    size: 2.2,
    joints: mirror({
      pelvis: [0, 0.92, 0.44], spine1: [0, 1.02, 0.2], chest: [0, 1.2, -0.14], neck1: [0, 1.4, -0.46], head: [0, 1.48, -0.64], jaw: [0, 1.37, -0.72],
      humR: [0.37, 1.2, -0.33], radR: [0.49, 0.73, -0.22], handR: [0.45, 0.1, -0.45], thighR: [0.2, 0.86, 0.4], shinR: [0.34, 0.5, 0.14], footR: [0.31, 0.09, 0.4], lidR: [0.078, 1.55, -0.876]
    }),
    tail: [], spine: ["spine1", "chest", "neck1", "head"], tip: [0, 0.84, 0.62], nose: [0, 1.44, -1.0], hangs: ["chest", "pelvis"], bends: [-1, 1],
    legs: [["humR", "radR", "handR"], ["thighR", "shinR", "footR"]], ends: [[0.45, 0.04, -0.6], [0.33, 0.03, 0.12]], gape: 0.4, shut: 0.06, at: 0,
    lid: { up: [0.25, 0.95, 0.1], look: [0.3, 0.0, -1] }, hide: { kind: "feathers", size: 0.34, relief: 0.004, shade: 0.3 },
    words: { engine: "Muscle, and a mountain to practise on", fit: "Nothing to bolt on and nothing to swap: it is all ape.", tip: "Leap into the middle of them, then pound.", setup: "forty-four tons of ape", figs: [["Weight", "44 tons"], ["Height", "36 ft"]],
      note: "An ape taller than a house, with slabs of its own mountain grown into its back. Swing at what is in front, pick a rig up and throw it, or pound the ground with both fists: everybody near is knocked about. In a city it climbs the buildings. It leaps seventy feet, and where it lands the ground shakes." },
    pose: { jaw: 0.03, stride: 0.8, wave: 8, sway: 0.03, breath: 0.03, lean: -0.02, hipYaw: 0.06, hipRoll: 0.05, into: 0.3, neck: 0.9, snout: 0.35, clear: 0.2, stretch: 0.05, share: [0.08, 0.17, 0.35, 0.4], nod: [0.04, 0.12, 0.42, 0.42], gaitNod: 0.08, steady: 0.6,
      droop: [], tail: 0, drag: 0, thick: 0, splay: 0.12, roll: 0, fold: 0, toes: 0.35, swim: { f: 2.6, up: 0.28, back: 0.1, amp: 0.25, tail: 0 },
      bound: 1.7, up: { pitch: 0.98, y: 0.01, z: -0.26, neck: 0.66, hang: [0.13, 1.07, 0.0], swing: 0.42, twist: 0.3, list: 0.1, shift: 0.07 } },      // (upright, js/ape.js: how far the back is raised, where the hips go, where the hands hang from the shoulders and how far they swing; how far the shoulders turn against the hips at each step, and it leans and shifts over the foot it stands on)
    real: { reach: 3.2, mouth: { neck: -3.4, out: 3.2, up: 3 },
      moves: [
        { id: "swing", name: "Swing", code: "KeyF", title: "Swing a fist at whoever is in front", T: 1.15, hit: [0.44, 0.44], wait: 1.4, near: 3, lunge: 5 },
        { id: "toss", name: "Throw", code: "KeyR", title: "Pick up whoever is in front and throw them", T: 1.5, hit: [0.46, 0.46], wait: 4.5, near: 2.8, lunge: 5 },
        { id: "pound", name: "Pound", code: "KeyB", title: "Both fists into the ground: everybody near is knocked about", T: 1.7, hit: [0.52, 0.52], wait: 7, r: 17, out: 5 },
        { id: "leap", dull: true, name: "Leap", code: "KeyG", title: "Leap seventy feet, and shake the ground where you land", T: 2.3, hit: [0.14, 0.14], wait: 6, try: 16, up: 9.6, on: 11, quake: 14 }
      ] }
  }, 4.8),
  // Undertow: a reptile of the deep sea that has come ashore and stands up on two legs (the owner, 2027-01-01: "I want the sea reptile to stand on two legs not 4"), thirty-seven feet to the top
  // of its head. Smooth as a seal, violet over shell pink, with a long neck, a fringe of gills behind the jaw, webbed hands and feet, a fin and a fluke on its tail, and rows of amber lamps
  // down its sides, which light up before it breathes out a jet of scalding brine. In deep water it lies down and swims.
  "undertow": grown({
    size: 2.4,
    joints: mirror({
      pelvis: [0, 1.0, 0], spine1: [0, 1.22, -0.14], chest: [0, 1.47, -0.25], neck1: [0, 1.82, -0.33], neck2: [0, 2.1, -0.38], head: [0, 2.38, -0.62], jaw: [0, 2.3064, -0.6936],
      tail1: [0, 0.76, 0.33], tail2: [0, 0.56, 0.7], tail3: [0, 0.41, 1.1], tail4: [0, 0.315, 1.52], tail5: [0, 0.275, 1.97], tail6: [0, 0.3, 2.4],
      thighR: [0.2, 1.0, 0.02], shinR: [0.35, 0.68, -0.25], metaR: [0.33, 0.3, 0.08], toesR: [0.34, 0.065, -0.08], armR: [0.25, 1.6, -0.34], foreR: [0.42, 1.34, -0.4], handR: [0.37, 1.2, -0.66], lidR: [0.10856, 2.4444, -0.8132]
    }),
    tail: ["tail1", "tail2", "tail3", "tail4", "tail5", "tail6"], spine: ["spine1", "chest", "neck1", "neck2", "head"], tip: [0, 0.44, 3.1], nose: [0, 2.343, -1.264],
    legs: [["thighR", "shinR", "metaR", "toesR"]], ends: [[0.38, 0.02, -0.36]], arms: ["armR", "foreR", "handR"], armEnd: [0.35, 1.13, -0.86], gape: 0.5, shut: 0.03, at: 0.08,
    lid: { up: [0.35, 0.93, 0], look: [0.85, 0.25, -0.45] }, hide: { kind: "scales", size: 0.3, relief: 0.0022, shade: 0.12 },
    words: { engine: "Muscle, and a boiler of sea water", fit: "Nothing to bolt on and nothing to swap: it is all sea monster.", tip: "Breathe from far off, bite up close, and keep that tail moving.", setup: "ninety-nine tons of sea monster", figs: [["Weight", "99 tons"], ["Height", "37 ft"]],
      note: "A deep-sea reptile as tall as a three-storey house, come ashore on two legs. Its breath is a jet of scalding brine that reaches a hundred feet: turn your look to sweep it. Bite, surge forward through whoever is there, or clear the ground with the tail. Slow on land, and very fast in water, where it lies down and swims." },
    pose: { jaw: 0.02, stride: 1.0, wave: 5, sway: 0.05, breath: 0.018, lean: -0.16, hipYaw: 0.1, hipRoll: 0.05, into: 0.35, neck: 0.9, snout: 0.5, clear: 0.2, stretch: 0.1, share: [0.1, 0.16, 0.26, 0.26, 0.22], nod: [0.1, 0.14, 0.28, 0.26, 0.22], gaitNod: 0.05, steady: 0.6,
      droop: [0.02, 0.01, 0.01, 0, 0, -0.01], tail: 0.14, drag: 0.11, thick: 0.17, armIn: -0.3, splay: 0.16, roll: 0.6, fold: 0.7, toes: 0.7, swim: { f: 3, up: 0.34, back: 0.42, amp: 0.1, tail: 2.2, lay: 1.02 } },
    real: { reach: 3.2, mouth: { neck: -4, out: 4, up: 4 }, jet: { neck: -2.9, out: 3.1, y: 10.6 }, tailAt: { z: 2.6, r: 12.5 },
      moves: [
        { id: "bite", name: "Bite", code: "KeyF", title: "Bite whoever is in front", T: 1.35, hit: [0.42, 0.42], wait: 1.5, near: 2.6, lunge: 5, power: 1.25 },
        { id: "scald", name: "Breath", code: "KeyR", title: "Breathe out a jet of scalding brine: look round to sweep it", T: 3.4, hit: [0.24, 0.9], wait: 10, r: 32, wide: 0.13, every: 0.2 },
        { id: "tail", name: "Tail", code: "KeyB", title: "Swing the tail at whoever is behind or beside you", T: 1.5, hit: [0.32, 0.68], wait: 3.2, power: 1.3 },
        { id: "charge", name: "Surge", code: "KeyG", title: "Surge forward through whoever is there", T: 2.6, hit: [0.03, 0.99], wait: 8, lasts: 2.6, gain: 1.6, near: 1.6, try: 16 }
      ] }
  }, 4.6),
  // The Dragon (the owner, 2027-01-02: "Just call it dragon"; its id stays caldera): a mountain dragon, as tall as Tamarack and as heavy, the blue green of weathered copper over sand, with wings the colour of a fire burning low and seams of ember between the
  // plates of its throat, which light up before it breathes. Four legs and two wings: it walks, runs, flies (js/dragon.js), climbs buildings (js/facade.js) and breathes fire (js/dragon-fire.js).
  // `wings`: the right one, spread. arm: its two bones and the wrist · fingers: each two bones and a tip · root: where the skin of it meets the flank.
  "caldera": grown({
    size: 2.2,
    joints: mirror({
      pelvis: [0, 1.03, 0.5], spine1: [0, 1.1, 0.12], chest: [0, 1.14, -0.25], neck1: [0, 1.27, -0.58], neck2: [0, 1.5, -0.78], neck3: [0, 1.74, -0.89], head: [0, 1.98, -1.04], jaw: [0, 1.911, -1.136],
      tail1: [0, 0.98, 0.8], tail2: [0, 0.87, 1.2], tail3: [0, 0.73, 1.62], tail4: [0, 0.58, 2.02], tail5: [0, 0.48, 2.42], tail6: [0, 0.43, 2.85],
      humR: [0.24, 1.05, -0.42], radR: [0.4, 0.62, -0.22], handR: [0.37, 0.1, -0.46], thighR: [0.2, 1.0, 0.46], shinR: [0.36, 0.66, 0.16], metaR: [0.34, 0.3, 0.62], toesR: [0.35, 0.075, 0.42], lidR: [0.1134, 2.0745, -1.2815],
      wingAR: [0.17, 1.34, -0.3], wingBR: [0.8, 1.5, -0.06], f1aR: [1.32, 1.58, -0.56], f1bR: [2.2, 1.6, -0.56], f2aR: [1.32, 1.58, -0.56], f2bR: [2.05, 1.56, 0.12], f3aR: [1.32, 1.58, -0.56], f3bR: [1.68, 1.54, 0.35]
    }),
    wings: { arm: ["wingAR", "wingBR"], fingers: [["f1aR", "f1bR"], ["f2aR", "f2bR"], ["f3aR", "f3bR"]], tips: [[3.05, 1.52, -0.2], [2.65, 1.46, 0.75], [1.85, 1.42, 1.12]], root: [0.2, 1.16, 0.62] },
    tail: ["tail1", "tail2", "tail3", "tail4", "tail5", "tail6"], spine: ["spine1", "chest", "neck1", "neck2", "neck3", "head"], tip: [0, 0.46, 3.35], nose: [0, 1.985, -1.69], hangs: ["chest", "pelvis"], bends: [-1, 1],
    legs: [["humR", "radR", "handR"], ["thighR", "shinR", "metaR", "toesR"]], ends: [[0.37, 0.03, -0.68], [0.36, 0.02, 0.14]], gape: 0.55, shut: 0.03, at: 0,
    lid: { up: [0.4, 0.9, 0.05], look: [0.86, 0.2, -0.45] }, hide: { kind: "scales", size: 0.34, relief: 0.004, shade: 0.2 },
    words: { engine: "Muscle, and a furnace", fit: "Nothing to bolt on and nothing to swap: it is all dragon.", tip: "Fly over them, breathe fire, then land and finish it with claws.", setup: "forty-four tons of dragon", figs: [["Weight", "44 tons"], ["Wingspan", "96 ft"]],
      note: "A dragon as tall as a three-storey house, with wings nearly a hundred feet across. It walks and runs on four legs, flies, and in a city it climbs the buildings. Bite, scratch to send a rig flying, breathe fire from the ground or the air, or roar: everybody near is thrown back." },
    pose: { jaw: 0.02, stride: 1.05, wave: 7, sway: 0.03, breath: 0.022, lean: -0.02, hipYaw: 0.07, hipRoll: 0.04, into: 0.35, neck: 1.0, snout: 0.6, clear: 0.2, stretch: 0.5, share: [0.05, 0.08, 0.2, 0.23, 0.24, 0.2], nod: [0.03, 0.06, 0.28, 0.26, 0.21, 0.16], gaitNod: 0.07, steady: 0.72,
      droop: [0.02, 0.01, 0, -0.01, -0.02, -0.03], tail: 0.1, drag: 0.12, thick: 0.1, splay: 0.14, roll: [0, 0.6], fold: [0.5, 0.75], toes: [0.8, 0.8], swim: { f: 3, up: 0.3, back: 0.2, amp: 0.16, tail: 1.6 } },
    real: { reach: 3.4, mouth: { neck: -5, out: 3.6, up: 4 }, jet: { neck: -5, out: 3.1, y: 9.2 },
      moves: [
        { id: "bite", name: "Bite", code: "KeyF", title: "Bite whoever is in front", T: 1.15, hit: [0.4, 0.4], wait: 1.3, near: 2.8, lunge: 5, power: 1.1 },
        { id: "rake", name: "Scratch", code: "KeyR", title: "Scratch with a foreclaw: whoever is in front goes flying", T: 1.2, hit: [0.44, 0.44], wait: 3.6, near: 3, lunge: 5 },
        { id: "fire", name: "Fire", code: "KeyB", title: "Breathe fire: look round to sweep it", T: 3, hit: [0.18, 0.9], wait: 9, r: 30, wide: 0.17, every: 0.2 },
        { id: "roar", dull: true, name: "Roar", code: "KeyG", title: "Roar: everybody near is thrown back, and for a while your bite is stronger", T: 2.6, hit: [0.3, 0.3], wait: 12, r: 24, push: 7 }
      ] }
  }, 4.8),
  ...RIDERS      // (a princess and a cowboy, each on a horse)
};
