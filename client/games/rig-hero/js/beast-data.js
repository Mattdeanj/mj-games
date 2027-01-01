// The animals' skeletons, and how each one walks, fights and holds itself. tools/rig-hero/beasts/*.mjs sculpts and weights the skin on these joints,
// js/beast-model.js bends it, js/beasts.js has the moves. Metres in the animal's own space: x right, y up from the ground, z back, hips near z = 0.
//
// `joints`: where each bone turns, as sculpted. Every bone hangs straight from the root with no turn of its own, so that each is posed outright.
// `tail`, `spine`: the bones of the back from the hips out; each one carries the skin from its own joint to the next. `tip`, `nose`: where the two ends are.
// `legs`, `arms`: the right one, hip to toe; the left is its mirror image (x turned round, L for R).
// `gape`: how far open the jaw is sculpted, rad. `at`: where the middle of the mass is, ahead of the hips (the physics' own z = 0).
const mirror = q => { const o = { ...q }; for (const k in q) if (k.endsWith("R")) o[k.slice(0, -1) + "L"] = [-q[k][0], q[k][1], q[k][2]]; return o; };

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
      droop: [0.02, 0.01, 0.0, -0.01, -0.02, -0.02], tail: 0.07, drag: 0.11, thick: 0.35, armIn: -0.25, splay: 0.1, roll: 0.75, fold: 0.85, toes: 0.9 },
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
      droop: [0.03, 0.01, 0, -0.005, -0.01, -0.01], tail: 0.05, drag: 0.1, thick: 0.08, armIn: -0.35, splay: 0.06, roll: 0.75, fold: 1.0, toes: 1.0 },
    mouth: { neck: -0.8, out: 1.25, up: 1.0 },
    moves: [
      { id: "bite", name: "Bite", code: "KeyF", title: "Bite whoever is in front", T: 0.55, hit: [0.36, 0.36], wait: 0.55, near: 1.1, lunge: 5, power: 0.45 },
      { id: "pounce", name: "Pounce", code: "KeyR", title: "Leap onto whoever is ahead, claws first", T: 1.05, hit: [0.14, 0.82], wait: 2.6, reach: 11, near: 0.95, try: 7 },
      { id: "leap", dull: true, quiet: true, name: "Leap", code: "KeyB", title: "Leap ahead, over whatever is there", T: 1.05, hit: [0.13, 0.13], wait: 1.3, up: 7.6, on: 6.5 },
      { id: "sprint", dull: true, quiet: true, name: "Sprint", code: "KeyG", title: "Run flat out for a few seconds", T: 0.4, hit: [0.5, 0.5], wait: 8, lasts: 3.6, gain: 1.42 }
    ]
  }
};
