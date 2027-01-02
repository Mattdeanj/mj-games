// The Coppersmith's arsenal, in numbers (the owner, 2027-01-01: "a much more capable, satisfying robot fighter", and "a separate artist redesigns the character afterwards").
// Nothing here draws and nothing here thinks. Four tables, and whoever changes one need not open the others' code:
//   ARMS   what there is, in the order of the wheel, and what each one does with each key
//   SHAPE  how long and how wide each weapon is. BOTH the drawing and the blow are made from this: change a length here and the blade, its trail and what it reaches all change.
//   LOOK   colours, metals, glow: for the artist. No blow, no reach and no cost depends on a line of it.
//   MOVES  what each blow does: damage, shove, what it may follow. Where the arms are in it: js/coppersmith-moves.js. What the damage kinds are worth: WEAPONS in js/derby-core.js.
// Where a weapon sits on him: js/coppersmith-attachments.js. docs/coppersmith-reskin.md is the artist's guide. Metres, kilograms, seconds.

// hand: what the right hand is doing with it: "grip" holds a handle, "wrist" the weapon goes on from the forearm, "fist" bare. two: both hands on it. one: the left arm is free for the shield.
// out, in: seconds to bring it out and to put it away. a, b: the names on the two keys.
export const ARMS = [
  { id: "cannon", name: "Cannon", a: "Cannon", b: "Punch", hand: "fist", one: true, out: 0.25, in: 0.15 },
  { id: "fists", name: "Fists", a: "Punch", b: "Grab", hand: "fist", one: true, out: 0.4, in: 0.25 },
  { id: "axe", name: "Axe", a: "Chop", b: "Smash", hand: "wrist", one: true, out: 0.6, in: 0.45 },
  { id: "blades", name: "Blades", a: "Slash", b: "Spin", hand: "wrist", one: true, out: 0.42, in: 0.3 },
  { id: "broad", name: "Broadsword", a: "Swing", b: "Thrust", hand: "grip", two: true, out: 0.95, in: 0.7 },
  { id: "hooks", name: "Hooks", a: "Hook", b: "Yank", hand: "fist", one: true, out: 0.35, in: 0.3 },
  { id: "energy", name: "Energy sword", a: "Slash", b: "Wave", hand: "grip", one: true, out: 0.6, in: 0.4 },
  { id: "shield", name: "Shield", a: "Bash", b: "Grab", hand: "fist", one: true, out: 0.5, in: 0.4 },
];
export const IDS = ARMS.map(a => a.id), ARM = Object.fromEntries(ARMS.map(a => [a.id, a]));

// The shared definition of reach. `hit`: the part that hurts, from and to along the weapon (from where it is held or mounted, toward its tip), and how fat it is. The rest is for the drawing.
export const SHAPE = {
  fists: { spike: 0.3, hit: [0.1, 0.75, 0.55] },
  axe: { haft: 1.15, head: 1.05, tall: 2.1, hit: [0.3, 1.95, 0.55] },      // haft: from the wrist to the middle of the head; head: how far the edge stands out from it; tall: from horn to horn
  blades: { long: 2.3, wide: 0.34, hit: [0, 2.3, 0.3] },
  broad: { blade: 3.9, wide: 0.62, thick: 0.17, guard: 1.25, grip: 1.15, hand2: 0.62, hit: [0.5, 4.2, 0.35] },      // hand2: how far below the right hand the left one holds
  energy: { blade: 3.5, wide: 0.36, guard: 0.7, grip: 0.95, hand2: 0.5, hit: [0.35, 3.8, 0.35] },
  hooks: { long: 0.95, reach: 24, hit: [0, 0.6, 0.45] },
  shield: { tall: 2.5, wide: 1.9, field: 2.75, hit: [-0.9, 0.9, 0.85] },      // field: how much bigger than the steel the barrier is
  wave: { span: 5.4, high: 1.5 },
};

// ---------------------------------------------------------------- the artist's
// hot: the core, glow: the body of it, edge: its rim. metal: [colour, metalness, roughness].
const THERMAL = { hot: 0xfff0c4, glow: 0xff7a1c, edge: 0xff3a06, shine: 2.6 };
export const LOOK = {
  metals: { dark: [0x1b1d21, 0.85, 0.42], steel: [0x8d939b, 0.95, 0.28], bevel: [0xc9ced4, 1, 0.18], copper: [0xb4622c, 1, 0.3], rubber: [0x101113, 0.1, 0.9] },
  axe: { ...THERMAL }, blades: { ...THERMAL, glow: 0xff8a24 }, hooks: { ...THERMAL, glow: 0xff8420 },
  broad: { hot: 0xffc27a, glow: 0xff6a1a, edge: 0xff6a1a, shine: 1.8 },      // (the channels let into its sides)
  energy: { hot: 0xfff6e0, glow: 0xffa733, edge: 0xff5a10, shine: 3 },
  shield: { hot: 0xffe2b8, glow: 0xff9a3c, edge: 0xffc070, shine: 1.1 }, spikes: { hot: 0xffd0a0, glow: 0xff7a1c, edge: 0xff7a1c, shine: 1.2 },
  cable: 0x2a2c30, light: 0xff8a3a, lightPower: 26,
};
// Small moves of a weapon from where its mount is, for the drawing only: [x, y, z] m, [x, y, z] degrees, and its size. The blow does not see them, so keep them small; for a real move, move the mount (js/coppersmith-attachments.js).
export const FIT = { axe: { p: [0, 0, 0], r: [0, 0, 0], s: 1 }, blades: { p: [0, 0, 0], r: [0, 0, 0], s: 1 }, broad: { p: [0, 0, 0], r: [0, 0, 0], s: 1 }, energy: { p: [0, 0, 0], r: [0, 0, 0], s: 1 }, shield: { p: [0, 0, 0], r: [0, 0, 0], s: 1 }, hooks: { p: [0, 0, 0], r: [0, 0, 0], s: 1 }, fists: { p: [0, 0, 0], r: [0, 0, 0], s: 1 } };

// ---------------------------------------------------------------- the blows
// kind: what the damage tables call it · power: times that kind's damage · push: m/s it gives a 2,400 kg rig · lift: how much of that goes up (below 0: into the ground) · many: how many it goes through
// · lunge: m it will step to reach somebody · pace: the speed of the steel at which it does all of that, m/s · then: which blow may follow · wait: s before the next
export const MOVES = {
  jab: { kind: "punch", power: 0.45, push: 1.8, lift: 0.2, many: 1, lunge: 1.2, pace: 13, then: "cross" },
  cross: { kind: "punch", power: 0.65, push: 2.6, lift: 0.25, many: 1, lunge: 1.2, pace: 14, then: "hookL" },
  straight: { kind: "punch", power: 1, push: 7.5, lift: 0.28, many: 1, lunge: 1.2, pace: 14, then: "straight", wait: 0.12 },      // (the cannon's other hand: one good one)
  hookL: { kind: "punch", power: 0.65, push: 3.4, lift: 0.2, many: 2, lunge: 1, pace: 15, then: "upper" },
  upper: { kind: "punch", power: 1, push: 9.5, lift: 0.75, many: 1, lunge: 1, pace: 15, then: "jab", wait: 0.15 },
  chopR: { kind: "axe", power: 1, push: 3.6, lift: 0.05, many: 2, lunge: 1.4, pace: 19, then: "chopL" },
  chopL: { kind: "axe", power: 1, push: 4.2, lift: 0.1, many: 2, lunge: 1.2, pace: 19, then: "axesweep" },
  axesweep: { kind: "axe", power: 1.15, push: 11, lift: 0.15, many: 5, lunge: 1, pace: 20, then: "chopR", wait: 0.2 },
  smash: { kind: "axe", power: 1.9, push: 5, lift: -0.9, many: 1, lunge: 1.4, pace: 22, then: "chopR", wait: 0.35, cool: 1.6, ground: 0.6 },
  slashR: { kind: "blade", power: 0.9, push: 1.8, lift: 0.1, many: 2, lunge: 2.2, pace: 20, then: "slashL" },
  slashL: { kind: "blade", power: 0.9, push: 1.8, lift: 0.1, many: 2, lunge: 1.6, pace: 20, then: "stab" },
  stab: { kind: "blade", power: 1.1, push: 3, lift: 0.05, many: 1, lunge: 3, pace: 16, then: "crossed" },
  crossed: { kind: "blade", power: 1.5, push: 8, lift: 0.15, many: 3, lunge: 1.2, pace: 18, then: "slashR", wait: 0.1 },
  spin: { kind: "blade", power: 1.15, push: 7, lift: 0.15, many: 8, lunge: 0.6, pace: 20, then: "slashR", wait: 0.25, cool: 2.2, again: 0.3 },
  sweepL: { kind: "broad", power: 1, push: 11, lift: 0.12, many: 6, lunge: 1, pace: 25, then: "sweepR", charge: "cleave" },
  sweepR: { kind: "broad", power: 1, push: 11, lift: 0.12, many: 6, lunge: 1, pace: 25, then: "fell", charge: "cleave" },
  fell: { kind: "broad", power: 1.5, push: 6, lift: -0.7, many: 2, lunge: 1.2, pace: 27, then: "sweepL", wait: 0.3, ground: 0.8, charge: "cleave" },
  cleave: { kind: "broad", power: 1.35, push: 13, lift: 0.3, many: 8, lunge: 1.6, pace: 27, then: "sweepL", wait: 0.4, more: 1.1 },      // (more: what a full charge adds, as a share)
  thrust: { kind: "broad", power: 1.35, push: 12, lift: 0.05, many: 2, lunge: 2.6, pace: 17, then: "sweepL", wait: 0.25, cool: 1.8 },
  cutR: { kind: "energy", power: 1, push: 3, lift: 0.1, many: 4, lunge: 1.6, pace: 24, then: "cutL", charge: "wave" },
  cutL: { kind: "energy", power: 1, push: 3.4, lift: 0.1, many: 4, lunge: 1.4, pace: 24, then: "cutD", charge: "wave" },
  cutD: { kind: "energy", power: 1.4, push: 7, lift: -0.3, many: 3, lunge: 1.2, pace: 25, then: "cutR", wait: 0.15, charge: "wave" },
  wave: { kind: "energy", power: 1.1, push: 8, lift: 0.15, many: 5, lunge: 0, pace: 25, then: "cutR", wait: 0.3, more: 0.4, cool: 5, emit: "wave" },
  quake: { kind: "energy", power: 1.8, push: 6, lift: -0.5, many: 3, lunge: 0, pace: 27, then: "cutR", wait: 0.6, cool: 12, ground: 1.6, emit: "quake" },
  bash: { kind: "bash", power: 1, push: 11, lift: 0.3, many: 3, lunge: 2.4, pace: 9, then: "bash", wait: 0.15 },
};
export const FIRST = { cannon: "straight", fists: "jab", axe: "chopR", blades: "slashR", broad: "sweepL", energy: "cutR", shield: "bash" };      // the blow a run of them begins with
export const SECOND = { cannon: "straight", axe: "smash", blades: "spin", broad: "thrust", energy: "wave" };      // the second key's. (Fists and shield: a grab. Hooks: a yank.)

// The charge: s of holding before it counts as one, s to fill it; what a full one is.
export const CHARGE = { from: 0.22, full: { broad: 1.3, energy: 1.9 }, most: { energy: "quake" } };
// The crescent that leaves the energy sword, and the ring that runs out from a ground strike. fall: how much of it is left at the end.
export const WAVE = { speed: 30, range: 42, power: 1, push: 9, fall: 0.35, climb: 1.6 }, QUAKE = { speed: 17, range: 15, power: 1, push: 9, fall: 0.3, high: 2.2 };
// The shield. arc: how far round from straight ahead it covers, rad · steel, field: the share of a blow the plates, and the barrier on top of them, let through · holds: points of damage the barrier takes before it
// goes out · back: points a second it gets again, after `rest` s without a blow · down: s it stays out · feels: the share of a collision's damage that still comes through
export const SHIELD = { arc: 1.05, steel: 0.42, field: 0.12, holds: 62, back: 9, rest: 2.2, down: 5, feels: 0.55, up: 0.22, parry: 0.55 };
// The spikes: what they add to a fist. light: to the shove of anything under this many kg
export const SPIKES = { dmg: 1.3, push: 1.35, light: 3200 };
// The grappling hooks. speed out, m/s · reel: how fast the line comes in · pull: the most it pulls with, N · stiff: N a metre of stretch · near: m at which whoever is on it is in reach of the hands
// · long: s it holds on · anchor: kg above which it is he who goes to them · yank: m/s sideways · wait
export const HOOK = { speed: 52, reel: 11, pull: 95000, stiff: 60000, near: 5, long: 4, anchor: 16000, yank: 9, wait: 0.9, stand: 2.4, quick: 13 };
